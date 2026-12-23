-- Two more states for a supplier application. On its own, because a new value cannot be
-- used in the transaction that adds it.
alter type public.organization_status add value if not exists 'draft' before 'pending';
alter type public.organization_status add value if not exists 'changes_requested' after 'pending';
