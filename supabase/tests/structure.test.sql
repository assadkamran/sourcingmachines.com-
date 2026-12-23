begin;
\ir fixtures.psql
select no_plan();

select is_empty(
  $$select relname from pg_class where relnamespace in ('public'::regnamespace, 'private'::regnamespace)
    and relkind in ('r', 'p') and not relrowsecurity$$,
  'every table has row level security');
select is(
  (select string_agg(distinct table_name::text, ',' order by table_name::text) from information_schema.role_table_grants
    where grantee = 'anon' and table_schema = 'public'),
  'article_categories,articles,categories,listing_images,listings,organizations',
  'visitors can read only these public tables in full');
select is(
  (select string_agg(table_name || '.' || column_name, ',' order by table_name::text, column_name::text)
    from information_schema.column_privileges
    where grantee = 'anon' and table_schema = 'public' and table_name like 'organization\_%'),
  'organization_files.created_at,organization_files.id,organization_files.kind,organization_files.organization_id,organization_files.path,organization_files.title,'
  || 'organization_links.created_at,organization_links.id,organization_links.organization_id,organization_links.platform,organization_links.url',
  'and of supplier files and links only what a public page shows');
select is_empty(
  $$select table_name, privilege_type from information_schema.column_privileges
    where grantee = 'anon' and table_schema in ('public', 'private') and privilege_type <> 'SELECT'$$,
  'visitors cannot write anywhere');
select is_empty(
  $$select 1 from information_schema.column_privileges
    where grantee in ('anon', 'authenticated') and table_schema = 'private'$$,
  'API users cannot reach the admin list');
select is_empty(
  $$select column_name from information_schema.column_privileges
    where grantee = 'authenticated' and privilege_type in ('INSERT', 'UPDATE') and table_schema = 'public'
    and column_name in ('id', 'is_demo', 'published_at', 'approved_at', 'buyer_id', 'sender_id', 'sender_party', 'reference', 'created_at')
    and table_name <> 'categories'$$,
  'server-controlled columns are not writable');
select is(
  (select string_agg(p.proname::text, ',' order by p.proname::text) from pg_proc p where p.pronamespace = 'public'::regnamespace
    and has_function_privilege('anon', p.oid, 'execute')),
  'company_contact,current_slug,listing_filter_options,record_page_view,record_results', 'visitors can call only the search filter, old address, public contact and visit counting functions');
select is_empty(
  $$select p.proname from pg_proc p where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace)
    and p.prosecdef and not coalesce(p.proconfig::text like '%search_path=%', false)$$,
  'every security definer function pins its search path');

-- A table added later must start closed.
create table public.later (id int);
select ok(not has_table_privilege('anon', 'public.later', 'select')
  and not has_table_privilege('authenticated', 'public.later', 'select'), 'new tables start closed');
create function public.later_fn() returns int language sql as 'select 1';
select ok(not has_function_privilege('anon', 'public.later_fn()', 'execute'), 'new functions start closed');

-- Data rules
select throws_ok(
  $$update public.listings set indicative_price = 5 where slug = 'test-a-draft'$$, '23514', null,
  'a quote-only listing cannot hold a price');
select throws_ok(
  $$update public.listings set specifications = '[{"label":"x"}]' where slug = 'test-a-draft'$$, '23514', null,
  'specifications need a label and a value');
select throws_ok(
  $$update public.listings set specifications = '{}' where slug = 'test-a-draft'$$, '23514', null,
  'specifications must be a list');
select lives_ok(
  $$update public.listings set features = 'One' || chr(10) || 'Two', specifications =
    '[{"section":"Optics","label":"Camera","value":"12 MP"},{"label":"Weight","value":"7 kg"}]' where slug = 'test-a-draft'$$,
  'specifications can have a section');
select throws_ok(
  $$update public.listings set specifications = '[{"section":"","label":"a","value":"b"}]' where slug = 'test-a-draft'$$, '23514', null,
  'a section name cannot be empty');
select throws_ok(
  $$update public.listings set specifications = '[{"section":5,"label":"a","value":"b"}]' where slug = 'test-a-draft'$$, '23514', null,
  'a section name must be text');
select throws_ok(
  $$update public.listings set specifications =
    (select jsonb_agg('{"label":"a","value":"b"}'::jsonb) from generate_series(1, 201)) where slug = 'test-a-draft'$$, '23514', null,
  'at most 200 specifications');
select throws_ok(
  $$update public.listings set video_url = 'javascript:alert(1)' where slug = 'test-a-draft'$$, '23514', null,
  'video links must be https');
select is(
  (select string_agg(intent::text, ',' order by id) from public.profiles where id::text like '00000000-0000-4000-8000-%'),
  'supplier,supplier,buyer,buyer,buyer,buyer', 'sign-up cannot choose admin');

select * from finish();
rollback;
