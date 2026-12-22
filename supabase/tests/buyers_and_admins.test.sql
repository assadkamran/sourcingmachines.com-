begin;
\ir fixtures.psql
select no_plan();

-- Buyer 1
select pg_temp.sign_in('d1');
select results_eq('select message from public.rfqs', array['one'], 'a buyer sees only their own request');
select is((select count(*) from public.profiles), 1::bigint, 'a buyer sees only their own profile');
select is(pg_temp.affected($$update public.profiles set full_name = 'X' where id = '00000000-0000-4000-8000-0000000000d2'$$),
  0::bigint, 'a buyer cannot edit another profile');
select is(pg_temp.affected($$update public.rfqs set status = 'cancelled' where message = 'two'$$), 0::bigint,
  'a buyer cannot change another buyer''s request');
select throws_ok($$update public.rfqs set message = 'edited'$$, '42501', null, 'a sent request cannot be rewritten');
select throws_ok($$update public.rfqs set status = 'replied'$$, '42501', null, 'a buyer cannot fake a reply');
select lives_ok(
  $$insert into public.rfqs (listing_id, quantity, destination_country, target_timeline, message)
    values ('30000000-0000-4000-8000-0000000000b1', 3, 'US', 'May', 'new')$$, 'a buyer can send a request');
select results_eq(
  $$select organization_id::text, buyer_id::text, listing_title, status::text, reference ~ '^RFQ-[0-9A-F]{10}$'
    from public.rfqs where message = 'new'$$,
  $$values ('10000000-0000-4000-8000-00000000000b', '00000000-0000-4000-8000-0000000000d1', 'B approved', 'open', true)$$,
  'it is routed to the listing''s supplier with a reference number');
select throws_ok(
  $$insert into public.rfqs (listing_id, quantity, destination_country, target_timeline, message)
    values ('30000000-0000-4000-8000-0000000000b2', 1, 'US', 'May', 'x')$$, '42501', null,
  'requests need an approved listing');
select throws_ok(
  $$insert into public.rfq_messages (rfq_id, body) values ('40000000-0000-4000-8000-000000000002', 'x')$$,
  '42501', null, 'a buyer cannot write in another buyer''s conversation');
select throws_ok(
  $$insert into public.rfq_messages (rfq_id, kind, body, currency, price, valid_until, lead_time)
    values ('40000000-0000-4000-8000-000000000001', 'quote', 'x', 'USD', 1, current_date, 'now')$$,
  '23514', null, 'a buyer cannot send a quote');
select throws_ok($$insert into public.categories (slug, name) values ('mine', 'Mine')$$, '42501', null,
  'a buyer cannot add categories');

-- Supplier B must not see buyer 1's request to supplier A
select pg_temp.sign_in('b1');
select results_eq($$select message from public.rfqs order by 1$$, array['new', 'two'], 'B sees only requests sent to B');
select throws_ok(
  $$insert into public.rfq_messages (rfq_id, body) values ('40000000-0000-4000-8000-000000000001', 'x')$$,
  '42501', null, 'B cannot reply to A''s request');
select throws_ok(
  $$insert into public.rfqs (listing_id, quantity, destination_country, target_timeline, message)
    values ('30000000-0000-4000-8000-0000000000b1', 1, 'US', 'May', 'self')$$, '42501', null,
  'a supplier cannot request a quote from itself');

-- Supplier A replies
select pg_temp.sign_in('a1');
select throws_ok(
  $$insert into public.rfq_messages (rfq_id, kind, body, currency, price, valid_until, lead_time)
    values ('40000000-0000-4000-8000-000000000001', 'quote', 'x', 'USD', 1, current_date - 2, 'now')$$,
  '23514', null, 'a quote cannot already be expired');
select lives_ok(
  $$insert into public.rfq_messages (rfq_id, kind, body, currency, price, valid_until, lead_time)
    values ('40000000-0000-4000-8000-000000000001', 'quote', 'Our offer', 'USD', 9000, current_date + 30, '6 weeks')$$,
  'A can quote on its own request');
select is(pg_temp.affected($$update public.rfqs set status = 'closed'$$), 0::bigint, 'a supplier cannot change the request status');
select throws_ok('delete from public.rfq_messages', '42501', null, 'messages cannot be deleted');

select pg_temp.sign_in('d2');
select is_empty('select 1 from public.rfq_messages', 'buyer 2 cannot read buyer 1''s quote');
select pg_temp.sign_in('b1');
select is_empty('select 1 from public.rfq_messages', 'B cannot read A''s quote');

select pg_temp.sign_in('d1');
select results_eq($$select sender_party::text, price from public.rfq_messages$$, $$values ('supplier', 9000::numeric(14,2))$$,
  'the buyer can read the quote');
select is((select status::text from public.rfqs where message = 'one'), 'replied', 'the request is marked replied');
select lives_ok($$update public.rfqs set status = 'closed' where message = 'one'$$, 'the buyer can close it');
select throws_ok($$update public.rfqs set status = 'negotiating' where message = 'one'$$, '42501', null, 'closed is final');
select throws_ok(
  $$insert into public.rfq_messages (rfq_id, body) values ('40000000-0000-4000-8000-000000000001', 'late')$$,
  '42501', null, 'no messages after closing');
select throws_ok($$select public.review_listing('30000000-0000-4000-8000-0000000000b2', 'approved')$$, '42501', null,
  'a buyer cannot approve listings');

-- Admin
select pg_temp.sign_in('e1');
select is((select count(*) from public.rfqs where message in ('one', 'two', 'new')), 3::bigint, 'an admin can inspect requests');
select throws_ok(
  $$insert into public.rfq_messages (rfq_id, body) values ('40000000-0000-4000-8000-000000000002', 'x')$$,
  '42501', null, 'an admin cannot write in a conversation');
select throws_ok($$update public.listings set status = 'approved' where slug = 'test-b-submitted'$$, '42501', null,
  'an admin cannot change a status without the reason');
select throws_ok($$select public.review_listing('30000000-0000-4000-8000-0000000000b2', 'rejected', '  ')$$, '23514', null,
  'a rejection needs a reason');
select throws_ok($$select public.review_listing('30000000-0000-4000-8000-0000000000a2', 'suspended', 'x')$$, '23514', null,
  'a draft cannot be suspended');
select lives_ok($$select public.review_listing('30000000-0000-4000-8000-0000000000b2', 'rejected', 'Add a photo')$$, 'reject a listing');
select lives_ok($$select public.review_organization('10000000-0000-4000-8000-00000000000c', 'approved', 'Checked')$$, 'approve a company');
select lives_ok($$select public.review_organization('10000000-0000-4000-8000-00000000000b', 'suspended', 'Test')$$, 'suspend a company');
select results_eq(
  $$select actor_id::text, old_status, new_status from public.admin_audit_events
    where entity_id = '10000000-0000-4000-8000-00000000000b' order by id desc limit 1$$,
  $$values ('00000000-0000-4000-8000-0000000000e1', 'approved', 'suspended')$$, 'the audit log records who did it');
select lives_ok($$insert into public.categories (slug, name) values ('test-extra', 'Extra')$$, 'an admin can add a category');

-- Suspension takes effect at once
select pg_temp.sign_in('b1');
select results_eq($$select reason from public.moderation_decisions where listing_id is not null$$, array['Add a photo'],
  'the supplier can read the rejection reason');
select is_empty('select 1 from public.rfqs', 'a suspended supplier loses access to requests');
select pg_temp.sign_out();
select is_empty($$select 1 from public.listings where slug like 'test-b-%'$$, 'its listings disappear from the public site');
select pg_temp.sign_in('a1');
select is_empty('select 1 from public.moderation_decisions', 'A cannot read decisions about B');

select * from finish();
rollback;
