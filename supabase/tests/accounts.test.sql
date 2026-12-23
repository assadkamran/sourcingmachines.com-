begin;
\ir fixtures.psql
select no_plan();
-- a1 owns A. d1 and d2 are people without a company. b1 never confirmed an address.
update auth.users set email_confirmed_at = now() where id::text like '00000000-0000-4000-8000-%' and email <> 'supplier-b@example.test';
\set A '''10000000-0000-4000-8000-00000000000a'''
\set B '''10000000-0000-4000-8000-00000000000b'''

-- Registration
select pg_temp.sign_out();
select throws_ok($$select public.save_company(null, '{"name":"X Co","summary":"","city":"","country_code":"CN"}')$$, '42501', null, 'visitors cannot register a company');
select pg_temp.sign_in('b1');
select throws_ok($$select public.save_company(null, '{"name":"X Co","summary":"","city":"","country_code":"CN"}')$$, '42501', 'Sign in with a confirmed email address first', 'an unconfirmed address cannot register');
select pg_temp.sign_in('e1');
select throws_ok($$select public.save_company(null, '{"name":"X Co","summary":"","city":"","country_code":"CN"}')$$, '42501', 'An administrator cannot join a supplier company', 'an admin cannot register a company');
select pg_temp.sign_in('d1');
select lives_ok($$select public.save_company(null, '{"name":" Test A ","summary":"Hi","city":"Wuxi","country_code":"CN"}')$$, 'a confirmed person can register');
select results_eq($$select o.name, o.status::text, o.country_code, m.role::text, o.is_demo from public.organizations o
  join public.organization_members m on m.organization_id = o.id where m.user_id = '00000000-0000-4000-8000-0000000000d1'$$,
  $$values ('Test A', 'draft', 'CN', 'owner', false)$$, 'the company is a draft and the person owns it');
select ok((select slug from public.organizations where status = 'draft' and name = 'Test A') ~ '^test-a-[0-9a-f]{6}$', 'a taken address gets a suffix');
select throws_ok($$select public.save_company(null, '{"name":"Second","summary":"","city":"","country_code":"CN"}')$$, '23514', null, 'only one unapproved company at a time');
select throws_ok($$update public.organizations set status = 'approved' where name = 'Test A' and status = 'draft'$$, '42501', null, 'an owner cannot approve their company');
select throws_ok($$insert into public.organization_members (organization_id, user_id, role) values ('10000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-0000000000d1', 'owner')$$, '42501', null, 'nobody can add themselves to a company');
select throws_ok($$insert into public.organization_invitations (organization_id, email) values ('10000000-0000-4000-8000-00000000000a', 'buyer-1@example.test')$$, '42501', null, 'nobody can write an invitation directly');
select pg_temp.sign_in('c1');
select throws_ok($$select public.save_company(null, '{"name":"Another","summary":"","city":"","country_code":"CN"}')$$, '23514', null, 'an owner of a pending company cannot register another');
select pg_temp.sign_in('d2');
select lives_ok($$select public.save_company(null, '{"name":"精密机械","summary":"","city":"","country_code":"CN"}')$$, 'a Chinese name works');
select ok((select slug from public.organizations where name = '精密机械') ~ '^supplier-[0-9a-f]{6}$', 'and gets a usable address');
select throws_ok($$select private.confirmed_email()$$, '42501', null, 'helpers are not callable');

-- Invitations
select pg_temp.sign_in('d1');
select throws_ok($$select public.invite_member('10000000-0000-4000-8000-00000000000a', 'x@example.test', 'member')$$, '42501', null, 'an outsider cannot invite');
select pg_temp.sign_in('e1');
select throws_ok($$select public.invite_member('10000000-0000-4000-8000-00000000000a', 'x@example.test', 'member')$$, '42501', null, 'nor can an admin, who has a separate audited function');
select pg_temp.sign_in('a1');
select lives_ok($$select public.invite_member('10000000-0000-4000-8000-00000000000a', ' Buyer-1@Example.test ', 'member')$$, 'an owner can invite');
select throws_ok($$select public.invite_member('10000000-0000-4000-8000-00000000000a', 'supplier-a@example.test', 'member')$$, '23514', null, 'not someone who already belongs');
select lives_ok($$select public.invite_member('10000000-0000-4000-8000-00000000000a', 'supplier-b@example.test', 'member')$$, 'inviting an address reveals nothing about the account');
create temp table inv as select id, email from public.organization_invitations where organization_id = :A;
grant select on inv to authenticated;
select is((select count(*) from inv), 2::bigint, 'the owner sees both');
select pg_temp.sign_in('b1');
select is_empty('select * from public.my_invitations()', 'an unconfirmed address sees no invitation');
select throws_ok($$select public.answer_invitation((select id from inv where email like 'supplier-b%'), true)$$, 'P0002', null, 'and cannot accept one');
select pg_temp.sign_in('d2');
select is_empty('select * from public.my_invitations()', 'someone else sees nothing');
select is_empty('select * from public.organization_invitations', 'nor in the table');
select throws_ok($$select public.answer_invitation((select id from inv where email like 'buyer-1%'), true)$$, 'P0002', null, 'and cannot accept it');
select throws_ok($$select public.cancel_invitation((select id from inv where email like 'buyer-1%'))$$, '42501', null, 'or cancel it');
select pg_temp.sign_in('d1');
select results_eq('select company_name, member_role::text from public.my_invitations()', $$values ('Test A', 'member')$$, 'the invited person sees it');
select lives_ok($$select public.answer_invitation((select id from inv where email like 'buyer-1%'), true)$$, 'and can accept it');
select throws_ok($$select public.answer_invitation((select id from inv where email like 'buyer-1%'), true)$$, 'P0002', null, 'only once');
select is((select role::text from public.organization_members where organization_id = :A and user_id = auth.uid()), 'member', 'joining as a member');
select is((select count(*) from public.rfqs where organization_id = :A), 1::bigint, 'and sees the requests of that company');

-- A member is not an owner
select throws_ok($$select public.invite_member('10000000-0000-4000-8000-00000000000a', 'x@example.test', 'member')$$, '42501', null, 'a member cannot invite');
select throws_ok($$select public.change_member('10000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-0000000000d1', 'owner')$$, '42501', null, 'a member cannot promote themselves');
select throws_ok($$select public.change_member('10000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-0000000000a1', null)$$, '42501', null, 'a member cannot remove the owner');
select is((select count(*) from public.company_people(:A) where email is not null), 0::bigint, 'a member sees no email addresses');
select throws_ok($$select * from public.company_people('10000000-0000-4000-8000-00000000000b')$$, '42501', null, 'nor anyone in another company');

-- Owner rules
select pg_temp.sign_in('a1');
select is((select count(*) from public.company_people(:A) where email is not null), 2::bigint, 'an owner sees the addresses');
select throws_ok($$select public.change_member('10000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-0000000000a1', null)$$, '23514', 'Make someone else an owner first', 'the last owner cannot leave');
select throws_ok($$select public.change_member('10000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-0000000000a1', 'member')$$, '23514', null, 'or step down');
select throws_ok($$select public.change_member('10000000-0000-4000-8000-00000000000b', '00000000-0000-4000-8000-0000000000b1', null)$$, '42501', null, 'an owner cannot touch another company');
select lives_ok($$select public.change_member('10000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-0000000000d1', 'owner')$$, 'an owner can promote');
select lives_ok($$select public.change_member('10000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-0000000000a1', null)$$, 'then leave');
select is_empty($$select 1 from public.organization_invitations$$, 'and loses access to invitations');

-- Suspension, expiry, admins
set local role postgres;
update public.organizations set status = 'suspended' where id = :A;
select pg_temp.sign_in('d1');
select throws_ok($$select public.invite_member('10000000-0000-4000-8000-00000000000a', 'y@example.test', 'member')$$, '42501', 'This company is suspended', 'a suspended company cannot invite');
set local role postgres;
update public.organizations set status = 'approved' where id = :A;
insert into public.organization_invitations (id, organization_id, email, role, expires_at) values
  ('50000000-0000-4000-8000-000000000001', :A, 'buyer-2@example.test', 'member', now() - interval '1 minute'),
  ('50000000-0000-4000-8000-000000000002', :A, 'admin@example.test', 'owner', now() + interval '1 day'),
  ('50000000-0000-4000-8000-000000000003', :B, 'buyer-2@example.test', 'member', now() + interval '1 day');
select pg_temp.sign_in('d2');
select throws_ok($$select public.answer_invitation('50000000-0000-4000-8000-000000000001', true)$$, 'P0002', null, 'an expired invitation is closed');
select lives_ok($$select public.answer_invitation('50000000-0000-4000-8000-000000000003', false)$$, 'an invitation can be declined');
select is((select count(*) from public.organization_members where organization_id = :B), 0::bigint, 'which adds nobody');
select pg_temp.sign_in('e1');
select throws_ok($$select public.answer_invitation('50000000-0000-4000-8000-000000000002', true)$$, '42501', null, 'an admin cannot join a supplier');
select results_eq($$select action from public.admin_audit_events where entity_id = '10000000-0000-4000-8000-00000000000a' and action like 'member%' order by id$$,
  array['member_joined', 'member_role_changed', 'member_left'], 'membership changes are recorded');

select * from finish();
rollback;
