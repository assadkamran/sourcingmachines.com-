begin;
\ir fixtures.psql
select no_plan();
select pg_temp.sign_out();
select throws_ok('select * from public.admin_find_people()', '42501', null, 'visitors cannot search people');
select pg_temp.sign_in('a1');
select throws_ok('select * from public.admin_find_people()', '42501', 'Administrators only', 'nor can a supplier');
select pg_temp.sign_in('e1', 'aal1');
select throws_ok('select * from public.admin_find_people()', '42501', null, 'nor an admin without the code');
select pg_temp.sign_in('e1');
select results_eq($$select email, companies -> 0 ->> 'name', companies -> 0 ->> 'role', is_administrator from public.admin_find_people('SUPPLIER-A@example')$$,
  $$values ('supplier-a@example.test', 'Test A', 'owner', false)$$, 'an admin finds a person and their company');
select is((select string_agg(email, ',') from public.admin_find_people('Test B')), 'supplier-b@example.test', 'also by company');
select is((select is_administrator from public.admin_find_people('admin@example.test')), true, 'admins are marked');
select is_empty($$select 1 from public.admin_find_people('supplier_a@example')$$, 'an underscore is not a wildcard');
select is_empty($$select 1 from public.admin_find_people('%\')$$, 'nor is a percent sign');
select is((select count(*) from public.admin_find_people('@example.test')), (select max(total) from public.admin_find_people('@example.test')), 'the total matches');
select lives_ok($$select * from public.admin_find_people(null, -5)$$, 'odd input does no harm');
select * from finish();
rollback;
