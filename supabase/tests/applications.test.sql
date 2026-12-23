begin;
\ir fixtures.psql
select no_plan();
-- a1 owns approved A, b1 owns approved B, d1 and d2 have no company, e1 is admin.
-- d2 never confirmed an address.
update auth.users set email_confirmed_at = now() where id::text like '00000000-0000-4000-8000-%' and email <> 'buyer-2@example.test';
create function pg_temp.mine() returns uuid language sql security definer as $$
  select organization_id from public.organization_members where user_id = '00000000-0000-4000-8000-0000000000d1' $$;
create function pg_temp.details(extra jsonb default '{}') returns jsonb language sql as $$
  select '{"name":"New Works","country_code":"CN","contact_name":"Wei Li","contact_phone":"+86 755 1234 5678","registration_number":"9144-0300 ma5x"}'::jsonb || extra $$;
create function pg_temp.file(n int, kind text default 'webp') returns text language sql as $$
  select pg_temp.mine() || '/60000000-0000-4000-8000-' || lpad(n::text, 12, '0') || '.' || kind $$;
create function pg_temp.upload(path text) returns void language sql as $$
  insert into storage.objects (bucket_id, name) values ('supplier-files', path) $$;
create function pg_temp.seen() returns timestamptz language sql security definer as $$
  select updated_at from public.organizations where id = pg_temp.mine() $$;
grant execute on function pg_temp.mine(), pg_temp.details(jsonb), pg_temp.file(int, text), pg_temp.upload(text), pg_temp.seen() to anon, authenticated;

-- Drafts
select pg_temp.sign_out();
select throws_ok($$select public.save_company(null, pg_temp.details())$$, '42501', null, 'a visitor cannot apply');
select pg_temp.sign_in('d2');
select throws_ok($$select public.save_company(null, pg_temp.details())$$, '42501', 'Sign in with a confirmed email address first', 'an unconfirmed email cannot apply');
select pg_temp.sign_in('d1');
select throws_ok($$select public.register_company('Old way', '', '', '')$$, '42501', null, 'the earlier registration without details is closed');
select throws_ok($$select public.save_company(null, '{"country_code":"CN"}')$$, '23514', 'Enter the company name', 'a draft needs a name');
select lives_ok($$select public.save_company(null, '{"name":"New Works","country_code":"CN"}')$$, 'an unfinished draft can be saved');
select results_eq($$select o.status::text, d.company_email, d.company_email_verified_at is not null, d.show_email, d.show_phone
  from public.organizations o join public.organization_details d on d.organization_id = o.id where o.id = pg_temp.mine()$$,
  $$values ('draft', 'buyer-1@example.test', true, false, false)$$, 'the confirmed address is the company email, and nothing is public');
select throws_ok($$select public.save_company(null, pg_temp.details())$$, '23514', null, 'one open application per person');
select is(public.company_gaps(pg_temp.mine()), array['Contact person''s full name', 'Company registration number', 'Contact phone number'], 'what is missing is listed');
select throws_ok($$select public.submit_company(pg_temp.mine())$$, '23514', null, 'an unfinished draft cannot be submitted');
select throws_ok($$insert into public.listings (organization_id, category_id, slug, title, condition, description, country_code)
  values (pg_temp.mine(), '20000000-0000-4000-8000-000000000001', 'too-soon', 'Too soon', 'new', 'x', 'CN')$$, '42501', null, 'no listings before approval');
select throws_ok($$select public.save_company(pg_temp.mine(), pg_temp.details('{"contact_phone":"call me"}'))$$, '23514', null, 'a phone number must look like one');
select throws_ok($$select public.save_company(pg_temp.mine(), pg_temp.details('{"registration_number":"--"}'))$$, '23514', null, 'so must a registration number');
select throws_ok($$update public.organization_details set registration_number = 'X123'$$, '42501', null, 'details cannot be written directly');
select throws_ok($$update public.organizations set status = 'pending' where id = pg_temp.mine()$$, '42501', null, 'nor the status');
select lives_ok($$select public.save_company(pg_temp.mine(), pg_temp.details())$$, 'the draft can be completed');

-- Who sees a draft
select pg_temp.sign_out();
select is_empty($$select 1 from public.organizations where id = pg_temp.mine()$$, 'visitors do not see a draft');
select throws_ok($$select 1 from public.organization_details$$, '42501', null, 'or private details of anyone');
select pg_temp.sign_in('a1');
select is_empty($$select 1 from public.organizations where id = pg_temp.mine()$$, 'nor does another supplier');
select is_empty($$select 1 from public.organization_details$$, 'or its details');
select throws_ok($$select public.save_company(pg_temp.mine(), pg_temp.details())$$, '42501', null, 'or change it');
select throws_ok($$select public.submit_company(pg_temp.mine())$$, '42501', null, 'or submit it');
select throws_ok($$select public.company_gaps(pg_temp.mine())$$, '42501', null, 'or ask what is missing');

-- Files and links
select throws_ok($$select pg_temp.upload(pg_temp.file(1))$$, '42501', null, 'another supplier cannot upload here');
select pg_temp.sign_in('d1');
select lives_ok($$select pg_temp.upload(pg_temp.file(n)) from generate_series(1, 2) n$$, 'an applicant can upload');
select throws_ok($$select pg_temp.upload(pg_temp.mine() || '/x.html')$$, '42501', null, 'but only under the expected names');
select throws_ok($$insert into public.organization_files (organization_id, kind, path, title, wants_public) values (pg_temp.mine(), 'license', pg_temp.file(1), 'License', true)$$, '23514', null, 'a license can never be public');
select throws_ok($$insert into public.organization_files (organization_id, kind, path, title, wants_public) values (pg_temp.mine(), 'document', pg_temp.file(1), 'Papers', true)$$, '23514', null, 'nor a supporting document');
select throws_ok($$insert into public.organization_files (organization_id, kind, path, title) values (pg_temp.mine(), 'photo', pg_temp.file(1, 'pdf'), 'x')$$, '23514', null, 'a photo is a picture');
select throws_ok($$insert into public.organization_files (organization_id, kind, path, title) values (pg_temp.mine(), 'photo', '10000000-0000-4000-8000-00000000000a/60000000-0000-4000-8000-000000000001.webp', 'x')$$, '23514', null, 'in the company''s own folder');
select throws_ok($$insert into public.organization_files (organization_id, kind, path, title, review_status) values (pg_temp.mine(), 'photo', pg_temp.file(1), 'x', 'approved')$$, '42501', null, 'nobody approves their own file');
select lives_ok($$insert into public.organization_files (organization_id, kind, path, title, wants_public) values
  (pg_temp.mine(), 'photo', pg_temp.file(1), 'Hall', true), (pg_temp.mine(), 'license', pg_temp.file(2), 'License', false)$$, 'files are added');
select throws_ok($$update public.organization_files set title = 'Other'$$, '42501', null, 'a file cannot be renamed after review');
select throws_ok($$select pg_temp.upload(pg_temp.file(1))$$, '42501', null, 'or replaced by another upload');
select throws_ok($$insert into public.organization_links (organization_id, platform, url) values (pg_temp.mine(), 'website', 'javascript:alert(1)')$$, '23514', null, 'links must be https');
select lives_ok($$insert into public.organization_links (organization_id, platform, url, wants_public) values (pg_temp.mine(), 'website', 'https://works.example/', true)$$, 'a link is added');
select lives_ok($$insert into public.organization_links (organization_id, platform, url) select pg_temp.mine(), 'other', 'https://works.example/' || n from generate_series(1, 7) n$$, 'up to 8');
select throws_ok($$insert into public.organization_links (organization_id, platform, url) values (pg_temp.mine(), 'other', 'https://works.example/9')$$, '23514', null, 'and no more');
select pg_temp.sign_in('b1');
select is_empty($$select 1 from public.organization_files$$, 'another supplier sees no files');
select is_empty($$select 1 from storage.objects where bucket_id = 'supplier-files'$$, 'nor the stored ones');
select is(pg_temp.affected($$delete from public.organization_links$$), 0::bigint, 'and cannot remove links');

-- License rule: only for later applications
select throws_ok($$select public.admin_require_license(true, 'x')$$, '42501', null, 'suppliers cannot change the rule');
select pg_temp.sign_in('e1', 'aal1');
select throws_ok($$select public.admin_require_license(true, 'x')$$, '42501', null, 'nor an admin without the code');
select pg_temp.sign_in('e1');
select throws_ok($$select public.admin_review_company(pg_temp.mine(), 'approve', 'x', pg_temp.seen())$$, '23514', null, 'a draft cannot be approved');
select lives_ok($$select public.admin_require_license(true, 'New policy')$$, 'an admin can require a license');
select is((select reason from public.admin_audit_events where entity_type = 'setting' order by id desc limit 1), 'New policy', 'with the reason on record');
select pg_temp.sign_in('c1');
select public.withdraw_company('10000000-0000-4000-8000-00000000000c');
select lives_ok($$select public.save_company('10000000-0000-4000-8000-00000000000c', pg_temp.details('{"name":"Test C"}'))$$, 'an admin-made company can be completed by its owner');
select is(public.company_gaps('10000000-0000-4000-8000-00000000000c'), array['Business license'], 'a later application needs the license');
select pg_temp.sign_in('d1');
delete from public.organization_files where kind = 'license';
select is(public.company_gaps(pg_temp.mine()), '{}'::text[], 'an earlier one does not');

-- Submit, lock, withdraw
select lives_ok($$select public.submit_company(pg_temp.mine())$$, 'a complete draft is submitted');
select is((select status::text from public.organizations where id = pg_temp.mine()), 'pending', 'and waits for review');
select throws_ok($$select public.save_company(pg_temp.mine(), pg_temp.details())$$, '42501', null, 'it is locked during review');
select throws_ok($$update public.organizations set summary = 'x' where id = pg_temp.mine()$$, '42501', null, 'directly too');
select throws_ok($$insert into public.organization_links (organization_id, platform, url) values (pg_temp.mine(), 'other', 'https://late.example/')$$, '42501', null, 'also its links');
select throws_ok($$select pg_temp.upload(pg_temp.file(5))$$, '42501', null, 'and uploads');
select is(pg_temp.affected($$delete from public.organization_files$$), 0::bigint, 'and removals');
select lives_ok($$select public.withdraw_company(pg_temp.mine())$$, 'it can be withdrawn');
select lives_ok($$select public.submit_company(pg_temp.mine())$$, 'and sent again');
select pg_temp.sign_out();
select is_empty($$select 1 from public.organizations where id = pg_temp.mine()$$, 'a pending company is private');

-- Review
select pg_temp.sign_in('a1');
select throws_ok($$select public.admin_review_company(pg_temp.mine(), 'approve', 'x', pg_temp.seen())$$, '42501', null, 'a supplier cannot review');
select pg_temp.sign_in('e1');
select throws_ok($$select public.admin_review_company(pg_temp.mine(), 'request_changes', ' ', pg_temp.seen())$$, '23514', null, 'asking for changes needs a reason');
select throws_ok($$select public.admin_review_company(pg_temp.mine(), 'approve', 'x', '2020-01-01')$$, '23514', null, 'a version that changed is not approved unseen');
select lives_ok($$select public.admin_review_company(pg_temp.mine(), 'request_changes', 'Add the address', pg_temp.seen())$$, 'an admin asks for changes');
select throws_ok($$select public.admin_review_company(pg_temp.mine(), 'approve', 'x', pg_temp.seen())$$, '23514', null, 'and waits for them');
select pg_temp.sign_in('d1');
select results_eq($$select decision, reason from public.moderation_decisions where organization_id = pg_temp.mine()$$, $$values ('changes_requested', 'Add the address')$$, 'the applicant reads the message');
select lives_ok($$select public.save_company(pg_temp.mine(), pg_temp.details('{"business_address":"1 Mill Road","show_phone":true}'))$$, 'makes the change');
select lives_ok($$select public.submit_company(pg_temp.mine())$$, 'and sends it again');
select is((select approved_at from public.organizations where id = pg_temp.mine()), null, 'there is no approval date yet');
select pg_temp.sign_in('e1');
select lives_ok($$select public.admin_review_company(pg_temp.mine(), 'approve', 'Checked', pg_temp.seen())$$, 'an admin approves');
select isnt((select approved_at from public.organizations where id = pg_temp.mine()), null, 'the server sets the date');

-- The public profile
select pg_temp.sign_out();
select is((select name from public.organizations where id = pg_temp.mine()), 'New Works', 'the company is public');
select is_empty($$select id from public.organization_files$$, 'a file waits for its own approval');
select is_empty($$select id from public.organization_links$$, 'so does a link');
select results_eq($$select * from public.company_contact(pg_temp.mine())$$, $$values (null::text, '+86 755 1234 5678')$$, 'only the contact the company switched on is shown');
select is_empty($$select * from public.company_contact('10000000-0000-4000-8000-00000000000a')$$, 'and nothing by default');
select throws_ok($$select review_note from public.organization_files$$, '42501', null, 'visitors cannot read review notes');
select pg_temp.sign_in('e1');
select throws_ok($$select public.admin_review_item('file', (select id from public.organization_files where kind = 'photo'), false, '')$$, '23514', null, 'a refusal needs a reason');
select lives_ok($$select public.admin_review_item('file', (select id from public.organization_files where kind = 'photo'), true, '')$$, 'an admin approves the photo');
select lives_ok($$select public.admin_review_item('link', (select id from public.organization_links where wants_public), true, '')$$, 'and the link');
select throws_ok($$select public.admin_review_item('link', (select id from public.organization_links where not wants_public limit 1), true, '')$$, '23514', null, 'but not one the supplier keeps private');
select pg_temp.sign_out();
select is((select string_agg(title, ',') from public.organization_files), 'Hall', 'visitors see the approved photo');
select is((select count(*) from storage.objects where bucket_id = 'supplier-files'), 1::bigint, 'and only its file');
select is((select string_agg(url, ',') from public.organization_links), 'https://works.example/', 'and the approved link');
select pg_temp.sign_in('d1');
select throws_ok($$select public.admin_review_item('file', (select id from public.organization_files), true, '')$$, '42501', null, 'a supplier cannot approve');
update public.organization_files set wants_public = false where kind = 'photo';
update public.organization_files set wants_public = true where kind = 'photo';
select is((select review_status from public.organization_files where kind = 'photo'), 'pending', 'asking again means a new review');
select pg_temp.sign_out();
select is_empty($$select id from public.organization_files$$, 'and it is hidden until then');

-- After approval
select pg_temp.sign_in('d1');
select throws_ok($$select public.save_company(pg_temp.mine(), pg_temp.details('{"name":"Other name"}'))$$, '42501', null, 'the approved name stays');
select throws_ok($$select public.save_company(pg_temp.mine(), pg_temp.details('{"registration_number":"ZZZ999"}'))$$, '42501', null, 'and the number');
select lives_ok($$select public.save_company(pg_temp.mine(), pg_temp.details('{"contact_name":"New Person"}'))$$, 'the contact may change');
select lives_ok($$insert into public.listings (organization_id, category_id, slug, title, condition, description, country_code)
  values (pg_temp.mine(), '20000000-0000-4000-8000-000000000001', 'first-machine', 'First machine', 'new', 'x', 'CN')$$, 'the supplier can add a listing');
select throws_ok($$update public.listings set status = 'approved' where slug = 'first-machine'$$, '42501', null, 'which needs its own approval');
select pg_temp.sign_out();
select is_empty($$select 1 from public.listings where slug = 'first-machine'$$, 'and is private until then');
set local role postgres;
insert into public.organization_files (organization_id, kind, path, title) values ('10000000-0000-4000-8000-00000000000c', 'license', '10000000-0000-4000-8000-00000000000c/60000000-0000-4000-8000-000000000001.pdf', 'License');
select pg_temp.sign_in('c1');
select throws_ok($$select public.submit_company('10000000-0000-4000-8000-00000000000c')$$, '23514', 'A company with this registration number is already on SourcingMachines', 'the same number, written differently or not, is refused');
select lives_ok($$select public.save_company('10000000-0000-4000-8000-00000000000c', pg_temp.details('{"registration_number":"91440300MA5X","country_code":"DE"}'))$$, 'another country has its own numbers');
select lives_ok($$select public.submit_company('10000000-0000-4000-8000-00000000000c')$$, 'so that is accepted');

-- Suspension hides everything
select pg_temp.sign_in('e1');
select public.admin_review_item('file', (select id from public.organization_files where kind = 'photo'), true, '');
select public.admin_review_company(pg_temp.mine(), 'suspend', 'Complaint', pg_temp.seen());
select pg_temp.sign_out();
select is_empty($$select id from public.organization_files$$, 'a suspended company shows no files');
select is_empty($$select * from public.company_contact(pg_temp.mine())$$, 'and no contact');
select pg_temp.sign_in('d1');
select throws_ok($$select public.save_company(pg_temp.mine(), pg_temp.details())$$, '42501', null, 'and cannot be edited');

-- Favorites and follows
select pg_temp.sign_out();
select throws_ok($$insert into public.supplier_favorites (organization_id) values ('10000000-0000-4000-8000-00000000000a')$$, '42501', null, 'visitors have no favorites');
select pg_temp.sign_in('d2');
select lives_ok($$insert into public.supplier_favorites (organization_id) values ('10000000-0000-4000-8000-00000000000a')$$, 'a buyer saves a supplier');
select throws_ok($$insert into public.supplier_favorites (organization_id) values ('10000000-0000-4000-8000-00000000000a')$$, '23505', null, 'once');
select lives_ok($$insert into public.supplier_follows (organization_id) values ('10000000-0000-4000-8000-00000000000a')$$, 'and follows it separately');
select throws_ok($$insert into public.supplier_follows (organization_id) values (pg_temp.mine())$$, '42501', null, 'not a company that is not public');
select throws_ok($$insert into public.supplier_follows (organization_id, user_id) values ('10000000-0000-4000-8000-00000000000b', '00000000-0000-4000-8000-0000000000d1')$$, '42501', null, 'not for somebody else');
select pg_temp.sign_in('a1');
select is_empty($$select 1 from public.supplier_favorites union all select 1 from public.supplier_follows$$, 'the supplier does not see who did');
select throws_ok($$insert into public.supplier_follows (organization_id) values ('10000000-0000-4000-8000-00000000000a')$$, '42501', null, 'or follow itself');
select pg_temp.sign_in('e1');
select is_empty($$select 1 from public.supplier_favorites union all select 1 from public.supplier_follows$$, 'nor does an admin');
select pg_temp.sign_in('d2');
select is(pg_temp.affected($$delete from public.supplier_favorites$$), 1::bigint, 'it can be undone');
select is((select count(*) from public.supplier_follows), 1::bigint, 'without touching the other list');

select * from finish();
rollback;
