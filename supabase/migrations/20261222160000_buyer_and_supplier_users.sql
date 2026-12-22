-- One account can both buy and supply. Buying needs only an account; supplying
-- needs membership of a company. profiles.intent is what the person chose at
-- sign-up, not a permission.

-- The insert trigger already refuses a request to a company the buyer belongs to.
-- The policy now says so too, so either one is enough on its own. The trigger
-- fills organization_id from the listing before this check runs.
alter policy "Buyers send quote requests" on public.rfqs
  with check (buyer_id = (select auth.uid()) and not private.is_member(organization_id));

-- Values for the public search filters. Runs as the caller, so row level security
-- limits it to what they may read.
create function public.listing_filter_options()
returns table (manufacturers text[], provinces text[])
language sql stable set search_path = '' as $$
  select
    coalesce(array_agg(distinct l.manufacturer order by l.manufacturer) filter (where l.manufacturer is not null), '{}'),
    coalesce(array_agg(distinct l.province order by l.province) filter (where l.province is not null), '{}')
  from public.listings l
  where l.status = 'approved';
$$;
revoke all on function public.listing_filter_options() from public;
grant execute on function public.listing_filter_options() to anon, authenticated;
