-- Marketplace tables, constraints, indexes and integrity triggers.
-- Access rules are in the next migration.

-- Helpers and the admin list live here. The API does not expose this schema.
create schema private;

create type public.account_intent as enum ('buyer', 'supplier');
create type public.member_role as enum ('owner', 'member');
create type public.organization_status as enum ('pending', 'approved', 'rejected', 'suspended');
create type public.listing_status as enum ('draft', 'submitted', 'approved', 'rejected', 'suspended', 'archived');
create type public.listing_condition as enum ('new', 'used', 'refurbished');
create type public.price_visibility as enum ('quote_only', 'indicative');
create type public.rfq_status as enum ('open', 'replied', 'negotiating', 'closed', 'cancelled');
create type public.rfq_message_kind as enum ('message', 'quote');
create type public.rfq_party as enum ('buyer', 'supplier');

-- People ---------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  intent public.account_intent not null default 'buyer',
  full_name text check (char_length(full_name) between 1 and 120),
  company_name text check (char_length(company_name) between 1 and 160),
  country_code text check (country_code ~ '^[A-Z]{2}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Admins are added with SQL by the project owner, never through the API.
create table private.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- Suppliers ------------------------------------------------------------------

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  name text not null check (char_length(name) between 2 and 160),
  summary text not null default '' check (char_length(summary) <= 2000),
  city text check (char_length(city) between 1 and 80),
  province text check (char_length(province) between 1 and 80),
  country_code text not null default 'CN' check (country_code ~ '^[A-Z]{2}$'),
  status public.organization_status not null default 'pending',
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index organizations_status_idx on public.organizations (status);

create table public.organization_members (
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.member_role not null default 'member',
  created_at timestamptz not null default now(),
  primary key (organization_id, user_id)
);
create index organization_members_user_idx on public.organization_members (user_id);

-- Catalogue ------------------------------------------------------------------

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.categories (id) on delete restrict check (parent_id <> id),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  name text not null check (char_length(name) between 2 and 80),
  short_name text check (char_length(short_name) between 2 and 40),
  description text not null default '' check (char_length(description) <= 500),
  image_path text,
  image_alt text,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index categories_parent_idx on public.categories (parent_id, sort_order);

-- Specifications are an ordered list: [{"label": "...", "value": "..."}].
create function private.valid_specifications(specs jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(specs) <> 'array' then false else
    jsonb_array_length(specs) <= 40 and not exists (
      select 1 from jsonb_array_elements(specs) as item
      where jsonb_typeof(item) <> 'object'
        or jsonb_typeof(item -> 'label') is distinct from 'string'
        or jsonb_typeof(item -> 'value') is distinct from 'string'
        or char_length(item ->> 'label') not between 1 and 80
        or char_length(item ->> 'value') not between 1 and 200
    ) end;
$$;

create table public.listings (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  category_id uuid not null references public.categories (id) on delete restrict,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 120),
  title text not null check (char_length(title) between 3 and 160),
  condition public.listing_condition not null,
  description text not null check (char_length(description) between 1 and 4000),
  manufacturer text check (char_length(manufacturer) between 1 and 120),
  model text check (char_length(model) between 1 and 120),
  year smallint check (year between 1900 and 2100),
  city text check (char_length(city) between 1 and 80),
  province text check (char_length(province) between 1 and 80),
  country_code text not null check (country_code ~ '^[A-Z]{2}$'),
  origin text check (char_length(origin) between 1 and 120),
  price_visibility public.price_visibility not null default 'quote_only',
  currency text check (currency ~ '^[A-Z]{3}$'),
  indicative_price numeric(14, 2) check (indicative_price > 0),
  quantity integer check (quantity > 0),
  lead_time text check (char_length(lead_time) between 1 and 200),
  warranty text check (char_length(warranty) between 1 and 1000),
  video_url text check (video_url ~ '^https://[^\s]+$' and char_length(video_url) <= 500),
  specifications jsonb not null default '[]' check (private.valid_specifications(specifications)),
  search_terms text not null default '' check (char_length(search_terms) <= 500),
  status public.listing_status not null default 'draft',
  is_demo boolean not null default false,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  search_vector tsvector generated always as (
    to_tsvector('english',
      title || ' ' || coalesce(manufacturer, '') || ' ' || coalesce(model, '') || ' ' ||
      coalesce(city, '') || ' ' || coalesce(province, '') || ' ' || search_terms)
  ) stored,
  -- A quote-only listing cannot store a price, so the API cannot leak one.
  constraint listings_price_matches_visibility check (
    (price_visibility = 'indicative' and currency is not null and indicative_price is not null)
    or (price_visibility = 'quote_only' and currency is null and indicative_price is null)
  )
);
create index listings_organization_idx on public.listings (organization_id);
create index listings_category_idx on public.listings (category_id);
create index listings_status_published_idx on public.listings (status, published_at desc);
create index listings_search_idx on public.listings using gin (search_vector);

create table public.listing_images (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  path text not null unique check (char_length(path) <= 500),
  alt_text text not null check (char_length(alt_text) between 1 and 300),
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
comment on column public.listing_images.path is
  'Supabase Storage object path, starting with the organization id. Demo rows starting with /images/ are files in public/.';
create index listing_images_listing_idx on public.listing_images (listing_id, sort_order);

-- Review results shown to the supplier. The admin's identity is only in the audit log.
create table public.moderation_decisions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  listing_id uuid references public.listings (id) on delete cascade,
  decision text not null check (decision in ('approved', 'rejected', 'suspended')),
  reason text check (char_length(reason) between 1 and 2000),
  created_at timestamptz not null default now(),
  check (decision = 'approved' or reason is not null)
);
create index moderation_decisions_organization_idx on public.moderation_decisions (organization_id, created_at desc);
create index moderation_decisions_listing_idx on public.moderation_decisions (listing_id);

-- Quote requests -------------------------------------------------------------

create table public.rfqs (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique
    default 'RFQ-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  listing_id uuid not null references public.listings (id) on delete restrict,
  -- Set by a trigger from the listing, so a request always reaches its owner.
  organization_id uuid not null references public.organizations (id) on delete restrict,
  listing_title text not null,
  buyer_id uuid not null references public.profiles (id) on delete restrict,
  quantity integer not null check (quantity between 1 and 100000),
  destination_country text not null check (destination_country ~ '^[A-Z]{2}$'),
  target_timeline text not null check (char_length(target_timeline) between 1 and 200),
  message text not null check (char_length(message) between 1 and 4000),
  status public.rfq_status not null default 'open',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index rfqs_buyer_idx on public.rfqs (buyer_id, created_at desc);
create index rfqs_organization_idx on public.rfqs (organization_id, created_at desc);
create index rfqs_listing_idx on public.rfqs (listing_id);

create table public.rfq_messages (
  id uuid primary key default gen_random_uuid(),
  rfq_id uuid not null references public.rfqs (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete restrict,
  sender_party public.rfq_party not null,
  kind public.rfq_message_kind not null default 'message',
  body text not null check (char_length(body) between 1 and 4000),
  currency text check (currency ~ '^[A-Z]{3}$'),
  price numeric(14, 2) check (price > 0),
  valid_until date,
  lead_time text check (char_length(lead_time) between 1 and 200),
  created_at timestamptz not null default now(),
  constraint rfq_messages_quote_fields check (
    (kind = 'quote' and sender_party = 'supplier' and currency is not null
      and price is not null and valid_until is not null and lead_time is not null)
    or (kind = 'message' and currency is null and price is null
      and valid_until is null and lead_time is null)
  )
);
create index rfq_messages_rfq_idx on public.rfq_messages (rfq_id, created_at);
create index rfq_messages_sender_idx on public.rfq_messages (sender_id);

create table public.admin_audit_events (
  id bigint generated always as identity primary key,
  actor_id uuid, -- no foreign key: the record outlives the account
  entity_type text not null,
  entity_id uuid not null,
  old_status text,
  new_status text not null,
  created_at timestamptz not null default now()
);
create index admin_audit_events_entity_idx on public.admin_audit_events (entity_type, entity_id, created_at desc);

-- Role checks used by triggers and policies ------------------------------------

create function private.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.admins where user_id = (select auth.uid()));
$$;

create function private.is_member(org uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.organization_members
    where organization_id = org and user_id = (select auth.uid())
  );
$$;

create function private.is_owner(org uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.organization_members
    where organization_id = org and user_id = (select auth.uid()) and role = 'owner'
  );
$$;

-- Member of a company that is currently approved. Suspension removes access.
create function private.is_active_supplier(org uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.organization_members m
    join public.organizations o on o.id = m.organization_id
    where m.organization_id = org and m.user_id = (select auth.uid()) and o.status = 'approved'
  );
$$;

-- Integrity triggers -----------------------------------------------------------

create function private.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger set_updated_at before update on public.profiles for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.organizations for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.categories for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.listings for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.rfqs for each row execute function private.set_updated_at();

-- Every account gets a profile. Sign-up data is user input: only the two public
-- intents are accepted, and admin is not one of them.
create function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, intent) values (
    new.id,
    case when new.raw_user_meta_data ->> 'intent' = 'supplier'
      then 'supplier'::public.account_intent else 'buyer'::public.account_intent end
  );
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- The guards below limit API users only. Database functions owned by postgres
-- (such as the admin review functions) run as another role and pass through.
create function private.guard_organization_update()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user not in ('anon', 'authenticated') then return new; end if;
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
create trigger guard_update before update on public.organizations
  for each row execute function private.guard_organization_update();

create function private.guard_listing_update()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user not in ('anon', 'authenticated') then return new; end if;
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
  -- What an administrator reviewed is what buyers see. search_vector is computed
  -- after this trigger, so it is left out of the comparison.
  if old.status not in ('draft', 'rejected')
    and (to_jsonb(new) - array['status', 'updated_at', 'search_vector'])
      <> (to_jsonb(old) - array['status', 'updated_at', 'search_vector']) then
    raise exception 'Move the listing back to draft before editing it' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger guard_update before update on public.listings
  for each row execute function private.guard_listing_update();

create function private.prepare_rfq()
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
  new.organization_id := target.organization_id;
  new.listing_title := target.title;
  return new;
end $$;
create trigger prepare_insert before insert on public.rfqs
  for each row execute function private.prepare_rfq();

create function private.guard_rfq_update()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user not in ('anon', 'authenticated') then return new; end if;
  if new.status <> old.status and (
    old.status in ('closed', 'cancelled')
    or new.status not in ('negotiating', 'closed', 'cancelled')
    or (new.status = 'negotiating' and old.status <> 'replied')
  ) then
    raise exception 'A quote request cannot change from % to %', old.status, new.status
      using errcode = '42501';
  end if;
  return new;
end $$;
create trigger guard_update before update on public.rfqs
  for each row execute function private.guard_rfq_update();

create function private.prepare_rfq_message()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  request public.rfqs;
begin
  select * into request from public.rfqs where id = new.rfq_id for update;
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
  if new.sender_party = 'supplier' and request.status = 'open' then
    update public.rfqs set status = 'replied' where id = request.id;
  end if;
  return new;
end $$;
create trigger prepare_insert before insert on public.rfq_messages
  for each row execute function private.prepare_rfq_message();

create function private.log_status_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.status = old.status then return null; end if;
  insert into public.admin_audit_events (actor_id, entity_type, entity_id, old_status, new_status)
  values ((select auth.uid()), tg_argv[0], new.id,
    case when tg_op = 'UPDATE' then old.status::text end, new.status::text);
  return null;
end $$;
create trigger log_status after insert or update on public.organizations
  for each row execute function private.log_status_change('organization');
create trigger log_status after insert or update on public.listings
  for each row execute function private.log_status_change('listing');
create trigger log_status after insert or update on public.rfqs
  for each row execute function private.log_status_change('rfq');

-- Admin review -----------------------------------------------------------------

create function public.review_organization(
  organization_id uuid, decision public.organization_status, reason text default null
) returns void language plpgsql security definer set search_path = '' as $$
declare
  current_status public.organization_status;
begin
  if not private.is_admin() then
    raise exception 'Administrators only' using errcode = '42501';
  end if;
  select o.status into current_status from public.organizations o
  where o.id = review_organization.organization_id for update;
  if not found then raise exception 'Company not found' using errcode = 'P0002'; end if;
  if (current_status, decision) not in (
    ('pending', 'approved'), ('pending', 'rejected'),
    ('approved', 'suspended'), ('suspended', 'approved')
  ) then
    raise exception 'A company cannot change from % to %', current_status, decision using errcode = '23514';
  end if;
  insert into public.moderation_decisions (organization_id, decision, reason)
  values (review_organization.organization_id, decision::text, nullif(btrim(review_organization.reason), ''));
  update public.organizations o set status = decision where o.id = review_organization.organization_id;
end $$;

create function public.review_listing(
  listing_id uuid, decision public.listing_status, reason text default null
) returns void language plpgsql security definer set search_path = '' as $$
declare
  target record;
begin
  if not private.is_admin() then
    raise exception 'Administrators only' using errcode = '42501';
  end if;
  select l.status, l.organization_id into target from public.listings l
  where l.id = review_listing.listing_id for update;
  if not found then raise exception 'Listing not found' using errcode = 'P0002'; end if;
  if (target.status, decision) not in (
    ('submitted', 'approved'), ('submitted', 'rejected'),
    ('approved', 'suspended'), ('suspended', 'approved')
  ) then
    raise exception 'A listing cannot change from % to %', target.status, decision using errcode = '23514';
  end if;
  insert into public.moderation_decisions (organization_id, listing_id, decision, reason)
  values (target.organization_id, review_listing.listing_id, decision::text, nullif(btrim(review_listing.reason), ''));
  update public.listings l
  set status = decision,
      published_at = case when decision = 'approved' then coalesce(l.published_at, now()) else l.published_at end
  where l.id = review_listing.listing_id;
end $$;
