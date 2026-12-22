-- Who can do what. Three layers: table and column grants, row level security,
-- and the guard triggers in the previous migration.

-- Start from nothing, including for tables added later.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
revoke all on all functions in schema private from public;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;
alter default privileges revoke execute on functions from public;

-- Policies and check constraints call these as the current user.
grant usage on schema private to anon, authenticated, service_role;
grant execute on function
  private.is_admin(), private.is_member(uuid), private.is_owner(uuid),
  private.is_active_supplier(uuid), private.valid_specifications(jsonb)
to anon, authenticated, service_role;

grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

grant execute on function
  public.review_organization(uuid, public.organization_status, text),
  public.review_listing(uuid, public.listing_status, text)
to authenticated;

alter table private.admins enable row level security;
alter table public.profiles enable row level security;
alter table public.organizations enable row level security;
alter table public.organization_members enable row level security;
alter table public.categories enable row level security;
alter table public.listings enable row level security;
alter table public.listing_images enable row level security;
alter table public.moderation_decisions enable row level security;
alter table public.rfqs enable row level security;
alter table public.rfq_messages enable row level security;
alter table public.admin_audit_events enable row level security;

-- Profiles: your own, or any if you are an admin.
grant select on public.profiles to authenticated;
grant update (full_name, company_name, country_code) on public.profiles to authenticated;
create policy "Read own profile" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.is_admin()));
create policy "Update own profile" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Companies: approved ones are public. Phase 3 adds the onboarding function.
grant select on public.organizations to anon, authenticated;
grant update (name, summary, city, province, status) on public.organizations to authenticated;
create policy "Visitors read approved companies" on public.organizations for select to anon
  using (status = 'approved');
create policy "Read approved or own companies" on public.organizations for select to authenticated
  using (status = 'approved' or private.is_member(id) or (select private.is_admin()));
create policy "Owners update their company" on public.organizations for update to authenticated
  using (private.is_owner(id)) with check (private.is_owner(id));

grant select on public.organization_members to authenticated;
create policy "Read members of own company" on public.organization_members for select to authenticated
  using (private.is_member(organization_id) or (select private.is_admin()));

-- Categories: admins manage them. Deactivate instead of deleting.
grant select on public.categories to anon, authenticated;
grant insert, update on public.categories to authenticated;
create policy "Visitors read active categories" on public.categories for select to anon
  using (is_active);
create policy "Read active categories" on public.categories for select to authenticated
  using (is_active or (select private.is_admin()));
create policy "Admins add categories" on public.categories for insert to authenticated
  with check ((select private.is_admin()));
create policy "Admins update categories" on public.categories for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- Listings: public when both the listing and its company are approved.
grant select on public.listings to anon, authenticated;
grant insert (
  organization_id, category_id, slug, title, condition, description, manufacturer, model, year,
  city, province, country_code, origin, price_visibility, currency, indicative_price, quantity,
  lead_time, warranty, video_url, specifications, search_terms
) on public.listings to authenticated;
grant update (
  category_id, slug, title, condition, description, manufacturer, model, year,
  city, province, country_code, origin, price_visibility, currency, indicative_price, quantity,
  lead_time, warranty, video_url, specifications, search_terms, status
) on public.listings to authenticated;
create policy "Visitors read approved listings" on public.listings for select to anon
  using (status = 'approved' and exists (
    select 1 from public.organizations o where o.id = organization_id and o.status = 'approved'));
create policy "Read approved or own listings" on public.listings for select to authenticated
  using (
    (status = 'approved' and exists (
      select 1 from public.organizations o where o.id = organization_id and o.status = 'approved'))
    or private.is_member(organization_id)
    or (select private.is_admin())
  );
create policy "Approved suppliers add listings" on public.listings for insert to authenticated
  with check (private.is_active_supplier(organization_id));
create policy "Approved suppliers update own listings" on public.listings for update to authenticated
  using (private.is_active_supplier(organization_id))
  with check (private.is_active_supplier(organization_id));

-- Images follow their listing. The subquery applies the listing policies above.
grant select on public.listing_images to anon, authenticated;
grant insert (listing_id, path, alt_text, sort_order), update (alt_text, sort_order), delete
  on public.listing_images to authenticated;
create policy "Read images of visible listings" on public.listing_images for select to anon, authenticated
  using (exists (select 1 from public.listings l where l.id = listing_id));
create policy "Suppliers add images to editable listings" on public.listing_images for insert to authenticated
  with check (exists (
    select 1 from public.listings l where l.id = listing_id and l.status in ('draft', 'rejected')
      and private.is_active_supplier(l.organization_id)
      and starts_with(path, l.organization_id::text || '/')));
create policy "Suppliers update images of editable listings" on public.listing_images for update to authenticated
  using (exists (
    select 1 from public.listings l where l.id = listing_id and l.status in ('draft', 'rejected')
      and private.is_active_supplier(l.organization_id)));
create policy "Suppliers remove images of editable listings" on public.listing_images for delete to authenticated
  using (exists (
    select 1 from public.listings l where l.id = listing_id and l.status in ('draft', 'rejected')
      and private.is_active_supplier(l.organization_id)));

grant select on public.moderation_decisions to authenticated;
create policy "Read decisions about own company" on public.moderation_decisions for select to authenticated
  using (private.is_member(organization_id) or (select private.is_admin()));

-- Quote requests: the buyer, the listing's supplier and admins. Never visitors.
grant select on public.rfqs to authenticated;
grant insert (listing_id, quantity, destination_country, target_timeline, message) on public.rfqs to authenticated;
grant update (status) on public.rfqs to authenticated;
create policy "Read own quote requests" on public.rfqs for select to authenticated
  using (buyer_id = (select auth.uid()) or private.is_active_supplier(organization_id) or (select private.is_admin()));
create policy "Buyers send quote requests" on public.rfqs for insert to authenticated
  with check (buyer_id = (select auth.uid()));
create policy "Buyers update own quote requests" on public.rfqs for update to authenticated
  using (buyer_id = (select auth.uid())) with check (buyer_id = (select auth.uid()));

-- Messages cannot be edited or deleted. Admins can read but not take part.
grant select on public.rfq_messages to authenticated;
grant insert (rfq_id, kind, body, currency, price, valid_until, lead_time) on public.rfq_messages to authenticated;
create policy "Read messages of visible quote requests" on public.rfq_messages for select to authenticated
  using (exists (select 1 from public.rfqs r where r.id = rfq_id));
create policy "Reply to own quote requests" on public.rfq_messages for insert to authenticated
  with check (sender_id = (select auth.uid()) and exists (select 1 from public.rfqs r where r.id = rfq_id));

grant select on public.admin_audit_events to authenticated;
create policy "Admins read the audit log" on public.admin_audit_events for select to authenticated
  using ((select private.is_admin()));
