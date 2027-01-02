-- Migration 0030: the bay board stops carrying a guessed owner.
--
-- The board carried vehicle_owner, which fell back through the customer, then
-- the vehicle's owner contact, then the member profile. For a space held by a
-- vehicle alone that printed a person who was never entered for that space,
-- which is exactly the inference his rule forbids: a bay shows the identifier
-- that was put in it and nothing else. Nothing in the app reads the column, so
-- it goes rather than being quietly blanked.

drop view if exists public.v_bay_board;

create view public.v_bay_board as
select
  a.id as area_id,
  a.name as area_name,
  a.kind,
  a.status as area_status,
  a.sort_order,
  ag.id as agreement_id,
  ag.customer_id,
  ct.id as contact_id,
  ct.full_name as contact_name,
  vv.id as vehicle_id,
  coalesce(vv.nickname, nullif(trim(concat_ws(' ', vv.make, vv.model)), '')) as vehicle_name,
  vv.rego,
  vv.status as vehicle_status,
  vv.ownership_type,
  case
    when ct.id is not null or sc.id is not null then 'customer'
    when vv.id is not null then 'vehicle'
    else null
  end as occupant_kind,
  coalesce(ct.full_name, sc.name, vv.nickname, nullif(trim(concat_ws(' ', vv.make, vv.model)), ''), vv.rego) as occupant_label
from public.workshop_areas a
left join public.storage_agreements ag
  on ag.area_id = a.id and ag.active and ag.deleted_at is null
left join public.storage_customers sc on sc.id = ag.customer_id
left join public.contacts ct on ct.id = sc.contact_id
left join lateral (
  select v.*
  from public.vehicles v
  where (ag.vehicle_id is not null and v.id = ag.vehicle_id)
     or (ag.id is null and v.area_id = a.id)
  limit 1
) vv on true
where a.active;

alter view public.v_bay_board set (security_invoker = true);
grant select on public.v_bay_board to authenticated;
