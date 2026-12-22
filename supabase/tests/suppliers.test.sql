begin;
\ir fixtures.psql
select no_plan();

-- Visitor
select pg_temp.sign_out();
select results_eq($$select slug from public.listings where slug like 'test-%' order by 1$$,
  array['test-a-approved', 'test-b-approved'], 'visitors see approved listings only');
select results_eq($$select path from public.listing_images where path like 'test/%'$$,
  array['test/a1.webp'], 'visitors see images of approved listings only');
select results_eq($$select slug from public.organizations where slug like 'test-%' order by 1$$,
  array['test-a', 'test-b'], 'visitors see approved companies only');
select throws_ok('select * from public.rfqs', '42501', null, 'visitors cannot read quote requests');
select throws_ok('select * from public.profiles', '42501', null, 'visitors cannot read profiles');

-- Supplier A
select pg_temp.sign_in('a1');
select results_eq($$select slug from public.listings where slug like 'test-%' order by 1$$,
  array['test-a-approved', 'test-a-draft', 'test-b-approved'], 'a supplier also sees its own drafts, not B''s');
select is(pg_temp.affected($$update public.listings set title = 'Hacked' where slug like 'test-b-%'$$), 0::bigint,
  'A cannot edit B''s listings');
select is(pg_temp.affected($$update public.organizations set summary = 'Hacked' where slug = 'test-b'$$), 0::bigint,
  'A cannot edit B''s company');
select is_empty($$select 1 from public.organization_members where organization_id = '10000000-0000-4000-8000-00000000000b'$$,
  'A cannot see B''s members');
select throws_ok(
  $$insert into public.listings (organization_id, category_id, slug, title, condition, description, country_code)
    values ('10000000-0000-4000-8000-00000000000b', '20000000-0000-4000-8000-000000000001', 'test-x', 'Fake', 'new', 'x', 'CN')$$,
  '42501', null, 'A cannot add a listing to B');
select lives_ok(
  $$insert into public.listings (organization_id, category_id, slug, title, condition, description, country_code)
    values ('10000000-0000-4000-8000-00000000000a', '20000000-0000-4000-8000-000000000001', 'test-new', 'Mine', 'new', 'x', 'CN')$$,
  'A can add its own listing');
select is((select status::text from public.listings where slug = 'test-new'), 'draft', 'a new listing is a draft');
select throws_ok(
  $$update public.listings set status = 'approved' where slug = 'test-new'$$, '42501', null, 'A cannot approve its own listing');
select throws_ok(
  $$update public.listings set organization_id = '10000000-0000-4000-8000-00000000000b' where slug = 'test-new'$$,
  '42501', null, 'A cannot move a listing to another company');
select throws_ok(
  $$update public.listings set title = 'Changed after review' where slug = 'test-a-approved'$$, '42501', null,
  'an approved listing cannot be edited in place');
select throws_ok(
  $$update public.listings set title = 'Sneaky', status = 'draft' where slug = 'test-a-approved'$$, '42501', null,
  'not even while moving it to draft');
select lives_ok($$update public.listings set status = 'submitted', title = 'Final' where slug = 'test-a-draft'$$,
  'A can finish and submit a draft');
select throws_ok('delete from public.listings', '42501', null, 'suppliers cannot delete listings');

-- Images
select lives_ok(
  $$insert into public.listing_images (listing_id, path, alt_text)
    select id, '10000000-0000-4000-8000-00000000000a/' || id || '/60000000-0000-4000-8000-000000000001.webp', 'x'
    from public.listings where slug = 'test-new'$$,
  'A can add an image to its draft');
select throws_ok(
  $$insert into public.listing_images (listing_id, path, alt_text)
    select id, '10000000-0000-4000-8000-00000000000b/1.webp', 'x' from public.listings where slug = 'test-new'$$,
  '42501', null, 'image paths must be in the supplier''s own folder');
select throws_ok(
  $$insert into public.listing_images (listing_id, path, alt_text)
    values ('30000000-0000-4000-8000-0000000000a1', '10000000-0000-4000-8000-00000000000a/2.webp', 'x')$$,
  '42501', null, 'images of an approved listing are locked');
select is(pg_temp.affected($$delete from public.listing_images where path in ('test/a1.webp', 'test/b2.webp')$$), 0::bigint,
  'A cannot remove locked images or B''s images');

-- Company
select lives_ok($$update public.organizations set summary = 'New text' where slug = 'test-a'$$, 'A can edit its summary');
select throws_ok($$update public.organizations set name = 'Famous Brand' where slug = 'test-a'$$, '42501', null,
  'an approved company cannot rename itself');
select throws_ok($$select public.review_organization('10000000-0000-4000-8000-00000000000a', 'suspended', 'x')$$,
  '42501', null, 'suppliers cannot use admin review');
select is_empty('select 1 from public.admin_audit_events', 'suppliers cannot read the audit log');

-- Pending supplier C
select pg_temp.sign_in('c1');
select throws_ok($$update public.organizations set status = 'approved' where slug = 'test-c'$$, '42501', null,
  'a pending company cannot approve itself');
select throws_ok(
  $$insert into public.listings (organization_id, category_id, slug, title, condition, description, country_code)
    values ('10000000-0000-4000-8000-00000000000c', '20000000-0000-4000-8000-000000000001', 'test-c1', 'Early', 'new', 'x', 'CN')$$,
  '42501', null, 'a pending company cannot add listings');
select throws_ok(
  $$insert into public.organization_members (organization_id, user_id)
    values ('10000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-0000000000c1')$$,
  '42501', null, 'users cannot add themselves to a company');
select throws_ok($$insert into private.admins values ('00000000-0000-4000-8000-0000000000c1')$$, '42501', null,
  'users cannot make themselves admin');

select * from finish();
rollback;
