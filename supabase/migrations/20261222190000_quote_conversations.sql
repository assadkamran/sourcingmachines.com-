-- Quote requests end to end: who wrote last, names without email addresses, a
-- status history for both sides, and limits against floods. Additive.

-- Set by triggers only: neither column is granted for writing.
alter table public.rfqs
  add column last_message_at timestamptz not null default now(),
  add column last_message_by public.rfq_party not null default 'buyer';

-- Same rules as before, plus a daily limit per person.
create or replace function private.prepare_rfq()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  target record;
begin
  select l.organization_id, l.title into target
  from public.listings l join public.organizations o on o.id = l.organization_id
  where l.id = new.listing_id and l.status = 'approved' and o.status = 'approved';
  if not found then
    raise exception 'This listing is not open for quote requests' using errcode = '42501';
  end if;
  new.buyer_id := coalesce((select auth.uid()), new.buyer_id);
  if exists (select 1 from public.organization_members m
    where m.organization_id = target.organization_id and m.user_id = new.buyer_id) then
    raise exception 'You cannot request a quote from your own company' using errcode = '42501';
  end if;
  if (select auth.uid()) is not null then
    perform pg_advisory_xact_lock(hashtextextended('rfq' || new.buyer_id, 0));
    if (select count(*) from public.rfqs r
      where r.buyer_id = new.buyer_id and r.created_at > now() - interval '1 day') >= 20 then
      raise exception 'You can send 20 quote requests a day. Try again tomorrow' using errcode = '23514';
    end if;
  end if;
  new.organization_id := target.organization_id;
  new.listing_title := target.title;
  return new;
end $$;

-- Same rules as before, plus an hourly limit and the latest-reply columns.
create or replace function private.prepare_rfq_message()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  request public.rfqs;
begin
  select * into request from public.rfqs where id = new.rfq_id for update;
  -- The buyer stays the buyer, even after joining the supplier's company.
  if request.buyer_id = (select auth.uid()) then
    new.sender_party := 'buyer';
  elsif private.is_active_supplier(request.organization_id) then
    new.sender_party := 'supplier';
  else
    raise exception 'You cannot reply to this quote request' using errcode = '42501';
  end if;
  if request.status in ('closed', 'cancelled') then
    raise exception 'This quote request is finished' using errcode = '42501';
  end if;
  if new.kind = 'quote' and new.valid_until < current_date then
    raise exception 'The quote validity date is in the past' using errcode = '23514';
  end if;
  new.sender_id := (select auth.uid());
  if (select count(*) from public.rfq_messages m
    where m.sender_id = new.sender_id and m.created_at > now() - interval '1 hour') >= 60 then
    raise exception 'You have sent many messages in the last hour. Try again later' using errcode = '23514';
  end if;
  update public.rfqs set
    status = case when new.sender_party = 'supplier' and request.status = 'open' then 'replied' else status end,
    last_message_at = now(), last_message_by = new.sender_party
  where id = request.id;
  return new;
end $$;

-- Who is on each side. A buyer's email address is never returned, and only people
-- who can read the request get anything.
create function public.rfq_parties(rfq_ids uuid[])
returns table (rfq_id uuid, supplier_name text, buyer_name text, buyer_company text, buyer_country text)
language sql stable security definer set search_path = '' as $$
  select r.id, o.name, p.full_name, p.company_name, p.country_code
  from public.rfqs r
  join public.organizations o on o.id = r.organization_id
  join public.profiles p on p.id = r.buyer_id
  where r.id = any (rfq_ids)
    and (r.buyer_id = (select auth.uid()) or private.is_active_supplier(r.organization_id) or private.is_admin());
$$;

-- Status changes, saying which side made them but not who, and never an admin's
-- reason: that stays in the audit log.
create function public.rfq_status_history(rfq_id uuid)
returns table (id bigint, new_status text, changed_by text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select e.id, e.new_status,
    case when e.actor_is_admin then 'administrator' when e.actor_id = r.buyer_id then 'buyer' else 'supplier' end,
    e.created_at
  from public.rfqs r
  join public.admin_audit_events e on e.entity_type = 'rfq' and e.entity_id = r.id and e.old_status is not null
  where r.id = rfq_status_history.rfq_id and e.new_status is not null
    and (r.buyer_id = (select auth.uid()) or private.is_active_supplier(r.organization_id) or private.is_admin())
  order by e.id;
$$;
revoke all on function public.rfq_parties(uuid[]), public.rfq_status_history(uuid) from public, anon;
grant execute on function public.rfq_parties(uuid[]), public.rfq_status_history(uuid) to authenticated;
