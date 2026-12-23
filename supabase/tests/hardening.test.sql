begin;
\ir fixtures.psql
select no_plan();
create function pg_temp.r(n int) returns uuid language sql as $$ select ('40000000-0000-4000-8000-00000000000' || n)::uuid $$;
create function pg_temp.ask() returns void language sql as $$
  insert into public.rfqs (listing_id, quantity, destination_country, target_timeline, message)
  values ('30000000-0000-4000-8000-0000000000a1', 1, 'DE', 'Q2', 'x') $$;
create function pg_temp.root() returns void language plpgsql as $$
begin perform set_config('role', 'postgres', true); perform set_config('request.jwt.claims', '', true); end $$;
grant execute on function pg_temp.r(int), pg_temp.ask(), pg_temp.root() to anon, authenticated;

-- An admin password alone gives nothing
select pg_temp.sign_in('e1', 'aal1');
select is(public.admin_access(), 'code_needed', 'an admin without a code is told to enter one');
select is(public.current_user_is_admin(), false, 'and is not treated as an admin');
select is_empty('select 1 from public.rfqs', 'cannot read quote requests');
select is_empty('select 1 from public.admin_audit_events', 'or the audit log');
select is((select count(*) from public.profiles), 1::bigint, 'or other profiles');
select throws_ok($$select public.review_listing('30000000-0000-4000-8000-0000000000b2', 'approved')$$, '42501', null, 'cannot approve a listing');
select throws_ok($$select * from public.admin_user_emails(array['00000000-0000-4000-8000-0000000000d1'::uuid])$$, '42501', null, 'or read email addresses');
select throws_ok($$select public.save_company(null, '{"name":"Sneaky","summary":"","city":"","country_code":"CN"}')$$, '42501', null, 'and still cannot start a supplier company');
select pg_temp.sign_in('e1');
select is(public.admin_access(), 'full', 'with the code they are an admin');
select is((select count(*) from public.rfqs), 2::bigint, 'and can read quote requests');
select pg_temp.sign_in('d1', 'aal2');
select is(public.admin_access(), 'none', 'a second step does not make anyone an admin');
select pg_temp.sign_out();
select throws_ok('select public.admin_access()', '42501', null, 'visitors cannot ask');

-- The audit log is append-only, even for the database owner
select pg_temp.root();
select throws_ok('update public.admin_audit_events set reason = null', '42501', 'The audit log cannot be changed', 'no edits');
select throws_ok('delete from public.admin_audit_events', '42501', 'The audit log cannot be changed', 'no deletions');
select throws_ok('truncate public.admin_audit_events', '42501', 'The audit log cannot be changed', 'no emptying');

-- Name and country are enforced here, not only on the page
update public.profiles set country_code = null where id = '00000000-0000-4000-8000-0000000000c1';
select pg_temp.sign_in('c1');
select throws_ok('select pg_temp.ask()', '23514', 'Add your name and country to your profile first', 'no request without a country');
update public.profiles set country_code = 'FR', full_name = '  ' where id = auth.uid();
select throws_ok('select pg_temp.ask()', '23514', null, 'a blank name does not count');
update public.profiles set full_name = 'Chen' where id = auth.uid();
select lives_ok('select pg_temp.ask()', 'both given: sent');
select throws_ok('update public.profiles set full_name = null where id = auth.uid()', '23514', null, 'the name cannot be cleared afterwards');
select throws_ok('update public.profiles set country_code = null where id = auth.uid()', '23514', null, 'nor the country');
select lives_ok($$update public.profiles set full_name = 'Chen Li' where id = auth.uid()$$, 'but can be corrected');

-- Notifications: a supplier's reply reaches the buyer only
select pg_temp.sign_in('a1');
insert into public.rfq_messages (rfq_id, body) values (pg_temp.r(1), 'Hello'), (pg_temp.r(1), 'Again');
insert into public.rfq_messages (rfq_id, kind, body, currency, price, valid_until, lead_time)
  values (pg_temp.r(1), 'quote', 'Offer', 'EUR', 10, current_date, 'now');
select throws_ok('select 1 from private.email_outbox', '42501', null, 'the queue is closed to signed-in users');
select throws_ok($$select private.queue_email(auth.uid(), 'rfq_quote', auth.uid())$$, '42501', null, 'and nobody can queue an email');
select pg_temp.sign_in('d1');
insert into public.rfq_messages (rfq_id, body) values (pg_temp.r(1), 'Thanks');
select pg_temp.root();
select results_eq($$select kind, right(recipient_id::text, 2) from private.email_outbox order by kind$$,
  $$values ('rfq_message', 'd1'), ('rfq_quote', 'd1')$$, 'two replies become one email, a quote gets its own, the buyer''s own message none');
select is_empty($$select 1 from private.email_outbox o where to_jsonb(o)::text ~ '@|Offer|Hello'$$, 'the queue holds no address or message text');

-- Listing decisions reach the company's people, with the latest state
delete from private.email_outbox;
insert into public.organization_members (organization_id, user_id) values
  ('10000000-0000-4000-8000-00000000000b', '00000000-0000-4000-8000-0000000000d2');
select pg_temp.sign_in('e1');
select public.admin_set_listing_status('30000000-0000-4000-8000-0000000000b2', 'reject', 'Add a photo');
select public.admin_set_listing_status('30000000-0000-4000-8000-0000000000b2', 'publish', 'Fine');
select public.review_organization('10000000-0000-4000-8000-00000000000c', 'approved', 'ok');
select pg_temp.root();
select results_eq($$select right(recipient_id::text, 2), decision from private.email_outbox order by 1$$,
  $$values ('b1', 'approved'), ('d2', 'approved')$$, 'both members, one email each, no other company');
update private.email_outbox set sent_at = now();
select pg_temp.sign_in('e1');
select public.admin_set_listing_status('30000000-0000-4000-8000-0000000000b2', 'suspend', 'Reported');
select pg_temp.root();
select is((select count(*) from private.email_outbox where sent_at is null and decision = 'suspended'), 2::bigint, 'a later decision is a new email');

-- Listing limit
insert into public.listings (organization_id, category_id, slug, title, condition, description, country_code)
  select '10000000-0000-4000-8000-00000000000a', '20000000-0000-4000-8000-000000000001', 'bulk-' || n, 'Bulk', 'new', 'x', 'CN' from generate_series(1, 47) n;
create function pg_temp.add(slug text) returns void language sql as $$
  insert into public.listings (organization_id, category_id, slug, title, condition, description, country_code)
  values ('10000000-0000-4000-8000-00000000000a', '20000000-0000-4000-8000-000000000001', slug, 'One more', 'new', 'x', 'CN') $$;
grant execute on function pg_temp.add(text) to authenticated;
select pg_temp.sign_in('a1');
select lives_ok($$select pg_temp.add('number-50')$$, 'the 50th listing of the day');
select throws_ok($$select pg_temp.add('number-51')$$, '23514', 'A company can add 50 listings a day. Try again tomorrow', 'not the 51st');

select * from finish();
rollback;
