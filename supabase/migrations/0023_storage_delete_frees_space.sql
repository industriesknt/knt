-- Migration 0023: deleting a customer frees the spaces it held.
--
-- Migration 0022 archived a customer's agreements but left the areas they were in
-- marked occupied, so a bay stayed "taken" with nobody in it. The areas are now
-- recomputed from the agreements that are actually live, but only the areas the
-- delete touched: a bay marked occupied by hand is left alone.

create or replace function public.knt_storage_delete_customer(p_customer uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_batch uuid := gen_random_uuid();
  v_agreements integer := 0;
  v_name text;
  v_areas uuid[];
begin
  if not public.knt_can('workshop.edit') then raise exception 'not permitted'; end if;

  select name into v_name from public.storage_customers where id = p_customer and deleted_at is null;
  if v_name is null then raise exception 'customer not found'; end if;

  select array_agg(distinct area_id) into v_areas
  from public.storage_agreements
  where customer_id = p_customer and deleted_at is null and area_id is not null;

  update public.storage_agreements
     set deleted_at = now(), deleted_batch = v_batch, active = false
   where customer_id = p_customer and deleted_at is null;
  get diagnostics v_agreements = row_count;

  update public.storage_customers
     set deleted_at = now(), deleted_batch = v_batch, active = false
   where id = p_customer;

  if v_areas is not null then
    update public.workshop_areas wa
       set status = case when exists (
             select 1 from public.storage_agreements x
             where x.area_id = wa.id and x.deleted_at is null and x.active
           ) then 'occupied' else 'available' end
     where wa.id = any(v_areas)
       and wa.status in ('occupied', 'available');
  end if;

  insert into public.audit_log (actor, action, entity, entity_id, detail)
  values (auth.uid(), 'delete', 'storage_customers', p_customer::text,
          jsonb_build_object('name', v_name, 'agreements', v_agreements, 'batch', v_batch));

  return jsonb_build_object('batch', v_batch, 'name', v_name, 'agreements', v_agreements);
end $$;

-- Undo only ever fills a space back in; it never empties one.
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

  update public.workshop_areas wa
     set status = 'occupied'
   where wa.status = 'available'
     and exists (
       select 1 from public.storage_agreements x
       where x.area_id = wa.id and x.deleted_at is null and x.active
     );

  insert into public.audit_log (actor, action, entity, entity_id, detail)
  values (auth.uid(), 'restore', 'storage_customers', p_batch::text,
          jsonb_build_object('customers', v_customers, 'agreements', v_agreements));

  return jsonb_build_object('customers', v_customers, 'agreements', v_agreements);
end $$;

-- Test residue from checking the space picker: the test agreement was moved out of
-- Bay 1 (which he had marked occupied by hand) into Bay 5, and deleting the test
-- customer left Bay 5 occupied with nobody in it. Put both back as they were.
update public.workshop_areas set status = 'occupied' where name = 'Bay 1' and status = 'available';
update public.workshop_areas set status = 'available' where name = 'Bay 5' and status = 'occupied'
  and not exists (
    select 1 from public.storage_agreements a
    where a.area_id = public.workshop_areas.id and a.deleted_at is null and a.active
  );
