-- Phase 8: the date a company was approved, claim links for companies an admin made,
-- and old web addresses that lead to the new one. Additions only.

-- Approval date ----------------------------------------------------------------------------

-- Public, unlike who approved it: that stays in the audit log.
alter table public.organizations add column approved_at timestamptz;

-- Companies approved earlier get the recorded date. Where none is recorded, and for the
-- fictional demo companies, it stays empty.
alter table public.organizations disable trigger user;
update public.organizations o set approved_at = e.first_approval
from (
  select entity_id, min(created_at) as first_approval from public.admin_audit_events
  where entity_type = 'organization' and new_status = 'approved' group by entity_id
) e
where e.entity_id = o.id and not o.is_demo;
alter table public.organizations enable trigger user;

-- The first approval counts. Suspending, reactivating or claiming does not change it.
create function private.set_approved_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old.approved_at is not null then
    new.approved_at := old.approved_at;
  elsif new.status = 'approved' and not new.is_demo
    and (tg_op = 'INSERT' or old.status <> 'approved') then
    new.approved_at := coalesce(new.approved_at, now());
  end if;
  return new;
end $$;
create trigger set_approved_at before insert or update on public.organizations
  for each row execute function private.set_approved_at();

-- As before, but the date set by an approval is not a separate edit.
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
    where n.key not in ('status', 'updated_at', 'published_at', 'approved_at', 'search_vector')
      and n.value is distinct from to_jsonb(old) -> n.key;
    if changed is not null then
      perform private.log_event(tg_argv[0], new.id, 'edited', jsonb_build_object('fields', changed));
    end if;
  end if;
  return null;
end $$;

-- Claim links ------------------------------------------------------------------------------

-- One open link per company. Only a hash of the code is kept, out of reach of the API.
-- A new link replaces the old one.
create table private.company_claims (
  organization_id uuid primary key references public.organizations (id) on delete cascade,
  email text not null check (email = lower(btrim(email)) and char_length(email) between 3 and 254),
  token_hash bytea not null unique,
  invited_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days'
);
alter table private.company_claims enable row level security;
revoke all on private.company_claims from public, anon, authenticated;
create index company_claims_invited_by_idx on private.company_claims (invited_by);

-- However a company gets an owner, an open link must not work after that.
create function private.close_claim()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from private.company_claims c where c.organization_id = new.organization_id;
  return null;
end $$;
create trigger close_claim after insert or update of role on public.organization_members
  for each row when (new.role = 'owner') execute function private.close_claim();

-- Returns the code once. The admin passes it on; nothing is emailed.
create function public.admin_invite_owner(organization_id uuid, email text, reason text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  org public.organizations;
  code text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  perform private.begin_admin_action(admin_invite_owner.organization_id, 'owner_invited', reason);
  select * into org from public.organizations o where o.id = admin_invite_owner.organization_id for update;
  if not found then raise exception 'Company not found' using errcode = 'P0002'; end if;
  if org.status = 'suspended' then
    raise exception 'This company is suspended' using errcode = '23514';
  end if;
  if exists (select 1 from public.organization_members m where m.organization_id = org.id and m.role = 'owner') then
    raise exception 'This company already has an owner' using errcode = '23514';
  end if;
  insert into private.company_claims as c (organization_id, email, token_hash, invited_by)
  values (org.id, lower(btrim(admin_invite_owner.email)),
    extensions.digest(code, 'sha256'), (select auth.uid()))
  on conflict on constraint company_claims_pkey do update
    set email = excluded.email, token_hash = excluded.token_hash, invited_by = excluded.invited_by,
        created_at = excluded.created_at, expires_at = excluded.expires_at;
  perform private.log_event('organization', org.id, 'owner_invited', '{}');
  perform private.end_admin_action();
  return code;
end $$;

create function public.admin_cancel_owner_invite(organization_id uuid, reason text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.begin_admin_action(admin_cancel_owner_invite.organization_id, 'owner_invite_cancelled', reason);
  perform 1 from public.organizations o where o.id = admin_cancel_owner_invite.organization_id for update;
  delete from private.company_claims c where c.organization_id = admin_cancel_owner_invite.organization_id;
  if not found then raise exception 'There is no open invitation' using errcode = 'P0002'; end if;
  perform private.log_event('organization', admin_cancel_owner_invite.organization_id, 'owner_invite_cancelled', '{}');
  perform private.end_admin_action();
end $$;

-- The open link of a company, for the admin page. Never the code or its hash.
create function public.admin_owner_invite(organization_id uuid)
returns table (email text, created_at timestamptz, expires_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'Administrators only' using errcode = '42501';
  end if;
  return query select c.email, c.created_at, c.expires_at from private.company_claims c
    where c.organization_id = admin_owner_invite.organization_id;
end $$;

-- Makes the signed-in person the owner of the company the admin prepared. The company
-- keeps its id, so its listings, requests and history stay where they are.
create function public.claim_company(code text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  address text := private.require_supplier_candidate();
  hash bytea := extensions.digest(coalesce(claim_company.code, ''), 'sha256');
  org uuid;
  inviter uuid;
begin
  select c.organization_id into org from private.company_claims c where c.token_hash = hash;
  -- Same lock order as the admin's actions: company first, then the invitation.
  perform 1 from public.organizations o where o.id = org and o.status <> 'suspended' for update;
  if found then
    delete from private.company_claims c
    where c.token_hash = hash and c.email = address and c.expires_at > now()
      and not exists (select 1 from public.organization_members m
        where m.organization_id = c.organization_id and m.role = 'owner')
    returning c.invited_by into inviter;
  end if;
  -- One answer for every case, so it does not show which part was wrong.
  if not found then
    raise exception 'This claim code does not work. It may be used, cancelled or expired, or meant for another email address'
      using errcode = 'P0002';
  end if;
  insert into public.organization_members as m (organization_id, user_id, role)
  values (org, (select auth.uid()), 'owner')
  on conflict on constraint organization_members_pkey do update set role = excluded.role;
  perform private.log_event('organization', org, 'company_claimed',
    jsonb_build_object('user_id', (select auth.uid()), 'role', 'owner', 'invited_by', inviter));
  return org;
end $$;

-- Old web addresses ------------------------------------------------------------------------

create table private.slug_history (
  entity_type text not null check (entity_type in ('listing', 'organization', 'category')),
  slug text not null,
  entity_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (entity_type, slug)
);
alter table private.slug_history enable row level security;
revoke all on private.slug_history from public, anon, authenticated;
create index slug_history_entity_idx on private.slug_history (entity_id);

create function private.keep_old_slug()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_when = 'BEFORE' then
    -- An old address keeps leading to its first owner. The code is the one for an
    -- address in use, so forms and automatic addresses choose another.
    if exists (select 1 from private.slug_history h
      where h.entity_type = tg_argv[0] and h.slug = new.slug and h.entity_id <> new.id) then
      raise exception 'This web address was used before' using errcode = '23505';
    end if;
    return new;
  end if;
  -- Back to an earlier address: it is current again.
  delete from private.slug_history h where h.entity_type = tg_argv[0] and h.slug = new.slug;
  -- An address nobody could have opened does not need to be kept.
  if tg_argv[0] = 'category' or to_jsonb(old) ->> 'status' = 'approved'
    or coalesce(to_jsonb(old) ->> 'published_at', to_jsonb(old) ->> 'approved_at') is not null then
    insert into private.slug_history (entity_type, slug, entity_id) values (tg_argv[0], old.slug, new.id);
  end if;
  return null;
end $$;

create trigger check_slug before insert or update of slug on public.listings
  for each row execute function private.keep_old_slug('listing');
create trigger check_slug before insert or update of slug on public.organizations
  for each row execute function private.keep_old_slug('organization');
create trigger check_slug before insert or update of slug on public.categories
  for each row execute function private.keep_old_slug('category');
create trigger keep_old_slug after update on public.listings
  for each row when (old.slug <> new.slug) execute function private.keep_old_slug('listing');
create trigger keep_old_slug after update on public.organizations
  for each row when (old.slug <> new.slug) execute function private.keep_old_slug('organization');
create trigger keep_old_slug after update on public.categories
  for each row when (old.slug <> new.slug) execute function private.keep_old_slug('category');

-- The present address behind an old one, only when that page is public.
create function public.current_slug(entity text, old_slug text)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce(l.slug, o.slug, c.slug)
  from private.slug_history h
  left join public.listings l on h.entity_type = 'listing' and l.id = h.entity_id and l.status = 'approved'
    and exists (select 1 from public.organizations s where s.id = l.organization_id and s.status = 'approved')
  left join public.organizations o on h.entity_type = 'organization' and o.id = h.entity_id and o.status = 'approved'
  left join public.categories c on h.entity_type = 'category' and c.id = h.entity_id and c.is_active
  where h.entity_type = current_slug.entity and h.slug = current_slug.old_slug;
$$;

-- As before, but an address another company used earlier counts as taken.
create or replace function public.register_company(name text, summary text, city text, province text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := (select auth.uid());
  base text;
  new_slug text;
  new_id uuid;
begin
  perform private.require_supplier_candidate();
  -- One at a time per person, so a double click cannot register twice.
  perform pg_advisory_xact_lock(hashtextextended(caller::text, 0));
  if exists (select 1 from public.organization_members m
    join public.organizations o on o.id = m.organization_id
    where m.user_id = caller and m.role = 'owner' and o.status in ('pending', 'rejected')) then
    raise exception 'You already have a company that is not approved yet' using errcode = '23514';
  end if;

  base := btrim(left(regexp_replace(lower(register_company.name), '[^a-z0-9]+', '-', 'g'), 60), '-');
  -- A name in Chinese characters leaves nothing to build an address from.
  if base = '' then base := 'supplier'; end if;
  new_slug := base;
  while base = 'supplier' and new_slug = base
    or exists (select 1 from public.organizations o where o.slug = new_slug)
    or exists (select 1 from private.slug_history h where h.entity_type = 'organization' and h.slug = new_slug) loop
    new_slug := base || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6);
  end loop;

  insert into public.organizations (slug, name, summary, city, province, country_code, status)
  values (new_slug, btrim(register_company.name), coalesce(btrim(register_company.summary), ''),
    nullif(btrim(register_company.city), ''), nullif(btrim(register_company.province), ''), 'CN', 'pending')
  returning id into new_id;
  insert into public.organization_members (organization_id, user_id, role) values (new_id, caller, 'owner');
  return new_id;
end $$;

-- Access -----------------------------------------------------------------------------------

revoke all on function private.set_approved_at(), private.close_claim(), private.keep_old_slug()
  from public, anon, authenticated;
revoke all on function public.admin_invite_owner(uuid, text, text), public.admin_cancel_owner_invite(uuid, text),
  public.admin_owner_invite(uuid), public.claim_company(text), public.current_slug(text, text)
  from public, anon, authenticated;
grant execute on function public.admin_invite_owner(uuid, text, text), public.admin_cancel_owner_invite(uuid, text),
  public.admin_owner_invite(uuid), public.claim_company(text) to authenticated;
grant execute on function public.current_slug(text, text) to anon, authenticated;
