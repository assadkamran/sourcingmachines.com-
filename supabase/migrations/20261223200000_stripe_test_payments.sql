-- Checkout stage 2: messages of Stripe, in its test mode only. See docs/CHECKOUT_PLAN.md.

alter table private.payment_settings drop constraint payment_settings_provider_check;
alter table private.payment_settings add constraint payment_settings_provider_check
  check (provider in ('off', 'pretend', 'stripe_test'));

-- The payment at the payment service. A refund names the payment, not the order.
alter table public.orders add column payment_ref text unique check (char_length(payment_ref) between 1 and 200);

-- Stripe keeps its payment page open for at least 30 minutes, so hold the machine longer.
alter table public.orders alter column expires_at set default now() + interval '40 minutes';

create function private.same_text(a text, b text) returns boolean language sql immutable set search_path = '' as
  -- Two digests are compared, so the time it takes says nothing about the right answer.
  $$ select coalesce(extensions.digest(a, 'sha256') = extensions.digest(b, 'sha256'), false) $$;

-- Checks who sent a message and returns it in one form for every payment service:
-- id, type, order_id, amount, currency, payment_ref.
create function private.read_payment_message(payload text, signature text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  settings private.payment_settings;
  event jsonb;
  item jsonb;
  sent numeric;
  is_genuine boolean := false;
  kind text;
  minor numeric;
begin
  select * into settings from private.payment_settings;
  if settings.provider = 'off' or payload is null or signature is null
    or char_length(payload) > 100000 or char_length(signature) > 2000 then
    raise exception 'This payment message is not genuine' using errcode = '42501';
  end if;

  if settings.provider = 'pretend' then
    is_genuine := private.same_text(encode(extensions.hmac(payload, settings.secret, 'sha256'), 'hex'), signature);
  else
    -- "t=<seconds>,v1=<signature>", with more than one v1 while a secret is replaced.
    sent := substring(signature from '(?:^|,)t=(\d{1,12})(?:,|$)')::numeric;
    select coalesce(bool_or(private.same_text(
        encode(extensions.hmac(sent || '.' || payload, settings.secret, 'sha256'), 'hex'), substr(part, 4))), false)
      into is_genuine
      from unnest(string_to_array(signature, ',')) part where part like 'v1=%';
  end if;
  if not is_genuine then
    raise exception 'This payment message is not genuine' using errcode = '42501';
  end if;

  event := payload::jsonb;
  if settings.provider = 'pretend' then sent := (event ->> 'created')::numeric; end if;
  if sent is null or abs(extract(epoch from now()) - sent) > 300 then
    raise exception 'This payment message is too old' using errcode = '42501';
  end if;
  if settings.provider = 'pretend' then return event; end if;

  if (event ->> 'livemode')::boolean is distinct from false then
    raise exception 'Only test payments are accepted' using errcode = '42501';
  end if;
  item := event #> '{data,object}';
  kind := case
    when event ->> 'type' in ('checkout.session.completed', 'checkout.session.async_payment_succeeded')
      and item ->> 'payment_status' = 'paid' then 'payment_succeeded'
    when event ->> 'type' = 'checkout.session.async_payment_failed' then 'payment_failed'
    when event ->> 'type' = 'charge.refunded' then 'refunded'
    when event ->> 'type' = 'refund.failed' then 'refund_failed'
    else 'ignored' end;
  minor := case kind
    when 'payment_succeeded' then (item ->> 'amount_total')::numeric
    when 'refunded' then (item ->> 'amount_refunded')::numeric end;
  return jsonb_build_object(
    'id', event ->> 'id',
    'type', kind,
    'order_id', case
      when kind in ('payment_succeeded', 'payment_failed') then item #>> '{metadata,order_id}'
      when kind in ('refunded', 'refund_failed') then
        (select o.id::text from public.orders o where o.payment_ref = item ->> 'payment_intent') end,
    -- Dollars, euros and pounds all have 100 parts.
    'amount', minor / 100,
    'currency', upper(item ->> 'currency'),
    'payment_ref', item ->> 'payment_intent');
end $$;

create or replace function public.record_payment(payload text, signature text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  event jsonb := private.read_payment_message(payload, signature);
  kind text := event ->> 'type';
  target public.orders;
  result text;
  enough boolean;
begin
  target := private.lock_order((event ->> 'order_id')::uuid);
  -- Only what is needed. Stripe's own message also holds the buyer's name and address.
  insert into private.payment_events (id, order_id, payload) values (event ->> 'id', target.id, event)
    on conflict do nothing;
  if not found then return 'duplicate'; end if;

  if kind = 'ignored' then
    result := 'ignored';
  elsif target.id is null then
    result := 'unknown_order';
  elsif kind = 'payment_failed' then
    result := 'failed';
  elsif kind = 'refund_failed' then
    result := 'refund_failed';
    update public.orders o set attention = 'The payment service could not return the money to the buyer. Open the payment there.'
      where o.id = target.id;
  elsif kind not in ('payment_succeeded', 'refunded') then
    result := 'ignored';
  elsif kind = 'payment_succeeded' and event ->> 'payment_ref' = target.payment_ref then
    result := 'duplicate';
  elsif (event ->> 'amount')::numeric is distinct from target.total or event ->> 'currency' is distinct from target.currency then
    result := 'wrong_amount';
    update public.orders o set attention = 'The payment service reported another amount than the order total. Compare both.'
      where o.id = target.id;
  elsif kind = 'payment_succeeded' then
    if target.status not in ('awaiting_payment', 'cancelled') then
      result := 'paid_twice';
      update public.orders o set attention = 'A second payment arrived for this order. Refund it at the payment service.'
        where o.id = target.id;
    else
      result := 'paid';
      enough := coalesce(private.free_stock(target.listing_id, target.id) >= target.quantity, false);
      update public.listing_offers f set stock = greatest(f.stock - target.quantity, 0) where f.listing_id = target.listing_id;
      update public.orders o set status = 'paid', cancelled_by = null, paid_at = now(), payment_ref = event ->> 'payment_ref',
        attention = coalesce(case
          when not enough then 'Paid, but there were not enough in stock. Check with the supplier or refund it.'
          when target.status = 'cancelled' then 'Paid after the order was cancelled. Ask the buyer or refund it.' end, target.attention)
        where o.id = target.id;
    end if;
  elsif target.status in ('paid', 'preparing', 'shipped', 'delivered') then
    result := 'refunded';
    -- Not sent yet, so it can be sold again. With an open question about it, an administrator counts.
    if target.status in ('paid', 'preparing') and target.attention is null then
      update public.listing_offers f set stock = least(f.stock + target.quantity, 100000) where f.listing_id = target.listing_id;
    end if;
    update public.orders o set status = 'refunded' where o.id = target.id;
  else
    result := 'ignored';
  end if;
  update private.payment_events e set outcome = result where e.id = event ->> 'id';
  return result;
end $$;

revoke all on function private.same_text(text, text), private.read_payment_message(text, text)
  from public, anon, authenticated;
