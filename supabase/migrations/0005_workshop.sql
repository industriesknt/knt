-- Migration 0005: workshop areas, bays, vehicles, storage customers.

create table if not exists public.workshop_areas (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind text not null default 'bay' check (kind in ('bay','outside','rack','bench','storage','other')),
  capacity int not null default 1,
  status text not null default 'available' check (status in ('available','occupied','reserved','maintenance')),
  sort_order int not null default 100,
  notes text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.storage_customers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  email text,
  notes text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.vehicles (
  id uuid primary key default gen_random_uuid(),
  nickname text,
  make text,
  model text,
  year int,
  rego text,
  vin text,
  engine text,
  transmission text,
  modifications text,
  ownership_type text not null default 'knt' check (ownership_type in ('personal','knt','customer')),
  owner_member_id uuid references public.profiles(id) on delete set null,
  owner_customer_id uuid references public.storage_customers(id) on delete set null,
  area_id uuid references public.workshop_areas(id) on delete set null,
  status text not null default 'in_workshop'
    check (status in ('in_workshop','stored','waiting_parts','in_progress','complete','sold','gone')),
  photo_path text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists vehicles_area_idx on public.vehicles (area_id);

create table if not exists public.storage_agreements (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.storage_customers(id) on delete cascade,
  vehicle_id uuid references public.vehicles(id) on delete set null,
  area_id uuid references public.workshop_areas(id) on delete set null,
  rate_cents bigint not null check (rate_cents >= 0),
  start_date date not null default current_date,
  end_date date,
  active boolean not null default true,
  notes text,
  created_at timestamptz not null default now(),
  check (end_date is null or end_date >= start_date)
);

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
  a.active
from public.storage_agreements a
join public.storage_customers c on c.id = a.customer_id
left join public.vehicles v on v.id = a.vehicle_id
left join public.workshop_areas wa on wa.id = a.area_id;

create or replace view public.v_bay_board as
select
  a.id as area_id,
  a.name as area_name,
  a.kind,
  a.status as area_status,
  a.sort_order,
  v.id as vehicle_id,
  coalesce(v.nickname, nullif(trim(concat_ws(' ', v.make, v.model)), '')) as vehicle_name,
  v.rego,
  v.status as vehicle_status,
  v.ownership_type,
  coalesce(p.full_name, sc.name) as vehicle_owner
from public.workshop_areas a
left join public.vehicles v on v.area_id = a.id
left join public.profiles p on p.id = v.owner_member_id
left join public.storage_customers sc on sc.id = v.owner_customer_id
where a.active;

drop trigger if exists vehicles_touch on public.vehicles;
create trigger vehicles_touch before update on public.vehicles
  for each row execute function public.touch_updated_at();

drop trigger if exists vehicles_audit on public.vehicles;
create trigger vehicles_audit after insert or update or delete on public.vehicles
  for each row execute function public.audit_row();

drop trigger if exists storage_audit on public.storage_agreements;
create trigger storage_audit after insert or update or delete on public.storage_agreements
  for each row execute function public.audit_row();

alter table public.workshop_areas enable row level security;
alter table public.storage_customers enable row level security;
alter table public.vehicles enable row level security;
alter table public.storage_agreements enable row level security;

drop policy if exists areas_read on public.workshop_areas;
create policy areas_read on public.workshop_areas for select using (public.knt_can('workshop.view') or public.knt_can('rent.view'));
drop policy if exists areas_write on public.workshop_areas;
create policy areas_write on public.workshop_areas for all using (public.knt_can('workshop.edit')) with check (public.knt_can('workshop.edit'));

drop policy if exists customers_read on public.storage_customers;
create policy customers_read on public.storage_customers for select using (public.knt_can('workshop.view') or public.knt_can('finance.view'));
drop policy if exists customers_write on public.storage_customers;
create policy customers_write on public.storage_customers for all using (public.knt_can('workshop.edit')) with check (public.knt_can('workshop.edit'));

drop policy if exists vehicles_read on public.vehicles;
create policy vehicles_read on public.vehicles for select using (public.knt_can('workshop.view'));
drop policy if exists vehicles_write on public.vehicles;
create policy vehicles_write on public.vehicles for all using (public.knt_can('workshop.edit')) with check (public.knt_can('workshop.edit'));

drop policy if exists storage_read on public.storage_agreements;
create policy storage_read on public.storage_agreements for select using (public.knt_can('workshop.view') or public.knt_can('finance.view'));
drop policy if exists storage_write on public.storage_agreements;
create policy storage_write on public.storage_agreements for all using (public.knt_can('workshop.edit')) with check (public.knt_can('workshop.edit'));

grant select, insert, update, delete on public.workshop_areas, public.storage_customers, public.vehicles, public.storage_agreements to authenticated;
grant select on public.v_storage_ledger, public.v_bay_board to authenticated;

-- private file bucket for vehicle photos, receipts and documents
insert into storage.buckets (id, name, public) values ('knt', 'knt', false)
on conflict (id) do nothing;

do $$ begin
  create policy "knt files read" on storage.objects for select using (bucket_id = 'knt' and auth.uid() is not null);
exception when duplicate_object then null; end $$;
do $$ begin
  create policy "knt files write" on storage.objects for insert with check (bucket_id = 'knt' and auth.uid() is not null);
exception when duplicate_object then null; end $$;
do $$ begin
  create policy "knt files update" on storage.objects for update using (bucket_id = 'knt' and auth.uid() is not null);
exception when duplicate_object then null; end $$;

-- six bays plus the storage areas from his spec
insert into public.workshop_areas (name, kind, sort_order)
select v.name, v.kind, v.sort
from (values
  ('Bay 1','bay',10),('Bay 2','bay',20),('Bay 3','bay',30),
  ('Bay 4','bay',40),('Bay 5','bay',50),('Bay 6','bay',60),
  ('Outside storage','outside',70),('Tyre racks','rack',80),('Parts storage','storage',90),
  ('Welding bench','bench',100),('Wiring bench','bench',110)
) as v(name, kind, sort)
where not exists (select 1 from public.workshop_areas a where a.name = v.name);
