-- Notifications inside the site. A row says what happened and points to the record. It
-- never holds message text, prices or reasons: the page reads titles with the person's own
-- rights, so a record they may no longer see shows no details.
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  -- Which side of the site it is for. One person can be on both.
  side public.rfq_party not null,
  kind text not null check (kind in ('followed_listing', 'rfq_received', 'rfq_message', 'rfq_quote',
    'rfq_status', 'listing_decision', 'company_decision', 'company_items')),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  listing_id uuid references public.listings (id) on delete cascade,
  rfq_id uuid references public.rfqs (id) on delete cascade,
  -- The new status, for decisions and status changes.
  outcome text check (char_length(outcome) <= 40),
  created_at timestamptz not null default clock_timestamp(),
  read_at timestamptz,
  check (case
    when kind in ('followed_listing', 'listing_decision') then listing_id is not null and rfq_id is null
    when kind like 'rfq\_%' then rfq_id is not null and listing_id is null
    else listing_id is null and rfq_id is null end),
  check (outcome is not null or kind not in ('rfq_status', 'listing_decision', 'company_decision'))
);
create index notifications_recipient_idx on public.notifications (recipient_id, created_at desc);
create index notifications_organization_idx on public.notifications (organization_id);
create index notifications_listing_idx on public.notifications (listing_id);
create index notifications_rfq_idx on public.notifications (rfq_id);
-- Several events before the person looks become one, with the latest state and time.
create unique index notifications_unread_idx on public.notifications
  (recipient_id, side, kind, coalesce(rfq_id, listing_id, organization_id)) where read_at is null;
-- A follower hears about a product once, also after it was read or published again.
create unique index notifications_followed_once_idx on public.notifications (recipient_id, listing_id)
  where kind = 'followed_listing';

alter table public.notifications enable row level security;
revoke all on public.notifications from anon, authenticated;
grant all on public.notifications to service_role;
grant select on public.notifications to authenticated;
create policy "People read their own notifications" on public.notifications for select to authenticated
  using (recipient_id = (select auth.uid()));

create function private.notify(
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
  on conflict (recipient_id, side, kind, coalesce(rfq_id, listing_id, organization_id)) where read_at is null
  do update set outcome = excluded.outcome, created_at = excluded.created_at;
end $$;

-- Everyone in a company, or only its owners where only they can act.
create function private.notify_company(
  kind text, organization uuid, listing uuid default null, rfq uuid default null,
  outcome text default null, owners_only boolean default false
) returns void language sql security definer set search_path = '' as $$
  select private.notify(m.user_id, 'supplier', notify_company.kind, notify_company.organization,
    notify_company.listing, notify_company.rfq, notify_company.outcome)
  from public.organization_members m
  where m.organization_id = notify_company.organization
    and (not notify_company.owners_only or m.role = 'owner')
  order by m.user_id;
$$;

-- Events -----------------------------------------------------------------------------------

create function private.notify_followers()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- Colleagues who followed the company before they joined it do not need this.
  insert into public.notifications (recipient_id, side, kind, organization_id, listing_id)
  select f.user_id, 'buyer', 'followed_listing', new.organization_id, new.id
  from public.supplier_follows f
  where f.organization_id = new.organization_id
    and not exists (select 1 from public.organization_members m
      where m.organization_id = f.organization_id and m.user_id = f.user_id)
  order by f.user_id
  on conflict do nothing;
  return null;
end $$;
-- Only the first publication: the date stays when a listing is taken down and comes back.
create trigger notify_followers after update of status on public.listings for each row
  when (new.status = 'approved' and old.published_at is null and new.published_at is not null)
  execute function private.notify_followers();

create function private.notify_decision()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.listing_id is not null then
    perform private.notify_company('listing_decision', new.organization_id, listing => new.listing_id,
      outcome => new.decision);
  else
    perform private.notify_company('company_decision', new.organization_id, outcome => new.decision,
      owners_only => true);
  end if;
  return null;
end $$;
create trigger notify_in_app after insert on public.moderation_decisions
  for each row execute function private.notify_decision();

create function private.notify_company_items()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.notify_company('company_items', new.organization_id, owners_only => true);
  return null;
end $$;
create trigger notify_in_app after update of review_status on public.organization_files for each row
  when (new.review_status <> 'pending' and new.reviewed_at is distinct from old.reviewed_at)
  execute function private.notify_company_items();
create trigger notify_in_app after update of review_status on public.organization_links for each row
  when (new.review_status <> 'pending' and new.reviewed_at is distinct from old.reviewed_at)
  execute function private.notify_company_items();

create function private.notify_rfq()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform private.notify_company('rfq_received', new.organization_id, rfq => new.id);
    return null;
  end if;
  perform private.notify_company('rfq_status', new.organization_id, rfq => new.id, outcome => new.status::text);
  -- The buyer knows about their own changes. An administrator's change is news.
  if (select auth.uid()) is distinct from new.buyer_id then
    perform private.notify(new.buyer_id, 'buyer', 'rfq_status', new.organization_id, rfq => new.id,
      outcome => new.status::text);
  end if;
  return null;
end $$;
create trigger notify_received after insert on public.rfqs
  for each row execute function private.notify_rfq();
-- A first answer also sets "replied". The message itself is the news then.
create trigger notify_status after update of status on public.rfqs for each row
  when (new.status is distinct from old.status and new.status <> 'replied')
  execute function private.notify_rfq();

create function private.notify_rfq_message()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  target public.rfqs;
begin
  select * into target from public.rfqs r where r.id = new.rfq_id;
  if new.sender_party = 'supplier' then
    perform private.notify(target.buyer_id, 'buyer',
      case new.kind when 'quote' then 'rfq_quote' else 'rfq_message' end, target.organization_id, rfq => target.id);
  else
    perform private.notify_company('rfq_message', target.organization_id, rfq => target.id);
  end if;
  return null;
end $$;
create trigger notify_in_app after insert on public.rfq_messages
  for each row execute function private.notify_rfq_message();

-- Someone who leaves a company takes nothing about it along.
create function private.forget_company_notifications()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.notifications n
  where n.recipient_id = old.user_id and n.organization_id = old.organization_id and n.side = 'supplier';
  return null;
end $$;
create trigger forget_notifications after delete on public.organization_members
  for each row execute function private.forget_company_notifications();

-- Reading ----------------------------------------------------------------------------------

-- Marks the caller's own notifications as read: all of them, or those about one record on
-- one side. The side matters for a person who buys here and sells there.
create function public.mark_notifications_read(record_id uuid default null, record_side public.rfq_party default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  changed integer;
begin
  if (select auth.uid()) is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  update public.notifications n set read_at = clock_timestamp()
  where n.recipient_id = (select auth.uid()) and n.read_at is null
    and (record_id is null or coalesce(n.rfq_id, n.listing_id, n.organization_id) = record_id)
    and (record_side is null or n.side = record_side);
  get diagnostics changed = row_count;
  return changed;
end $$;

revoke all on function private.notify(uuid, public.rfq_party, text, uuid, uuid, uuid, text),
  private.notify_company(text, uuid, uuid, uuid, text, boolean), private.notify_followers(),
  private.notify_decision(), private.notify_company_items(), private.notify_rfq(),
  private.notify_rfq_message(), private.forget_company_notifications() from public, anon, authenticated;
revoke all on function public.mark_notifications_read(uuid, public.rfq_party) from public, anon, authenticated;
grant execute on function public.mark_notifications_read(uuid, public.rfq_party) to authenticated;
