-- Migration 0009: tasks and a single approvals queue.

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  assigned_to uuid references public.profiles(id) on delete set null,
  priority text not null default 'normal' check (priority in ('low','normal','high','urgent')),
  due_on date,
  recurrence text not null default 'none' check (recurrence in ('none','daily','weekly','monthly')),
  done boolean not null default false,
  done_at timestamptz,
  vehicle_id uuid references public.vehicles(id) on delete set null,
  project_id uuid references public.projects(id) on delete set null,
  purchase_id uuid references public.purchases(id) on delete set null,
  collection_id uuid references public.collections(id) on delete set null,
  equipment_id uuid references public.equipment(id) on delete set null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists tasks_open_idx on public.tasks (done, due_on);

drop trigger if exists tasks_touch on public.tasks;
create trigger tasks_touch before update on public.tasks
  for each row execute function public.touch_updated_at();

-- one queue for everything waiting on a decision
create or replace view public.v_approvals as
select 'purchase'::text as kind, p.id, p.title as summary, p.estimated_cents as amount_cents, p.created_at
from public.purchases p
where p.status in ('proposed','awaiting_approval')
union all
select 'reimbursement'::text, r.id, r.description, r.amount_cents, r.created_at
from public.reimbursements r
where r.status = 'pending'
union all
select 'storage'::text, s.id, coalesce(c.name, 'Storage') || ' agreement ending', s.rate_cents, s.created_at
from public.storage_agreements s
join public.storage_customers c on c.id = s.customer_id
where s.active and s.end_date is not null and s.end_date <= current_date + 14;

alter table public.tasks enable row level security;

drop policy if exists tasks_read on public.tasks;
create policy tasks_read on public.tasks for select using (auth.uid() is not null);
drop policy if exists tasks_insert on public.tasks;
create policy tasks_insert on public.tasks for insert with check (auth.uid() is not null);
drop policy if exists tasks_update on public.tasks;
create policy tasks_update on public.tasks for update using (auth.uid() is not null) with check (auth.uid() is not null);

grant select, insert, update, delete on public.tasks to authenticated;
grant select on public.v_approvals to authenticated;
