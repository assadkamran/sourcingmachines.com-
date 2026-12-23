-- Articles at /insights, written by administrators, and optional search titles and
-- descriptions for the public pages.

create type public.article_status as enum ('draft', 'published', 'archived');

create table public.articles (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  title text not null check (char_length(title) between 3 and 160),
  excerpt text not null default '' check (char_length(excerpt) <= 400),
  -- Blocks such as {"type":"p","text":[{"text":"Hello","bold":true}]}. Never HTML: the site
  -- checks the shape again and draws each block itself.
  body jsonb not null default '[]' check (jsonb_typeof(body) = 'array' and octet_length(body::text) <= 400000),
  byline text check (char_length(byline) between 1 and 120),
  cover_path text unique,
  cover_alt text check (char_length(cover_alt) between 1 and 300),
  -- The supplier it is about, if any. Its followers hear about the article.
  organization_id uuid references public.organizations (id) on delete set null,
  seo_title text check (char_length(seo_title) between 1 and 70),
  seo_description text check (char_length(seo_description) between 1 and 200),
  status public.article_status not null default 'draft',
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((cover_path is null) = (cover_alt is null)),
  check (cover_path ~ ('^' || id || '/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.webp$')),
  constraint article_is_complete check (status <> 'published'
    or (excerpt <> '' and body <> '[]'::jsonb and published_at is not null))
);
create index articles_status_published_idx on public.articles (status, published_at desc);
create index articles_organization_idx on public.articles (organization_id);
create trigger set_updated_at before update on public.articles
  for each row execute function private.set_updated_at();
create trigger log_status after insert or update on public.articles
  for each row execute function private.log_status_change('article');

create table public.article_categories (
  article_id uuid not null references public.articles (id) on delete cascade,
  category_id uuid not null references public.categories (id) on delete cascade,
  primary key (article_id, category_id)
);
create index article_categories_category_idx on public.article_categories (category_id);

alter table public.articles enable row level security;
alter table public.article_categories enable row level security;
revoke all on public.articles, public.article_categories from anon, authenticated;
grant all on public.articles, public.article_categories to service_role;
-- Nothing here is written directly. The functions below do it for administrators.
grant select on public.articles, public.article_categories to anon, authenticated;
create policy "Everyone reads published articles" on public.articles for select to anon, authenticated
  using (status = 'published');
create policy "Admins read all articles" on public.articles for select to authenticated
  using ((select private.is_admin()));
create policy "Everyone reads categories of published articles" on public.article_categories
  for select to anon, authenticated
  using (exists (select 1 from public.articles a where a.id = article_id and a.status = 'published'));
create policy "Admins read all article categories" on public.article_categories for select to authenticated
  using ((select private.is_admin()));

-- Writing ----------------------------------------------------------------------------------

-- Saves the text and the categories together. No id starts a draft.
create function public.admin_save_article(article_id uuid, input jsonb, category_ids uuid[])
returns uuid language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  target uuid := admin_save_article.article_id;
  wanted uuid[] := (select coalesce(array_agg(distinct c order by c), '{}')
    from unnest(admin_save_article.category_ids) c where c is not null);
  present uuid[];
begin
  if not private.is_admin() then raise exception 'Administrators only' using errcode = '42501'; end if;
  if cardinality(wanted) > 5 then
    raise exception 'Choose up to 5 categories' using errcode = '23514';
  end if;
  if target is null then
    insert into public.articles (slug, title, excerpt, body, byline, organization_id, seo_title, seo_description)
    values (input ->> 'slug', btrim(input ->> 'title'), coalesce(btrim(input ->> 'excerpt'), ''),
      coalesce(input -> 'body', '[]'), nullif(btrim(input ->> 'byline'), ''), (input ->> 'organization_id')::uuid,
      nullif(btrim(input ->> 'seo_title'), ''), nullif(btrim(input ->> 'seo_description'), ''))
    returning id into target;
  else
    update public.articles a set
      slug = input ->> 'slug', title = btrim(input ->> 'title'), excerpt = coalesce(btrim(input ->> 'excerpt'), ''),
      body = coalesce(input -> 'body', '[]'), byline = nullif(btrim(input ->> 'byline'), ''),
      organization_id = (input ->> 'organization_id')::uuid,
      seo_title = nullif(btrim(input ->> 'seo_title'), ''),
      seo_description = nullif(btrim(input ->> 'seo_description'), '')
    where a.id = target;
  end if;
  if not found then raise exception 'Article not found' using errcode = 'P0002'; end if;

  select coalesce(array_agg(c.category_id order by c.category_id), '{}') into present
  from public.article_categories c where c.article_id = target;
  if present <> wanted then
    delete from public.article_categories c where c.article_id = target;
    insert into public.article_categories (article_id, category_id) select target, unnest(wanted);
    if admin_save_article.article_id is not null then
      perform private.log_event('article', target, 'categories_changed', '{}');
    end if;
  end if;
  return target;
end $$;

create function public.admin_set_article_status(article_id uuid, action text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  target public.articles;
  next_status public.article_status;
begin
  if not private.is_admin() then raise exception 'Administrators only' using errcode = '42501'; end if;
  select * into target from public.articles a where a.id = admin_set_article_status.article_id for update;
  if not found then raise exception 'Article not found' using errcode = 'P0002'; end if;
  next_status := case
    when action = 'publish' and target.status = 'draft' then 'published'
    when action = 'unpublish' and target.status = 'published' then 'draft'
    when action = 'archive' and target.status in ('draft', 'published') then 'archived'
    when action = 'restore' and target.status = 'archived' then 'draft' end;
  if next_status is null then
    raise exception 'This is not possible while the article is %', target.status using errcode = '23514';
  end if;
  if next_status = 'published' and (target.excerpt = '' or target.body = '[]'::jsonb) then
    raise exception 'Write a summary and the text before you publish' using errcode = '23514';
  end if;
  -- The first date stays when an article is taken down and comes back.
  update public.articles a set status = next_status,
    published_at = case when next_status = 'published' then coalesce(a.published_at, now()) else a.published_at end
  where a.id = target.id;
end $$;

-- A new picture, or none.
create function public.admin_set_article_cover(article_id uuid, path text, alt text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'Administrators only' using errcode = '42501'; end if;
  update public.articles a set cover_path = admin_set_article_cover.path,
    cover_alt = nullif(btrim(admin_set_article_cover.alt), '')
  where a.id = admin_set_article_cover.article_id;
  if not found then raise exception 'Article not found' using errcode = 'P0002'; end if;
end $$;

-- Pictures ---------------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('article-images', 'article-images', false, 5242880, array['image/webp']);
create policy "Everyone reads covers of published articles" on storage.objects for select to anon, authenticated
  using (bucket_id = 'article-images'
    and exists (select 1 from public.articles a where a.cover_path = name and a.status = 'published'));
create policy "Admins read article covers" on storage.objects for select to authenticated
  using (bucket_id = 'article-images' and (select private.is_admin()));
create policy "Admins upload article covers" on storage.objects for insert to authenticated
  with check (bucket_id = 'article-images' and (select private.is_admin()));
create policy "Admins remove unused article covers" on storage.objects for delete to authenticated
  using (bucket_id = 'article-images' and (select private.is_admin())
    and not exists (select 1 from public.articles a where a.cover_path = name));

-- Old addresses ----------------------------------------------------------------------------

alter table private.slug_history drop constraint slug_history_entity_type_check,
  add constraint slug_history_entity_type_check
    check (entity_type in ('listing', 'organization', 'category', 'article'));
create trigger check_slug before insert or update of slug on public.articles
  for each row execute function private.keep_old_slug('article');
create trigger keep_old_slug after update on public.articles
  for each row when (old.slug <> new.slug) execute function private.keep_old_slug('article');

create or replace function public.current_slug(entity text, old_slug text)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce(l.slug, o.slug, c.slug, a.slug)
  from private.slug_history h
  left join public.listings l on h.entity_type = 'listing' and l.id = h.entity_id and l.status = 'approved'
    and exists (select 1 from public.organizations s where s.id = l.organization_id and s.status = 'approved')
  left join public.organizations o on h.entity_type = 'organization' and o.id = h.entity_id and o.status = 'approved'
  left join public.categories c on h.entity_type = 'category' and c.id = h.entity_id and c.is_active
  left join public.articles a on h.entity_type = 'article' and a.id = h.entity_id and a.status = 'published'
  where h.entity_type = current_slug.entity and h.slug = current_slug.old_slug;
$$;

-- Followers --------------------------------------------------------------------------------

alter table public.notifications
  add column article_id uuid references public.articles (id) on delete cascade,
  drop constraint notifications_kind_check,
  add constraint notifications_kind_check check (kind in ('followed_listing', 'followed_article', 'rfq_received',
    'rfq_message', 'rfq_quote', 'rfq_status', 'listing_decision', 'company_decision', 'company_items')),
  add constraint notifications_article_check check ((kind = 'followed_article') = (article_id is not null));
create index notifications_article_idx on public.notifications (article_id);
drop index public.notifications_unread_idx;
create unique index notifications_unread_idx on public.notifications
  (recipient_id, side, kind, coalesce(rfq_id, listing_id, article_id, organization_id)) where read_at is null;
create unique index notifications_article_once_idx on public.notifications (recipient_id, article_id)
  where kind = 'followed_article';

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
  on conflict (recipient_id, side, kind, coalesce(rfq_id, listing_id, article_id, organization_id)) where read_at is null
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
    and (record_id is null or coalesce(n.rfq_id, n.listing_id, n.article_id, n.organization_id) = record_id)
    and (record_side is null or n.side = record_side);
  get diagnostics changed = row_count;
  return changed;
end $$;

create function private.notify_article_followers()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications (recipient_id, side, kind, organization_id, article_id)
  select f.user_id, 'buyer', 'followed_article', new.organization_id, new.id
  from public.supplier_follows f
  join public.organizations o on o.id = f.organization_id and o.status = 'approved'
  where f.organization_id = new.organization_id
    and not exists (select 1 from public.organization_members m
      where m.organization_id = f.organization_id and m.user_id = f.user_id)
  order by f.user_id
  on conflict do nothing;
  return null;
end $$;
create trigger notify_followers after update of status on public.articles for each row
  when (new.status = 'published' and old.published_at is null and new.organization_id is not null)
  execute function private.notify_article_followers();

-- Counting views ---------------------------------------------------------------------------

alter table private.analytics_events
  add column article_id uuid references public.articles (id) on delete set null,
  drop constraint analytics_events_name_check,
  add constraint analytics_events_name_check check (name in ('page_view', 'listing_view', 'supplier_view',
    'category_view', 'article_view', 'rfq_start', 'search', 'listing_shown'));
create index on private.analytics_events (article_id);

create or replace function public.record_page_view(visit uuid, page_path text, came_from text default null, device_kind text default null)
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
  elsif part[2] = 'insights' and part[3] <> '' then
    event.name := 'article_view';
    select id into event.article_id from public.articles where slug = part[3] and status = 'published';
    if event.article_id is null then return; end if;
  end if;
  insert into private.analytics_events (name, session_id, path, referrer, device, listing_id, organization_id, category_id, article_id)
  values (event.name, visit, page_path,
    case when came_from ~ '^[a-z0-9.-]{1,120}$' then came_from end,
    case when device_kind in ('phone', 'tablet', 'computer') then device_kind end,
    event.listing_id, event.organization_id, event.category_id, event.article_id);
  perform private.tidy_analytics();
end $$;

-- The most read articles, and how many of those visits went on to a machine or a quote form.
create function public.admin_article_views(from_day date, to_day date)
returns table (id uuid, title text, views integer, visits integer, opened_machine integer, opened_quote integer)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not private.is_admin() then raise exception 'Administrators only' using errcode = '42501'; end if;
  return query
  with ev as (
    select e.* from private.analytics_events e
    where e.occurred_at >= from_day::timestamp at time zone 'UTC'
      and e.occurred_at < (to_day + 1)::timestamp at time zone 'UTC'
  ), reads as (
    select e.article_id, e.session_id, count(*) as views, min(e.id) as first
    from ev e where e.name = 'article_view' and e.article_id is not null group by 1, 2
  )
  select a.id, a.title, sum(r.views)::int, count(*)::int,
    (count(*) filter (where exists (select 1 from ev v
      where v.session_id = r.session_id and v.id > r.first and v.name = 'listing_view')))::int,
    (count(*) filter (where exists (select 1 from ev v
      where v.session_id = r.session_id and v.id > r.first and v.name = 'rfq_start')))::int
  from reads r join public.articles a on a.id = r.article_id
  group by a.id, a.title order by 3 desc, a.title limit 10;
end $$;

-- Search titles and descriptions -----------------------------------------------------------

alter table public.listings
  add column seo_title text check (char_length(seo_title) between 1 and 70),
  add column seo_description text check (char_length(seo_description) between 1 and 200);
alter table public.organizations
  add column seo_title text check (char_length(seo_title) between 1 and 70),
  add column seo_description text check (char_length(seo_description) between 1 and 200);
alter table public.categories
  add column seo_title text check (char_length(seo_title) between 1 and 70),
  add column seo_description text check (char_length(seo_description) between 1 and 200);
grant insert (seo_title, seo_description), update (seo_title, seo_description) on public.listings to authenticated;
grant update (seo_title, seo_description) on public.organizations to authenticated;

-- Suppliers may edit their own records, but not what search engines are told.
create function private.guard_search_text()
returns trigger language plpgsql set search_path = '' as $$
declare
  org uuid := case tg_table_name when 'organizations' then new.id
    else (to_jsonb(new) ->> 'organization_id')::uuid end;
begin
  if current_user not in ('anon', 'authenticated') or private.can_administer(org) then return new; end if;
  if tg_op = 'INSERT' and (new.seo_title is not null or new.seo_description is not null)
    or tg_op = 'UPDATE' and (new.seo_title, new.seo_description) is distinct from (old.seo_title, old.seo_description) then
    raise exception 'Only an administrator can set the search text' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger guard_search_text before insert or update on public.listings
  for each row execute function private.guard_search_text();
create trigger guard_search_text before update on public.organizations
  for each row execute function private.guard_search_text();

-- Access -----------------------------------------------------------------------------------

revoke all on function private.notify_article_followers(), private.guard_search_text() from public, anon, authenticated;
revoke all on function public.admin_save_article(uuid, jsonb, uuid[]), public.admin_set_article_status(uuid, text),
  public.admin_set_article_cover(uuid, text, text), public.admin_article_views(date, date) from public, anon, authenticated;
grant execute on function public.admin_save_article(uuid, jsonb, uuid[]), public.admin_set_article_status(uuid, text),
  public.admin_set_article_cover(uuid, text, text), public.admin_article_views(date, date) to authenticated;
