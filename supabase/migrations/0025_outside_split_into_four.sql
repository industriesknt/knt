-- Migration 0025: outside storage is four spaces, not one.
--
-- He has four outside bays. "Outside storage" was a single area, so four vehicles
-- could only ever be shown as one occupied spot.
--
-- The existing row is renamed rather than replaced, so its id, its occupied mark
-- and anything that ever points at it survive. It becomes Outside 1. Whether the
-- spot he had marked occupied is really Outside 1 is a guess he can correct in one
-- tap; nothing else is assumed.

update public.workshop_areas
   set name = 'Outside 1',
       kind = 'outside',
       capacity = 1
 where name = 'Outside storage';

insert into public.workshop_areas (name, kind, capacity, status, sort_order)
select v.name, 'outside', 1, 'available', v.sort_order
from (values ('Outside 2', 205), ('Outside 3', 206), ('Outside 4', 207)) as v(name, sort_order)
where not exists (select 1 from public.workshop_areas a where a.name = v.name);
