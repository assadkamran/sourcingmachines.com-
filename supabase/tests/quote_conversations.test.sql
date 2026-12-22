begin;
\ir fixtures.psql
select no_plan();
-- d1 asked A (request 1), d2 asked B (request 2). d2 is also a plain member of A.
insert into public.organization_members (organization_id, user_id, role) values
  ('10000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-0000000000d2', 'member');
update public.profiles set full_name = 'Dana', company_name = 'Dana GmbH', country_code = 'DE' where id = '00000000-0000-4000-8000-0000000000d1';
create function pg_temp.r(n int) returns uuid language sql as $$ select ('40000000-0000-4000-8000-00000000000' || n)::uuid $$;
create function pg_temp.quote(n int, amount numeric, until date) returns void language sql as $$
  insert into public.rfq_messages (rfq_id, kind, body, currency, price, valid_until, lead_time)
  values (pg_temp.r(n), 'quote', 'Offer', 'EUR', amount, until, '4 weeks') $$;
grant execute on function pg_temp.r(int), pg_temp.quote(int, numeric, date) to anon, authenticated;

-- A member answers for their company
select pg_temp.sign_in('d2');
select results_eq('select message from public.rfqs order by 1', array['one', 'two'], 'a member who also buys sees both of their sides');
select results_eq($$select buyer_name, buyer_company, buyer_country from public.rfq_parties(array[pg_temp.r(1)])$$,
  $$values ('Dana', 'Dana GmbH', 'DE')$$, 'the supplier gets the buyer''s name, company and country');
select is((select count(*) from public.profiles), 1::bigint, 'but not the buyer''s profile');
select throws_ok($$select email from auth.users$$, '42501', null, 'or email address');
select lives_ok($$select pg_temp.quote(1, 1200, current_date + 10)$$, 'a member can quote');
select throws_ok($$select pg_temp.quote(1, 0, current_date + 10)$$, '23514', null, 'not for nothing');
select throws_ok($$insert into public.rfq_messages (rfq_id, kind, body) values (pg_temp.r(1), 'quote', 'x')$$, '23514', null, 'a quote needs price, currency, validity and lead time');
select throws_ok($$insert into public.rfq_messages (rfq_id, body, sender_party) values (pg_temp.r(1), 'x', 'buyer')$$, '42501', null, 'nobody can pose as the other side');
select throws_ok($$update public.rfqs set last_message_by = 'buyer'$$, '42501', null, 'or fake the latest reply');
select throws_ok($$select pg_temp.quote(2, 5, current_date)$$, '23514', null, 'on their own request they are the buyer and cannot quote');
select is(pg_temp.affected($$update public.rfqs set status = 'closed' where id = pg_temp.r(1)$$), 0::bigint, 'and cannot close the one they supply');

select pg_temp.sign_in('d1');
select results_eq($$select status::text, last_message_by::text from public.rfqs$$, $$values ('replied', 'supplier')$$, 'the buyer sees that the supplier replied');
select is((select supplier_name from public.rfq_parties(array[pg_temp.r(1), pg_temp.r(2)])), 'Test A', 'and the supplier''s name, for their own request only');
select lives_ok($$insert into public.rfq_messages (rfq_id, body) values (pg_temp.r(1), 'Thanks')$$, 'the buyer replies');
select is((select last_message_by::text from public.rfqs), 'buyer', 'and it is the supplier''s turn');
select lives_ok($$update public.rfqs set status = 'negotiating'$$, 'the buyer marks it as negotiating');
select results_eq($$select new_status, changed_by from public.rfq_status_history(pg_temp.r(1))$$,
  $$values ('replied', 'supplier'), ('negotiating', 'buyer')$$, 'both changes are in the history');
select is_empty($$select 1 from public.rfq_status_history(pg_temp.r(2))$$, 'but not those of another buyer');
select throws_ok('select 1 from private.admins', '42501', null, 'private tables stay private');

-- Outsiders
select pg_temp.sign_in('b1');
select is_empty($$select 1 from public.rfq_parties(array[pg_temp.r(1)])$$, 'another supplier learns nothing about the buyer');
select is_empty($$select 1 from public.rfq_status_history(pg_temp.r(1))$$, 'or the history');
select is_empty($$select 1 from public.rfq_messages where rfq_id = pg_temp.r(1)$$, 'or the conversation');
select throws_ok($$select pg_temp.quote(1, 5, current_date)$$, '42501', null, 'and cannot quote');
select pg_temp.sign_out();
select throws_ok($$select * from public.rfq_parties(array[pg_temp.r(1)])$$, '42501', null, 'visitors cannot ask for names');
select throws_ok($$select * from public.rfq_messages$$, '42501', null, 'or read conversations');
select throws_ok($$insert into public.rfqs (listing_id, quantity, destination_country, target_timeline, message)
  values ('30000000-0000-4000-8000-0000000000a1', 1, 'DE', 'Q2', 'x')$$, '42501', null, 'or send requests');

-- Admin support
select pg_temp.sign_in('e1');
select throws_ok($$select public.admin_set_rfq_status(pg_temp.r(1), 'closed', '')$$, '23514', null, 'an admin needs a reason');
select lives_ok($$select public.admin_set_rfq_status(pg_temp.r(1), 'closed', 'Secret note')$$, 'and can close with one');
select is((select reason from public.admin_audit_events where entity_id = pg_temp.r(1) order by id desc limit 1), 'Secret note', 'which is audited');
select pg_temp.sign_in('d1');
select is((select changed_by from public.rfq_status_history(pg_temp.r(1)) order by id desc limit 1), 'administrator', 'the buyer sees that an administrator did it');
select is_empty('select 1 from public.admin_audit_events', 'not the reason');
select throws_ok($$insert into public.rfq_messages (rfq_id, body) values (pg_temp.r(1), 'x')$$, '42501', 'This quote request is finished', 'a closed request takes no messages');

-- Leaving or suspension ends access
set local role postgres;
select set_config('request.jwt.claims', '', true);
delete from public.organization_members where user_id = '00000000-0000-4000-8000-0000000000d2';
select pg_temp.sign_in('d2');
select results_eq('select message from public.rfqs', array['two'], 'someone who left the company loses its requests');
select is_empty($$select 1 from public.rfq_parties(array[pg_temp.r(1)])$$, 'and the buyer''s details');

-- Limits
set local role postgres;
select set_config('request.jwt.claims', '', true);
insert into public.rfqs (listing_id, buyer_id, quantity, destination_country, target_timeline, message)
  select '30000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000d2', 1, 'DE', 'Q2', 'bulk' from generate_series(1, 19);
select pg_temp.sign_in('d2');
select throws_ok($$insert into public.rfqs (listing_id, quantity, destination_country, target_timeline, message)
  values ('30000000-0000-4000-8000-0000000000a1', 1, 'DE', 'Q2', 'x')$$, '23514', 'You can send 20 quote requests a day. Try again tomorrow', 'requests per day are limited');
select lives_ok($$insert into public.rfq_messages (rfq_id, body) select pg_temp.r(2), 'm' from generate_series(1, 58)$$, 'many messages are fine');
select lives_ok($$insert into public.rfq_messages (rfq_id, body) values (pg_temp.r(2), 'm60')$$, 'up to 60 an hour');
select throws_ok($$insert into public.rfq_messages (rfq_id, body) values (pg_temp.r(2), 'm61')$$, '23514', null, 'then they are limited');

select * from finish();
rollback;
