begin;
\ir fixtures.psql
select no_plan();
-- a1 owns A, d1 becomes a plain member of A, b1 owns B, c1 owns pending C, e1 is admin.
insert into public.organization_members (organization_id, user_id, role) values
  ('10000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-0000000000d1', 'member');
insert into public.categories (id, slug, name, is_active) values
  ('20000000-0000-4000-8000-000000000002', 'test-off', 'Off', false);
create function pg_temp.file(org text, listing text, n int) returns text language sql as $$
  select '10000000-0000-4000-8000-00000000000' || org || '/30000000-0000-4000-8000-0000000000' || listing
    || '/60000000-0000-4000-8000-' || lpad(n::text, 12, '0') || '.webp' $$;
create function pg_temp.upload(path text) returns void language sql as $$
  insert into storage.objects (bucket_id, name) values ('listing-images', path) $$;
grant execute on function pg_temp.file(text, text, int), pg_temp.upload(text) to anon, authenticated;

-- A plain member works with listings
select pg_temp.sign_in('d1');
select lives_ok($$insert into public.listings (organization_id, category_id, slug, title, condition, description, country_code)
  values ('10000000-0000-4000-8000-00000000000a', '20000000-0000-4000-8000-000000000001', 'test-member', 'By member', 'new', 'x', 'CN')$$,
  'a member can add a listing for their company');
select throws_ok($$insert into public.listings (organization_id, category_id, slug, title, condition, description, country_code)
  values ('10000000-0000-4000-8000-00000000000b', '20000000-0000-4000-8000-000000000001', 'test-m2', 'Not mine', 'new', 'x', 'CN')$$,
  '42501', null, 'but not for another company');
select throws_ok($$insert into public.listings (organization_id, category_id, slug, title, condition, description, country_code)
  values ('10000000-0000-4000-8000-00000000000a', '20000000-0000-4000-8000-000000000002', 'test-m3', 'Off', 'new', 'x', 'CN')$$,
  '23514', 'Choose a category from the list', 'an inactive category is refused');
select throws_ok($$update public.listings set category_id = '20000000-0000-4000-8000-000000000002' where slug = 'test-member'$$,
  '23514', null, 'also when editing');
select throws_ok($$insert into public.listings (organization_id, category_id, slug, title, condition, description, country_code, status)
  values ('10000000-0000-4000-8000-00000000000a', '20000000-0000-4000-8000-000000000001', 'test-m4', 'Live', 'new', 'x', 'CN', 'approved')$$,
  '42501', null, 'a listing cannot be created as published');
select throws_ok($$select public.admin_review_listing('30000000-0000-4000-8000-0000000000a2', 'publish', 'me', now())$$,
  '42501', null, 'suppliers cannot use the review function');
select is_empty('select 1 from public.listing_authorship', 'suppliers cannot read who edited');

-- Files
select lives_ok($$select pg_temp.upload(pg_temp.file('a', 'a2', 1))$$, 'a member can upload to a draft');
select throws_ok($$select pg_temp.upload(pg_temp.file('a', 'a1', 2))$$, '42501', null, 'not to an approved listing');
select throws_ok($$select pg_temp.upload(pg_temp.file('b', 'b2', 2))$$, '42501', null, 'not to another company');
select throws_ok($$select pg_temp.upload(pg_temp.file('b', 'a2', 2))$$, '42501', null, 'not into another company''s folder');
select throws_ok($$select pg_temp.upload('10000000-0000-4000-8000-00000000000a/30000000-0000-4000-8000-0000000000a2/x.svg')$$, '42501', null, 'not under another kind of name');
select lives_ok($$insert into public.listing_images (listing_id, path, alt_text) values ('30000000-0000-4000-8000-0000000000a2', pg_temp.file('a', 'a2', 1), 'x')$$, 'and attach the photo');
select throws_ok($$insert into public.listing_images (listing_id, path, alt_text) select id, pg_temp.file('a', 'a2', 3), 'x' from public.listings where slug = 'test-member'$$,
  '42501', null, 'a photo must sit in its own listing''s folder');
select pg_temp.sign_in('b1');
select is((select count(*) from storage.objects where name = pg_temp.file('a', 'a2', 1)), 0::bigint, 'B cannot read A''s draft file');
select is(pg_temp.affected($$delete from public.listing_images where path = pg_temp.file('a', 'a2', 1)$$), 0::bigint, 'or remove the photo');
select pg_temp.sign_out();
select is((select count(*) from storage.objects where name = pg_temp.file('a', 'a2', 1)), 0::bigint, 'visitors cannot read a draft file');
select throws_ok($$select pg_temp.upload(pg_temp.file('a', 'a2', 4))$$, '42501', null, 'or upload');
select pg_temp.sign_in('c1');
select throws_ok($$select pg_temp.upload(pg_temp.file('a', 'a2', 4))$$, '42501', null, 'nor can an outsider');

-- Limits
set local role postgres;
select set_config('request.jwt.claims', '', true);
insert into public.listing_images (listing_id, path, alt_text)
  select '30000000-0000-4000-8000-0000000000a2', pg_temp.file('a', 'a2', n), 'x' from generate_series(20, 29) n;
insert into storage.objects (bucket_id, name) select 'listing-images', pg_temp.file('a', 'a2', n) from generate_series(20, 42) n;
select pg_temp.sign_in('a1');
select throws_ok($$insert into public.listing_images (listing_id, path, alt_text) values ('30000000-0000-4000-8000-0000000000a2', pg_temp.file('a', 'a2', 50), 'x')$$,
  '23514', 'A listing can have up to 12 photos', 'photos are limited');
select throws_ok($$select pg_temp.upload(pg_temp.file('a', 'a2', 51))$$, '42501', null, 'and so are files');

-- Submit, lock, review
select lives_ok($$update public.listings set title = 'Ready', status = 'submitted' where slug = 'test-a-draft'$$, 'save and submit in one step');
select throws_ok($$update public.listings set title = 'Swap' where slug = 'test-a-draft'$$, '42501', null, 'then details are locked');
select is(pg_temp.affected($$update public.listing_images set alt_text = 'swap' where listing_id = '30000000-0000-4000-8000-0000000000a2'$$), 0::bigint, 'and photos too');
select is((select count(*) from storage.objects where name = pg_temp.file('a', 'a2', 42)), 0::bigint, 'and files that are not attached');
select throws_ok($$update public.listings set status = 'approved' where slug = 'test-a-draft'$$, '42501', null, 'the owner cannot approve it');
select pg_temp.sign_in('e1');
select throws_ok($$select public.admin_review_listing('30000000-0000-4000-8000-0000000000a2', 'publish', 'ok', now() - interval '1 hour')$$,
  '23514', 'This listing changed after you opened it. Reload the page and check it again', 'an admin cannot approve a version they did not see');
select throws_ok($$select public.admin_review_listing('30000000-0000-4000-8000-0000000000a2', 'reject', ' ', (select updated_at from public.listings where slug = 'test-a-draft'))$$,
  '23514', null, 'a rejection needs a reason');
select lives_ok($$select public.admin_review_listing('30000000-0000-4000-8000-0000000000a2', 'reject', 'Add the year', (select updated_at from public.listings where slug = 'test-a-draft'))$$, 'an admin rejects with a reason');
select results_eq($$select updated_by from public.listing_authorship where listing_id = '30000000-0000-4000-8000-0000000000a2'$$,
  array['00000000-0000-4000-8000-0000000000e1'::uuid], 'the last editor is recorded');
select is((select organization_id from public.listings where slug = 'test-a-draft'), '10000000-0000-4000-8000-00000000000a'::uuid, 'and the owner is unchanged');
select results_eq($$select action, reason, actor_is_admin from public.admin_audit_events where entity_id = '30000000-0000-4000-8000-0000000000a2' order by id desc limit 1$$,
  $$values ('reject', 'Add the year', true)$$, 'the audit log has the admin action and reason');
select pg_temp.sign_in('d1');
select is((select reason from public.moderation_decisions where listing_id = '30000000-0000-4000-8000-0000000000a2'), 'Add the year', 'the supplier sees the reason');
select lives_ok($$update public.listings set year = 2020, status = 'submitted' where slug = 'test-a-draft'$$, 'and can fix it and send it again');

-- A suspended company keeps reading but cannot change anything
set local role postgres;
select set_config('request.jwt.claims', '', true);
update public.organizations set status = 'suspended' where slug = 'test-a';
select pg_temp.sign_in('a1');
select is(pg_temp.affected($$update public.listings set status = 'draft' where slug = 'test-member'$$), 0::bigint, 'a suspended company cannot change listings');
select throws_ok($$select pg_temp.upload(pg_temp.file('a', 'a2', 60))$$, '42501', null, 'or upload');

select * from finish();
rollback;
