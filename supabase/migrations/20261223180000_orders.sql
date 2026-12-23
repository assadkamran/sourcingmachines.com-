-- Buying at a fixed price. SourcingMachines is the seller. See docs/CHECKOUT_PLAN.md.
-- Selling is off until private.payment_settings names a payment service. "pretend" takes no
-- money and is for a local copy only: scripts/pretend-payments.sh turns it on.

create table private.payment_settings (
  only_row boolean primary key default true check (only_row),
  provider text not null default 'off' check (provider in ('off', 'pretend')),
  -- Signs the messages of the payment service. Never shown to API users.
  secret text check (char_length(secret) >= 32),
  check (provider = 'off' or secret is not null)
);
insert into private.payment_settings default values;
alter table private.payment_settings enable row level security;

-- Every message of the payment service once, so a repeated one changes nothing.
create table private.payment_events (
  id text primary key check (char_length(id) between 1 and 200),
  order_id uuid,
  payload jsonb not null,
  outcome text,
  received_at timestamptz not null default clock_timestamp()
);
alter table private.payment_events enable row level security;
revoke all on private.payment_settings, private.payment_events from public, anon, authenticated;

create function private.is_selling() returns boolean language sql stable security definer set search_path = '' as
  $$ select provider <> 'off' from private.payment_settings $$;

-- What a listing is sold for -----------------------------------------------------------------

create table public.listing_offers (
  listing_id uuid primary key references public.listings (id) on delete cascade,
  is_active boolean not null default false,
  -- For one machine. The guide price in the listing is something else.
  price numeric(12, 2) not null check (price > 0 and price < 10000000),
  shipping_cost numeric(12, 2) not null check (shipping_cost >= 0 and shipping_cost < 10000000),
  currency text not null check (currency in ('USD', 'EUR', 'GBP')),
  stock integer not null check (stock between 0 and 100000),
  countries text[] not null check (cardinality(countries) between 1 and 250 and array_position(countries, null) is null),
  delivery_time text not null check (char_length(delivery_time) between 1 and 200),
  returns_policy text not null check (char_length(returns_policy) between 1 and 2000),
  tax_note text not null check (char_length(tax_note) between 1 and 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.listing_offers enable row level security;
revoke all on public.listing_offers from anon, authenticated;
grant all on public.listing_offers to service_role;
grant select on public.listing_offers to authenticated;
create policy "Admins read selling details" on public.listing_offers for select to authenticated
  using ((select private.is_admin()));
create trigger set_updated_at before update on public.listing_offers
  for each row execute function private.set_updated_at();

-- Orders -----------------------------------------------------------------------------------

create type public.order_status as enum
  ('awaiting_payment', 'paid', 'preparing', 'shipped', 'delivered', 'cancelled', 'refunded');

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique default 'ORD-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  buyer_id uuid not null references public.profiles (id) on delete restrict,
  listing_id uuid not null references public.listings (id) on delete restrict,
  organization_id uuid not null references public.organizations (id) on delete restrict,
  -- Copies. Later changes to the listing do not change an order.
  listing_title text not null,
  quantity integer not null check (quantity between 1 and 100),
  price numeric(12, 2) not null,
  shipping_cost numeric(12, 2) not null,
  currency text not null,
  total numeric(14, 2) not null generated always as (quantity * (price + shipping_cost)) stored,
  delivery_time text not null,
  returns_policy text not null,
  tax_note text not null,
  ship_name text not null check (char_length(ship_name) between 1 and 120),
  ship_company text check (char_length(ship_company) between 1 and 120),
  ship_address text not null check (char_length(ship_address) between 1 and 300),
  ship_city text not null check (char_length(ship_city) between 1 and 120),
  ship_region text check (char_length(ship_region) between 1 and 120),
  ship_postcode text check (char_length(ship_postcode) between 1 and 20),
  ship_country text not null check (ship_country ~ '^[A-Z]{2}$'),
  ship_phone text not null check (char_length(ship_phone) between 5 and 40),
  status public.order_status not null default 'awaiting_payment',
  -- Why it was cancelled: buyer, admin, time (not paid in time) or replaced.
  cancelled_by text check (cancelled_by in ('buyer', 'admin', 'time', 'replaced')),
  -- The machines are held for this order until then.
  expires_at timestamptz not null default now() + interval '30 minutes',
  paid_at timestamptz,
  refund_requested_at timestamptz,
  tracking text check (char_length(tracking) between 1 and 200),
  -- Something about the payment that a person has to look at.
  attention text,
  -- The same form sent twice makes one order.
  request_key uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (buyer_id, request_key),
  check ((status = 'cancelled') = (cancelled_by is not null))
);
create index orders_buyer_idx on public.orders (buyer_id, created_at desc);
create index orders_status_idx on public.orders (status, created_at desc);
create index orders_listing_idx on public.orders (listing_id);
create index orders_organization_idx on public.orders (organization_id);
alter table public.orders enable row level security;
revoke all on public.orders from anon, authenticated;
grant all on public.orders to service_role;
-- Nobody writes here directly. The supplier is not told: SourcingMachines sells.
grant select on public.orders to authenticated;
create policy "Buyers read their own orders" on public.orders for select to authenticated
  using (buyer_id = (select auth.uid()));
create policy "Admins read all orders" on public.orders for select to authenticated
  using ((select private.is_admin()));
create trigger set_updated_at before update on public.orders
  for each row execute function private.set_updated_at();

create function private.log_order()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform private.log_event('order', new.id, 'created', '{}', null, new.status::text);
  elsif new.cancelled_by in ('time', 'replaced') then
    -- Nobody chose this, whoever happened to be on the site at that moment.
    insert into public.admin_audit_events (entity_type, entity_id, action, details, old_status, new_status)
    values ('order', new.id, 'status_changed', jsonb_build_object('cancelled_by', new.cancelled_by),
      old.status::text, new.status::text);
  else
    perform private.log_event('order', new.id, 'status_changed', '{}', old.status::text, new.status::text);
  end if;
  return null;
end $$;
create trigger log_created after insert on public.orders for each row execute function private.log_order();
create trigger log_status after update of status on public.orders for each row
  when (new.status <> old.status) execute function private.log_order();

-- Stock -----------------------------------------------------------------------------------

-- The stock goes down when an order is paid. Until then unpaid orders hold their part.
create function private.free_stock(listing uuid, except_order uuid default null) returns integer
language sql stable security definer set search_path = '' as $$
  select f.stock - coalesce((select sum(o.quantity) from public.orders o where o.listing_id = f.listing_id
    and o.status = 'awaiting_payment' and o.expires_at > now() and o.id is distinct from except_order), 0)::integer
  from public.listing_offers f where f.listing_id = free_stock.listing;
$$;

create function private.expire_orders() returns void
language sql security definer set search_path = '' as $$
  update public.orders set status = 'cancelled', cancelled_by = 'time'
  where status = 'awaiting_payment' and expires_at <= now();
$$;

-- For lists of orders, so an order nobody paid does not stay open.
create function public.tidy_orders() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  perform private.expire_orders();
end $$;

-- What visitors may know about buying these listings. The number in stock is left out.
create function public.listing_sales(listing_ids uuid[])
returns table (listing_id uuid, price numeric, shipping_cost numeric, currency text, countries text[],
  delivery_time text, returns_policy text, tax_note text, is_available boolean)
language sql stable security definer set search_path = '' as $$
  select f.listing_id, f.price, f.shipping_cost, f.currency, f.countries, f.delivery_time, f.returns_policy,
    f.tax_note, private.free_stock(f.listing_id) > 0
  from public.listing_offers f
  join public.listings l on l.id = f.listing_id and l.status = 'approved'
  join public.organizations o on o.id = l.organization_id and o.status = 'approved'
  where f.listing_id = any (listing_ids[1:100]) and f.is_active and private.is_selling();
$$;

-- Buying ----------------------------------------------------------------------------------

create function public.start_order(listing uuid, input jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  buyer uuid := (select auth.uid());
  key uuid := (input ->> 'request_key')::uuid;
  wanted integer := (input ->> 'quantity')::integer;
  offer public.listing_offers;
  product public.listings;
  result uuid;
begin
  if buyer is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if key is null then raise exception 'Reload the page and try again' using errcode = '23514'; end if;
  perform pg_advisory_xact_lock(hashtextextended('order' || buyer, 0));
  select o.id into result from public.orders o where o.buyer_id = buyer and o.request_key = key;
  if found then return result; end if;

  -- Everyone who buys this listing waits here, so the last machine is sold once.
  select f.* into offer from public.listing_offers f where f.listing_id = listing and f.is_active for update;
  select l.* into product from public.listings l
    join public.organizations o on o.id = l.organization_id and o.status = 'approved'
    where l.id = listing and l.status = 'approved';
  if offer.listing_id is null or product.id is null or not private.is_selling() then
    raise exception 'This product cannot be bought here now' using errcode = '42501';
  end if;
  if exists (select 1 from public.organization_members m
    where m.organization_id = product.organization_id and m.user_id = buyer) then
    raise exception 'You cannot buy a product of your own company' using errcode = '42501';
  end if;
  if wanted is null or wanted not between 1 and 100 then
    raise exception 'Quantity must be from 1 to 100' using errcode = '23514';
  end if;
  if not coalesce(input ->> 'ship_country' = any (offer.countries), false) then
    raise exception 'This product is not sent to that country' using errcode = '23514';
  end if;
  if (input ->> 'expected_total')::numeric is distinct from wanted * (offer.price + offer.shipping_cost)
    or input ->> 'expected_currency' is distinct from offer.currency then
    raise exception 'The price has changed. Reload the page to see the new total' using errcode = '23514';
  end if;

  perform private.expire_orders();
  -- Starting again for the same product replaces the earlier try.
  update public.orders o set status = 'cancelled', cancelled_by = 'replaced'
    where o.buyer_id = buyer and o.listing_id = listing and o.status = 'awaiting_payment';
  if (select count(*) from public.orders o where o.buyer_id = buyer and o.status = 'awaiting_payment') >= 5
    or (select count(*) from public.orders o where o.buyer_id = buyer and o.created_at > now() - interval '1 day') >= 30 then
    raise exception 'You have started too many orders. Pay or cancel one, or try again tomorrow' using errcode = '23514';
  end if;
  if private.free_stock(listing) < wanted then
    raise exception 'There are not enough in stock for this order' using errcode = '23514';
  end if;

  insert into public.orders (buyer_id, listing_id, organization_id, listing_title, quantity, price, shipping_cost, currency,
    delivery_time, returns_policy, tax_note, ship_name, ship_company, ship_address, ship_city, ship_region,
    ship_postcode, ship_country, ship_phone, request_key)
  values (buyer, product.id, product.organization_id, product.title, wanted, offer.price, offer.shipping_cost, offer.currency,
    offer.delivery_time, offer.returns_policy, offer.tax_note, btrim(input ->> 'ship_name'),
    nullif(btrim(input ->> 'ship_company'), ''), btrim(input ->> 'ship_address'), btrim(input ->> 'ship_city'),
    nullif(btrim(input ->> 'ship_region'), ''), nullif(btrim(input ->> 'ship_postcode'), ''),
    input ->> 'ship_country', btrim(input ->> 'ship_phone'), key)
  returning id into result;
  return result;
end $$;

-- Locks in the same order as buying does: the product, then the order.
create function private.lock_order(order_id uuid) returns public.orders
language plpgsql security definer set search_path = '' as $$
declare
  target public.orders;
begin
  perform 1 from public.listing_offers f
    where f.listing_id = (select o.listing_id from public.orders o where o.id = lock_order.order_id) for update;
  select o.* into target from public.orders o where o.id = lock_order.order_id for update;
  return target;
end $$;

create function public.cancel_order(order_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  target public.orders;
begin
  target := private.lock_order(cancel_order.order_id);
  if target.id is null or target.buyer_id is distinct from (select auth.uid()) then
    raise exception 'Order not found' using errcode = 'P0002';
  end if;
  if target.status <> 'awaiting_payment' then
    raise exception 'This order can no longer be cancelled here' using errcode = '23514';
  end if;
  update public.orders o set status = 'cancelled', cancelled_by = 'buyer' where o.id = target.id;
end $$;

-- Messages of the payment service ---------------------------------------------------------

-- Anyone can call this, so only the signature counts. Nothing the buyer's browser says
-- makes an order paid.
create function public.record_payment(payload text, signature text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  settings private.payment_settings;
  event jsonb;
  target public.orders;
  result text;
  enough boolean;
begin
  select * into settings from private.payment_settings;
  -- Two digests are compared, so the time it takes says nothing about the right answer.
  if settings.provider = 'off' or payload is null or signature is null or char_length(payload) > 10000
    or extensions.digest(encode(extensions.hmac(payload, settings.secret, 'sha256'), 'hex'), 'sha256')
      <> extensions.digest(signature, 'sha256') then
    raise exception 'This payment message is not genuine' using errcode = '42501';
  end if;
  event := payload::jsonb;
  if abs(extract(epoch from now()) - (event ->> 'created')::numeric) > 300 then
    raise exception 'This payment message is too old' using errcode = '42501';
  end if;
  target := private.lock_order((event ->> 'order_id')::uuid);
  insert into private.payment_events (id, order_id, payload) values (event ->> 'id', target.id, event)
    on conflict do nothing;
  if not found then return 'duplicate'; end if;

  if target.id is null then
    result := 'unknown_order';
  elsif event ->> 'type' = 'payment_failed' then
    result := 'failed';
  elsif event ->> 'type' not in ('payment_succeeded', 'refunded') then
    result := 'ignored';
  elsif (event ->> 'amount')::numeric is distinct from target.total or event ->> 'currency' is distinct from target.currency then
    result := 'wrong_amount';
    update public.orders o set attention = 'The payment service reported another amount than the order total. Compare both.'
      where o.id = target.id;
  elsif event ->> 'type' = 'payment_succeeded' then
    if target.status not in ('awaiting_payment', 'cancelled') then
      result := 'paid_twice';
      update public.orders o set attention = 'A second payment arrived for this order. Refund it at the payment service.'
        where o.id = target.id;
    else
      result := 'paid';
      enough := coalesce(private.free_stock(target.listing_id, target.id) >= target.quantity, false);
      update public.listing_offers f set stock = greatest(f.stock - target.quantity, 0) where f.listing_id = target.listing_id;
      update public.orders o set status = 'paid', cancelled_by = null, paid_at = now(),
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

-- Administrators --------------------------------------------------------------------------

create function public.admin_save_offer(listing uuid, input jsonb, reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  product public.listings;
begin
  select l.* into product from public.listings l where l.id = listing;
  perform private.begin_admin_action(product.organization_id, 'selling_changed', reason);
  if product.id is null then raise exception 'Listing not found' using errcode = 'P0002'; end if;
  -- Without the lock a payment that arrives now could have its stock change overwritten.
  perform 1 from public.listing_offers f where f.listing_id = listing for update;
  if (input ->> 'expected_stock')::integer is distinct from (select f.stock from public.listing_offers f where f.listing_id = listing) then
    raise exception 'The stock changed while you were editing. Reload the page and check it' using errcode = '23514';
  end if;
  insert into public.listing_offers (listing_id, is_active, price, shipping_cost, currency, stock, countries, delivery_time, returns_policy, tax_note)
  values (listing, (input ->> 'is_active')::boolean, (input ->> 'price')::numeric, (input ->> 'shipping_cost')::numeric,
    input ->> 'currency', (input ->> 'stock')::integer,
    array(select distinct c from jsonb_array_elements_text(input -> 'countries') c where c ~ '^[A-Z]{2}$' order by c),
    btrim(input ->> 'delivery_time'), btrim(input ->> 'returns_policy'), btrim(input ->> 'tax_note'))
  on conflict (listing_id) do update set is_active = excluded.is_active, price = excluded.price,
    shipping_cost = excluded.shipping_cost, currency = excluded.currency, stock = excluded.stock,
    countries = excluded.countries, delivery_time = excluded.delivery_time,
    returns_policy = excluded.returns_policy, tax_note = excluded.tax_note;
  perform private.log_event('listing', listing, 'selling_changed', jsonb_build_object('item',
    case when (input ->> 'is_active')::boolean then 'can be bought' else 'cannot be bought' end
    || ', ' || (input ->> 'currency') || ' ' || (input ->> 'price') || ', stock ' || (input ->> 'stock')));
  perform private.end_admin_action();
end $$;

create function public.admin_set_order_status(order_id uuid, status public.order_status, reason text, tracking text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  target public.orders;
begin
  if not private.is_admin() then raise exception 'Administrators only' using errcode = '42501'; end if;
  target := private.lock_order(admin_set_order_status.order_id);
  if target.id is null then raise exception 'Order not found' using errcode = 'P0002'; end if;
  perform private.begin_admin_action(target.organization_id, 'status_changed', reason);
  -- "Paid" and "refunded" come from the payment service only.
  if (target.status::text, admin_set_order_status.status::text) not in (('awaiting_payment', 'cancelled'), ('paid', 'preparing'),
    ('paid', 'shipped'), ('preparing', 'shipped'), ('shipped', 'delivered')) then
    raise exception 'An order that is % cannot become %', replace(target.status::text, '_', ' '),
      replace(admin_set_order_status.status::text, '_', ' ') using errcode = '23514';
  end if;
  if target.refund_requested_at is not null then
    raise exception 'A refund was asked for this order' using errcode = '23514';
  end if;
  update public.orders o set status = admin_set_order_status.status,
    cancelled_by = case when admin_set_order_status.status = 'cancelled' then 'admin' end,
    tracking = coalesce(nullif(btrim(admin_set_order_status.tracking), ''), o.tracking)
  where o.id = target.id;
  perform private.end_admin_action();
end $$;

-- Written down before the payment service is asked, so a refund is never without a name.
create function public.admin_request_refund(order_id uuid, reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  target public.orders;
begin
  if not private.is_admin() then raise exception 'Administrators only' using errcode = '42501'; end if;
  target := private.lock_order(admin_request_refund.order_id);
  if target.id is null then raise exception 'Order not found' using errcode = 'P0002'; end if;
  perform private.begin_admin_action(target.organization_id, 'refund_requested', reason);
  if target.status not in ('paid', 'preparing', 'shipped', 'delivered') then
    raise exception 'Only a paid order can be refunded' using errcode = '23514';
  end if;
  update public.orders o set refund_requested_at = now() where o.id = target.id;
  perform private.log_event('order', target.id, 'refund_requested', '{}');
  perform private.end_admin_action();
end $$;

create function public.admin_settle_order(order_id uuid, reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  target public.orders;
begin
  if not private.is_admin() then raise exception 'Administrators only' using errcode = '42501'; end if;
  target := private.lock_order(admin_settle_order.order_id);
  if target.id is null then raise exception 'Order not found' using errcode = 'P0002'; end if;
  perform private.begin_admin_action(target.organization_id, 'payment_checked', reason);
  update public.orders o set attention = null where o.id = target.id;
  perform private.log_event('order', target.id, 'payment_checked', '{}');
  perform private.end_admin_action();
end $$;

-- Notifications ---------------------------------------------------------------------------

alter table public.notifications
  add column order_id uuid references public.orders (id) on delete cascade,
  drop constraint notifications_kind_check,
  add constraint notifications_kind_check check (kind in ('followed_listing', 'followed_article', 'rfq_received',
    'rfq_message', 'rfq_quote', 'rfq_status', 'listing_decision', 'company_decision', 'company_items', 'order_status')),
  add constraint notifications_order_check check ((kind = 'order_status') = (order_id is not null)),
  add constraint notifications_order_outcome_check check (kind <> 'order_status' or outcome is not null);
create index notifications_order_idx on public.notifications (order_id);
drop index public.notifications_unread_idx;
create unique index notifications_unread_idx on public.notifications
  (recipient_id, side, kind, coalesce(rfq_id, listing_id, article_id, order_id, organization_id)) where read_at is null;

create or replace function private.notify(
  recipient uuid, side public.rfq_party, kind text, organization uuid,
  listing uuid default null, rfq uuid default null, outcome text default null
) returns void language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
begin
  -- Old ones go when a new one arrives, so the list cannot grow without end.
  delete from public.notifications n
  where n.recipient_id = notify.recipient and n.created_at < now() - interval '180 days';
  insert into public.notifications (recipient_id, side, kind, organization_id, listing_id, rfq_id, outcome)
  values (notify.recipient, notify.side, notify.kind, notify.organization, notify.listing, notify.rfq, notify.outcome)
  on conflict (recipient_id, side, kind, coalesce(rfq_id, listing_id, article_id, order_id, organization_id)) where read_at is null
  do update set outcome = excluded.outcome, created_at = excluded.created_at;
end $$;

create or replace function public.mark_notifications_read(record_id uuid default null, record_side public.rfq_party default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  changed integer;
begin
  if (select auth.uid()) is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  update public.notifications n set read_at = clock_timestamp()
  where n.recipient_id = (select auth.uid()) and n.read_at is null
    and (record_id is null or coalesce(n.rfq_id, n.listing_id, n.article_id, n.order_id, n.organization_id) = record_id)
    and (record_side is null or n.side = record_side);
  get diagnostics changed = row_count;
  return changed;
end $$;

create function private.notify_order()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications (recipient_id, side, kind, organization_id, order_id, outcome)
  values (new.buyer_id, 'buyer', 'order_status', new.organization_id, new.id, new.status::text)
  on conflict (recipient_id, side, kind, coalesce(rfq_id, listing_id, article_id, order_id, organization_id)) where read_at is null
  do update set outcome = excluded.outcome, created_at = excluded.created_at;
  return null;
end $$;
-- The buyer knows what they cancelled themselves.
create trigger notify_status after update of status on public.orders for each row
  when (new.status <> old.status and new.cancelled_by is distinct from 'buyer' and new.cancelled_by is distinct from 'replaced')
  execute function private.notify_order();

-- Access ----------------------------------------------------------------------------------

revoke all on function private.is_selling(), private.log_order(), private.free_stock(uuid, uuid), private.expire_orders(),
  private.lock_order(uuid), private.notify_order() from public, anon, authenticated;
revoke all on function public.tidy_orders(), public.listing_sales(uuid[]), public.start_order(uuid, jsonb),
  public.cancel_order(uuid), public.record_payment(text, text), public.admin_save_offer(uuid, jsonb, text),
  public.admin_set_order_status(uuid, public.order_status, text, text), public.admin_request_refund(uuid, text),
  public.admin_settle_order(uuid, text) from public, anon, authenticated;
grant execute on function public.listing_sales(uuid[]), public.record_payment(text, text) to anon, authenticated;
grant execute on function public.tidy_orders(), public.start_order(uuid, jsonb), public.cancel_order(uuid),
  public.admin_save_offer(uuid, jsonb, text), public.admin_set_order_status(uuid, public.order_status, text, text),
  public.admin_request_refund(uuid, text), public.admin_settle_order(uuid, text) to authenticated;
