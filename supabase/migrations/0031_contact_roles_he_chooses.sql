-- Migration 0031: the roles he picks for a contact.
--
-- Until now a contact's roles only arrived by being used: a bay made someone a
-- storage customer, an account made them a member. He asked to say what a
-- contact is up front, including sponsor, which his spec never listed.
--
-- Two kinds of role now exist and both are kept:
--   chosen  - customer, supplier, sponsor, member, contractor: he ticks these.
--   derived - storage_customer, vehicle_owner, merch_customer: the app adds
--             these from what the contact is actually attached to, and never
--             removes them because a chip was unticked.

alter table public.contact_roles drop constraint if exists contact_roles_role_check;

alter table public.contact_roles
  add constraint contact_roles_role_check
  check (role in (
    'customer','supplier','sponsor','member','contractor',
    'storage_customer','vehicle_owner','merch_customer'
  ));

-- Anyone already billed for a space is a customer in his words too.
insert into public.contact_roles (contact_id, role)
select distinct sc.contact_id, 'customer'
  from public.storage_customers sc
 where sc.contact_id is not null and sc.deleted_at is null
on conflict do nothing;
