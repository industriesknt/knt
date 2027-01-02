-- Migration 0028: contacts. One person, one record, whatever hats they wear.
--
-- Until now a person could exist three times: as an account in profiles, as a
-- name in rent_people (the storage ledger), and as a name in storage_customers
-- (who sits in a bay). The same six people exist in two of those tables today.
-- This migration makes contacts the master record and links the old tables to
-- it. Nothing is copied out of the old tables and nothing is dropped: they keep
-- their rows, their ids and their foreign keys, so every screen and function
-- keeps working while the rest of the program moves across stage by stage.
--
-- It also settles how a bay is held. A space can be held by a customer, by a
-- vehicle, or by both, and never requires both. His rule, 2 January 2027.

-- ---------- the master record ----------

create table if not exists public.contacts (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'person' check (kind in ('person','organisation')),
  full_name text not null,
  business_name text,
  phone text,
  email text,
  address text,
  notes text,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists contacts_name_idx on public.contacts (lower(full_name));
create index if not exists contacts_phone_idx on public.contacts (phone) where phone is not null;
create index if not exists contacts_email_idx on public.contacts (lower(email)) where email is not null;

-- A person can hold several roles at once: member, storage customer, vehicle
-- owner, merch customer, supplier, contractor.
create table if not exists public.contact_roles (
  contact_id uuid not null references public.contacts(id) on delete cascade,
  role text not null check (role in ('member','storage_customer','vehicle_owner','merch_customer','supplier','contractor')),
  created_at timestamptz not null default now(),
  primary key (contact_id, role)
);

-- ---------- links from the tables that already hold people ----------

alter table public.profiles add column if not exists contact_id uuid references public.contacts(id) on delete set null;
alter table public.storage_customers add column if not exists contact_id uuid references public.contacts(id) on delete set null;
alter table public.rent_people add column if not exists contact_id uuid references public.contacts(id) on delete set null;
alter table public.suppliers add column if not exists contact_id uuid references public.contacts(id) on delete set null;
alter table public.orders add column if not exists contact_id uuid references public.contacts(id) on delete set null;
alter table public.vehicles add column if not exists owner_contact_id uuid references public.contacts(id) on delete set null;

-- One contact per row of each of these tables, and one row per contact: a
-- person cannot be two storage customers or two members.
create unique index if not exists profiles_contact_key on public.profiles (contact_id) where contact_id is not null;
-- A deleted customer row is history: it may point at the same contact as the
-- live row that replaced it, so only live rows are held to one per contact.
create unique index if not exists storage_customers_contact_key on public.storage_customers (contact_id) where contact_id is not null and deleted_at is null;
create unique index if not exists rent_people_contact_key on public.rent_people (contact_id) where contact_id is not null;
create unique index if not exists suppliers_contact_key on public.suppliers (contact_id) where contact_id is not null;

-- ---------- backfill ----------

-- Order matters. The storage ledger's people (rent_people) are the ones the
-- billing engine already knows, so they become the contacts first; the storage
-- customers then join them by exact name rather than creating a second record
-- for the same person. Name matching is only ever used here, once, on rows that
-- were created from the same seed list, and the pairing is written to the audit
-- log so it can be seen and undone.
do $$
declare
  r record;
  c uuid;
begin
  for r in select * from public.rent_people where contact_id is null order by created_at loop
    select id into c from public.contacts
     where archived = false and lower(full_name) = lower(r.full_name)
     order by created_at limit 1;
    if c is null then
      insert into public.contacts (full_name, notes, created_at)
      values (r.full_name, r.notes, r.created_at)
      returning id into c;
    end if;
    update public.rent_people set contact_id = c where id = r.id;
    insert into public.contact_roles (contact_id, role) values (c, 'storage_customer') on conflict do nothing;
  end loop;

  for r in select * from public.storage_customers where contact_id is null order by created_at loop
    select id into c from public.contacts
     where archived = false and lower(full_name) = lower(r.name)
     order by created_at limit 1;
    if c is null then
      insert into public.contacts (full_name, phone, email, notes, created_at)
      values (r.name, r.phone, r.email, r.notes, r.created_at)
      returning id into c;
    else
      update public.contacts
         set phone = coalesce(phone, r.phone),
             email = coalesce(email, r.email),
             updated_at = now()
       where id = c;
    end if;
    update public.storage_customers set contact_id = c where id = r.id;
    insert into public.contact_roles (contact_id, role) values (c, 'storage_customer') on conflict do nothing;
  end loop;

  for r in select * from public.profiles where contact_id is null loop
    select id into c from public.contacts
     where archived = false and lower(full_name) = lower(r.full_name)
     order by created_at limit 1;
    if c is null then
      insert into public.contacts (full_name, email)
      values (r.full_name, r.email)
      returning id into c;
    end if;
    update public.profiles set contact_id = c where id = r.id;
    insert into public.contact_roles (contact_id, role) values (c, 'member') on conflict do nothing;
  end loop;

  for r in select * from public.suppliers where contact_id is null loop
    insert into public.contacts (kind, full_name, email, phone, notes)
    values ('organisation', r.name, r.email, r.phone, r.notes)
    returning id into c;
    update public.suppliers set contact_id = c where id = r.id;
    insert into public.contact_roles (contact_id, role) values (c, 'supplier') on conflict do nothing;
  end loop;

  -- a vehicle's owner, whichever of the two old columns carried it
  update public.vehicles v
     set owner_contact_id = sc.contact_id
    from public.storage_customers sc
   where v.owner_customer_id = sc.id and v.owner_contact_id is null;

  update public.vehicles v
     set owner_contact_id = p.contact_id
    from public.profiles p
   where v.owner_member_id = p.id and v.owner_contact_id is null;

  insert into public.contact_roles (contact_id, role)
  select distinct owner_contact_id, 'vehicle_owner' from public.vehicles where owner_contact_id is not null
  on conflict do nothing;

  -- orders keep their typed name and gain a contact only where the name matches
  -- exactly one contact. An ambiguous name stays as text; nothing is guessed.
  update public.orders o
     set contact_id = (
       select c.id from public.contacts c
        where lower(c.full_name) = lower(o.customer_name) and c.archived = false
        limit 1
     )
   where o.contact_id is null
     and (select count(*) from public.contacts c2 where lower(c2.full_name) = lower(o.customer_name)) = 1;

  insert into public.contact_roles (contact_id, role)
  select distinct contact_id, 'merch_customer' from public.orders where contact_id is not null
  on conflict do nothing;
end $$;

-- ---------- a bay is held by a customer or a vehicle, never both required ----------

alter table public.storage_agreements alter column customer_id drop not null;

alter table public.storage_agreements drop constraint if exists storage_agreements_occupant;
alter table public.storage_agreements
  add constraint storage_agreements_occupant
  check (customer_id is not null or vehicle_id is not null);

-- The board now reads one occupancy record per space and says who or what is in
-- it. A vehicle only counts as occupying a space when no agreement does, so a
-- vehicle can never be a second source of truth for the same bay.
-- It is dropped rather than replaced: the columns are reordered and added, which
-- a replace refuses to do.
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
    when ag.id is not null then 'customer'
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

-- One list of contacts with their roles, for every picker in the app.
create or replace view public.v_contacts as
select
  c.id,
  c.kind,
  c.full_name,
  c.business_name,
  c.phone,
  c.email,
  c.address,
  c.notes,
  c.archived,
  c.created_at,
  coalesce(
    (select array_agg(cr.role order by cr.role) from public.contact_roles cr where cr.contact_id = c.id),
    '{}'::text[]
  ) as roles
from public.contacts c;

alter view public.v_contacts set (security_invoker = true);

-- ---------- putting a vehicle in a space ----------

-- A vehicle can hold a space on its own. That is a space hold, not a billing
-- agreement: no customer, no rate, not billed.
create or replace function public.knt_bay_put_vehicle(p_area uuid, p_vehicle uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_taken text;
  v_agreement uuid;
begin
  if not public.knt_can('workshop.edit') then raise exception 'not permitted'; end if;
  if p_area is null then raise exception 'pick a space'; end if;

  select coalesce(ct.full_name, sc.name, vv.nickname, nullif(trim(concat_ws(' ', vv.make, vv.model)), ''), 'That space')
    into v_taken
    from public.v_bay_board b
    left join public.storage_agreements ag on ag.id = b.agreement_id
    left join public.storage_customers sc on sc.id = ag.customer_id
    left join public.contacts ct on ct.id = sc.contact_id
    left join public.vehicles vv on vv.id = b.vehicle_id
   where b.area_id = p_area
     and (b.agreement_id is not null or b.vehicle_id is not null)
     and coalesce(b.vehicle_id, '00000000-0000-0000-0000-000000000000'::uuid) <> p_vehicle
   limit 1;
  if v_taken is not null then
    raise exception '% is already in that space', v_taken;
  end if;

  -- reuse a hold this vehicle already has, rather than making a new row each time
  select id into v_agreement
    from public.storage_agreements
   where vehicle_id = p_vehicle and customer_id is null and deleted_at is null and active
   order by created_at desc limit 1;

  if v_agreement is null then
    insert into public.storage_agreements (customer_id, vehicle_id, area_id, rate_cents, start_date, billed)
    values (null, p_vehicle, p_area, 0, current_date, false)
    returning id into v_agreement;
  else
    update public.storage_agreements set area_id = p_area where id = v_agreement;
  end if;

  update public.workshop_areas wa
     set status = case when exists (
           select 1 from public.storage_agreements x
            where x.area_id = wa.id and x.deleted_at is null and x.active
         ) then 'occupied' else 'available' end
   where wa.id = p_area;

  update public.vehicles set area_id = p_area, status = 'stored', updated_at = now() where id = p_vehicle;

  return jsonb_build_object('area_id', p_area, 'vehicle_id', p_vehicle, 'agreement_id', v_agreement);
end $$;

grant execute on function public.knt_bay_put_vehicle(uuid, uuid) to authenticated;

-- Clearing a space must not leave the vehicle claiming it.
create or replace function public.knt_bay_clear(p_area uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_vehicle uuid;
begin
  if not public.knt_can('workshop.edit') then raise exception 'not permitted'; end if;

  update public.storage_agreements
     set area_id = null
   where area_id = p_area and deleted_at is null and active;

  update public.vehicles
     set area_id = null, updated_at = now()
   where area_id = p_area
  returning id into v_vehicle;

  update public.workshop_areas
     set status = case when exists (
           select 1 from public.storage_agreements x
            where x.area_id = workshop_areas.id and x.deleted_at is null and x.active
         ) then 'occupied' else 'available' end
   where id = p_area;

  return jsonb_build_object('area_id', p_area, 'vehicle_id', v_vehicle);
end $$;

grant execute on function public.knt_bay_clear(uuid) to authenticated;

-- The existing space setter names the person holding a space; with vehicle holds
-- that name can be absent, so it falls back to the vehicle.
create or replace function public.knt_storage_set_space(p_agreement uuid, p_area uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_old uuid;
  v_taken text;
begin
  if not public.knt_can('workshop.edit') then raise exception 'not permitted'; end if;

  select area_id into v_old from public.storage_agreements where id = p_agreement and deleted_at is null;
  if not found then raise exception 'agreement not found'; end if;

  if p_area is not null then
    select coalesce(c.name, nullif(trim(concat_ws(' ', v.make, v.model)), ''), v.nickname)
      into v_taken
      from public.storage_agreements a
      left join public.storage_customers c on c.id = a.customer_id
      left join public.vehicles v on v.id = a.vehicle_id
     where a.area_id = p_area and a.deleted_at is null and a.active and a.id <> p_agreement
     limit 1;
    if v_taken is not null then
      raise exception '% is already in that space', v_taken;
    end if;
  end if;

  update public.storage_agreements set area_id = p_area where id = p_agreement;

  update public.workshop_areas wa
     set status = case when exists (
           select 1 from public.storage_agreements x
           where x.area_id = wa.id and x.deleted_at is null and x.active
         ) then 'occupied' else 'available' end
   where wa.id = p_area or wa.id = v_old;

  return jsonb_build_object('area_id', p_area, 'was', v_old);
end $$;

grant execute on function public.knt_storage_set_space(uuid, uuid) to authenticated;

-- ---------- housekeeping ----------

drop trigger if exists contacts_touch on public.contacts;
create trigger contacts_touch before update on public.contacts
  for each row execute function public.touch_updated_at();

drop trigger if exists contacts_audit on public.contacts;
create trigger contacts_audit after insert or update or delete on public.contacts
  for each row execute function public.audit_row();

alter table public.contacts enable row level security;
alter table public.contact_roles enable row level security;

drop policy if exists contacts_read on public.contacts;
create policy contacts_read on public.contacts for select
  using (public.knt_is_member());

drop policy if exists contacts_write on public.contacts;
create policy contacts_write on public.contacts for insert
  with check (public.knt_can('members.edit') or public.knt_can('rent.edit') or public.knt_can('workshop.edit') or public.knt_can('merch.edit'));

drop policy if exists contacts_update on public.contacts;
create policy contacts_update on public.contacts for update
  using (public.knt_can('members.edit') or public.knt_can('rent.edit') or public.knt_can('workshop.edit') or public.knt_can('merch.edit'))
  with check (public.knt_can('members.edit') or public.knt_can('rent.edit') or public.knt_can('workshop.edit') or public.knt_can('merch.edit'));

-- Deleting a contact would orphan history; archive it instead.
drop policy if exists contacts_delete on public.contacts;
create policy contacts_delete on public.contacts for delete
  using (public.knt_can('records.delete') and public.knt_role() = 'owner');

drop policy if exists contact_roles_read on public.contact_roles;
create policy contact_roles_read on public.contact_roles for select
  using (public.knt_is_member());

drop policy if exists contact_roles_write on public.contact_roles;
create policy contact_roles_write on public.contact_roles for all
  using (public.knt_can('members.edit') or public.knt_can('rent.edit') or public.knt_can('workshop.edit') or public.knt_can('merch.edit'))
  with check (public.knt_can('members.edit') or public.knt_can('rent.edit') or public.knt_can('workshop.edit') or public.knt_can('merch.edit'));

grant select, insert, update, delete on public.contacts to authenticated;
grant select, insert, update, delete on public.contact_roles to authenticated;
grant select on public.v_contacts to authenticated;
