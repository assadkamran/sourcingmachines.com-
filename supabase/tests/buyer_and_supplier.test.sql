-- One person who buys and supplies. Supplier A's owner also belongs to pending
-- company C, and buyer 1 joins supplier B after sending requests.
begin;
\ir fixtures.psql
select no_plan();
insert into public.organization_members (organization_id, user_id, role) values
  ('10000000-0000-4000-8000-00000000000c', '00000000-0000-4000-8000-0000000000a1', 'member');
insert into public.listings (id, organization_id, category_id, slug, title, condition, description, country_code, status) values
  ('30000000-0000-4000-8000-0000000000c1', '10000000-0000-4000-8000-00000000000c', '20000000-0000-4000-8000-000000000001', 'test-c-approved', 'C approved', 'new', 'x', 'CN', 'approved');
create function pg_temp.ask(listing text, note text) returns void language sql as $$
  insert into public.rfqs (listing_id, quantity, destination_country, target_timeline, message)
  values (('30000000-0000-4000-8000-0000000000' || listing)::uuid, 1, 'DE', 'Q2', note) $$;
grant execute on function pg_temp.ask(text, text) to authenticated;

select pg_temp.sign_in('a1');
select lives_ok($$select pg_temp.ask('b1', 'a-buys-from-b')$$, 'a supplier can ask a different supplier');
select throws_ok($$select pg_temp.ask('a1', 'own')$$, '42501', null, 'but not their own company');
select throws_ok($$insert into public.rfqs (listing_id, organization_id, quantity, destination_country, target_timeline, message)
  values ('30000000-0000-4000-8000-0000000000a1', '10000000-0000-4000-8000-00000000000b', 1, 'DE', 'Q2', 'spoof')$$,
  '42501', null, 'nor by naming another company as the owner');

-- Buyer side and supplier side stay separate
select results_eq($$select message from public.rfqs where buyer_id = auth.uid()$$, array['a-buys-from-b'], 'their buying list holds only what they sent');
select results_eq($$select message from public.rfqs where organization_id = '10000000-0000-4000-8000-00000000000a'$$, array['one'], 'their selling list holds only what their company received');
select throws_ok($$insert into public.rfq_messages (rfq_id, kind, body, currency, price, valid_until, lead_time)
  select id, 'quote', 'x', 'USD', 1, current_date, 'now' from public.rfqs where message = 'a-buys-from-b'$$, '23514', null, 'as the buyer they cannot quote');
select lives_ok($$insert into public.rfq_messages (rfq_id, body) select id, 'as buyer' from public.rfqs where message = 'a-buys-from-b'$$, 'they can write as the buyer');
select lives_ok($$insert into public.rfq_messages (rfq_id, body) select id, 'as supplier' from public.rfqs where message = 'one'$$, 'and as the supplier on a request they received');
select results_eq($$select body, sender_party::text from public.rfq_messages order by body$$,
  $$values ('as buyer', 'buyer'), ('as supplier', 'supplier')$$, 'each message is recorded on the right side');
select is(pg_temp.affected($$update public.rfqs set status = 'closed' where message = 'one'$$), 0::bigint, 'as supplier they cannot use the buyer''s status control');
select lives_ok($$update public.rfqs set status = 'cancelled' where message = 'a-buys-from-b'$$, 'as buyer they can cancel their own request');
select is(pg_temp.affected($$update public.listings set title = 'x' where slug like 'test-b-%'$$), 0::bigint, 'buying from B gives no access to B''s listings');
select is_empty($$select 1 from public.rfqs where message = 'two'$$, 'or to B''s other requests');

-- Every company they belong to counts, whatever their role in it
reset role;
update public.organizations set status = 'approved' where slug = 'test-c';
select pg_temp.sign_in('a1');
select throws_ok($$select pg_temp.ask('c1', 'own-second')$$, '42501', null, 'nor a second company where they are only a member');

-- The policy holds without the trigger's own check
reset role;
create or replace function private.prepare_rfq() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  select l.organization_id, l.title into new.organization_id, new.listing_title from public.listings l where l.id = new.listing_id;
  new.buyer_id := (select auth.uid());
  return new;
end $$;
select pg_temp.sign_in('a1');
select throws_ok($$select pg_temp.ask('a1', 'own')$$, '42501', 'new row violates row-level security policy for table "rfqs"', 'the policy alone refuses it');
select lives_ok($$select pg_temp.ask('b1', 'again')$$, 'and still allows a different supplier');

-- Joining a company after asking it for a quote: still the buyer on that request
reset role;
insert into public.organization_members (organization_id, user_id) values
  ('10000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-0000000000d1');
select pg_temp.sign_in('d1');
select throws_ok($$insert into public.rfq_messages (rfq_id, kind, body, currency, price, valid_until, lead_time)
  values ('40000000-0000-4000-8000-000000000001', 'quote', 'x', 'USD', 1, current_date, 'now')$$, '23514', null, 'they cannot quote to themselves');
select throws_ok($$select pg_temp.ask('a1', 'after joining')$$, '42501', null, 'or send it a new request');
reset role;
delete from public.organization_members where user_id = '00000000-0000-4000-8000-0000000000d1';
select pg_temp.sign_in('d1');
select results_eq('select message from public.rfqs', array['one'], 'after leaving, only their own request remains visible');

-- Filter options follow the same visibility
select pg_temp.sign_out();
reset role;
update public.listings set manufacturer = 'Hidden Maker' where slug = 'test-a-draft';
update public.listings set manufacturer = 'Shown Maker' where slug = 'test-b-approved';
select pg_temp.sign_out();
select ok((select 'Shown Maker' = any (manufacturers) and not 'Hidden Maker' = any (manufacturers) from public.listing_filter_options()),
  'filters list only makers of public listings');

select * from finish();
rollback;
