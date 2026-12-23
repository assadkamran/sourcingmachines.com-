-- Suppliers a buyer saved or follows. Two separate private lists: only the buyer can read
-- or change them, and no function gives a supplier or admin the names behind them.

create table public.supplier_favorites (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, organization_id)
);
create table public.supplier_follows (like public.supplier_favorites including defaults including indexes);
alter table public.supplier_follows
  add foreign key (user_id) references public.profiles (id) on delete cascade,
  add foreign key (organization_id) references public.organizations (id) on delete cascade;
create index supplier_favorites_organization_idx on public.supplier_favorites (organization_id);
create index supplier_follows_organization_idx on public.supplier_follows (organization_id);

alter table public.supplier_favorites enable row level security;
alter table public.supplier_follows enable row level security;
grant all on public.supplier_favorites, public.supplier_follows to service_role;
grant select, delete, insert (organization_id) on public.supplier_favorites, public.supplier_follows to authenticated;

create policy "Read own favorites" on public.supplier_favorites for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Remove own favorites" on public.supplier_favorites for delete to authenticated
  using (user_id = (select auth.uid()));
create policy "Save approved suppliers" on public.supplier_favorites for insert to authenticated
  with check (user_id = (select auth.uid()) and not private.is_member(organization_id)
    and exists (select 1 from public.organizations o where o.id = organization_id and o.status = 'approved'));
create policy "Read own follows" on public.supplier_follows for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Remove own follows" on public.supplier_follows for delete to authenticated
  using (user_id = (select auth.uid()));
create policy "Follow approved suppliers" on public.supplier_follows for insert to authenticated
  with check (user_id = (select auth.uid()) and not private.is_member(organization_id)
    and exists (select 1 from public.organizations o where o.id = organization_id and o.status = 'approved'));
