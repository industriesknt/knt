-- Migration 0022: storage records he can delete and undo, spaces he can assign,
-- and the link that makes storage the thing and rent the engine behind it.
--
-- Three changes:
--
-- 1. A customer or an agreement can be deleted for real from the app, and undone.
--    Deleting archives the record (nothing is destroyed) and stamps every row it
--    took with it with one batch id, so undo puts back exactly what the delete
--    removed - including the agreements that went with a customer.
-- 2. A space can be assigned to an agreement, and the area's own status follows
--    it, so "who is in Bay 3" has one answer.
-- 3. A storage customer can be tied to the rent person the billing engine already
--    knows, and a storage agreement to the rent agreement that bills it. Nothing
--    is copied: the money stays where it is and storage reads it.

alter table public.storage_customers
  add column if not exists rent_person_id uuid references public.rent_people(id) on delete set null,
  add column if not exists deleted_at timestamptz,
  add column if not exists deleted_batch uuid;

alter table public.storage_agreements
  add column if not exists rent_agreement_id uuid references public.rent_agreements(id) on delete set null,
  add column if not exists deleted_at timestamptz,
  add column if not exists deleted_batch uuid;

create index if not exists storage_customers_person_idx on public.storage_customers (rent_person_id) where rent_person_id is not null;
create index if not exists storage_agreements_deleted_idx on public.storage_agreements (deleted_at);
create index if not exists storage_customers_deleted_idx on public.storage_customers (deleted_at);

-- The ledger the screen reads: deleted rows are gone, the links and the space are
-- visible. security_invoker so RLS still applies (see migration 0012).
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
  a.rent_agreement_id
from public.storage_agreements a
join public.storage_customers c on c.id = a.customer_id
left join public.vehicles v on v.id = a.vehicle_id
left join public.workshop_areas wa on wa.id = a.area_id
where a.deleted_at is null and c.deleted_at is null;

alter view public.v_storage_ledger set (security_invoker = true);

-- ---------- delete and undo ----------

create or replace function public.knt_storage_delete_customer(p_customer uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_batch uuid := gen_random_uuid();
  v_agreements integer := 0;
  v_name text;
begin
  if not public.knt_can('workshop.edit') then raise exception 'not permitted'; end if;

  select name into v_name from public.storage_customers where id = p_customer and deleted_at is null;
  if v_name is null then raise exception 'customer not found'; end if;

  update public.storage_agreements
     set deleted_at = now(), deleted_batch = v_batch, active = false
   where customer_id = p_customer and deleted_at is null;
  get diagnostics v_agreements = row_count;

  update public.storage_customers
     set deleted_at = now(), deleted_batch = v_batch, active = false
   where id = p_customer;

  insert into public.audit_log (actor, action, entity, entity_id, detail)
  values (auth.uid(), 'delete', 'storage_customers', p_customer::text,
          jsonb_build_object('name', v_name, 'agreements', v_agreements, 'batch', v_batch));

  return jsonb_build_object('batch', v_batch, 'name', v_name, 'agreements', v_agreements);
end $$;

create or replace function public.knt_storage_delete_agreement(p_agreement uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_batch uuid := gen_random_uuid();
  v_name text;
  v_area uuid;
begin
  if not public.knt_can('workshop.edit') then raise exception 'not permitted'; end if;

  select c.name, a.area_id into v_name, v_area
  from public.storage_agreements a join public.storage_customers c on c.id = a.customer_id
  where a.id = p_agreement and a.deleted_at is null;
  if v_name is null then raise exception 'agreement not found'; end if;

  update public.storage_agreements
     set deleted_at = now(), deleted_batch = v_batch, active = false
   where id = p_agreement;

  if v_area is not null then
    update public.workshop_areas wa
       set status = case when exists (
             select 1 from public.storage_agreements x
             where x.area_id = wa.id and x.deleted_at is null and x.active
           ) then 'occupied' else 'available' end
     where wa.id = v_area;
  end if;

  insert into public.audit_log (actor, action, entity, entity_id, detail)
  values (auth.uid(), 'delete', 'storage_agreements', p_agreement::text,
          jsonb_build_object('customer', v_name, 'batch', v_batch));

  return jsonb_build_object('batch', v_batch, 'name', v_name, 'agreements', 1);
end $$;

create or replace function public.knt_storage_restore_batch(p_batch uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_agreements integer := 0;
  v_customers integer := 0;
begin
  if not public.knt_can('workshop.edit') then raise exception 'not permitted'; end if;

  update public.storage_customers
     set deleted_at = null, deleted_batch = null, active = true
   where deleted_batch = p_batch;
  get diagnostics v_customers = row_count;

  update public.storage_agreements
     set deleted_at = null, deleted_batch = null, active = true
   where deleted_batch = p_batch;
  get diagnostics v_agreements = row_count;

  -- A restored agreement puts its space back to occupied.
  update public.workshop_areas wa
     set status = 'occupied'
   where exists (
     select 1 from public.storage_agreements x
     where x.area_id = wa.id and x.deleted_at is null and x.active
   );

  insert into public.audit_log (actor, action, entity, entity_id, detail)
  values (auth.uid(), 'restore', 'storage_customers', p_batch::text,
          jsonb_build_object('customers', v_customers, 'agreements', v_agreements));

  return jsonb_build_object('customers', v_customers, 'agreements', v_agreements);
end $$;

-- ---------- who is in which space ----------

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
    select c.name into v_taken
    from public.storage_agreements a join public.storage_customers c on c.id = a.customer_id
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

-- ---------- the merge link ----------

-- Tie a storage customer to the person the rent engine already bills. Nothing is
-- copied: the person keeps their agreements, weeks and payments where they are.
create or replace function public.knt_storage_link_person(p_customer uuid, p_person uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_agreements integer := 0;
  r record;
begin
  if not public.knt_can('workshop.edit') then raise exception 'not permitted'; end if;

  update public.storage_customers set rent_person_id = p_person where id = p_customer;

  -- Every open rent agreement the person has becomes a storage agreement that
  -- bills it, unless one is already linked.
  for r in
    select a.id, a.rate_cents, a.effective_from
    from public.rent_agreements a
    where a.person_id = p_person
      and (a.effective_to is null or a.effective_to >= current_date)
      and not exists (
        select 1 from public.storage_agreements s
        where s.rent_agreement_id = a.id and s.deleted_at is null
      )
  loop
    insert into public.storage_agreements (customer_id, rate_cents, start_date, rent_agreement_id)
    values (p_customer, r.rate_cents, r.effective_from, r.id);
    v_agreements := v_agreements + 1;
  end loop;

  insert into public.audit_log (actor, action, entity, entity_id, detail)
  values (auth.uid(), 'link', 'storage_customers', p_customer::text,
          jsonb_build_object('rent_person', p_person, 'agreements_created', v_agreements));

  return jsonb_build_object('agreements_created', v_agreements);
end $$;

grant execute on function public.knt_storage_delete_customer(uuid) to authenticated;
grant execute on function public.knt_storage_delete_agreement(uuid) to authenticated;
grant execute on function public.knt_storage_restore_batch(uuid) to authenticated;
grant execute on function public.knt_storage_set_space(uuid, uuid) to authenticated;
grant execute on function public.knt_storage_link_person(uuid, uuid) to authenticated;

-- ---------- weeks line up on Mondays ----------

-- Weeks run Monday to Sunday. A tracking start that lands mid-week must still
-- begin a Monday week, or the whole grid shifts off Monday.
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
  v_start := date_trunc('week', v_start)::date;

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

create or replace function public.knt_rent_sync_person(p_person uuid, p_until date)
returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_start date;
  r record;
  v_week date;
  v_count integer := 0;
begin
  if auth.uid() is not null and not public.knt_can('rent.edit') then
    raise exception 'not permitted';
  end if;
  if p_until is null then return 0; end if;

  select rent_tracking_starts_on into v_start from public.app_settings where id = 1;

  for r in
    select a.* from public.rent_agreements a
    join public.rent_people p on p.id = a.person_id
    where a.person_id = p_person and p.active
  loop
    v_week := greatest(
      coalesce(date_trunc('week', v_start)::date, date_trunc('week', r.effective_from)::date),
      date_trunc('week', r.effective_from)::date
    );
    while v_week <= p_until loop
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

-- Weeks can be voided without being destroyed: the row stays for history, it just
-- stops being owed. Same honesty rule as a delete.
alter table public.rent_obligations
  add column if not exists voided_at timestamptz,
  add column if not exists voided_reason text;

-- Move the first billed week. Weeks before it that nobody has paid towards are
-- voided - kept, not owed - so everyone starts clean; a week with money on it
-- stops the move rather than losing the payment's history.
create or replace function public.knt_storage_start_tracking(p_from date)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_week date := date_trunc('week', p_from)::date;
  v_paid integer;
  v_removed integer := 0;
begin
  if not public.knt_can('rent.edit') then raise exception 'not permitted'; end if;

  select count(*) into v_paid
  from public.rent_obligations o
  where o.week_start < v_week
    and exists (select 1 from public.rent_allocations al where al.obligation_id = o.id);
  if v_paid > 0 then
    raise exception 'those weeks have payments on them (% weeks); nothing was changed', v_paid;
  end if;

  update public.rent_obligations
     set status = 'not_applicable',
         voided_at = now(),
         voided_reason = 'Tracking starts ' || to_char(v_week, 'DD/MM/YYYY')
   where week_start < v_week
     and voided_at is null;
  get diagnostics v_removed = row_count;

  update public.app_settings set rent_tracking_starts_on = v_week where id = 1;

  insert into public.audit_log (actor, action, entity, entity_id, detail)
  values (auth.uid(), 'update', 'app_settings', 'rent_tracking_starts_on',
          jsonb_build_object('from_week', v_week, 'weeks_voided', v_removed));

  return jsonb_build_object('first_week', v_week, 'weeks_voided', v_removed);
end $$;

grant execute on function public.knt_storage_start_tracking(date) to authenticated;
