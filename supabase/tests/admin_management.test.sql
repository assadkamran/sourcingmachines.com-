begin;
\ir fixtures.psql
select no_plan();
create function pg_temp.last_event() returns text language sql security definer as $$
  select concat_ws('|', right(actor_id::text, 2), actor_is_admin::text, entity_type, action, old_status, new_status, reason)
  from public.admin_audit_events order by id desc limit 1 $$;
grant execute on function pg_temp.last_event() to authenticated;

-- Nobody but an admin
select pg_temp.sign_in('a1');
select ok(not public.current_user_is_admin(), 'a supplier is not an admin');
select throws_ok($$select public.admin_set_listing_status('30000000-0000-4000-8000-0000000000a2', 'publish', 'x')$$, '42501', null, 'a supplier cannot publish');
select throws_ok($$select public.admin_set_organization_status('10000000-0000-4000-8000-00000000000b', 'suspend', 'x')$$, '42501', null, 'a supplier cannot suspend a rival');
select throws_ok($$select public.admin_set_listing_owner('30000000-0000-4000-8000-0000000000b1', '10000000-0000-4000-8000-00000000000a', 'x')$$, '42501', null, 'a supplier cannot take a listing');
select throws_ok($$select public.admin_set_rfq_status('40000000-0000-4000-8000-000000000001', 'closed', 'x')$$, '42501', null, 'a supplier cannot use the admin request status');
select throws_ok($$select public.admin_set_member('10000000-0000-4000-8000-00000000000b', 'supplier-a@example.test', 'owner', 'x')$$, '42501', null, 'a supplier cannot join another company');
select throws_ok($$select public.admin_remove_member('10000000-0000-4000-8000-00000000000b', '00000000-0000-4000-8000-0000000000b1', 'x')$$, '42501', null, 'a supplier cannot remove a rival''s member');
select throws_ok($$select * from public.admin_user_emails(array['00000000-0000-4000-8000-0000000000d1'::uuid])$$, '42501', null, 'a supplier cannot look up emails');
select throws_ok($$insert into public.organizations (slug, name) values ('test-own', 'Own')$$, '42501', null, 'a supplier cannot add companies');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('listing-images', 'x/y.webp')$$, '42501', null, 'a supplier cannot upload files yet');
select is_empty('select 1 from public.listing_authorship', 'authorship is not visible to suppliers');
select throws_ok($$select private.log_event('listing', gen_random_uuid(), 'fake', '{}')$$, '42501', null, 'users cannot write audit events');
select pg_temp.sign_out();
select throws_ok('select 1 from public.listing_authorship', '42501', null, 'authorship is not visible to visitors');
select throws_ok('select public.current_user_is_admin()', '42501', null, 'visitors cannot call admin functions');

-- Admin: listings
select pg_temp.sign_in('e1');
select ok(public.current_user_is_admin(), 'the admin is recognised');
select lives_ok($$insert into public.listings (organization_id, category_id, slug, title, condition, description, country_code)
  values ('10000000-0000-4000-8000-00000000000a', '20000000-0000-4000-8000-000000000001', 'test-by-admin', 'By admin', 'new', 'x', 'CN')$$,
  'an admin can create a listing for a supplier');
select is(pg_temp.last_event(), 'e1|true|listing|created|draft', 'creation is logged');
select results_eq($$select l.organization_id::text, l.status::text, right(a.created_by::text, 2) from public.listings l
  join public.listing_authorship a on a.listing_id = l.id where l.slug = 'test-by-admin'$$,
  $$values ('10000000-0000-4000-8000-00000000000a', 'draft', 'e1')$$, 'the supplier owns it; the admin is only its author');
select throws_ok($$insert into public.listings (category_id, slug, title, condition, description, country_code)
  values ('20000000-0000-4000-8000-000000000001', 'test-ownerless', 'None', 'new', 'x', 'CN')$$, null, null, 'a listing needs a supplier');
select lives_ok($$update public.listings set title = 'Corrected' where slug = 'test-b-approved'$$, 'an admin can edit a published listing');
select is(pg_temp.last_event(), 'e1|true|listing|edited', 'the edit is logged');
select throws_ok($$select public.admin_set_listing_status('30000000-0000-4000-8000-0000000000a2', 'publish', ' ')$$, '23514', null, 'publishing needs a reason');
select throws_ok($$select public.review_listing('30000000-0000-4000-8000-0000000000b2', 'approved')$$, '23514', null, 'the older function needs one too');
select lives_ok($$select public.admin_set_listing_status('30000000-0000-4000-8000-0000000000a2', 'publish', 'Checked')$$, 'publish');
select is(pg_temp.last_event(), 'e1|true|listing|publish|draft|approved|Checked', 'who, action and reason are logged');
select lives_ok($$select public.admin_set_listing_status('30000000-0000-4000-8000-0000000000a2', 'unpublish', 'Wrong photo')$$, 'unpublish');
select lives_ok($$select public.admin_set_listing_status('30000000-0000-4000-8000-0000000000a2', 'archive', 'Sold')$$, 'archive');
select throws_ok($$select public.admin_set_listing_status('30000000-0000-4000-8000-0000000000a2', 'publish', 'x')$$, '23514', null, 'an archived listing must be restored first');
select lives_ok($$select public.admin_set_listing_status('30000000-0000-4000-8000-0000000000a2', 'restore', 'Back')$$, 'restore');
select is((select status::text from public.listings where slug = 'test-a-draft'), 'draft', 'a restored listing is a draft');
select lives_ok($$select public.admin_set_listing_owner('30000000-0000-4000-8000-0000000000a1', '10000000-0000-4000-8000-00000000000b', 'Wrong supplier')$$, 'change owner');
select is(pg_temp.last_event(), 'e1|true|listing|ownership_changed|Wrong supplier', 'the ownership change is logged');
select is((select organization_id::text from public.rfqs where message = 'one'), '10000000-0000-4000-8000-00000000000a', 'existing requests stay with the original supplier');
select lives_ok($$select public.admin_set_listing_owner('30000000-0000-4000-8000-0000000000a1', '10000000-0000-4000-8000-00000000000c', 'Move')$$, 'move to a pending company');
select throws_ok($$select public.admin_set_listing_owner('30000000-0000-4000-8000-0000000000a1', gen_random_uuid(), 'x')$$, 'P0002', null, 'the new owner must exist');
select lives_ok($$insert into public.listing_images (listing_id, path, alt_text)
  values ('30000000-0000-4000-8000-0000000000b1', '10000000-0000-4000-8000-00000000000b/z.webp', 'x')$$, 'an admin can add images to any listing');
select is(pg_temp.last_event(), 'e1|true|listing|image_added', 'the image is logged');

-- Admin: companies, categories, members, requests
select lives_ok($$insert into public.organizations (slug, name) values ('test-made', 'Made')$$, 'create a company');
select is((select status::text from public.organizations where slug = 'test-made'), 'pending', 'it still needs approval');
select lives_ok($$update public.organizations set name = 'Fixed' where slug = 'test-b'$$, 'edit an approved company');
select throws_ok($$update public.organizations set status = 'approved' where slug = 'test-c'$$, '42501', null, 'company status needs a reason');
select lives_ok($$select public.admin_set_organization_status('10000000-0000-4000-8000-00000000000c', 'reject', 'Incomplete')$$, 'reject');
select throws_ok($$select public.admin_set_listing_status('30000000-0000-4000-8000-0000000000a1', 'suspend', null)$$, '23514', null, 'a missing reason is refused');
select lives_ok($$select public.admin_set_organization_status('10000000-0000-4000-8000-00000000000c', 'approve', 'Completed')$$, 'approve after rejection');
select lives_ok($$select public.admin_set_organization_status('10000000-0000-4000-8000-00000000000c', 'suspend', 'Complaint')$$, 'suspend');
select lives_ok($$select public.admin_set_organization_status('10000000-0000-4000-8000-00000000000c', 'reactivate', 'Resolved')$$, 'reactivate');
select is(pg_temp.last_event(), 'e1|true|organization|reactivate|suspended|approved|Resolved', 'company changes are logged');
select lives_ok($$update public.categories set is_active = false where slug = 'test-category'$$, 'deactivate a category');
select is(pg_temp.last_event(), 'e1|true|category|deactivated', 'category changes are logged');
select lives_ok($$select public.admin_set_member('10000000-0000-4000-8000-00000000000a', 'Buyer-2@example.test', 'member', 'Joined')$$, 'add a member');
select throws_ok($$select public.admin_set_member('10000000-0000-4000-8000-00000000000a', 'supplier-a@example.test', 'member', 'x')$$, '23514', null, 'the last owner cannot be demoted');
select throws_ok($$select public.admin_remove_member('10000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-0000000000a1', 'x')$$, '23514', null, 'or removed while others remain');
select throws_ok($$select public.admin_set_member('10000000-0000-4000-8000-00000000000a', 'admin@example.test', 'owner', 'x')$$, '23514', null, 'an admin cannot join a supplier');
select throws_ok($$insert into public.organization_members (organization_id, user_id) values ('10000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-0000000000e1')$$, '42501', null, 'members change only through the function');
select lives_ok($$select public.admin_set_member('10000000-0000-4000-8000-00000000000a', 'buyer-2@example.test', 'owner', 'Promoted')$$, 'change a role');
select is(pg_temp.last_event(), 'e1|true|organization|member_role_changed|Promoted', 'member changes are logged');
select lives_ok($$select public.admin_remove_member('10000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-0000000000d2', 'Left')$$, 'remove a member');
select throws_ok($$select public.admin_set_rfq_status('40000000-0000-4000-8000-000000000001', 'closed', '')$$, '23514', null, 'a request status needs a reason');
select lives_ok($$select public.admin_set_rfq_status('40000000-0000-4000-8000-000000000001', 'closed', 'Buyer asked')$$, 'close a request');
select is(pg_temp.last_event(), 'e1|true|rfq|status_changed|open|closed|Buyer asked', 'the request change is logged');
select throws_ok($$update public.admin_audit_events set reason = 'x'$$, '42501', null, 'an admin cannot rewrite the log');
select throws_ok('delete from public.admin_audit_events', '42501', null, 'or delete from it');
select throws_ok($$insert into private.admins values ('00000000-0000-4000-8000-0000000000a1')$$, '42501', null, 'an admin cannot create admins through the API');
select is_empty($$select 1 from public.admin_audit_events where action = 'edited' and reason is not null$$, 'a reason never leaks into a later action');

-- An admin who also belongs to a supplier has no admin powers over it
reset role;
insert into public.organization_members (organization_id, user_id, role)
  values ('10000000-0000-4000-8000-00000000000b', '00000000-0000-4000-8000-0000000000e1', 'owner');
select pg_temp.sign_in('e1');
select throws_ok($$select public.admin_set_listing_status('30000000-0000-4000-8000-0000000000b2', 'publish', 'mine')$$, '42501', null, 'cannot approve their own listing');
select throws_ok($$select public.admin_set_organization_status('10000000-0000-4000-8000-00000000000b', 'suspend', 'mine')$$, '42501', null, 'or change their own company status');
select throws_ok($$update public.listings set title = 'Unreviewed' where slug = 'test-b-approved'$$, '42501', null, 'or edit their own published listing');
select throws_ok($$select public.admin_set_listing_owner('30000000-0000-4000-8000-0000000000a2', '10000000-0000-4000-8000-00000000000b', 'mine')$$, '42501', null, 'or take over a listing');

select * from finish();
rollback;
