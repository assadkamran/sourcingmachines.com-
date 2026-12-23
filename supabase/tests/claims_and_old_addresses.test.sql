begin;
\ir fixtures.psql
select no_plan();
update auth.users set email_confirmed_at = now() where id::text like '00000000-0000-4000-8000-%' and email <> 'supplier-b@example.test';
-- D: made by an admin, with a listing and a request, and nobody in it.
insert into public.organizations (id, slug, name, status) values
  ('10000000-0000-4000-8000-00000000000d', 'test-d', 'Test D', 'pending');
insert into public.listings (id, organization_id, category_id, slug, title, condition, description, country_code, status) values
  ('30000000-0000-4000-8000-0000000000d1', '10000000-0000-4000-8000-00000000000d', '20000000-0000-4000-8000-000000000001', 'test-d-1', 'D one', 'new', 'x', 'CN', 'draft');
\set D '''10000000-0000-4000-8000-00000000000d'''
create temp table codes (n int, code text);
grant all on codes to authenticated;

-- Approval date
select is((select approved_at from public.organizations where id = :D), null, 'a pending company has no date');
select pg_temp.sign_in('e1');
select public.admin_set_organization_status(:D, 'approve', 'Checked');
select isnt((select approved_at from public.organizations where id = :D), null, 'approval sets the date');
select is((select count(*) from public.admin_audit_events where entity_id = :D and action = 'approve'), 1::bigint, 'and is one entry in the audit log');
select throws_ok($$update public.organizations set approved_at = now() where slug = 'test-d'$$, '42501', null, 'an admin cannot edit the date');
select pg_temp.sign_in('a1');
select throws_ok($$update public.organizations set approved_at = now() where slug = 'test-a'$$, '42501', null, 'nor can an owner');
set local role postgres;
update public.organizations set approved_at = '2026-01-02' where id = :D;
select isnt((select approved_at from public.organizations where id = :D), '2026-01-02'::timestamptz, 'a date once set stays');
insert into public.organizations (slug, name, status, is_demo) values ('test-demo', 'Demo', 'approved', true);
select is((select approved_at from public.organizations where slug = 'test-demo'), null, 'a demo company gets no date');
update public.listings set status = 'approved' where slug = 'test-d-1';
insert into public.rfqs (listing_id, buyer_id, quantity, destination_country, target_timeline, message) values
  ('30000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000d1', 1, 'DE', 'Q2', 'before the claim');
create temp table before_claim as select o.approved_at, (select jsonb_agg(l order by l.id) from public.listings l where l.organization_id = o.id) as listings,
  (select jsonb_agg(r order by r.id) from public.rfqs r where r.organization_id = o.id) as rfqs from public.organizations o where o.id = :D;

-- Who can invite
select pg_temp.sign_out();
select throws_ok($$select public.claim_company('x')$$, '42501', null, 'visitors cannot claim');
select pg_temp.sign_in('a1');
select throws_ok($$select public.admin_invite_owner('10000000-0000-4000-8000-00000000000d', 'x@example.test', 'r')$$, '42501', 'Administrators only', 'a supplier cannot make a claim link');
select throws_ok($$select * from public.admin_owner_invite('10000000-0000-4000-8000-00000000000d')$$, '42501', null, 'or see one');
select throws_ok($$select public.admin_cancel_owner_invite('10000000-0000-4000-8000-00000000000d', 'r')$$, '42501', null, 'or cancel one');
select throws_ok('select * from private.company_claims', '42501', null, 'the table is out of reach');
select pg_temp.sign_in('e1', 'aal1');
select throws_ok($$select public.admin_invite_owner('10000000-0000-4000-8000-00000000000d', 'x@example.test', 'r')$$, '42501', null, 'an admin needs the authenticator code');
select pg_temp.sign_in('e1');
select throws_ok('select * from private.company_claims', '42501', null, 'the table is out of reach for an admin too');
select throws_ok($$select public.admin_invite_owner('10000000-0000-4000-8000-00000000000d', 'x@example.test', ' ')$$, '23514', null, 'a reason is needed');
select throws_ok($$select public.admin_invite_owner('10000000-0000-4000-8000-00000000000a', 'x@example.test', 'r')$$, '23514', 'This company already has an owner', 'a company with an owner cannot be given away');
insert into codes select 1, public.admin_invite_owner(:D, 'buyer-2@example.test', 'First try');
insert into codes select 2, public.admin_invite_owner(:D, ' Buyer-2@Example.test ', 'Lost the first');
select is((select email from public.admin_owner_invite(:D)), 'buyer-2@example.test', 'the admin sees who is invited');
set local role postgres;
select is_empty($$select 1 from private.company_claims c, codes where encode(c.token_hash, 'escape') like '%' || code || '%'$$, 'the code itself is not stored');
select is_empty($$select 1 from public.admin_audit_events e, codes where e::text like '%' || code || '%'$$, 'nor written to the audit log');

-- Who can claim
select pg_temp.sign_in('d2');
select throws_ok($$select public.claim_company((select code from codes where n = 1))$$, 'P0002', null, 'a replaced link is dead');
select throws_ok($$select public.claim_company('')$$, 'P0002', null, 'an empty code does nothing');
select throws_ok($$select public.claim_company(null)$$, 'P0002', null, 'nor does none');
select pg_temp.sign_in('d1');
select throws_ok($$select public.claim_company((select code from codes where n = 2))$$, 'P0002', null, 'the right code with another address is refused');
select pg_temp.sign_in('b1');
select throws_ok($$select public.claim_company((select code from codes where n = 2))$$, '42501', null, 'an unconfirmed address is refused');
select pg_temp.sign_in('e1');
select throws_ok($$select public.claim_company((select code from codes where n = 2))$$, '42501', null, 'an admin cannot claim');
set local role postgres;
update public.organizations set status = 'suspended' where id = :D;
select pg_temp.sign_in('d2');
select throws_ok($$select public.claim_company((select code from codes where n = 2))$$, 'P0002', null, 'a suspended company cannot be claimed');
set local role postgres;
update public.organizations set status = 'approved' where id = :D;
update private.company_claims set expires_at = now() - interval '1 minute';
select pg_temp.sign_in('d2');
select throws_ok($$select public.claim_company((select code from codes where n = 2))$$, 'P0002', null, 'an expired link is refused');
set local role postgres;
update private.company_claims set expires_at = now() + interval '1 day';
select pg_temp.sign_in('d2');
select is(public.claim_company((select code from codes where n = 2)), :D::uuid, 'the invited person can claim');
select throws_ok($$select public.claim_company((select code from codes where n = 2))$$, 'P0002', null, 'only once');
select is((select role::text from public.organization_members where organization_id = :D and user_id = auth.uid()), 'owner', 'and owns the company');
select is((select message from public.rfqs where organization_id = :D), 'before the claim', 'and sees its earlier requests');
set local role postgres;
select is_empty($$select approved_at, listings, rfqs from before_claim except
  select o.approved_at, (select jsonb_agg(l order by l.id) from public.listings l where l.organization_id = o.id),
    (select jsonb_agg(r order by r.id) from public.rfqs r where r.organization_id = o.id)
  from public.organizations o where o.id = '10000000-0000-4000-8000-00000000000d'$$, 'the claim changed no listing, request or date');
select results_eq($$select action from public.admin_audit_events where entity_id = '10000000-0000-4000-8000-00000000000d'
  and (action like 'owner%' or action like 'company%') order by id$$,
  array['owner_invited', 'owner_invited', 'company_claimed'], 'every step is recorded');

-- Cancelling, and an owner who arrives another way
delete from public.organization_members where organization_id = :D;
select pg_temp.sign_in('e1');
insert into codes select 3, public.admin_invite_owner(:D, 'buyer-2@example.test', 'Again');
select lives_ok($$select public.admin_cancel_owner_invite('10000000-0000-4000-8000-00000000000d', 'Wrong person')$$, 'an admin can cancel');
select throws_ok($$select public.admin_cancel_owner_invite('10000000-0000-4000-8000-00000000000d', 'Twice')$$, 'P0002', null, 'once');
insert into codes select 4, public.admin_invite_owner(:D, 'buyer-2@example.test', 'And again');
select public.admin_set_member(:D, 'buyer-1@example.test', 'owner', 'Added directly');
select public.admin_remove_member(:D, '00000000-0000-4000-8000-0000000000d1', 'Removed');
select pg_temp.sign_in('d2');
select throws_ok($$select public.claim_company((select code from codes where n = 3))$$, 'P0002', null, 'a cancelled link is dead');
select throws_ok($$select public.claim_company((select code from codes where n = 4))$$, 'P0002', null, 'a link does not come back to life when an owner leaves');

-- Old addresses
select pg_temp.sign_in('e1');
update public.listings set slug = 'test-a-renamed' where slug = 'test-a-approved';
update public.listings set slug = 'test-a-third' where slug = 'test-a-renamed';
update public.listings set slug = 'test-a-draft-renamed' where slug = 'test-a-draft';
update public.categories set slug = 'test-category-renamed' where slug = 'test-category';
select pg_temp.sign_out();
select is(public.current_slug('listing', 'test-a-approved'), 'test-a-third', 'the first address leads straight to the latest');
select is(public.current_slug('listing', 'test-a-renamed'), 'test-a-third', 'and so does the second');
select is(public.current_slug('category', 'test-category'), 'test-category-renamed', 'a category too');
select is(public.current_slug('organization', 'test-a-approved'), null, 'kinds are not mixed');
select is(public.current_slug('listing', 'test-a-draft'), null, 'an address that was never public is not kept');
select throws_ok('select * from private.slug_history', '42501', null, 'the list is out of reach');
select pg_temp.sign_in('a1');
select throws_ok($$insert into public.listings (organization_id, category_id, slug, title, condition, description, country_code)
  values ('10000000-0000-4000-8000-00000000000a', '20000000-0000-4000-8000-000000000001', 'test-a-approved', 'Taking it', 'new', 'x', 'CN')$$,
  '23505', null, 'another listing cannot take an old address');
set local role postgres;
update public.listings set status = 'suspended' where slug = 'test-a-third';
select pg_temp.sign_out();
select is(public.current_slug('listing', 'test-a-approved'), null, 'a suspended listing is not revealed');
set local role postgres;
update public.listings set status = 'approved' where slug = 'test-a-third';
update public.organizations set status = 'suspended' where slug = 'test-a';
select is(public.current_slug('listing', 'test-a-approved'), null, 'nor one of a suspended company');
update public.organizations set status = 'approved' where slug = 'test-a';
update public.organizations set slug = 'test-a-company' where slug = 'test-a';
select is(public.current_slug('organization', 'test-a'), 'test-a-company', 'a company keeps its old address');
update public.listings set slug = 'test-a-approved' where slug = 'test-a-third';
select is(public.current_slug('listing', 'test-a-approved'), null, 'a restored address is current, so it does not redirect');
select is(public.current_slug('listing', 'test-a-third'), 'test-a-approved', 'and the one in between leads to it');
select pg_temp.sign_in('d1');
select public.save_company(null, '{"name":"Test A","summary":"","city":"","country_code":"CN"}');
select ok((select o.slug from public.organizations o join public.organization_members m on m.organization_id = o.id where m.user_id = auth.uid()) ~ '^test-a-[0-9a-f]{6}$', 'a new company does not get an old address');

select * from finish();
rollback;
