-- Phase 9: supplier applications. Private business details, uploads and links with their
-- own review, and drafts that are submitted, withdrawn or sent back. Additions only: no
-- table, column or row is removed.

-- Settings ---------------------------------------------------------------------------------

create table public.supplier_settings (
  id boolean primary key default true check (id),
  license_required boolean not null default false,
  updated_at timestamptz not null default now()
);
insert into public.supplier_settings default values;
alter table public.supplier_settings enable row level security;
grant select on public.supplier_settings to authenticated;
grant all on public.supplier_settings to service_role;
create policy "Signed-in people read the settings" on public.supplier_settings for select to authenticated
  using (true);

-- Private details --------------------------------------------------------------------------

-- Apart from organizations, which visitors can read. Everything may be empty in a draft.
create table public.organization_details (
  organization_id uuid primary key references public.organizations (id) on delete cascade,
  contact_name text check (char_length(contact_name) between 1 and 120),
  contact_role text check (char_length(contact_role) between 1 and 120),
  contact_phone text check (contact_phone ~ '^\+?[0-9 ()./-]{6,30}$'
    and char_length(regexp_replace(contact_phone, '[^0-9]', '', 'g')) >= 6),
  registration_number text check (registration_number ~ '^[A-Za-z0-9][A-Za-z0-9 ./-]{2,59}$'),
  -- The same number written with other spaces or dashes is the same number.
  registration_key text generated always as
    (upper(regexp_replace(registration_number, '[^A-Za-z0-9]', '', 'g'))) stored
    check (char_length(registration_key) >= 3),
  business_address text check (char_length(business_address) between 1 and 500),
  -- Always an address its owner confirmed, copied from the account by the functions below.
  company_email text check (char_length(company_email) between 3 and 254),
  company_email_verified_at timestamptz,
  show_email boolean not null default false,
  show_phone boolean not null default false,
  -- The rule on the day the application was started.
  license_required boolean not null default false,
  submitted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index organization_details_registration_idx on public.organization_details (registration_key);
create trigger set_updated_at before update on public.organization_details
  for each row execute function private.set_updated_at();
alter table public.organization_details enable row level security;
grant select on public.organization_details to authenticated;
grant all on public.organization_details to service_role;
create policy "Owners and admins read private details" on public.organization_details for select to authenticated
  using (private.is_owner(organization_id) or (select private.is_admin()));
-- No insert, update or delete: the functions below are the only way in.

-- Uploads and links ------------------------------------------------------------------------

create table public.organization_files (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  kind text not null check (kind in ('photo', 'license', 'certificate', 'award', 'document')),
  path text not null unique,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  wants_public boolean not null default false,
  review_status text not null default 'pending' check (review_status in ('pending', 'approved', 'rejected')),
  review_note text check (char_length(review_note) <= 2000),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint organization_files_own_folder
    check (path ~ ('^' || organization_id || '/[0-9a-f-]{36}\.(webp|pdf)$')),
  constraint organization_files_photo_is_image check (kind <> 'photo' or path like '%.webp'),
  constraint organization_files_private_kinds check (kind not in ('license', 'document') or not wants_public)
);
create index organization_files_organization_idx on public.organization_files (organization_id, kind, created_at);
create index organization_files_waiting_idx on public.organization_files (created_at)
  where wants_public and review_status = 'pending';

create table public.organization_links (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  platform text not null check (platform in
    ('website', 'linkedin', 'facebook', 'instagram', 'youtube', 'x', 'tiktok', 'other')),
  url text not null check (url ~ '^https://[a-z0-9.-]+\.[a-z0-9-]{2,}(/[^\s<>"]*)?$' and char_length(url) <= 300),
  wants_public boolean not null default false,
  review_status text not null default 'pending' check (review_status in ('pending', 'approved', 'rejected')),
  review_note text check (char_length(review_note) <= 2000),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (organization_id, url)
);
create index organization_links_waiting_idx on public.organization_links (created_at)
  where wants_public and review_status = 'pending';

-- An owner works on the company except while an admin reviews it or after suspension.
create function private.can_edit_company(org uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_owner(org) and exists (select 1 from public.organizations o
    where o.id = org and o.status in ('draft', 'changes_requested', 'rejected', 'approved'));
$$;
revoke all on function private.can_edit_company(uuid) from public;
grant execute on function private.can_edit_company(uuid) to authenticated;

-- One trigger for both tables. It takes the lock an admin decision takes, so nothing can
-- slip in between the check and the decision, and it moves the company's updated_at.
create function private.guard_company_item()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  org uuid := case when tg_op = 'DELETE' then old.organization_id else new.organization_id end;
  most int;
  present int;
begin
  perform 1 from public.organizations o where o.id = org for update;
  -- The company itself is being removed.
  if not found then return case when tg_op = 'DELETE' then old else new end; end if;
  if (select auth.uid()) is not null and not private.can_edit_company(org)
    and not private.can_administer(org) then
    raise exception 'This company cannot be changed now' using errcode = '42501';
  end if;
  if tg_op = 'INSERT' then
    new.review_status := 'pending';
    new.review_note := null;
    new.reviewed_at := null;
    if tg_table_name = 'organization_files' then
      most := case to_jsonb(new) ->> 'kind' when 'license' then 5 else 12 end;
      select count(*) into present from public.organization_files f
      where f.organization_id = org and f.kind = to_jsonb(new) ->> 'kind';
    else
      most := 8;
      select count(*) into present from public.organization_links l where l.organization_id = org;
    end if;
    if present >= most then
      raise exception 'You can add up to % of these', most using errcode = '23514';
    end if;
  elsif tg_op = 'UPDATE' and new.wants_public <> old.wants_public then
    -- Asking again always means a new review.
    new.review_status := 'pending';
    new.review_note := null;
    new.reviewed_at := null;
  end if;
  update public.organizations o set updated_at = now() where o.id = org;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger guard_change before insert or update or delete on public.organization_files
  for each row execute function private.guard_company_item();
create trigger guard_change before insert or update or delete on public.organization_links
  for each row execute function private.guard_company_item();

alter table public.organization_files enable row level security;
alter table public.organization_links enable row level security;
grant all on public.organization_files, public.organization_links to service_role;
-- Visitors get only the columns a public page needs. The site reads public pages as a
-- visitor, so signed-in people do not need the public rows, which also hold the note.
grant select (id, organization_id, kind, path, title, created_at) on public.organization_files to anon;
grant select (id, organization_id, platform, url, created_at) on public.organization_links to anon;
grant select, delete on public.organization_files, public.organization_links to authenticated;
-- Nothing else can be changed: a different file, title or address is a new item.
grant insert (organization_id, kind, path, title, wants_public), update (wants_public)
  on public.organization_files to authenticated;
grant insert (organization_id, platform, url, wants_public), update (wants_public)
  on public.organization_links to authenticated;

create policy "Visitors read approved public files" on public.organization_files for select to anon
  using (wants_public and review_status = 'approved' and kind in ('photo', 'certificate', 'award')
    and exists (select 1 from public.organizations o where o.id = organization_id and o.status = 'approved'));
create policy "Visitors read approved public links" on public.organization_links for select to anon
  using (wants_public and review_status = 'approved'
    and exists (select 1 from public.organizations o where o.id = organization_id and o.status = 'approved'));
create policy "Owners and admins read files" on public.organization_files for select to authenticated
  using (private.is_owner(organization_id) or (select private.is_admin()));
create policy "Owners and admins read links" on public.organization_links for select to authenticated
  using (private.is_owner(organization_id) or (select private.is_admin()));
create policy "Owners add files" on public.organization_files for insert to authenticated
  with check (private.can_edit_company(organization_id));
create policy "Owners add links" on public.organization_links for insert to authenticated
  with check (private.can_edit_company(organization_id));
create policy "Owners choose what files are public" on public.organization_files for update to authenticated
  using (private.can_edit_company(organization_id)) with check (private.can_edit_company(organization_id));
create policy "Owners choose what links are public" on public.organization_links for update to authenticated
  using (private.can_edit_company(organization_id)) with check (private.can_edit_company(organization_id));
create policy "Owners remove files" on public.organization_files for delete to authenticated
  using (private.can_edit_company(organization_id));
create policy "Owners remove links" on public.organization_links for delete to authenticated
  using (private.can_edit_company(organization_id));

-- Stored files -----------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('supplier-files', 'supplier-files', false, 10485760, array['image/webp', 'application/pdf']);

create function private.can_read_supplier_file(object_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_admin() or exists (select 1 from public.organizations o
    where o.id::text = split_part(object_name, '/', 1) and private.is_owner(o.id));
$$;
-- A name that is on record can never be written again. Otherwise an approved picture could
-- be removed and another one put in its place.
create function private.can_change_supplier_file(object_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select object_name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(webp|pdf)$'
    and exists (select 1 from public.organizations o
      where o.id::text = split_part(object_name, '/', 1) and private.can_edit_company(o.id))
    and not exists (select 1 from public.organization_files f where f.path = object_name);
$$;
create function private.can_upload_supplier_file(object_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.can_change_supplier_file(object_name)
    -- All kinds together, plus a few uploads that were never attached.
    and (select count(*) from storage.objects o where o.bucket_id = 'supplier-files'
      and split_part(o.name, '/', 1) = split_part(object_name, '/', 1)) < 60;
$$;
revoke all on function private.can_read_supplier_file(text), private.can_change_supplier_file(text),
  private.can_upload_supplier_file(text) from public;
grant execute on function private.can_read_supplier_file(text), private.can_change_supplier_file(text),
  private.can_upload_supplier_file(text) to authenticated;

create policy "Visitors read approved supplier files" on storage.objects for select to anon
  using (bucket_id = 'supplier-files'
    and exists (select 1 from public.organization_files f where f.path = objects.name));
create policy "Owners and admins read supplier files" on storage.objects for select to authenticated
  using (bucket_id = 'supplier-files' and private.can_read_supplier_file(name));
create policy "Owners upload supplier files" on storage.objects for insert to authenticated
  with check (bucket_id = 'supplier-files' and private.can_upload_supplier_file(name));
create policy "Owners remove supplier files" on storage.objects for delete to authenticated
  using (bucket_id = 'supplier-files' and private.can_change_supplier_file(name));

-- The application --------------------------------------------------------------------------

-- What a submission still needs, in words for the form.
create function private.application_gaps(org uuid)
returns text[] language sql stable security definer set search_path = '' as $$
  select array_remove(array[
    case when d.contact_name is null then 'Contact person''s full name' end,
    case when d.registration_number is null then 'Company registration number' end,
    case when d.contact_phone is null then 'Contact phone number' end,
    case when d.license_required and not exists (select 1 from public.organization_files f
      where f.organization_id = o.id and f.kind = 'license') then 'Business license' end
  ], null)
  from public.organizations o left join public.organization_details d on d.organization_id = o.id
  where o.id = org;
$$;

create function public.company_gaps(organization_id uuid)
returns text[] language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_owner(company_gaps.organization_id) and not private.is_admin() then
    raise exception 'Only an owner of this company can do this' using errcode = '42501';
  end if;
  return private.application_gaps(company_gaps.organization_id);
end $$;

-- An approved or suspended company holds its number. Two open applications may share one:
-- blocking the second would let anyone keep the real company out. The admin sees both.
create function private.require_free_registration(org uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  country text;
  key text;
begin
  select o.country_code, d.registration_key into country, key
  from public.organizations o join public.organization_details d on d.organization_id = o.id
  where o.id = org;
  if key is null then return; end if;
  perform pg_advisory_xact_lock(hashtextextended('registration' || country || key, 0));
  if exists (select 1 from public.organization_details d join public.organizations o on o.id = d.organization_id
    where d.registration_key = key and o.country_code = country and o.id <> org
      and o.status in ('approved', 'suspended')) then
    raise exception 'A company with this registration number is already on SourcingMachines' using errcode = '23514';
  end if;
end $$;

-- Starts a draft when organization_id is null, otherwise saves the company. Works for a
-- company an admin made and somebody claimed, too.
create function public.save_company(organization_id uuid, input jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := (select auth.uid());
  address text := private.require_supplier_candidate();
  org public.organizations;
  before public.organization_details;
  value text;
  field text;
  given jsonb := '{}';
  base text;
  new_slug text;
begin
  -- Trimmed, and empty becomes null.
  foreach field in array array['name', 'summary', 'city', 'province', 'country_code', 'contact_name',
    'contact_role', 'contact_phone', 'registration_number', 'business_address'] loop
    value := nullif(btrim(save_company.input ->> field), '');
    given := given || jsonb_build_object(field, value);
  end loop;
  if given ->> 'name' is null then raise exception 'Enter the company name' using errcode = '23514'; end if;
  if given ->> 'country_code' is null then raise exception 'Choose the country' using errcode = '23514'; end if;

  if save_company.organization_id is null then
    -- One at a time per person, so a double click cannot start two.
    perform pg_advisory_xact_lock(hashtextextended(caller::text, 0));
    if exists (select 1 from public.organization_members m join public.organizations o on o.id = m.organization_id
      where m.user_id = caller and m.role = 'owner'
        and o.status in ('draft', 'pending', 'changes_requested', 'rejected')) then
      raise exception 'You already have a company that is not approved yet' using errcode = '23514';
    end if;
    base := btrim(left(regexp_replace(lower(given ->> 'name'), '[^a-z0-9]+', '-', 'g'), 60), '-');
    -- A name in Chinese characters leaves nothing to build an address from.
    if base = '' then base := 'supplier'; end if;
    new_slug := base;
    while base = 'supplier' and new_slug = base
      or exists (select 1 from public.organizations o where o.slug = new_slug)
      or exists (select 1 from private.slug_history h where h.entity_type = 'organization' and h.slug = new_slug) loop
      new_slug := base || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6);
    end loop;
    insert into public.organizations (slug, name, country_code, status)
    values (new_slug, given ->> 'name', given ->> 'country_code', 'draft') returning * into org;
    insert into public.organization_members (organization_id, user_id, role) values (org.id, caller, 'owner');
  else
    select * into org from public.organizations o where o.id = save_company.organization_id for update;
    if not private.is_owner(save_company.organization_id) then
      raise exception 'Only an owner of this company can do this' using errcode = '42501';
    end if;
    if org.status = 'pending' then
      raise exception 'This application is being reviewed. Withdraw it to change something' using errcode = '42501';
    end if;
    if org.status = 'suspended' then
      raise exception 'This company is suspended' using errcode = '42501';
    end if;
  end if;

  insert into public.organization_details as d (organization_id, company_email, company_email_verified_at, license_required)
  select org.id, address, u.email_confirmed_at, s.license_required and org.status <> 'approved'
  from auth.users u, public.supplier_settings s where u.id = caller
  on conflict on constraint organization_details_pkey do nothing;
  select * into before from public.organization_details d where d.organization_id = org.id;

  -- What the approval was about stays as it was.
  if org.status = 'approved' and (given ->> 'name' <> org.name or given ->> 'country_code' <> org.country_code
    or (before.registration_number is not null
      and given ->> 'registration_number' is distinct from before.registration_number)) then
    raise exception 'The name, country and registration number of an approved company cannot be changed'
      using errcode = '42501';
  end if;

  update public.organizations o set
    name = given ->> 'name', summary = coalesce(given ->> 'summary', ''), city = given ->> 'city',
    province = given ->> 'province', country_code = given ->> 'country_code', updated_at = now()
  where o.id = org.id;
  update public.organization_details d set
    contact_name = given ->> 'contact_name', contact_role = given ->> 'contact_role',
    contact_phone = given ->> 'contact_phone', registration_number = given ->> 'registration_number',
    business_address = given ->> 'business_address',
    show_email = coalesce((save_company.input ->> 'show_email')::boolean, false),
    show_phone = coalesce((save_company.input ->> 'show_phone')::boolean, false)
  where d.organization_id = org.id;
  if org.status = 'approved' then perform private.require_free_registration(org.id); end if;
  return org.id;
end $$;

create function public.submit_company(organization_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  address text := private.require_supplier_candidate();
  current_status public.organization_status;
  gaps text[];
begin
  perform private.begin_owner_action(submit_company.organization_id);
  select o.status into current_status from public.organizations o where o.id = submit_company.organization_id;
  if current_status not in ('draft', 'changes_requested', 'rejected') then
    raise exception 'This company is not waiting to be submitted' using errcode = '23514';
  end if;
  gaps := private.application_gaps(submit_company.organization_id);
  if cardinality(gaps) > 0 then
    raise exception 'Still needed: %', array_to_string(gaps, ', ') using errcode = '23514';
  end if;
  perform private.require_free_registration(submit_company.organization_id);
  update public.organization_details d set submitted_at = now(), company_email = address,
    company_email_verified_at = u.email_confirmed_at
  from auth.users u where d.organization_id = submit_company.organization_id and u.id = (select auth.uid());
  update public.organizations o set status = 'pending' where o.id = submit_company.organization_id;
end $$;

create function public.withdraw_company(organization_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.begin_owner_action(withdraw_company.organization_id);
  update public.organizations o set status = 'draft'
  where o.id = withdraw_company.organization_id and o.status = 'pending';
  if not found then
    raise exception 'This company is not being reviewed' using errcode = '23514';
  end if;
end $$;

-- The earlier registration sent a company to review without these details. It stays for
-- older records of the code but nobody can call it.
revoke all on function public.register_company(text, text, text, text) from public, anon, authenticated;

-- Direct changes by an owner: never the status, and nothing during a review.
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
  if new.status <> old.status then
    raise exception 'This status cannot be changed directly' using errcode = '42501';
  end if;
  if old.status = 'pending' then
    raise exception 'This application is being reviewed. Withdraw it to change something' using errcode = '42501';
  end if;
  if old.status = 'approved' and new.name <> old.name then
    raise exception 'An approved company name cannot be changed' using errcode = '42501';
  end if;
  return new;
end $$;

-- Review -----------------------------------------------------------------------------------

alter table public.moderation_decisions
  drop constraint moderation_decisions_decision_check,
  add constraint moderation_decisions_decision_check check (decision in
    ('approved', 'rejected', 'suspended', 'unpublished', 'archived', 'restored', 'changes_requested'));

create or replace function public.admin_set_organization_status(organization_id uuid, action text, reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  current_status public.organization_status;
  next_status public.organization_status;
  gaps text[];
begin
  perform private.begin_admin_action(admin_set_organization_status.organization_id, action, reason);
  select o.status into current_status from public.organizations o
  where o.id = admin_set_organization_status.organization_id for update;
  if not found then raise exception 'Company not found' using errcode = 'P0002'; end if;
  next_status := case
    when action = 'approve' and current_status in ('pending', 'rejected') then 'approved'
    when action = 'request_changes' and current_status = 'pending' then 'changes_requested'
    when action = 'reject' and current_status in ('pending', 'changes_requested') then 'rejected'
    when action = 'suspend' and current_status = 'approved' then 'suspended'
    when action = 'reactivate' and current_status = 'suspended' then 'approved'
  end;
  if next_status is null then
    raise exception 'This action is not possible while the company is %', replace(current_status::text, '_', ' ')
      using errcode = '23514';
  end if;
  if action = 'approve' then
    -- A company an admin made has no application, so there is nothing to complete.
    if exists (select 1 from public.organization_details d
      where d.organization_id = admin_set_organization_status.organization_id and d.submitted_at is not null) then
      gaps := private.application_gaps(admin_set_organization_status.organization_id);
      if cardinality(gaps) > 0 then
        raise exception 'The application still needs: %', array_to_string(gaps, ', ') using errcode = '23514';
      end if;
    end if;
    perform private.require_free_registration(admin_set_organization_status.organization_id);
  end if;
  insert into public.moderation_decisions (organization_id, decision, reason)
  values (admin_set_organization_status.organization_id, next_status::text, btrim(admin_set_organization_status.reason));
  update public.organizations o set status = next_status
  where o.id = admin_set_organization_status.organization_id;
  perform private.end_admin_action();
end $$;

-- seen_at is the company's updated_at on the page the admin was looking at.
create function public.admin_review_company(organization_id uuid, action text, reason text, seen_at timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare
  changed_at timestamptz;
begin
  if not private.is_admin() then
    raise exception 'Administrators only' using errcode = '42501';
  end if;
  select o.updated_at into changed_at from public.organizations o
  where o.id = admin_review_company.organization_id for update;
  if found and changed_at is distinct from admin_review_company.seen_at then
    raise exception 'This company changed after you opened it. Reload the page and check it again' using errcode = '23514';
  end if;
  perform public.admin_set_organization_status(admin_review_company.organization_id,
    admin_review_company.action, admin_review_company.reason);
end $$;

-- Decides whether one file or link may be shown. A refusal needs a reason; it is shown to
-- the supplier.
create function public.admin_review_item(item_type text, item_id uuid, approve boolean, reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  org uuid;
  label text;
  wanted boolean;
  note text := nullif(btrim(coalesce(admin_review_item.reason, '')), '');
  outcome text := case when admin_review_item.approve then 'approved' else 'rejected' end;
begin
  if admin_review_item.item_type = 'file' then
    select f.organization_id into org from public.organization_files f where f.id = admin_review_item.item_id;
  elsif admin_review_item.item_type = 'link' then
    select l.organization_id into org from public.organization_links l where l.id = admin_review_item.item_id;
  end if;
  perform private.begin_admin_action(org, 'public_item_' || outcome,
    case when admin_review_item.approve then coalesce(note, 'Approved for public display') else note end);
  if org is null then raise exception 'Item not found' using errcode = 'P0002'; end if;
  perform 1 from public.organizations o where o.id = org for update;
  if admin_review_item.item_type = 'file' then
    update public.organization_files f set review_status = outcome, reviewed_at = now(), review_note = note
    where f.id = admin_review_item.item_id and f.wants_public returning f.kind || ': ' || f.title into label;
  else
    update public.organization_links l set review_status = outcome, reviewed_at = now(), review_note = note
    where l.id = admin_review_item.item_id and l.wants_public returning l.url into label;
  end if;
  if label is null then
    raise exception 'The supplier does not ask to show this any more' using errcode = '23514';
  end if;
  perform private.log_event('organization', org, 'public_item_' || outcome, jsonb_build_object('item', label));
  perform private.end_admin_action();
end $$;

create function public.admin_require_license(required boolean, reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  action text := case when admin_require_license.required then 'license_required' else 'license_optional' end;
begin
  perform private.begin_admin_action(null, action, reason);
  update public.supplier_settings s set license_required = admin_require_license.required, updated_at = now()
  where s.license_required is distinct from admin_require_license.required and admin_require_license.required is not null;
  if not found then raise exception 'This is already the setting' using errcode = '23514'; end if;
  perform private.log_event('setting', '00000000-0000-0000-0000-000000000001', action, '{}');
  perform private.end_admin_action();
end $$;

-- Contact details, only where the company switched them on.
create function public.company_contact(organization_id uuid)
returns table (email text, phone text) language sql stable security definer set search_path = '' as $$
  select case when d.show_email then d.company_email end, case when d.show_phone then d.contact_phone end
  from public.organization_details d join public.organizations o on o.id = d.organization_id
  where o.id = company_contact.organization_id and o.status = 'approved' and (d.show_email or d.show_phone);
$$;

-- Access -----------------------------------------------------------------------------------

revoke all on function private.guard_company_item(), private.application_gaps(uuid),
  private.require_free_registration(uuid) from public, anon, authenticated;
revoke all on function public.company_gaps(uuid), public.save_company(uuid, jsonb), public.submit_company(uuid),
  public.withdraw_company(uuid), public.admin_review_company(uuid, text, text, timestamptz),
  public.admin_review_item(text, uuid, boolean, text), public.admin_require_license(boolean, text),
  public.company_contact(uuid) from public, anon, authenticated;
grant execute on function public.company_gaps(uuid), public.save_company(uuid, jsonb), public.submit_company(uuid),
  public.withdraw_company(uuid), public.admin_review_company(uuid, text, text, timestamptz),
  public.admin_review_item(text, uuid, boolean, text), public.admin_require_license(boolean, text)
  to authenticated;
grant execute on function public.company_contact(uuid) to anon, authenticated;
