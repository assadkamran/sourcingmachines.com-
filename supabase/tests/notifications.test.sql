begin;
\ir fixtures.psql
select no_plan();
-- a1 owns A, b1 owns B, d1 asked A, d2 asked B, e1 is admin. a2 is a member of A.
insert into auth.users (id, email) values ('00000000-0000-4000-8000-0000000000a2', 'member-a@example.test');
insert into public.organization_members (organization_id, user_id, role) values
  ('10000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-0000000000a2', 'member');
create function pg_temp.of(who text) returns text language sql security definer as $$
  select string_agg(kind || coalesce(':' || outcome, '') || case when read_at is null then '' else ' read' end, ', ' order by created_at)
  from public.notifications where recipient_id = ('00000000-0000-4000-8000-0000000000' || who)::uuid $$;
create function pg_temp.clear() returns void language sql security definer as $$ delete from public.notifications $$;
create function pg_temp.seen(listing uuid) returns timestamptz language sql security definer as $$
  select updated_at from public.listings where id = listing $$;
grant execute on function pg_temp.of(text), pg_temp.clear(), pg_temp.seen(uuid) to anon, authenticated;

-- Quote requests (the fixtures sent two)
select is(pg_temp.of('a1'), 'rfq_received', 'the company hears about a new request');
select is(pg_temp.of('b1'), 'rfq_received', 'the other company only about its own');
select is(pg_temp.of('d1'), null, 'the buyer does not hear about their own request');
select pg_temp.clear();
select pg_temp.sign_in('a1');
insert into public.rfq_messages (rfq_id, body) values ('40000000-0000-4000-8000-000000000001', 'one');
insert into public.rfq_messages (rfq_id, body) values ('40000000-0000-4000-8000-000000000001', 'two');
select is(pg_temp.of('d1'), 'rfq_message', 'two replies before the buyer looks are one notification, without a separate one for the status');
insert into public.rfq_messages (rfq_id, kind, body, price, currency, valid_until, lead_time)
  values ('40000000-0000-4000-8000-000000000001', 'quote', 'offer', 5, 'EUR', '2099-01-01', 'soon');
select is(pg_temp.of('d1'), 'rfq_message, rfq_quote', 'a quote is its own news');
select is(pg_temp.of('a2'), null, 'colleagues are not told about their own side');
select is(pg_temp.of('d2'), null, 'nor is another buyer');
select pg_temp.sign_in('d1');
insert into public.rfq_messages (rfq_id, body) values ('40000000-0000-4000-8000-000000000001', 'thanks');
update public.rfqs set status = 'negotiating' where id = '40000000-0000-4000-8000-000000000001';
select is(pg_temp.of('a1'), 'rfq_message, rfq_status:negotiating', 'the owner hears the answer and the new status');
select is(pg_temp.of('a2'), 'rfq_message, rfq_status:negotiating', 'and so does a member');
select is(pg_temp.of('d1'), 'rfq_message, rfq_quote', 'the buyer not about their own change');
select pg_temp.sign_in('e1');
select public.admin_set_rfq_status('40000000-0000-4000-8000-000000000001', 'closed', 'Test');
select is(pg_temp.of('d1'), 'rfq_message, rfq_quote, rfq_status:closed', 'but about an administrator''s');
select is(pg_temp.of('a1'), 'rfq_message, rfq_status:closed', 'the company sees the latest status only');

-- Reading and privacy
select is_empty($$select 1 from public.notifications$$, 'an administrator does not see other people''s notifications');
select pg_temp.sign_out();
select throws_ok($$select 1 from public.notifications$$, '42501', null, 'a visitor sees none');
select throws_ok($$select public.mark_notifications_read()$$, '42501', null, 'and marks none');
select pg_temp.sign_in('d1');
select is((select count(*) from public.notifications), 3::bigint, 'a person sees their own only');
select throws_ok($$update public.notifications set read_at = now()$$, '42501', null, 'they cannot be written directly');
select throws_ok($$insert into public.notifications (recipient_id, side, kind, organization_id) values ('00000000-0000-4000-8000-0000000000d2', 'supplier', 'company_items', '10000000-0000-4000-8000-00000000000a')$$, '42501', null, 'or made up for someone');
select throws_ok($$delete from public.notifications$$, '42501', null, 'or deleted');
select is(public.mark_notifications_read('40000000-0000-4000-8000-000000000001', 'supplier'), 0, 'the other side is not touched');
select is(public.mark_notifications_read('40000000-0000-4000-8000-000000000001', 'buyer'), 3, 'opening a request marks what is about it');
select is(public.mark_notifications_read(), 0, 'nothing is left');
select is(pg_temp.of('a1'), 'rfq_message, rfq_status:closed', 'another person''s stay unread');

-- Listings and followers
select pg_temp.clear();
select pg_temp.sign_in('d2');
insert into public.supplier_follows (organization_id) values ('10000000-0000-4000-8000-00000000000b');
select pg_temp.sign_in('a1');
insert into public.supplier_favorites (organization_id) values ('10000000-0000-4000-8000-00000000000b');
select pg_temp.sign_in('d1');
insert into public.supplier_follows (organization_id) values ('10000000-0000-4000-8000-00000000000b');
delete from public.supplier_follows;
select pg_temp.sign_in('e1');
select public.admin_review_listing('30000000-0000-4000-8000-0000000000b2', 'reject', 'Blurry', pg_temp.seen('30000000-0000-4000-8000-0000000000b2'));
select is(pg_temp.of('b1'), 'listing_decision:rejected', 'the supplier hears about a refused listing');
select is(pg_temp.of('d2'), null, 'followers do not');
select public.admin_review_listing('30000000-0000-4000-8000-0000000000b2', 'publish', 'Good', pg_temp.seen('30000000-0000-4000-8000-0000000000b2'));
select is(pg_temp.of('b1'), 'listing_decision:approved', 'and sees the latest decision');
select is(pg_temp.of('d2'), 'followed_listing', 'a follower hears about the new product');
select is(pg_temp.of('d1'), null, 'someone who stopped following does not');
select is(pg_temp.of('a1'), null, 'nor someone who only saved the supplier');
select pg_temp.sign_in('d2');
select public.mark_notifications_read('30000000-0000-4000-8000-0000000000b2', 'buyer');
select pg_temp.sign_in('e1');
select public.admin_review_listing('30000000-0000-4000-8000-0000000000b2', 'unpublish', 'Fix', pg_temp.seen('30000000-0000-4000-8000-0000000000b2'));
select public.admin_review_listing('30000000-0000-4000-8000-0000000000b2', 'publish', 'Fixed', pg_temp.seen('30000000-0000-4000-8000-0000000000b2'));
select is(pg_temp.of('d2'), 'followed_listing read', 'the same product is not announced twice');

-- Company decisions and files: owners only
select pg_temp.clear();
set local role postgres;
insert into public.organization_links (organization_id, platform, url, wants_public) values
  ('10000000-0000-4000-8000-00000000000a', 'website', 'https://a.example/', true);
select pg_temp.sign_in('e1');
select public.admin_review_item('link', (select id from public.organization_links), true, '');
select public.admin_set_organization_status('10000000-0000-4000-8000-00000000000a', 'suspend', 'Test');
select is(pg_temp.of('a1'), 'company_items, company_decision:suspended', 'an owner hears about files, links and the company');
select is(pg_temp.of('a2'), null, 'a member does not');
select pg_temp.sign_in('a1');
update public.organization_links set wants_public = false;
select is(pg_temp.of('a1'), 'company_items, company_decision:suspended', 'the owner''s own change is no news');

-- Leaving and clean-up
set local role postgres;
insert into public.notifications (recipient_id, side, kind, organization_id, created_at) values
  ('00000000-0000-4000-8000-0000000000a1', 'supplier', 'company_items', '10000000-0000-4000-8000-00000000000b', now() - interval '200 days');
select private.notify_company('company_decision', '10000000-0000-4000-8000-00000000000a', outcome => 'approved');
select is(pg_temp.of('a1'), 'company_items, company_decision:approved', 'notifications older than 180 days go');
delete from public.organization_members where user_id = '00000000-0000-4000-8000-0000000000a2';
select is(pg_temp.of('a2'), null, 'someone who leaves keeps nothing about the company');

select * from finish();
rollback;
