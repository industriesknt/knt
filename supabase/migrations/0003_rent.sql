-- Migration 0003: weekly rent. Money in integer cents. Weeks run Monday to Sunday (Brisbane).

alter table public.app_settings
  add column if not exists rent_tracking_starts_on date not null default '2026-12-28';

create table if not exists public.rent_people (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid references public.profiles(id) on delete set null,
  full_name text not null,
  active boolean not null default true,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.rent_agreements (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.rent_people(id) on delete cascade,
  rate_cents bigint not null check (rate_cents >= 0),
  effective_from date not null,
  effective_to date,
  exempt boolean not null default false,
  note text,
  created_at timestamptz not null default now(),
  check (effective_to is null or effective_to >= effective_from)
);

create index if not exists rent_agreements_person_idx on public.rent_agreements (person_id, effective_from);

create table if not exists public.rent_obligations (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.rent_people(id) on delete cascade,
  week_start date not null,
  due_on date not null,
  rate_cents bigint not null default 0,
  amount_due_cents bigint not null default 0,
  status text not null default 'open' check (status in ('open','exempt','not_applicable')),
  created_at timestamptz not null default now(),
  unique (person_id, week_start)
);

create table if not exists public.rent_payments (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.rent_people(id) on delete cascade,
  amount_cents bigint not null check (amount_cents > 0),
  received_on date not null default current_date,
  method text not null default 'bank' check (method in ('bank','cash','transfer','other')),
  bank_reference text,
  notes text,
  receipt_path text,
  reversed boolean not null default false,
  reversed_at timestamptz,
  reversed_by uuid references public.profiles(id) on delete set null,
  reverse_reason text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.rent_allocations (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.rent_payments(id) on delete cascade,
  obligation_id uuid not null references public.rent_obligations(id) on delete cascade,
  amount_cents bigint not null check (amount_cents > 0),
  created_at timestamptz not null default now()
);

create index if not exists rent_allocations_obligation_idx on public.rent_allocations (obligation_id);

-- ---------- views ----------

create or replace view public.v_rent_obligations as
select
  o.id,
  o.person_id,
  o.week_start,
  o.due_on,
  o.rate_cents,
  o.amount_due_cents,
  o.status as base_status,
  coalesce(sum(a.amount_cents) filter (where p.reversed is not true), 0) as paid_cents,
  o.amount_due_cents - coalesce(sum(a.amount_cents) filter (where p.reversed is not true), 0) as remaining_cents,
  case
    when o.status <> 'open' then o.status
    when coalesce(sum(a.amount_cents) filter (where p.reversed is not true), 0) >= o.amount_due_cents then 'paid'
    when coalesce(sum(a.amount_cents) filter (where p.reversed is not true), 0) > 0 then 'partial'
    when o.due_on < current_date - coalesce((select rent_grace_days from public.app_settings where id = 1), 0) then 'overdue'
    else 'outstanding'
  end as status
from public.rent_obligations o
left join public.rent_allocations a on a.obligation_id = o.id
left join public.rent_payments p on p.id = a.payment_id
group by o.id;

create or replace view public.v_rent_person_summary as
select
  rp.id as person_id,
  rp.full_name,
  rp.active,
  coalesce(sum(v.remaining_cents) filter (where v.base_status = 'open' and v.week_start <= current_date), 0) as outstanding_cents,
  coalesce(sum(v.paid_cents), 0) as paid_cents,
  coalesce(sum(v.amount_due_cents) filter (where v.base_status = 'open'), 0) as billed_cents,
  (select coalesce(sum(pay.amount_cents), 0) from public.rent_payments pay where pay.person_id = rp.id and not pay.reversed)
    - (select coalesce(sum(al.amount_cents), 0)
       from public.rent_allocations al
       join public.rent_payments pay2 on pay2.id = al.payment_id
       where pay2.person_id = rp.id and not pay2.reversed) as credit_cents
from public.rent_people rp
left join public.v_rent_obligations v on v.person_id = rp.id
group by rp.id;

-- ---------- functions ----------

create or replace function public.rent_sync(p_until date default null)
returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_start date;
  v_until date;
  r record;
  v_week date;
  v_count integer := 0;
begin
  if auth.uid() is not null and not public.knt_can('rent.view') then
    raise exception 'not permitted';
  end if;

  select rent_tracking_starts_on into v_start from public.app_settings where id = 1;
  v_until := coalesce(p_until, date_trunc('week', (now() at time zone 'Australia/Brisbane'))::date);
  if v_start is null then v_start := v_until; end if;

  for r in
    select a.* from public.rent_agreements a
    join public.rent_people p on p.id = a.person_id
    where p.active
  loop
    v_week := greatest(v_start, date_trunc('week', r.effective_from)::date);
    while v_week <= v_until loop
      if (r.effective_to is null or v_week <= r.effective_to) then
        insert into public.rent_obligations (person_id, week_start, due_on, rate_cents, amount_due_cents, status)
        values (
          r.person_id,
          v_week,
          v_week,
          case when r.exempt then 0 else r.rate_cents end,
          case when r.exempt then 0 else r.rate_cents end,
          case when r.exempt then 'exempt' else 'open' end
        )
        on conflict (person_id, week_start) do nothing;
        v_count := v_count + 1;
      end if;
      v_week := v_week + 7;
    end loop;
  end loop;
  return v_count;
end $$;

create or replace function public.rent_record_payment(
  p_person uuid,
  p_amount bigint,
  p_received_on date,
  p_method text default 'bank',
  p_reference text default null,
  p_notes text default null,
  p_receipt text default null,
  p_manual jsonb default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_payment uuid;
  v_remaining bigint := p_amount;
  rec record;
  v_alloc bigint;
begin
  if not public.knt_can('rent.edit') then raise exception 'not permitted'; end if;
  if p_amount <= 0 then raise exception 'amount must be positive'; end if;

  insert into public.rent_payments (person_id, amount_cents, received_on, method, bank_reference, notes, receipt_path, created_by)
  values (p_person, p_amount, coalesce(p_received_on, current_date), coalesce(p_method, 'bank'), p_reference, p_notes, p_receipt, auth.uid())
  returning id into v_payment;

  if p_manual is not null then
    for rec in select * from jsonb_to_recordset(p_manual) as x(obligation_id uuid, amount bigint) loop
      if rec.amount is not null and rec.amount > 0 and rec.amount <= v_remaining then
        insert into public.rent_allocations (payment_id, obligation_id, amount_cents)
        values (v_payment, rec.obligation_id, rec.amount);
        v_remaining := v_remaining - rec.amount;
      end if;
    end loop;
  end if;

  for rec in
    select o.id,
      (o.amount_due_cents - coalesce((select sum(al.amount_cents) from public.rent_allocations al where al.obligation_id = o.id), 0)) as due
    from public.rent_obligations o
    where o.person_id = p_person and o.status = 'open'
    order by o.week_start
  loop
    exit when v_remaining <= 0;
    if rec.due > 0 then
      v_alloc := least(v_remaining, rec.due);
      insert into public.rent_allocations (payment_id, obligation_id, amount_cents)
      values (v_payment, rec.id, v_alloc);
      v_remaining := v_remaining - v_alloc;
    end if;
  end loop;

  return v_payment;
end $$;

create or replace function public.rent_reverse_payment(p_payment uuid, p_reason text default null)
returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not public.knt_can('rent.edit') then raise exception 'not permitted'; end if;
  update public.rent_payments
    set reversed = true, reversed_at = now(), reversed_by = auth.uid(), reverse_reason = p_reason
    where id = p_payment and not reversed;
  delete from public.rent_allocations where payment_id = p_payment;
  insert into public.audit_log (actor, action, entity, entity_id, detail)
    values (auth.uid(), 'reverse', 'rent_payments', p_payment::text, jsonb_build_object('reason', p_reason));
  return true;
end $$;

-- ---------- security ----------

alter table public.rent_people enable row level security;
alter table public.rent_agreements enable row level security;
alter table public.rent_obligations enable row level security;
alter table public.rent_payments enable row level security;
alter table public.rent_allocations enable row level security;

drop policy if exists rent_people_read on public.rent_people;
create policy rent_people_read on public.rent_people for select using (public.knt_can('rent.view') or profile_id = auth.uid());
drop policy if exists rent_people_write on public.rent_people;
create policy rent_people_write on public.rent_people for all using (public.knt_can('rent.edit')) with check (public.knt_can('rent.edit'));

drop policy if exists rent_agreements_read on public.rent_agreements;
create policy rent_agreements_read on public.rent_agreements for select using (public.knt_can('rent.view'));
drop policy if exists rent_agreements_write on public.rent_agreements;
create policy rent_agreements_write on public.rent_agreements for all using (public.knt_can('rent.edit')) with check (public.knt_can('rent.edit'));

drop policy if exists rent_obligations_read on public.rent_obligations;
create policy rent_obligations_read on public.rent_obligations for select using (public.knt_can('rent.view'));
drop policy if exists rent_obligations_write on public.rent_obligations;
create policy rent_obligations_write on public.rent_obligations for all using (public.knt_can('rent.edit')) with check (public.knt_can('rent.edit'));

drop policy if exists rent_payments_read on public.rent_payments;
create policy rent_payments_read on public.rent_payments for select using (public.knt_can('rent.view'));
drop policy if exists rent_payments_write on public.rent_payments;
create policy rent_payments_write on public.rent_payments for all using (public.knt_can('rent.edit')) with check (public.knt_can('rent.edit'));

drop policy if exists rent_alloc_read on public.rent_allocations;
create policy rent_alloc_read on public.rent_allocations for select using (public.knt_can('rent.view'));
drop policy if exists rent_alloc_write on public.rent_allocations;
create policy rent_alloc_write on public.rent_allocations for all using (public.knt_can('rent.edit')) with check (public.knt_can('rent.edit'));

grant select, insert, update, delete on public.rent_people, public.rent_agreements, public.rent_obligations, public.rent_payments, public.rent_allocations to authenticated;
grant select on public.v_rent_obligations, public.v_rent_person_summary to authenticated;
grant execute on function public.rent_sync(date) to authenticated;
grant execute on function public.rent_record_payment(uuid, bigint, date, text, text, text, text, jsonb) to authenticated;
grant execute on function public.rent_reverse_payment(uuid, text) to authenticated;

-- ---------- seed ----------
-- The six members and their agreed rates were entered once in the live database.
-- Their names and rates are deliberately not stored in this public repository:
-- personal financial records do not belong in a repo anyone can read.
-- Add people and rates through the app (Weekly rent > People), or with a private
-- seed file that is never committed.

-- Example shape, with no real names or rates:
-- insert into public.rent_people (full_name) values ('Member name');
-- insert into public.rent_agreements (person_id, rate_cents, effective_from, note)
--   select id, 10000, '2026-12-07', 'Agreed rate' from public.rent_people where full_name = 'Member name';
