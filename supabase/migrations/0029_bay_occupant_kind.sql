-- Migration 0029: a space held by a vehicle says so.
--
-- The board decided who holds a space by asking whether an agreement existed.
-- A vehicle hold is also an agreement (with no customer on it), so a car in a
-- bay was reported as a customer, and the Bays screen offered to take "them"
-- out instead of the vehicle. Who holds the space is now decided by who is
-- actually named on it: a contact first, then a vehicle.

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
  coalesce(ct.full_name, sc.name, vc.full_name, pm.full_name) as vehicle_owner,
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
left join public.contacts vc on vc.id = vv.owner_contact_id
left join public.profiles pm on pm.id = vv.owner_member_id
where a.active;

alter view public.v_bay_board set (security_invoker = true);
grant select on public.v_bay_board to authenticated;
