begin;
\ir fixtures.psql
select no_plan();
delete from private.analytics_events;
delete from private.analytics_daily;
create function pg_temp.report() returns jsonb language sql as
  $$select public.admin_analytics((now() at time zone 'UTC')::date - 6, (now() at time zone 'UTC')::date)$$;
grant execute on function pg_temp.report() to anon, authenticated;
create temp table names as select l.slug, o.slug as company, l.id, l.title from public.listings l
  join public.organizations o on o.id = l.organization_id where l.status = 'approved' and o.status = 'approved' order by l.slug limit 1;
grant select on names to anon, authenticated;

select pg_temp.sign_out();
select throws_ok('select pg_temp.report()', '42501', null, 'visitors cannot read figures');
select throws_ok('select * from private.analytics_events', '42501', null, 'nor the records');
select public.record_page_view('10000000-0000-4000-8000-000000000001', '/', 'www.example.com', 'phone');
select public.record_page_view('10000000-0000-4000-8000-000000000001', '/machines/' || slug) from names;
select public.record_page_view('10000000-0000-4000-8000-000000000001', '/machines/' || slug || '/request-quote') from names;
select public.record_page_view('10000000-0000-4000-8000-000000000001', '/suppliers/' || company) from names;
select public.record_page_view('10000000-0000-4000-8000-000000000002', '/about', 'bad host!', 'fridge');
select public.record_page_view('10000000-0000-4000-8000-000000000002', '/machines/test-a-draft');
select public.record_page_view('10000000-0000-4000-8000-000000000002', '/about?email=x@example.test');
select public.record_page_view(null, '/about');
select public.record_results('10000000-0000-4000-8000-000000000003', array[slug, 'test-a-draft'], E'  CNC\n  Lathe ', 1) from names;
select public.record_page_view('10000000-0000-4000-8000-000000000003', '/machines/' || slug) from names;
select public.record_results('10000000-0000-4000-8000-000000000003', '{}', 'someone@example.test', 0);
select public.record_results('10000000-0000-4000-8000-000000000003', '{}', '+86 138-0000-0000', 0);
reset role;
select is((select string_agg(name, ',' order by id) from private.analytics_events),
  'page_view,listing_view,rfq_start,supplier_view,page_view,search,listing_shown,listing_view,search,search',
  'only public pages and safe addresses are recorded');
select is((select string_agg(coalesce(query, '-'), ',' order by id) from private.analytics_events where name = 'search'),
  'cnc lathe,-,-', 'contact details typed into the search are not kept');
select is_empty($$select 1 from private.analytics_events where referrer like 'bad%' or device = 'fridge'$$, 'unknown values are dropped');

select pg_temp.sign_in('a1');
select throws_ok('select pg_temp.report()', '42501', 'Administrators only', 'a supplier cannot read figures');
select throws_ok($$select public.record_page_view('10000000-0000-4000-8000-000000000001', '/')$$, '42501', null, 'recording is for the public site only');
select pg_temp.sign_in('e1', 'aal1');
select throws_ok('select pg_temp.report()', '42501', null, 'nor an admin without the code');
select pg_temp.sign_in('e1');
create temp table report as select pg_temp.report() as r;
select is((select r #> '{current,page}' from report), '{"events": 6, "visits": 3}'::jsonb, 'visits and pages add up');
select is((select r -> 'days' -> 6 ->> 'visits' from report), '3', 'today is the last day');
select is((select jsonb_array_length(r -> 'days') from report), 7, 'days without visits are present');
select is((select r -> 'machines' -> 0 ->> 'views' from report), '2', 'machine views');
select is((select r -> 'machines' -> 0 ->> 'shown' from report), '1', 'times shown');
select is((select r -> 'search_visits' from report), '{"searched": 1, "opened": 1}'::jsonb, 'a search that led to a machine');
select is((select r -> 'searches' from report), '{"total": 3, "empty": 2}'::jsonb, 'searches with and without results');
select is((select r -> 'referrers' -> 0 ->> 'visits' from report), '2', 'visits without a known source');
select throws_ok($$select public.admin_analytics('2026-01-02', '2026-01-01')$$, '22023', null, 'a period must be in order');

reset role;
insert into private.analytics_events (name, session_id, path, occurred_at)
  select 'page_view', gen_random_uuid(), '/', now() - interval '100 days' from generate_series(1, 4);
insert into private.analytics_events (name, session_id, path, occurred_at)
  values ('page_view', gen_random_uuid(), '/', now() - interval '80 days');
select pg_temp.sign_in('e1');
select is((select (public.admin_analytics((now() at time zone 'UTC')::date - 105, (now() at time zone 'UTC')::date) #>> '{current,page,events}')),
  '11', 'old days still count');
reset role;
select is((select count(*)::int from private.analytics_events where occurred_at < now() - interval '91 days'), 0, 'details older than 90 days are deleted');
select is((select count(*)::int from private.analytics_events where occurred_at < now() - interval '70 days'), 1, 'later ones stay');
select is((select events || '/' || visits from private.analytics_daily where name = 'page'), '4/4', 'their totals remain');
insert into private.analytics_events (name, session_id) select 'page_view', '10000000-0000-4000-8000-000000000009' from generate_series(1, 2000);
select public.record_page_view('10000000-0000-4000-8000-000000000009', '/');
select is((select count(*)::int from private.analytics_events where session_id = '10000000-0000-4000-8000-000000000009'), 2000, 'one visit cannot flood the records');
select * from finish();
rollback;
