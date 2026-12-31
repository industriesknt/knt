-- Migration 0006: projects, jobs, equipment, tools, parts, bookings, maintenance.

create extension if not exists btree_gist;

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  vehicle_id uuid references public.vehicles(id) on delete set null,
  status text not null default 'planning'
    check (status in ('planning','waiting_parts','ready','in_progress','on_hold','complete')),
  budget_cents bigint not null default 0,
  start_date date,
  target_date date,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.project_tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  title text not null,
  done boolean not null default false,
  assigned_member_id uuid references public.profiles(id) on delete set null,
  due_on date,
  sort_order int not null default 100,
  created_at timestamptz not null default now()
);

create table if not exists public.equipment (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text,
  purchase_cents bigint not null default 0,
  extra_costs_cents bigint not null default 0,
  purchased_on date,
  supplier text,
  serial text,
  ownership text not null default 'knt' check (ownership in ('knt','member','borrowed')),
  area_id uuid references public.workshop_areas(id) on delete set null,
  condition text,
  warranty_until date,
  notes text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.equipment_service (
  id uuid primary key default gen_random_uuid(),
  equipment_id uuid not null references public.equipment(id) on delete cascade,
  service_on date not null default current_date,
  description text not null,
  cost_cents bigint not null default 0,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.tool_loans (
  id uuid primary key default gen_random_uuid(),
  equipment_id uuid references public.equipment(id) on delete set null,
  tool_name text,
  borrower_member_id uuid references public.profiles(id) on delete set null,
  out_on date not null default current_date,
  due_on date,
  returned_on date,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.parts (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  sku text,
  quantity int not null default 0,
  min_quantity int not null default 0,
  location text,
  condition text,
  ownership text not null default 'knt' check (ownership in ('knt','member','customer')),
  cost_cents bigint not null default 0,
  compatible text,
  photo_path text,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  area_id uuid references public.workshop_areas(id) on delete set null,
  equipment_id uuid references public.equipment(id) on delete set null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  booked_by uuid references public.profiles(id) on delete set null,
  status text not null default 'confirmed' check (status in ('confirmed','cancelled')),
  notes text,
  created_at timestamptz not null default now(),
  resource_key text generated always as (coalesce(area_id::text, equipment_id::text)) stored,
  check (ends_at > starts_at),
  check (area_id is not null or equipment_id is not null)
);

alter table public.bookings drop constraint if exists bookings_no_overlap;
alter table public.bookings add constraint bookings_no_overlap
  exclude using gist (resource_key with =, tstzrange(starts_at, ends_at) with &&)
  where (status = 'confirmed');

create index if not exists bookings_starts_idx on public.bookings (starts_at);

drop trigger if exists projects_touch on public.projects;
create trigger projects_touch before update on public.projects
  for each row execute function public.touch_updated_at();
drop trigger if exists projects_audit on public.projects;
create trigger projects_audit after insert or update or delete on public.projects
  for each row execute function public.audit_row();
drop trigger if exists equipment_audit on public.equipment;
create trigger equipment_audit after insert or update or delete on public.equipment
  for each row execute function public.audit_row();
drop trigger if exists bookings_audit on public.bookings;
create trigger bookings_audit after insert or update or delete on public.bookings
  for each row execute function public.audit_row();

alter table public.projects enable row level security;
alter table public.project_tasks enable row level security;
alter table public.equipment enable row level security;
alter table public.equipment_service enable row level security;
alter table public.tool_loans enable row level security;
alter table public.parts enable row level security;
alter table public.bookings enable row level security;

do $$
declare t text;
begin
  foreach t in array array['projects','project_tasks','equipment','equipment_service','tool_loans','parts','bookings']
  loop
    execute format('drop policy if exists %I_read on public.%I', t, t);
    execute format('create policy %I_read on public.%I for select using (public.knt_can(''workshop.view''))', t, t);
    execute format('drop policy if exists %I_write on public.%I', t, t);
    execute format('create policy %I_write on public.%I for all using (public.knt_can(''workshop.edit'')) with check (public.knt_can(''workshop.edit''))', t, t);
  end loop;
end $$;

grant select, insert, update, delete on public.projects, public.project_tasks, public.equipment, public.equipment_service,
  public.tool_loans, public.parts, public.bookings to authenticated;
