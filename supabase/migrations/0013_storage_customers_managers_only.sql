-- Migration 0013: storage customer names and contact details are manager only.
--
-- Owner decision (31 Dec): plain members see that a bay is earning and what it
-- earns, not who is paying. Reading and writing customer records now needs the
-- owner or administrator role rather than any workshop or finance permission.
-- The storage ledger view joins storage_customers, so for everyone else the
-- customer name comes back null; the app shows "Storage customer" instead.

drop policy if exists customers_read on public.storage_customers;
create policy customers_read on public.storage_customers for select
  using (public.knt_role() in ('owner', 'admin'));

drop policy if exists customers_write on public.storage_customers;
create policy customers_write on public.storage_customers for all
  using (public.knt_role() in ('owner', 'admin'))
  with check (public.knt_role() in ('owner', 'admin'));
