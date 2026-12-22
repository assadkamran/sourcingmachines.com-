-- Supplier listing management: photo files, limits, and a review that cannot
-- publish something the admin has not seen. Additive: nothing is removed.

-- Listing rules for suppliers --------------------------------------------------------

-- Admins may keep a listing in a category they have switched off. Suppliers may not
-- choose one, even with a hand-made request.
create function private.check_listing_category()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or private.is_admin() then return new; end if;
  if tg_op = 'UPDATE' and new.category_id = old.category_id then return new; end if;
  if not exists (select 1 from public.categories c where c.id = new.category_id and c.is_active) then
    raise exception 'Choose a category from the list' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger check_category before insert or update of category_id on public.listings
  for each row execute function private.check_listing_category();

-- Images -----------------------------------------------------------------------------

-- Takes the same lock as an admin review, then checks again. Without this, a photo
-- could be swapped in the moment between the policy check and the approval.
create function private.guard_listing_image()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  target uuid := case when tg_op = 'DELETE' then old.listing_id else new.listing_id end;
  listing record;
begin
  select l.status, l.organization_id into listing from public.listings l where l.id = target for update;
  if found and (select auth.uid()) is not null and not private.can_administer(listing.organization_id)
    and listing.status not in ('draft', 'rejected') then
    raise exception 'Move the listing back to draft before changing its photos' using errcode = '42501';
  end if;
  if tg_op = 'INSERT' and (select count(*) from public.listing_images i where i.listing_id = target) >= 12 then
    raise exception 'A listing can have up to 12 photos' using errcode = '23514';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger guard_change before insert or update or delete on public.listing_images
  for each row execute function private.guard_listing_image();

-- A photo change is a change to the listing: it moves updated_at and records who
-- made it.
create function private.touch_listing()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.listings l set updated_at = now()
  where l.id = case when tg_op = 'DELETE' then old.listing_id else new.listing_id end;
  return null;
end $$;
create trigger touch_listing after insert or update or delete on public.listing_images
  for each row execute function private.touch_listing();

-- Each photo sits in its own listing's folder, not just the company's.
alter policy "Suppliers add images to editable listings" on public.listing_images
  with check (exists (
    select 1 from public.listings l where l.id = listing_id and l.status in ('draft', 'rejected')
      and private.is_active_supplier(l.organization_id)
      and path ~ ('^' || l.organization_id || '/' || l.id || '/[0-9a-f-]{36}\.(jpg|png|webp)$')));

-- Files ------------------------------------------------------------------------------

-- Goes by the listing, not the company folder, so access follows the listing when an
-- admin moves it to another supplier.
create function private.can_edit_listing_file(object_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.listings l
    where l.id::text = split_part(object_name, '/', 2) and l.status in ('draft', 'rejected')
      and private.is_active_supplier(l.organization_id));
$$;
create function private.can_upload_listing_file(object_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.listings l
    where l.id::text = split_part(object_name, '/', 2) and l.status in ('draft', 'rejected')
      and private.is_active_supplier(l.organization_id)
      and object_name ~ ('^' || l.organization_id || '/' || l.id || '/[0-9a-f-]{36}\.(jpg|png|webp)$'))
    -- Room for 12 photos plus a few uploads that were never attached.
    and (select count(*) from storage.objects o where o.bucket_id = 'listing-images'
      and split_part(o.name, '/', 2) = split_part(object_name, '/', 2)) < 24;
$$;
revoke all on function private.can_edit_listing_file(text), private.can_upload_listing_file(text) from public;
grant execute on function private.can_edit_listing_file(text), private.can_upload_listing_file(text) to authenticated;

create policy "Suppliers read files of editable listings" on storage.objects for select to authenticated
  using (bucket_id = 'listing-images' and private.can_edit_listing_file(name));
create policy "Suppliers upload files to editable listings" on storage.objects for insert to authenticated
  with check (bucket_id = 'listing-images' and private.can_upload_listing_file(name));
create policy "Suppliers remove files of editable listings" on storage.objects for delete to authenticated
  using (bucket_id = 'listing-images' and private.can_edit_listing_file(name));

-- Review -----------------------------------------------------------------------------

-- seen_at is the listing's updated_at on the page the admin was looking at.
create function public.admin_review_listing(listing_id uuid, action text, reason text, seen_at timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare
  changed_at timestamptz;
begin
  if not private.is_admin() then
    raise exception 'Administrators only' using errcode = '42501';
  end if;
  select l.updated_at into changed_at from public.listings l
  where l.id = admin_review_listing.listing_id for update;
  if found and changed_at is distinct from admin_review_listing.seen_at then
    raise exception 'This listing changed after you opened it. Reload the page and check it again' using errcode = '23514';
  end if;
  perform public.admin_set_listing_status(admin_review_listing.listing_id, admin_review_listing.action, admin_review_listing.reason);
end $$;
revoke all on function public.admin_review_listing(uuid, text, text, timestamptz) from public, anon;
grant execute on function public.admin_review_listing(uuid, text, text, timestamptz) to authenticated;
