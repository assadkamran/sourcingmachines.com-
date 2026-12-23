begin;
\ir fixtures.psql
select no_plan();

create function pg_temp.a() returns uuid language sql as $$ select '10000000-0000-4000-8000-00000000000a'::uuid $$;
create function pg_temp.b() returns uuid language sql as $$ select '10000000-0000-4000-8000-00000000000b'::uuid $$;
create function pg_temp.found(organization uuid, title text, make text default null, model text default null, condition text default 'new')
returns text language sql as $$
  select coalesce(string_agg(s.title, ',' order by s.title), 'none')
  from public.same_products(organization, title, make, model, condition::public.listing_condition) s $$;
grant execute on function pg_temp.a(), pg_temp.b(), pg_temp.found(uuid, text, text, text, text) to anon, authenticated;
update public.listings set manufacturer = 'Juki', model = 'RS-2' where id = '30000000-0000-4000-8000-0000000000a1';

select pg_temp.sign_out();
select throws_ok($$select pg_temp.found(pg_temp.a(), 'A approved')$$, '42501', null, 'visitors cannot ask');

select pg_temp.sign_in('a1');
select is(pg_temp.found(pg_temp.a(), 'A approved'), 'A approved', 'the same title');
select is(pg_temp.found(pg_temp.a(), '  a-APPROVED. '), 'A approved', 'written in another way');
select is(pg_temp.found(pg_temp.a(), 'A draft'), 'A draft', 'also when it is only a draft');
select is(pg_temp.found(pg_temp.a(), 'A approved 2'), 'none', 'another title is another product');
select is(pg_temp.found(pg_temp.a(), 'Mounter', 'JUKI', 'rs2'), 'A approved', 'the same make and model');
select is(pg_temp.found(pg_temp.a(), 'Mounter', 'Juki', 'RS-2', 'used'), 'none', 'but not in another condition');
select is(pg_temp.found(pg_temp.a(), 'Mounter', 'Juki', ''), 'none', 'a make alone says too little');
select is(pg_temp.found(pg_temp.a(), 'Mounter', '', ''), 'none', 'and empty fields match nothing');
select is(pg_temp.found(pg_temp.a(), '---'), 'none', 'nor does a title of signs only');
select is(pg_temp.found(pg_temp.a(), '贴片机'), 'none', 'Chinese titles are compared, not dropped');
select is(pg_temp.found(pg_temp.a(), 'B approved'), 'none', 'a product of another supplier does not count');
select is(pg_temp.found(pg_temp.b(), 'B submitted'), 'none', 'and what another supplier has not published stays hidden');

select lives_ok($$insert into public.listings (organization_id, category_id, slug, title, condition, description, country_code)
  values (pg_temp.a(), '20000000-0000-4000-8000-000000000001', 'test-a-again', 'A approved', 'new', 'x', 'CN')$$, 'the same product can still be saved on purpose');
select pg_temp.sign_in('b1');
select lives_ok($$insert into public.listings (organization_id, category_id, slug, title, condition, description, country_code)
  values (pg_temp.b(), '20000000-0000-4000-8000-000000000001', 'test-b-same', 'A approved', 'new', 'x', 'CN')$$, 'and by another supplier');
select pg_temp.sign_in('e1');
select is(pg_temp.found(pg_temp.b(), 'B submitted'), 'B submitted', 'an administrator sees every product of the supplier');

reset role;
update public.listings set title = '贴片机' where id = '30000000-0000-4000-8000-0000000000a2';
update public.listings set status = 'archived' where id = '30000000-0000-4000-8000-0000000000b1';
select pg_temp.sign_in('a1');
select is(pg_temp.found(pg_temp.a(), '贴片机'), '贴片机', 'a Chinese title is found');
select pg_temp.sign_in('b1');
select is(pg_temp.found(pg_temp.b(), 'B approved'), 'none', 'an archived product does not count');

select * from finish();
rollback;
