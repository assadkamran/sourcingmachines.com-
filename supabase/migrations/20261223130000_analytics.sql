-- First-party analytics. Nothing here identifies a person: no account, email, IP address
-- or browser fingerprint. A visit is a random number that lives in one browser tab.
-- Requests, replies and reviews are not copied here; they are counted from their own tables.
create table private.analytics_events (
  id bigint generated always as identity primary key,
  version smallint not null default 1,
  name text not null check (name in
    ('page_view', 'listing_view', 'supplier_view', 'category_view', 'rfq_start', 'search', 'listing_shown')),
  occurred_at timestamptz not null default now(),
  session_id uuid not null,
  path text check (char_length(path) <= 200),
  referrer text check (char_length(referrer) <= 120),
  device text check (device in ('phone', 'tablet', 'computer')),
  listing_id uuid references public.listings (id) on delete set null,
  organization_id uuid references public.organizations (id) on delete set null,
  category_id uuid references public.categories (id) on delete set null,
  query text check (char_length(query) <= 100),
  results integer check (results >= 0)
);
create index on private.analytics_events (occurred_at, name);
create index on private.analytics_events (session_id, occurred_at);
create index on private.analytics_events (listing_id);
create index on private.analytics_events (organization_id);
create index on private.analytics_events (category_id);
-- What remains after the detailed records are deleted.
create table private.analytics_daily (
  day date not null,
  name text not null,
  events integer not null,
  visits integer not null,
  primary key (day, name)
);
alter table private.analytics_events enable row level security;
alter table private.analytics_daily enable row level security;
revoke all on private.analytics_events, private.analytics_daily from public, anon, authenticated;

-- How long detailed records are kept. Chosen by the owner on 2026-12-23.
create function private.analytics_days() returns integer language sql immutable set search_path = '' as 'select 90';

-- Totals per UTC day. The name "page" stands for every kind of page together.
create function private.analytics_totals(since timestamptz, until timestamptz)
returns table (day date, name text, events integer, visits integer)
language sql stable set search_path = '' as $$
  select (e.occurred_at at time zone 'UTC')::date, n.name, count(*)::int, count(distinct e.session_id)::int
  from private.analytics_events e
  cross join lateral (select e.name union all select 'page' where e.name not in ('search', 'listing_shown')) n (name)
  where e.occurred_at >= since and e.occurred_at < until
  group by 1, 2
$$;

-- Turns whole days past the limit into totals and deletes the details.
create function private.tidy_analytics() returns void
language plpgsql security definer set search_path = '' as $$
declare
  cutoff timestamptz := (((now() at time zone 'UTC')::date - private.analytics_days())::timestamp) at time zone 'UTC';
begin
  if not exists (select 1 from private.analytics_events where occurred_at < cutoff)
    or not pg_try_advisory_xact_lock(7203114) then
    return;
  end if;
  insert into private.analytics_daily select * from private.analytics_totals('-infinity', cutoff) on conflict do nothing;
  delete from private.analytics_events where occurred_at < cutoff;
end $$;

create function private.may_record(visit uuid) returns boolean
language sql stable set search_path = '' as $$
  select visit is not null and (select count(*) from private.analytics_events
    where session_id = visit and occurred_at > now() - interval '1 day') < 2000
$$;

create function public.record_page_view(visit uuid, page_path text, came_from text default null, device_kind text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  part text[] := string_to_array(page_path, '/');
  event private.analytics_events;
begin
  if page_path is null or page_path !~ '^/[a-z0-9/-]{0,199}$' or not private.may_record(visit) then
    return;
  end if;
  event.name := 'page_view';
  if part[2] = 'machines' and part[3] <> '' then
    event.name := case when part[4] = 'request-quote' then 'rfq_start' else 'listing_view' end;
    select l.id, l.organization_id, l.category_id into event.listing_id, event.organization_id, event.category_id
      from public.listings l join public.organizations o on o.id = l.organization_id
      where l.slug = part[3] and l.status = 'approved' and o.status = 'approved';
    if event.listing_id is null then return; end if;
  elsif part[2] = 'suppliers' and part[3] <> '' then
    event.name := 'supplier_view';
    select id into event.organization_id from public.organizations where slug = part[3] and status = 'approved';
    if event.organization_id is null then return; end if;
  elsif part[2] = 'categories' and part[3] <> '' then
    event.name := 'category_view';
    select id into event.category_id from public.categories where slug = part[3] and is_active;
    if event.category_id is null then return; end if;
  end if;
  insert into private.analytics_events (name, session_id, path, referrer, device, listing_id, organization_id, category_id)
  values (event.name, visit, page_path,
    case when came_from ~ '^[a-z0-9.-]{1,120}$' then came_from end,
    case when device_kind in ('phone', 'tablet', 'computer') then device_kind end,
    event.listing_id, event.organization_id, event.category_id);
  perform private.tidy_analytics();
end $$;

create function public.record_results(visit uuid, shown text[], search text default '', total integer default 0)
returns void language plpgsql security definer set search_path = '' as $$
declare
  term text := left(btrim(regexp_replace(lower(coalesce(search, '')), '[[:space:][:cntrl:]]+', ' ', 'g')), 100);
begin
  if not private.may_record(visit) then return; end if;
  if term <> '' then
    insert into private.analytics_events (name, session_id, query, results)
    -- People paste email addresses and telephone numbers into search boxes. Count those without the text.
    values ('search', visit, case when term !~ '@' and term !~ '([0-9][ ()+-]*){8}' then term end, greatest(coalesce(total, 0), 0));
  end if;
  insert into private.analytics_events (name, session_id, listing_id, organization_id, category_id)
  select 'listing_shown', visit, l.id, l.organization_id, l.category_id
  from public.listings l join public.organizations o on o.id = l.organization_id
  where l.slug = any (shown[1:30]) and l.status = 'approved' and o.status = 'approved';
end $$;

create function public.admin_analytics(from_day date, to_day date) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  length integer;
  since timestamptz;
  until timestamptz;
  before timestamptz;
  result jsonb;
begin
  if not private.is_admin() then
    raise exception 'Administrators only' using errcode = '42501';
  end if;
  length := to_day - from_day + 1;
  if length is null or length < 1 or length > 366 then
    raise exception 'Choose between 1 and 366 days' using errcode = '22023';
  end if;
  perform private.tidy_analytics();
  since := from_day::timestamp at time zone 'UTC';
  until := (to_day + 1)::timestamp at time zone 'UTC';
  before := (from_day - length)::timestamp at time zone 'UTC';

  with totals as (
    select * from private.analytics_totals(before, until)
    union all
    select * from private.analytics_daily where day >= from_day - length and day <= to_day
  ), ev as materialized (
    select * from private.analytics_events where occurred_at >= since and occurred_at < until
  ), visits as (
    select distinct on (session_id) session_id, path, coalesce(referrer, 'Direct or unknown') as referrer, coalesce(device, 'unknown') as device
    from ev where name not in ('search', 'listing_shown') order by session_id, id
  ), requests as (
    select r.*, r.created_at >= since as is_current,
      (select min(m.created_at) from public.rfq_messages m where m.rfq_id = r.id and m.sender_party = 'supplier') as replied_at
    from public.rfqs r where r.created_at >= before and r.created_at < until
  ), searches as (
    select query, count(*)::int as searches, count(*) filter (where results = 0)::int as empty
    from ev where name = 'search' group by query
  ), machines as (
    select l.id, l.title as name, s.shown, s.views, coalesce(r.requests, 0) as requests
    from public.listings l
    left join (select listing_id, count(*) filter (where name = 'listing_shown')::int as shown,
        count(*) filter (where name = 'listing_view')::int as views from ev group by 1) s on s.listing_id = l.id
    left join (select listing_id, count(*)::int as requests from requests where is_current group by 1) r on r.listing_id = l.id
    where coalesce(s.views, 0) + coalesce(s.shown, 0) + coalesce(r.requests, 0) > 0
    order by s.views desc nulls last, requests desc, s.shown desc nulls last, l.title limit 10
  ), companies as (
    select o.id, o.name, coalesce(s.profile_views, 0) as profile_views, coalesce(s.listing_views, 0) as listing_views,
      coalesce(r.requests, 0) as requests, coalesce(r.replied, 0) as replied, r.hours
    from public.organizations o
    left join (select organization_id, count(*) filter (where name = 'supplier_view')::int as profile_views,
        count(*) filter (where name = 'listing_view')::int as listing_views from ev group by 1) s on s.organization_id = o.id
    left join (select organization_id, count(*)::int as requests, count(replied_at)::int as replied,
        percentile_cont(0.5) within group (order by extract(epoch from replied_at - created_at) / 3600) as hours
        from requests where is_current group by 1) r on r.organization_id = o.id
    where coalesce(s.profile_views, 0) + coalesce(s.listing_views, 0) + coalesce(r.requests, 0) > 0
    order by requests desc, listing_views desc, profile_views desc, o.name limit 10
  )
  select jsonb_build_object(
    'since', least((select min(day) from private.analytics_daily),
      (select (min(occurred_at) at time zone 'UTC')::date from private.analytics_events)),
    'days', (select jsonb_agg(jsonb_build_object('day', d::date, 'visits', coalesce(t.visits, 0), 'pages', coalesce(t.events, 0)) order by d)
      from generate_series(from_day::timestamp, to_day::timestamp, interval '1 day') d
      left join totals t on t.day = d::date and t.name = 'page'),
    'current', (select coalesce(jsonb_object_agg(name, jsonb_build_object('events', events, 'visits', visits)), '{}')
      from (select name, sum(events)::int as events, sum(visits)::int as visits from totals where day >= from_day group by name) x),
    'previous', (select coalesce(jsonb_object_agg(name, jsonb_build_object('events', events, 'visits', visits)), '{}')
      from (select name, sum(events)::int as events, sum(visits)::int as visits from totals where day < from_day group by name) x),
    'requests', (select jsonb_build_object('current', count(*) filter (where is_current), 'previous', count(*) filter (where not is_current),
        'replied', count(replied_at) filter (where is_current),
        'hours', percentile_cont(0.5) within group (order by extract(epoch from replied_at - created_at) / 3600) filter (where is_current))
      from requests),
    'searches', (select jsonb_build_object('total', coalesce(sum(searches), 0), 'empty', coalesce(sum(empty), 0)) from searches),
    'search_visits', (select jsonb_build_object('searched', count(*), 'opened', count(*) filter (where opened)) from (
      select exists (select 1 from ev v where v.session_id = s.session_id and v.name = 'listing_view' and v.id > s.first) as opened
      from (select session_id, min(id) as first from ev where name = 'search' group by 1) s) x),
    'terms', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from
      (select * from searches where query is not null order by searches desc, query limit 10) x),
    'empty_terms', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from
      (select query, empty as searches from searches where query is not null and empty > 0 order by empty desc, query limit 10) x),
    'machines', (select coalesce(jsonb_agg(to_jsonb(m)), '[]') from machines m),
    'companies', (select coalesce(jsonb_agg(to_jsonb(c)), '[]') from companies c),
    'categories', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from (
      select c.id, c.name, p.name as parent, count(*)::int as views from ev join public.categories c on c.id = ev.category_id
        left join public.categories p on p.id = c.parent_id
      where ev.name = 'category_view' group by 1, 2, 3 order by views desc, c.name limit 10) x),
    'landing', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from
      (select path as name, count(*)::int as visits from visits group by 1 order by 2 desc, 1 limit 10) x),
    'referrers', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from
      (select referrer as name, count(*)::int as visits from visits group by 1 order by 2 desc, 1 limit 10) x),
    'devices', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from
      (select device as name, count(*)::int as visits from visits group by 1 order by 2 desc, 1) x),
    'work', jsonb_build_object(
      'accounts', (select count(*) from public.profiles where created_at >= since and created_at < until),
      'suppliers', (select count(*) from public.organizations where created_at >= since and created_at < until),
      'submitted', (select count(*) from public.admin_audit_events where entity_type = 'listing' and new_status = 'submitted' and created_at >= since and created_at < until),
      'published', (select count(*) from public.admin_audit_events where entity_type = 'listing' and new_status = 'approved' and created_at >= since and created_at < until),
      'rejected', (select count(*) from public.admin_audit_events where entity_type = 'listing' and new_status = 'rejected' and created_at >= since and created_at < until))
  ) into result;
  return result;
end $$;

revoke all on function private.analytics_days(), private.analytics_totals(timestamptz, timestamptz), private.tidy_analytics(),
  private.may_record(uuid), public.record_page_view(uuid, text, text, text), public.record_results(uuid, text[], text, integer),
  public.admin_analytics(date, date) from public, anon, authenticated;
grant execute on function public.record_page_view(uuid, text, text, text), public.record_results(uuid, text[], text, integer) to anon;
grant execute on function public.admin_analytics(date, date) to authenticated;
