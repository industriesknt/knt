-- Migration 0026: a space can be occupied by someone who does not pay.
--
-- Some bays hold the crew's own cars. They take a space and must show as occupied,
-- but they must never generate a weekly charge. So the assignment itself carries
-- whether it is billed: the space is taken either way, the money is not.
--
-- The billing engine already has the same idea on its side (rent_agreements.exempt
-- makes weeks exempt at zero), so this is the storage-facing half of one rule.

alter table public.storage_agreements
  add column if not exists billed boolean not null default true;

create or replace view public.v_storage_ledger as
select
  a.id,
  a.customer_id,
  c.name as customer_name,
  a.vehicle_id,
  v.nickname,
  v.make,
  v.model,
  v.rego,
  a.area_id,
  wa.name as area_name,
  a.rate_cents,
  a.start_date,
  a.end_date,
  a.active,
  c.rent_person_id,
  a.rent_agreement_id,
  a.billed
from public.storage_agreements a
join public.storage_customers c on c.id = a.customer_id
left join public.vehicles v on v.id = a.vehicle_id
left join public.workshop_areas wa on wa.id = a.area_id
where a.deleted_at is null and c.deleted_at is null;

alter view public.v_storage_ledger set (security_invoker = true);
