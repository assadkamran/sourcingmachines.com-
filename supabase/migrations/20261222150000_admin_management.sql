-- Admin management: create and edit any listing or company, manage members,
-- change status and ownership with a recorded reason, and store listing images.
-- Additive: no table, column or row is removed.

-- Audit log ----------------------------------------------------------------------

alter table public.admin_audit_events
  add column action text not null default 'status_changed',
  add column reason text check (char_length(reason) <= 2000),
  add column actor_is_admin boolean not null default false,
  add column details jsonb not null default '{}',
  alter column new_status drop not null;
create index admin_audit_events_created_idx on public.admin_audit_events (created_at desc);

-- The log is append-only, for the server key too.
revoke update, delete, truncate on public.admin_audit_events from service_role;

alter table public.moderation_decisions
  drop constraint moderation_decisions_decision_check,
  add constraint moderation_decisions_decision_check
    check (decision in ('approved', 'rejected', 'suspended', 'unpublished', 'archived', 'restored'));

-- Who created or last edited a listing. This is separate from the supplier that
-- owns it, and kept out of public.listings because visitors can read that table.
create table public.listing_authorship (
  listing_id uuid primary key references public.listings (id) on delete cascade,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);
create index listing_authorship_created_by_idx on public.listing_authorship (created_by);
create index listing_authorship_updated_by_idx on public.listing_authorship (updated_by);
alter table public.listing_authorship enable row level security;
grant select on public.listing_authorship to authenticated;
grant all on public.listing_authorship to service_role;
create policy "Admins read listing authorship" on public.listing_authorship for select to authenticated
  using ((select private.is_admin()));

create function private.record_listing_author()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := (select auth.uid());
begin
  if actor is null then return null; end if;
  insert into public.listing_authorship (listing_id, created_by, updated_by)
  values (new.id, case when tg_op = 'INSERT' then actor end, actor)
  on conflict (listing_id) do update set updated_by = excluded.updated_by, updated_at = now();
  return null;
end $$;
create trigger record_author after insert or update on public.listings
  for each row execute function private.record_listing_author();

-- Helpers ------------------------------------------------------------------------

-- Admin powers never apply to a company the admin belongs to, so nobody can
-- approve their own company or listings.
create function private.can_administer(org uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_admin() and not private.is_member(org);
$$;
grant execute on function private.can_administer(uuid) to anon, authenticated, service_role;

-- Lets the app ask "is this session an admin?". It only ever answers for the caller.
create function public.current_user_is_admin()
returns boolean language sql stable set search_path = '' as $$ select private.is_admin(); $$;
revoke all on function public.current_user_is_admin() from public, anon;
grant execute on function public.current_user_is_admin() to authenticated;

-- Checks the caller, then hands the action and reason to the audit triggers.
create function private.begin_admin_action(org uuid, action text, reason text)
returns void language plpgsql set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'Administrators only' using errcode = '42501';
  end if;
  if org is not null and private.is_member(org) then
    raise exception 'You belong to this company, so another administrator must do this' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(reason, ''))) not between 1 and 2000 then
    raise exception 'Give a reason of up to 2,000 characters' using errcode = '23514';
  end if;
  perform set_config('app.admin_action', action, true);
  perform set_config('app.admin_reason', btrim(reason), true);
end $$;

create function private.end_admin_action()
returns void language plpgsql set search_path = '' as $$
begin
  perform set_config('app.admin_action', '', true);
  perform set_config('app.admin_reason', '', true);
end $$;

create function private.log_event(
  entity_type text, entity_id uuid, action text, details jsonb,
  old_status text default null, new_status text default null
) returns void language sql security definer set search_path = '' as $$
  insert into public.admin_audit_events
    (actor_id, actor_is_admin, entity_type, entity_id, action, details, old_status, new_status, reason)
  values (
    (select auth.uid()), private.is_admin(), entity_type, entity_id,
    coalesce(nullif(current_setting('app.admin_action', true), ''), action), details, old_status, new_status,
    nullif(current_setting('app.admin_reason', true), '')
  );
$$;

-- Replaces the body used by the existing log_status triggers.
create or replace function private.log_status_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  changed jsonb;
begin
  if tg_op = 'INSERT' then
    perform private.log_event(tg_argv[0], new.id, 'created', '{}', null, new.status::text);
    return null;
  end if;
  if new.status <> old.status then
    perform private.log_event(tg_argv[0], new.id, 'status_changed', '{}', old.status::text, new.status::text);
  end if;
  if tg_argv[0] = 'listing' and to_jsonb(new) -> 'organization_id' <> to_jsonb(old) -> 'organization_id' then
    perform private.log_event('listing', new.id, 'ownership_changed',
      jsonb_build_object('from', to_jsonb(old) -> 'organization_id', 'to', to_jsonb(new) -> 'organization_id'));
  elsif private.is_admin() then
    select jsonb_agg(n.key order by n.key) into changed
    from jsonb_each(to_jsonb(new)) n
    where n.key not in ('status', 'updated_at', 'published_at', 'search_vector')
      and n.value is distinct from to_jsonb(old) -> n.key;
    if changed is not null then
      perform private.log_event(tg_argv[0], new.id, 'edited', jsonb_build_object('fields', changed));
    end if;
  end if;
  return null;
end $$;

create function private.log_category_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.log_event('category', new.id,
    case when tg_op = 'INSERT' then 'created'
      when new.is_active and not old.is_active then 'activated'
      when old.is_active and not new.is_active then 'deactivated'
      else 'edited' end,
    jsonb_build_object('name', new.name));
  return null;
end $$;
create trigger log_change after insert or update on public.categories
  for each row execute function private.log_category_change();

create function private.log_image_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  image public.listing_images := case when tg_op = 'DELETE' then old else new end;
begin
  if private.is_admin() then
    perform private.log_event('listing', image.listing_id,
      case tg_op when 'INSERT' then 'image_added' when 'DELETE' then 'image_removed' else 'image_edited' end,
      jsonb_build_object('path', image.path));
  end if;
  return null;
end $$;
create trigger log_change after insert or update or delete on public.listing_images
  for each row execute function private.log_image_change();

create function private.log_admin_grant()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.log_event('admin', case when tg_op = 'DELETE' then old.user_id else new.user_id end,
    case tg_op when 'INSERT' then 'admin_granted' else 'admin_revoked' end, '{}');
  return null;
end $$;
create trigger log_change after insert or delete on private.admins
  for each row execute function private.log_admin_grant();

-- Guards: an admin may edit content directly. Status still needs a function below,
-- because that is where the reason is required.
create or replace function private.guard_organization_update()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user not in ('anon', 'authenticated') then return new; end if;
  if private.can_administer(old.id) then
    if new.status <> old.status then
      raise exception 'Change the status with a reason' using errcode = '42501';
    end if;
    return new;
  end if;
  if old.status = 'suspended' then
    raise exception 'A suspended company cannot be edited' using errcode = '42501';
  end if;
  if new.status <> old.status and not (old.status = 'rejected' and new.status = 'pending') then
    raise exception 'Only an administrator can change this status' using errcode = '42501';
  end if;
  if old.status = 'approved' and new.name <> old.name then
    raise exception 'An approved company name cannot be changed' using errcode = '42501';
  end if;
  return new;
end $$;

create or replace function private.guard_listing_update()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user not in ('anon', 'authenticated') then return new; end if;
  if private.can_administer(old.organization_id) then
    if new.status <> old.status then
      raise exception 'Change the status with a reason' using errcode = '42501';
    end if;
    return new;
  end if;
  if new.status <> old.status and (old.status, new.status) not in (
    ('draft', 'submitted'), ('draft', 'archived'),
    ('submitted', 'draft'),
    ('rejected', 'draft'), ('rejected', 'submitted'), ('rejected', 'archived'),
    ('approved', 'draft'), ('approved', 'archived'),
    ('archived', 'draft')
  ) then
    raise exception 'A supplier cannot change a listing from % to %', old.status, new.status
      using errcode = '42501';
  end if;
  if old.status not in ('draft', 'rejected')
    and (to_jsonb(new) - array['status', 'updated_at', 'search_vector'])
      <> (to_jsonb(old) - array['status', 'updated_at', 'search_vector']) then
    raise exception 'Move the listing back to draft before editing it' using errcode = '42501';
  end if;
  return new;
end $$;

-- Admin access through row level security -------------------------------------------

grant insert (slug, name, summary, city, province, country_code) on public.organizations to authenticated;
create policy "Admins add companies" on public.organizations for insert to authenticated
  with check ((select private.is_admin()));
create policy "Admins update companies" on public.organizations for update to authenticated
  using (private.can_administer(id)) with check (private.can_administer(id));

create policy "Admins add listings for a supplier" on public.listings for insert to authenticated
  with check (private.can_administer(organization_id));
create policy "Admins update listings" on public.listings for update to authenticated
  using (private.can_administer(organization_id)) with check (private.can_administer(organization_id));

create policy "Admins add images" on public.listing_images for insert to authenticated
  with check (exists (select 1 from public.listings l where l.id = listing_id
    and private.can_administer(l.organization_id) and starts_with(path, l.organization_id::text || '/')));
create policy "Admins update images" on public.listing_images for update to authenticated
  using (exists (select 1 from public.listings l where l.id = listing_id and private.can_administer(l.organization_id)));
create policy "Admins remove images" on public.listing_images for delete to authenticated
  using (exists (select 1 from public.listings l where l.id = listing_id and private.can_administer(l.organization_id)));

-- Admin actions that need a reason ----------------------------------------------------

create function public.admin_set_listing_status(listing_id uuid, action text, reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  target record;
  next_status public.listing_status;
begin
  select l.status, l.organization_id, o.status as organization_status into target
  from public.listings l join public.organizations o on o.id = l.organization_id
  where l.id = admin_set_listing_status.listing_id for update of l;
  perform private.begin_admin_action(target.organization_id, action, reason);
  if target.status is null then raise exception 'Listing not found' using errcode = 'P0002'; end if;

  next_status := case
    when action = 'publish' and target.status in ('draft', 'submitted', 'rejected') then 'approved'
    when action = 'reject' and target.status = 'submitted' then 'rejected'
    when action = 'unpublish' and target.status = 'approved' then 'draft'
    when action = 'suspend' and target.status = 'approved' then 'suspended'
    when action = 'reactivate' and target.status = 'suspended' then 'approved'
    when action = 'archive' and target.status in ('draft', 'submitted', 'rejected', 'approved') then 'archived'
    when action = 'restore' and target.status = 'archived' then 'draft'
  end;
  if next_status is null then
    raise exception 'This action is not possible while the listing is %', target.status using errcode = '23514';
  end if;
  if next_status = 'approved' and target.organization_status <> 'approved' then
    raise exception 'Approve the supplier company before publishing its listings' using errcode = '23514';
  end if;

  insert into public.moderation_decisions (organization_id, listing_id, decision, reason)
  values (target.organization_id, admin_set_listing_status.listing_id,
    case action when 'unpublish' then 'unpublished' when 'restore' then 'restored' else next_status::text end,
    btrim(admin_set_listing_status.reason));
  update public.listings l
  set status = next_status,
      published_at = case when next_status = 'approved' then coalesce(l.published_at, now()) else l.published_at end
  where l.id = admin_set_listing_status.listing_id;
  perform private.end_admin_action();
end $$;

create function public.admin_set_listing_owner(listing_id uuid, organization_id uuid, reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  current_owner uuid;
begin
  select l.organization_id into current_owner from public.listings l
  where l.id = admin_set_listing_owner.listing_id for update;
  perform private.begin_admin_action(current_owner, 'ownership_changed', reason);
  if current_owner is null then raise exception 'Listing not found' using errcode = 'P0002'; end if;
  if not exists (select 1 from public.organizations o where o.id = admin_set_listing_owner.organization_id) then
    raise exception 'Company not found' using errcode = 'P0002';
  end if;
  if private.is_member(admin_set_listing_owner.organization_id) then
    raise exception 'You belong to this company, so another administrator must do this' using errcode = '42501';
  end if;
  if current_owner = admin_set_listing_owner.organization_id then
    raise exception 'This supplier already owns the listing' using errcode = '23514';
  end if;
  update public.listings l set organization_id = admin_set_listing_owner.organization_id
  where l.id = admin_set_listing_owner.listing_id;
  perform private.end_admin_action();
end $$;

create function public.admin_set_organization_status(organization_id uuid, action text, reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  current_status public.organization_status;
  next_status public.organization_status;
begin
  perform private.begin_admin_action(admin_set_organization_status.organization_id, action, reason);
  select o.status into current_status from public.organizations o
  where o.id = admin_set_organization_status.organization_id for update;
  if not found then raise exception 'Company not found' using errcode = 'P0002'; end if;
  next_status := case
    when action = 'approve' and current_status in ('pending', 'rejected') then 'approved'
    when action = 'reject' and current_status = 'pending' then 'rejected'
    when action = 'suspend' and current_status = 'approved' then 'suspended'
    when action = 'reactivate' and current_status = 'suspended' then 'approved'
  end;
  if next_status is null then
    raise exception 'This action is not possible while the company is %', current_status using errcode = '23514';
  end if;
  insert into public.moderation_decisions (organization_id, decision, reason)
  values (admin_set_organization_status.organization_id, next_status::text, btrim(admin_set_organization_status.reason));
  update public.organizations o set status = next_status
  where o.id = admin_set_organization_status.organization_id;
  perform private.end_admin_action();
end $$;

create function public.admin_set_rfq_status(rfq_id uuid, status public.rfq_status, reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  target public.rfqs;
begin
  select * into target from public.rfqs r where r.id = admin_set_rfq_status.rfq_id for update;
  perform private.begin_admin_action(target.organization_id, 'status_changed', reason);
  if target.id is null then raise exception 'Quote request not found' using errcode = 'P0002'; end if;
  if target.buyer_id = (select auth.uid()) then
    raise exception 'This is your own quote request, so another administrator must do this' using errcode = '42501';
  end if;
  if target.status = admin_set_rfq_status.status then
    raise exception 'The quote request already has this status' using errcode = '23514';
  end if;
  update public.rfqs r set status = admin_set_rfq_status.status where r.id = admin_set_rfq_status.rfq_id;
  perform private.end_admin_action();
end $$;

-- Adds someone who already has an account, or changes their role.
create function public.admin_set_member(
  organization_id uuid, email text, member_role public.member_role, reason text
) returns void language plpgsql security definer set search_path = '' as $$
declare
  target_user uuid;
  previous public.member_role;
begin
  perform private.begin_admin_action(admin_set_member.organization_id, 'member_added', reason);
  perform 1 from public.organizations o where o.id = admin_set_member.organization_id for update;
  if not found then raise exception 'Company not found' using errcode = 'P0002'; end if;
  select u.id into target_user from auth.users u where lower(u.email) = lower(btrim(admin_set_member.email));
  if target_user is null then
    raise exception 'No account uses this email address' using errcode = 'P0002';
  end if;
  if exists (select 1 from private.admins a where a.user_id = target_user) then
    raise exception 'An administrator cannot join a supplier company' using errcode = '23514';
  end if;
  select m.role into previous from public.organization_members m
  where m.organization_id = admin_set_member.organization_id and m.user_id = target_user;
  if previous = admin_set_member.member_role then
    raise exception 'This person already has that role' using errcode = '23514';
  end if;
  if previous = 'owner' and not exists (select 1 from public.organization_members m
    where m.organization_id = admin_set_member.organization_id and m.role = 'owner' and m.user_id <> target_user) then
    raise exception 'Make someone else an owner first' using errcode = '23514';
  end if;
  insert into public.organization_members as m (organization_id, user_id, role)
  values (admin_set_member.organization_id, target_user, admin_set_member.member_role)
  on conflict on constraint organization_members_pkey do update set role = excluded.role;
  if previous is not null then perform set_config('app.admin_action', 'member_role_changed', true); end if;
  perform private.log_event('organization', admin_set_member.organization_id, 'member_added',
    jsonb_build_object('user_id', target_user, 'role', admin_set_member.member_role, 'previous_role', previous));
  perform private.end_admin_action();
end $$;

create function public.admin_remove_member(organization_id uuid, user_id uuid, reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  previous public.member_role;
begin
  perform private.begin_admin_action(admin_remove_member.organization_id, 'member_removed', reason);
  perform 1 from public.organizations o where o.id = admin_remove_member.organization_id for update;
  select m.role into previous from public.organization_members m
  where m.organization_id = admin_remove_member.organization_id and m.user_id = admin_remove_member.user_id;
  if previous is null then raise exception 'Member not found' using errcode = 'P0002'; end if;
  if previous = 'owner'
    and exists (select 1 from public.organization_members m
      where m.organization_id = admin_remove_member.organization_id and m.user_id <> admin_remove_member.user_id)
    and not exists (select 1 from public.organization_members m
      where m.organization_id = admin_remove_member.organization_id and m.role = 'owner'
        and m.user_id <> admin_remove_member.user_id) then
    raise exception 'Make someone else an owner first' using errcode = '23514';
  end if;
  delete from public.organization_members m
  where m.organization_id = admin_remove_member.organization_id and m.user_id = admin_remove_member.user_id;
  perform private.log_event('organization', admin_remove_member.organization_id, 'member_removed',
    jsonb_build_object('user_id', admin_remove_member.user_id, 'previous_role', previous));
  perform private.end_admin_action();
end $$;

-- Emails live in auth.users, which the API does not expose.
create function public.admin_user_emails(user_ids uuid[])
returns table (user_id uuid, email text) language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'Administrators only' using errcode = '42501';
  end if;
  return query select u.id, u.email::text from auth.users u where u.id = any (admin_user_emails.user_ids);
end $$;

-- The two earlier review functions now follow the same rules, so there is no way
-- around the required reason.
create or replace function public.review_organization(
  organization_id uuid, decision public.organization_status, reason text default null
) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.admin_set_organization_status(review_organization.organization_id,
    case decision when 'approved' then 'approve' when 'rejected' then 'reject' when 'suspended' then 'suspend' end, reason);
end $$;
create or replace function public.review_listing(
  listing_id uuid, decision public.listing_status, reason text default null
) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.admin_set_listing_status(review_listing.listing_id,
    case decision when 'approved' then 'publish' when 'rejected' then 'reject' when 'suspended' then 'suspend' end, reason);
end $$;

revoke all on function
  public.admin_set_listing_status(uuid, text, text), public.admin_set_listing_owner(uuid, uuid, text),
  public.admin_set_organization_status(uuid, text, text), public.admin_set_rfq_status(uuid, public.rfq_status, text),
  public.admin_set_member(uuid, text, public.member_role, text), public.admin_remove_member(uuid, uuid, text),
  public.admin_user_emails(uuid[])
from public, anon;
grant execute on function
  public.admin_set_listing_status(uuid, text, text), public.admin_set_listing_owner(uuid, uuid, text),
  public.admin_set_organization_status(uuid, text, text), public.admin_set_rfq_status(uuid, public.rfq_status, text),
  public.admin_set_member(uuid, text, public.member_role, text), public.admin_remove_member(uuid, uuid, text),
  public.admin_user_emails(uuid[])
to authenticated;

-- Listing images --------------------------------------------------------------------

-- Private bucket: a draft's pictures must not be readable by address. Files are
-- readable exactly when their listing_images row is. Supplier uploads are Phase 4.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('listing-images', 'listing-images', false, 5242880, array['image/jpeg', 'image/png', 'image/webp']);

create policy "Read files of visible listing images" on storage.objects for select to anon, authenticated
  using (bucket_id = 'listing-images'
    and exists (select 1 from public.listing_images i where i.path = objects.name));
create policy "Admins read listing image files" on storage.objects for select to authenticated
  using (bucket_id = 'listing-images' and (select private.is_admin()));
create policy "Admins upload listing image files" on storage.objects for insert to authenticated
  with check (bucket_id = 'listing-images' and (select private.is_admin()));
create policy "Admins remove listing image files" on storage.objects for delete to authenticated
  using (bucket_id = 'listing-images' and (select private.is_admin()));
