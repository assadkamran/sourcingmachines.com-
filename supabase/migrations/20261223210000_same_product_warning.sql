-- Finds products a supplier already has, to warn before the same one is added again.
-- It only informs: a supplier may own two of the same machine, so nothing is unique here.

create function private.plain_text(value text) returns text
language sql immutable set search_path = '' as
  -- "RS-2", "rs 2" and "RS2" are the same. Letters of every script are kept.
  $$ select nullif(regexp_replace(lower(value), '[[:space:][:punct:]]+', '', 'g'), '') $$;

-- The same title, or the same manufacturer, model and condition. Archived products do not
-- count. Row level security applies, so nobody learns about drafts of another company.
create function public.same_products(
  organization uuid, title text, manufacturer text, model text, condition public.listing_condition)
returns table (id uuid, title text, status public.listing_status)
language sql stable security invoker set search_path = '' as $$
  select l.id, l.title, l.status
  from public.listings l
  where l.organization_id = same_products.organization
    and l.status <> 'archived'
    and (private.plain_text(l.title) = private.plain_text(same_products.title)
      or (private.plain_text(l.manufacturer) = private.plain_text(same_products.manufacturer)
        and private.plain_text(l.model) = private.plain_text(same_products.model)
        and l.condition = same_products.condition))
  order by l.created_at, l.id
  limit 5
$$;

revoke all on function private.plain_text(text) from public, anon;
grant execute on function private.plain_text(text) to authenticated;
grant execute on function public.same_products(uuid, text, text, text, public.listing_condition) to authenticated;
