-- Accounts page in the admin area: find people and the companies they belong to.
-- Read only, administrators only.
create function public.admin_find_people(search text default '', page integer default 1)
returns table (
  user_id uuid, email text, full_name text, company_name text, country_code text,
  joined_at timestamptz, last_sign_in_at timestamptz, is_confirmed boolean, is_administrator boolean,
  companies jsonb, total bigint
)
language plpgsql stable security definer set search_path = '' as $$
declare
  -- Typed % and _ are ordinary characters.
  pattern text := '%' || regexp_replace(left(btrim(coalesce(search, '')), 100), '([\\%_])', '\\\1', 'g') || '%';
begin
  if not private.is_admin() then
    raise exception 'Administrators only' using errcode = '42501';
  end if;
  return query
    select u.id, u.email::text, p.full_name, p.company_name, p.country_code, u.created_at, u.last_sign_in_at,
      u.email_confirmed_at is not null,
      exists (select 1 from private.admins a where a.user_id = u.id),
      coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'name', o.name, 'role', m.role) order by o.name)
        from public.organization_members m join public.organizations o on o.id = m.organization_id
        where m.user_id = u.id), '[]'::jsonb),
      count(*) over ()
    from auth.users u join public.profiles p on p.id = u.id
    where u.email ilike pattern or p.full_name ilike pattern or p.company_name ilike pattern
      or exists (select 1 from public.organization_members m join public.organizations o on o.id = m.organization_id
        where m.user_id = u.id and o.name ilike pattern)
    order by u.created_at desc, u.id
    limit 50 offset (greatest(least(coalesce(page, 1), 10000), 1) - 1) * 50;
end $$;
revoke all on function public.admin_find_people(text, integer) from public, anon, authenticated;
grant execute on function public.admin_find_people(text, integer) to authenticated;
