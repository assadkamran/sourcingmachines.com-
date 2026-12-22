-- Quality and security hardening. Additive: no table, row or rule is removed.

-- Administrators need a second step ----------------------------------------------

-- Is this account an administrator at all, whatever its sign-in strength?
create function private.is_admin_account()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.admins where user_id = (select auth.uid()));
$$;

-- Every admin policy and function already asks is_admin(). It now also needs a
-- session that was confirmed with an authenticator code, so a stolen password alone
-- gives no admin access, not even through the API.
create or replace function private.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_admin_account() and coalesce((select auth.jwt()) ->> 'aal' = 'aal2', false);
$$;

-- For the app: 'none', 'code_needed' or 'full'. It only answers for the caller.
create function public.admin_access()
returns text language sql stable security definer set search_path = '' as $$
  select case when private.is_admin() then 'full'
    when private.is_admin_account() then 'code_needed' else 'none' end;
$$;
revoke all on function private.is_admin_account(), public.admin_access() from public, anon;
grant execute on function public.admin_access() to authenticated;

-- An administrator cannot join a company, with or without the code.
create or replace function private.require_supplier_candidate()
returns text language plpgsql stable security definer set search_path = '' as $$
declare
  address text := private.confirmed_email();
begin
  if address is null then
    raise exception 'Sign in with a confirmed email address first' using errcode = '42501';
  end if;
  if private.is_admin_account() then
    raise exception 'An administrator cannot join a supplier company' using errcode = '42501';
  end if;
  return address;
end $$;

-- The audit log cannot be rewritten ------------------------------------------------

-- API roles never had these rights. This also stops our own functions and slips in
-- the SQL editor. Only someone who switches the trigger off on purpose gets past it.
create function private.refuse_audit_change()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'The audit log cannot be changed' using errcode = '42501';
end $$;
create trigger append_only before update or delete on public.admin_audit_events
  for each row execute function private.refuse_audit_change();
create trigger append_only_truncate before truncate on public.admin_audit_events
  for each statement execute function private.refuse_audit_change();

-- A buyer has a name and a country ---------------------------------------------------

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
  -- Locked, so the name cannot be cleared while the request is being sent.
  perform 1 from public.profiles p
  where p.id = new.buyer_id and btrim(p.full_name) <> '' and p.country_code is not null for share;
  if not found then
    raise exception 'Add your name and country to your profile first' using errcode = '23514';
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

create function private.guard_profile_update()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (coalesce(btrim(new.full_name), '') = '' or new.country_code is null)
    and exists (select 1 from public.rfqs r where r.buyer_id = new.id) then
    raise exception 'Keep your name and country: suppliers you asked for a quote need them' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger guard_update before update of full_name, country_code on public.profiles
  for each row execute function private.guard_profile_update();

-- Listing flood limit ------------------------------------------------------------------

create function private.limit_new_listings()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or private.is_admin() then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended('listing' || new.organization_id, 0));
  if (select count(*) from public.listings l
    where l.organization_id = new.organization_id and l.created_at > now() - interval '1 day') >= 50 then
    raise exception 'A company can add 50 listings a day. Try again tomorrow' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger limit_new before insert on public.listings
  for each row execute function private.limit_new_listings();

-- Email notifications --------------------------------------------------------------------

-- A queue only: the database sends nothing. A separate program reads it. It holds
-- account ids, not addresses or message text, and the API cannot reach it.
create table private.email_outbox (
  id bigint generated always as identity primary key,
  recipient_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('listing_decision', 'rfq_quote', 'rfq_message')),
  entity_id uuid not null,
  decision text,
  queued_at timestamptz not null default clock_timestamp(),
  sent_at timestamptz,
  attempts integer not null default 0,
  last_error text
);
alter table private.email_outbox enable row level security;
revoke all on private.email_outbox from public, anon, authenticated;
-- Several events before the next delivery become one email with the latest state.
create unique index email_outbox_waiting_idx on private.email_outbox (recipient_id, kind, entity_id)
  where sent_at is null;
create index email_outbox_sent_idx on private.email_outbox (sent_at);

create function private.queue_email(recipient uuid, kind text, entity uuid, decision text default null)
returns void language sql security definer set search_path = '' as $$
  insert into private.email_outbox (recipient_id, kind, entity_id, decision)
  values (recipient, kind, entity, decision)
  on conflict (recipient_id, kind, entity_id) where sent_at is null
  do update set decision = excluded.decision, queued_at = clock_timestamp(), attempts = 0, last_error = null;
$$;
revoke all on function private.queue_email(uuid, text, uuid, text) from public, anon, authenticated;

create function private.notify_listing_decision()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.queue_email(m.user_id, 'listing_decision', new.listing_id, new.decision)
  from public.organization_members m where m.organization_id = new.organization_id;
  return null;
end $$;
create trigger notify after insert on public.moderation_decisions
  for each row when (new.listing_id is not null) execute function private.notify_listing_decision();

create function private.notify_supplier_reply()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.queue_email(r.buyer_id, case new.kind when 'quote' then 'rfq_quote' else 'rfq_message' end, r.id)
  from public.rfqs r where r.id = new.rfq_id;
  return null;
end $$;
create trigger notify after insert on public.rfq_messages
  for each row when (new.sender_party = 'supplier') execute function private.notify_supplier_reply();
