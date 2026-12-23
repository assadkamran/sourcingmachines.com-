begin;
\ir fixtures.psql
select no_plan();
update private.payment_settings set provider = 'off', secret = null;

create function pg_temp.product() returns uuid language sql as $$ select '30000000-0000-4000-8000-0000000000a1'::uuid $$;
create function pg_temp.offer(extra jsonb default '{}') returns jsonb language sql as $$
  select '{"is_active":true,"price":"1000.50","shipping_cost":"99.50","currency":"USD","stock":2,"countries":["DE","FR"],
    "delivery_time":"4 weeks","returns_policy":"14 days","tax_note":"Import duty not included"}'::jsonb || extra $$;
create function pg_temp.input(extra jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('request_key', gen_random_uuid(), 'quantity', 1, 'expected_total', 1100, 'expected_currency', 'USD',
    'ship_name', 'Bo Buyer', 'ship_address', 'Street 1', 'ship_city', 'Berlin', 'ship_country', 'DE', 'ship_phone', '+49 30 1234') || extra $$;
create function pg_temp.latest(what text) returns text language sql security definer as $$
  select to_jsonb(o) ->> what from public.orders o order by created_at desc, id limit 1 $$;
create function pg_temp.of(order_id uuid, what text) returns text language sql security definer as $$
  select to_jsonb(o) ->> what from public.orders o where o.id = order_id $$;
create function pg_temp.stock() returns integer language sql security definer as $$ select stock from public.listing_offers where listing_id = pg_temp.product() $$;
-- What the payment service would send.
create function pg_temp.pay(order_id uuid, kind text default 'payment_succeeded', extra jsonb default '{}', secret text default repeat('s', 40))
returns text language plpgsql security definer as $$
declare message text;
begin
  message := (jsonb_build_object('id', gen_random_uuid(), 'type', kind, 'order_id', order_id,
    'amount', (select total from public.orders o where o.id = pay.order_id), 'currency', 'USD', 'created', extract(epoch from now())) || extra)::text;
  return public.record_payment(message, encode(extensions.hmac(message, secret, 'sha256'), 'hex'));
end $$;
create temp table made (name text primary key, id uuid);
grant all on made to anon, authenticated;
grant execute on function pg_temp.product(), pg_temp.offer(jsonb), pg_temp.input(jsonb), pg_temp.latest(text), pg_temp.of(uuid, text),
  pg_temp.stock(), pg_temp.pay(uuid, text, jsonb, text) to anon, authenticated;

-- Setting a price
select pg_temp.sign_in('a1');
select throws_ok($$select public.admin_save_offer(pg_temp.product(), pg_temp.offer(), 'x')$$, '42501', null, 'a supplier cannot put a product on sale');
select throws_ok($$insert into public.listing_offers (listing_id) values (pg_temp.product())$$, '42501', null, 'nor directly');
select pg_temp.sign_in('e1', 'aal1');
select throws_ok($$select public.admin_save_offer(pg_temp.product(), pg_temp.offer(), 'x')$$, '42501', null, 'nor an admin without the code');
select pg_temp.sign_in('e1');
select throws_ok($$select public.admin_save_offer(pg_temp.product(), pg_temp.offer(), ' ')$$, '23514', null, 'an admin gives a reason');
select throws_ok($$select public.admin_save_offer(pg_temp.product(), pg_temp.offer('{"price":"0"}'), 'x')$$, '23514', null, 'and a price');
select throws_ok($$select public.admin_save_offer(pg_temp.product(), pg_temp.offer('{"countries":[]}'), 'x')$$, '23514', null, 'and a country');
select lives_ok($$select public.admin_save_offer(pg_temp.product(), pg_temp.offer(), 'Agreed with the supplier')$$, 'then it is saved');
select throws_ok($$select public.admin_save_offer(pg_temp.product(), pg_temp.offer(), 'x')$$, '23514', null, 'an old form does not overwrite the stock');
select is((select reason from public.admin_audit_events where action = 'selling_changed' order by id desc limit 1), 'Agreed with the supplier', 'and is on record');

-- Selling is off until a payment service is set
select pg_temp.sign_out();
select is_empty($$select 1 from public.listing_sales(array[pg_temp.product()])$$, 'nothing is for sale while payments are off');
select throws_ok($$select pg_temp.pay(null)$$, '42501', null, 'and no payment message is accepted');
select pg_temp.sign_in('d1');
select throws_ok($$select public.start_order(pg_temp.product(), pg_temp.input())$$, '42501', null, 'and nothing can be ordered');
reset role;
update private.payment_settings set provider = 'pretend', secret = repeat('s', 40);

-- What visitors see
select pg_temp.sign_out();
select is((select price || ' ' || is_available from public.listing_sales(array[pg_temp.product()])), '1000.50 true', 'visitors see the price');
select throws_ok($$select 1 from public.listing_offers$$, '42501', null, 'but not the stock');
select throws_ok($$select 1 from public.orders$$, '42501', null, 'nor orders');
select throws_ok($$select public.start_order(pg_temp.product(), pg_temp.input())$$, '42501', null, 'and must sign in to buy');
select throws_ok($$select 1 from private.payment_settings$$, '42501', null, 'the secret is private');

-- Buying
select pg_temp.sign_in('a1');
select throws_ok($$select public.start_order(pg_temp.product(), pg_temp.input())$$, '42501', 'You cannot buy a product of your own company', 'not from your own company');
select pg_temp.sign_in('d1');
select throws_ok($$select public.start_order(pg_temp.product(), pg_temp.input('{"expected_total":1}'))$$, '23514', null, 'the browser does not set the price');
select throws_ok($$select public.start_order(pg_temp.product(), pg_temp.input('{"expected_currency":"GBP"}'))$$, '23514', null, 'or the currency');
select throws_ok($$select public.start_order(pg_temp.product(), pg_temp.input('{"ship_country":"US"}'))$$, '23514', null, 'only to a country on the list');
select throws_ok($$select public.start_order(pg_temp.product(), pg_temp.input('{"quantity":-1,"expected_total":-1100}'))$$, '23514', null, 'no negative orders');
select throws_ok($$select public.start_order(pg_temp.product(), pg_temp.input('{"quantity":3,"expected_total":3300}'))$$, '23514', 'There are not enough in stock for this order', 'not more than there are');
select throws_ok($$select public.start_order('30000000-0000-4000-8000-0000000000b1', pg_temp.input())$$, '42501', null, 'not what is not for sale');
insert into made select 'first', public.start_order(pg_temp.product(), pg_temp.input('{"request_key":"50000000-0000-4000-8000-000000000001"}'));
select is(public.start_order(pg_temp.product(), pg_temp.input('{"request_key":"50000000-0000-4000-8000-000000000001"}')), (select id from made), 'the same form makes one order');
select is(pg_temp.of(id, 'total') || pg_temp.of(id, 'status'), '1100.00awaiting_payment', 'it waits for payment') from made;
select throws_ok($$update public.orders set status = 'paid'$$, '42501', null, 'a buyer cannot mark it as paid');

-- Stock is held for whoever pays
select pg_temp.sign_in('d2');
select is_empty($$select 1 from public.orders$$, 'others do not see the order');
select throws_ok($$select public.cancel_order(id) from made$$, 'P0002', null, 'or cancel it');
select throws_ok($$select public.start_order(pg_temp.product(), pg_temp.input('{"quantity":2,"expected_total":2200}'))$$, '23514', null, 'the held machine is not sold twice');
select pg_temp.sign_in('a1');
select is_empty($$select 1 from public.orders$$, 'the supplier does not see orders');

-- Payment messages
select pg_temp.sign_out();
select throws_ok($$select pg_temp.pay(id, secret => repeat('x', 40)) from made$$, '42501', 'This payment message is not genuine', 'a forged message is refused');
select throws_ok($$select pg_temp.pay(id, extra => '{"created":1}') from made$$, '42501', 'This payment message is too old', 'and an old one');
select is(pg_temp.pay(id, 'payment_failed'), 'failed', 'a failed payment') from made;
select is(pg_temp.of(id, 'status'), 'awaiting_payment', 'can be tried again') from made;
select is(pg_temp.pay(id, extra => '{"amount":1}'), 'wrong_amount', 'another amount') from made;
select is(pg_temp.of(id, 'status'), 'awaiting_payment', 'does not count as paid') from made;
select isnt(pg_temp.of(id, 'attention'), null, 'but is brought to attention') from made;
select is(pg_temp.pay(id, extra => '{"currency":"EUR"}'), 'wrong_amount', 'nor another currency') from made;
select is(pg_temp.pay(id, extra => '{"id":"event-1"}'), 'paid', 'a genuine one does') from made;
select is(pg_temp.pay(id, extra => '{"id":"event-1"}'), 'duplicate', 'once') from made;
select is(pg_temp.stock(), 1, 'and takes one from the stock');
select isnt(pg_temp.of(id, 'attention'), null, 'the wrong payment before it is not forgotten') from made;
select is(pg_temp.of(id, 'status'), 'paid', 'the order is paid') from made;
select is(pg_temp.pay(id), 'paid_twice', 'a second payment is noticed') from made;
select is(pg_temp.stock(), 1, 'and takes nothing');
select is(pg_temp.pay(gen_random_uuid()), 'unknown_order', 'a message about nothing is kept');

-- The administrator's work
select pg_temp.sign_in('d1');
select throws_ok($$select public.cancel_order(id) from made$$, '23514', null, 'a paid order is not cancelled by the buyer');
select throws_ok($$select public.admin_set_order_status(id, 'shipped', 'x') from made$$, '42501', null, 'who cannot ship it either');
select throws_ok($$select public.admin_request_refund(id, 'x') from made$$, '42501', null, 'or refund it');
select is((select outcome from public.notifications where kind = 'order_status'), 'paid', 'they hear that it is paid');
select is((select public.mark_notifications_read(id, 'buyer') from made), 1, 'and can mark that as read');
select pg_temp.sign_in('e1');
select lives_ok($$select public.admin_settle_order(id, 'Second payment returned') from made$$, 'an admin settles the double payment');
select throws_ok($$select public.admin_set_order_status(id, 'refunded', 'x') from made$$, '23514', null, 'nobody marks an order refunded by hand');
select throws_ok($$select public.admin_set_order_status(id, 'delivered', 'x') from made$$, '23514', null, 'steps are not skipped');
select throws_ok($$select public.admin_set_order_status(id, 'preparing', '') from made$$, '23514', null, 'each has a reason');
select lives_ok($$select public.admin_set_order_status(id, 'preparing', 'Ordered from supplier') from made$$, 'preparing');
select lives_ok($$select public.admin_request_refund(id, 'Buyer changed their mind') from made$$, 'a refund is asked');
select throws_ok($$select public.admin_set_order_status(id, 'shipped', 'x') from made$$, '23514', null, 'so it is not shipped');
select is(pg_temp.pay(id, 'refunded'), 'refunded', 'the payment service confirms') from made;
select is(pg_temp.stock(), 2, 'and it can be sold again');
select is((select string_agg(action || coalesce(':' || new_status, ''), ',' order by e.id) from public.admin_audit_events e join made on made.id = e.entity_id),
  'created:awaiting_payment,status_changed:paid,payment_checked,status_changed:preparing,refund_requested,status_changed:refunded', 'all of it is on record');

-- Time runs out, and the money comes after all
select pg_temp.sign_in('d1');
insert into made select 'late', public.start_order(pg_temp.product(), pg_temp.input('{"quantity":2,"expected_total":2200}'));
select is((select is_available from public.listing_sales(array[pg_temp.product()])), false, 'all are held');
reset role;
update public.orders set expires_at = now() - interval '1 second' where id = (select id from made where name = 'late');
select pg_temp.sign_in('d2');
select is((select is_available from public.listing_sales(array[pg_temp.product()])), true, 'until the time is over');
insert into made select 'next', public.start_order(pg_temp.product(), pg_temp.input());
select is(pg_temp.of((select id from made where name = 'late'), 'cancelled_by'), 'time', 'the first order is cancelled');
select is(pg_temp.pay((select id from made where name = 'late')), 'paid', 'a late payment is not lost');
select is(pg_temp.of((select id from made where name = 'late'), 'attention'), 'Paid, but there were not enough in stock. Check with the supplier or refund it.', 'and an admin has to look at it');
select lives_ok($$select public.cancel_order(id) from made where name = 'next'$$, 'a buyer cancels an unpaid order');

-- Off the site
select pg_temp.sign_in('e1');
select public.admin_save_offer(pg_temp.product(), pg_temp.offer('{"stock":5,"expected_stock":0}'), 'New stock');
select public.admin_set_listing_status(pg_temp.product(), 'suspend', 'Check');
select pg_temp.sign_in('d2');
select throws_ok($$select public.start_order(pg_temp.product(), pg_temp.input())$$, '42501', null, 'a suspended product is not sold');
select is_empty($$select 1 from public.listing_sales(array[pg_temp.product()])$$, 'or shown as for sale');

-- Stripe, test mode
reset role;
update private.payment_settings set provider = 'stripe_test', secret = 'whsec_' || repeat('s', 40);
create function pg_temp.stripe(kind text, item jsonb, extra jsonb default '{}', secret text default 'whsec_' || repeat('s', 40),
  sent bigint default extract(epoch from now())::bigint) returns text language plpgsql as $$
declare
  message text := (jsonb_build_object('id', 'evt_' || gen_random_uuid(), 'type', kind, 'livemode', false,
    'data', jsonb_build_object('object', item)) || extra)::text;
begin
  return public.record_payment(message, 't=' || sent || ',v1=' || repeat('0', 64) || ',v1='
    || encode(extensions.hmac(sent || '.' || message, secret, 'sha256'), 'hex') || ',v0=x');
end $$;
create function pg_temp.session(order_id uuid, ref text, extra jsonb default '{}') returns jsonb language sql security definer as $$
  select jsonb_build_object('payment_status', 'paid', 'amount_total', (total * 100)::bigint, 'currency', lower(currency),
    'payment_intent', ref, 'metadata', jsonb_build_object('order_id', id), 'customer_details', '{"email":"private@probe.test"}'::jsonb)
    || extra from public.orders where id = order_id
$$;
grant execute on function pg_temp.stripe(text, jsonb, jsonb, text, bigint), pg_temp.session(uuid, text, jsonb) to anon, authenticated;
update public.listing_offers set stock = 5, is_active = true where listing_id = pg_temp.product();
insert into public.orders (id, buyer_id, listing_id, organization_id, listing_title, quantity, price, shipping_cost, currency, delivery_time,
  returns_policy, tax_note, ship_name, ship_address, ship_city, ship_country, ship_phone, request_key)
select ('50000000-0000-4000-8000-00000000000' || n)::uuid, o.buyer_id, o.listing_id, o.organization_id, 'Stripe', 1, 1000.50, 99.55, 'EUR', 'x', 'x', 'x',
  'x', 'x', 'x', 'DE', '12345', gen_random_uuid()
from (select * from public.orders limit 1) o, generate_series(1, 2) n;
create function pg_temp.first() returns uuid language sql as $$ select '50000000-0000-4000-8000-000000000001'::uuid $$;
create function pg_temp.second() returns uuid language sql as $$ select '50000000-0000-4000-8000-000000000002'::uuid $$;
grant execute on function pg_temp.first(), pg_temp.second() to anon, authenticated;

select pg_temp.sign_out();
select throws_ok($$select pg_temp.stripe('checkout.session.completed', pg_temp.session(pg_temp.first(), 'pi_1'), secret => repeat('x', 40))$$,
  '42501', 'This payment message is not genuine', 'a forged Stripe message is refused');
select throws_ok($$select pg_temp.stripe('checkout.session.completed', pg_temp.session(pg_temp.first(), 'pi_1'), sent => 1000)$$,
  '42501', 'This payment message is too old', 'and an old one');
select throws_ok($$select public.record_payment('{}', 'v1=' || encode(extensions.hmac('{}', 'whsec_' || repeat('s', 40), 'sha256'), 'hex'))$$,
  '42501', 'This payment message is not genuine', 'and one without a time');
select throws_ok($$select pg_temp.stripe('checkout.session.completed', pg_temp.session(pg_temp.first(), 'pi_1'), '{"livemode":true}')$$,
  '42501', 'Only test payments are accepted', 'and real money');
select is(pg_temp.stripe('checkout.session.completed', pg_temp.session(pg_temp.first(), 'pi_1', '{"payment_status":"unpaid"}')), 'ignored', 'a finished page without money pays nothing');
select is(pg_temp.stripe('customer.created', '{"id":"cus_1"}'), 'ignored', 'other messages are ignored');
select is(pg_temp.stripe('checkout.session.completed', pg_temp.session(pg_temp.second(), 'pi_9', '{"amount_total":110004}')), 'wrong_amount', 'one cent less is another amount');
select is(pg_temp.of(pg_temp.second(), 'status'), 'awaiting_payment', 'and does not pay');
select is(pg_temp.stripe('checkout.session.completed', pg_temp.session(pg_temp.first(), 'pi_1')), 'paid', 'a genuine Stripe message pays');
select is(pg_temp.of(pg_temp.first(), 'payment_ref'), 'pi_1', 'and the payment is remembered');
select is(pg_temp.stripe('checkout.session.async_payment_succeeded', pg_temp.session(pg_temp.first(), 'pi_1')), 'duplicate', 'the same payment in another message counts once');
select is(pg_temp.of(pg_temp.first(), 'attention'), null, 'without a warning');
select is(pg_temp.stripe('checkout.session.completed', pg_temp.session(pg_temp.first(), 'pi_2')), 'paid_twice', 'a second payment is noticed');
select is(pg_temp.stripe('charge.refunded', '{"payment_intent":"pi_2","amount_refunded":110005,"currency":"eur"}'), 'unknown_order', 'its refund does not refund the order');
select is(pg_temp.of(pg_temp.first(), 'status'), 'paid', 'which stays paid');
select is(pg_temp.stripe('charge.refunded', '{"payment_intent":"pi_1","amount_refunded":5000,"currency":"eur"}'), 'wrong_amount', 'a part of the money is not a refund');
select is(pg_temp.stripe('charge.refunded', '{"payment_intent":"pi_1","amount_refunded":110005,"currency":"eur"}'), 'refunded', 'all of it is');
select is(pg_temp.of(pg_temp.first(), 'status'), 'refunded', 'and the order says so');
select is(pg_temp.stripe('refund.failed', '{"payment_intent":"pi_1","amount":110005}'), 'refund_failed', 'a refund that fails later');
select matches(pg_temp.of(pg_temp.first(), 'attention'), 'could not return', 'asks for attention');
reset role;
select is((select count(*)::integer from private.payment_events where payload::text like '%private@probe%'), 0, 'personal details in the messages are not kept');

select * from finish();
rollback;
