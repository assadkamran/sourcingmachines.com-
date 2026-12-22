-- Company registration and member management by owners.
-- Additive: no table, column or row is removed.

create table public.organization_invitations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  email text not null check (email = lower(btrim(email)) and char_length(email) between 3 and 254),
  role public.member_role not null default 'member',
  invited_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  unique (organization_id, email)
);
create index organization_invitations_email_idx on public.organization_invitations (email);
create index organization_invitations_invited_by_idx on public.organization_invitations (invited_by);
alter table public.organization_invitations enable row level security;
grant select on public.organization_invitations to authenticated;
grant all on public.organization_invitations to service_role;
create policy "Owners read invitations" on public.organization_invitations for select to authenticated
  using (private.is_owner(organization_id) or (select private.is_admin()));
-- No insert, update or delete: the functions below are the only way in.

-- Helpers ------------------------------------------------------------------------

-- The caller's confirmed address, or null. Never trust an address from the client.
create function private.confirmed_email()
returns text language sql stable security definer set search_path = '' as $$
  select lower(u.email) from auth.users u
  where u.id = (select auth.uid()) and u.email_confirmed_at is not null;
$$;

create function private.require_supplier_candidate()
returns text language plpgsql stable security definer set search_path = '' as $$
declare
  address text := private.confirmed_email();
begin
  if address is null then
    raise exception 'Sign in with a confirmed email address first' using errcode = '42501';
  end if;
  if private.is_admin() then
    raise exception 'An administrator cannot join a supplier company' using errcode = '42501';
  end if;
  return address;
end $$;

-- Locks the company, so two owners cannot remove each other at the same moment.
create function private.begin_owner_action(org uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  current_status public.organization_status;
begin
  select o.status into current_status from public.organizations o where o.id = org for update;
  if not private.is_owner(org) then
    raise exception 'Only an owner of this company can do this' using errcode = '42501';
  end if;
  if current_status = 'suspended' then
    raise exception 'This company is suspended' using errcode = '42501';
  end if;
end $$;

-- Registration -------------------------------------------------------------------

-- The company starts as pending. Only an administrator can approve it.
create function public.register_company(name text, summary text, city text, province text)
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
    or exists (select 1 from public.organizations o where o.slug = new_slug) loop
    new_slug := base || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6);
  end loop;

  insert into public.organizations (slug, name, summary, city, province, country_code, status)
  values (new_slug, btrim(register_company.name), coalesce(btrim(register_company.summary), ''),
    nullif(btrim(register_company.city), ''), nullif(btrim(register_company.province), ''), 'CN', 'pending')
  returning id into new_id;
  insert into public.organization_members (organization_id, user_id, role) values (new_id, caller, 'owner');
  return new_id;
end $$;

-- Members ------------------------------------------------------------------------

create function public.invite_member(organization_id uuid, email text, member_role public.member_role)
returns void language plpgsql security definer set search_path = '' as $$
declare
  address text := lower(btrim(invite_member.email));
begin
  perform private.begin_owner_action(invite_member.organization_id);
  if exists (select 1 from public.organization_members m join auth.users u on u.id = m.user_id
    where m.organization_id = invite_member.organization_id and lower(u.email) = address) then
    raise exception 'This person already belongs to the company' using errcode = '23514';
  end if;
  if (select count(*) from public.organization_invitations i
    where i.organization_id = invite_member.organization_id and i.email <> address) >= 50 then
    raise exception 'Cancel an old invitation before adding another' using errcode = '23514';
  end if;
  insert into public.organization_invitations as i (organization_id, email, role, invited_by)
  values (invite_member.organization_id, address, invite_member.member_role, (select auth.uid()))
  on conflict on constraint organization_invitations_organization_id_email_key do update
    set role = excluded.role, invited_by = excluded.invited_by, created_at = now(),
        expires_at = excluded.expires_at;
end $$;

create function public.cancel_invitation(invitation_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  org uuid;
begin
  select i.organization_id into org from public.organization_invitations i
  where i.id = cancel_invitation.invitation_id;
  perform private.begin_owner_action(org);
  delete from public.organization_invitations i where i.id = cancel_invitation.invitation_id;
end $$;

-- Invitations for the caller. Someone else's address never shows up here.
create function public.my_invitations()
returns table (id uuid, company_name text, member_role public.member_role, expires_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select i.id, o.name, i.role, i.expires_at
  from public.organization_invitations i join public.organizations o on o.id = i.organization_id
  where i.email = private.confirmed_email() and i.expires_at > now() and o.status <> 'suspended'
  order by i.created_at;
$$;

create function public.answer_invitation(invitation_id uuid, accept boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  address text := private.confirmed_email();
  org uuid;
  invitation public.organization_invitations;
begin
  select i.organization_id into org from public.organization_invitations i
  where i.id = answer_invitation.invitation_id;
  -- Same lock order as the owner's actions: company first, then the invitation.
  perform 1 from public.organizations o where o.id = org and o.status <> 'suspended' for update;
  if found then
    delete from public.organization_invitations i
    where i.id = answer_invitation.invitation_id and i.email = address and i.expires_at > now()
    returning * into invitation;
  end if;
  if invitation.id is null then
    raise exception 'This invitation is no longer open' using errcode = 'P0002';
  end if;
  if not coalesce(answer_invitation.accept, false) then return; end if;

  perform private.require_supplier_candidate();
  insert into public.organization_members (organization_id, user_id, role)
  values (org, (select auth.uid()), invitation.role)
  on conflict do nothing;
  if found then
    perform private.log_event('organization', org, 'member_joined',
      jsonb_build_object('user_id', (select auth.uid()), 'role', invitation.role, 'invited_by', invitation.invited_by));
  end if;
end $$;

-- Changes a role, or removes the person when member_role is null. Owners manage
-- everyone; anyone may leave.
create function public.change_member(organization_id uuid, user_id uuid, member_role public.member_role)
returns void language plpgsql security definer set search_path = '' as $$
declare
  previous public.member_role;
  is_leaving boolean := change_member.member_role is null and change_member.user_id = (select auth.uid());
begin
  if is_leaving then
    perform 1 from public.organizations o where o.id = change_member.organization_id for update;
  else
    perform private.begin_owner_action(change_member.organization_id);
  end if;
  select m.role into previous from public.organization_members m
  where m.organization_id = change_member.organization_id and m.user_id = change_member.user_id;
  if previous is null then raise exception 'Member not found' using errcode = 'P0002'; end if;
  if previous = change_member.member_role then
    raise exception 'This person already has that role' using errcode = '23514';
  end if;
  if previous = 'owner' and not exists (select 1 from public.organization_members m
    where m.organization_id = change_member.organization_id and m.role = 'owner'
      and m.user_id <> change_member.user_id) then
    raise exception 'Make someone else an owner first' using errcode = '23514';
  end if;

  if change_member.member_role is null then
    delete from public.organization_members m
    where m.organization_id = change_member.organization_id and m.user_id = change_member.user_id;
  else
    update public.organization_members m set role = change_member.member_role
    where m.organization_id = change_member.organization_id and m.user_id = change_member.user_id;
  end if;
  perform private.log_event('organization', change_member.organization_id,
    case when is_leaving then 'member_left' when change_member.member_role is null then 'member_removed'
      else 'member_role_changed' end,
    jsonb_build_object('user_id', change_member.user_id, 'previous_role', previous, 'role', change_member.member_role));
end $$;

-- Names for every member; email addresses for owners only.
create function public.company_people(organization_id uuid)
returns table (user_id uuid, full_name text, email text, member_role public.member_role, joined_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_member(company_people.organization_id) then
    raise exception 'You do not belong to this company' using errcode = '42501';
  end if;
  return query
    select m.user_id, p.full_name,
      case when private.is_owner(company_people.organization_id) then u.email::text end, m.role, m.created_at
    from public.organization_members m
    join public.profiles p on p.id = m.user_id join auth.users u on u.id = m.user_id
    where m.organization_id = company_people.organization_id
    order by m.created_at;
end $$;

revoke all on function
  public.register_company(text, text, text, text), public.invite_member(uuid, text, public.member_role),
  public.cancel_invitation(uuid), public.my_invitations(), public.answer_invitation(uuid, boolean),
  public.change_member(uuid, uuid, public.member_role), public.company_people(uuid)
from public, anon;
grant execute on function
  public.register_company(text, text, text, text), public.invite_member(uuid, text, public.member_role),
  public.cancel_invitation(uuid), public.my_invitations(), public.answer_invitation(uuid, boolean),
  public.change_member(uuid, uuid, public.member_role), public.company_people(uuid)
to authenticated;
revoke all on function private.confirmed_email(), private.require_supplier_candidate(), private.begin_owner_action(uuid)
from public, anon, authenticated;
