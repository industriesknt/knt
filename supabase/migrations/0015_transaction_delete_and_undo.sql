-- Migration 0015: deleting a transaction from the list, with undo.
--
-- A transaction can now be deleted (swipe, or the button in its detail sheet).
-- Deleting is a soft delete: the row is archived, never destroyed, so the audit
-- trail and the undo both work. If the transaction is the bank side of a rent
-- payment, the rent side is reversed with it: the member's weeks go back to
-- unpaid, which is the same rule as migration 0014 in the other direction.

-- Apply an amount to a member's oldest unpaid weeks against an existing payment.
create or replace function public.knt_rent_apply_allocations(
  p_payment uuid,
  p_person uuid,
  p_amount bigint
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_remaining bigint := p_amount;
  rec record;
  v_alloc bigint;
begin
  delete from public.rent_allocations where payment_id = p_payment;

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
      values (p_payment, rec.id, v_alloc);
      v_remaining := v_remaining - v_alloc;
    end if;
  end loop;
end $$;

revoke all on function public.knt_rent_apply_allocations(uuid, uuid, bigint) from public;

create or replace function public.knt_delete_transaction(p_txn uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_txn public.transactions;
  v_payment public.rent_payments;
  v_reversed boolean := false;
begin
  if not public.knt_can('finance.edit') then raise exception 'not permitted'; end if;

  select * into v_txn from public.transactions where id = p_txn;
  if v_txn.id is null then raise exception 'transaction not found'; end if;
  if v_txn.archived then return jsonb_build_object('archived', true, 'rent_reversed', false); end if;

  if v_txn.rent_payment_id is not null then
    select * into v_payment from public.rent_payments where id = v_txn.rent_payment_id;
    if v_payment.id is not null and v_payment.reversed is not true then
      update public.rent_payments
        set reversed = true, reversed_at = now(), reversed_by = auth.uid(),
            reverse_reason = 'Bank transaction deleted'
        where id = v_payment.id;
      delete from public.rent_allocations where payment_id = v_payment.id;
      v_reversed := true;
    end if;
  end if;

  update public.transactions set archived = true where id = p_txn;

  insert into public.audit_log (actor, action, entity, entity_id, detail)
  values (auth.uid(), 'delete', 'transactions', p_txn::text,
          jsonb_build_object('rent_reversed', v_reversed, 'description', v_txn.description));

  return jsonb_build_object('archived', true, 'rent_reversed', v_reversed);
end $$;

create or replace function public.knt_restore_transaction(p_txn uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_txn public.transactions;
  v_payment public.rent_payments;
  v_reapplied boolean := false;
begin
  if not public.knt_can('finance.edit') then raise exception 'not permitted'; end if;

  select * into v_txn from public.transactions where id = p_txn;
  if v_txn.id is null then raise exception 'transaction not found'; end if;

  update public.transactions set archived = false where id = p_txn;

  if v_txn.rent_payment_id is not null then
    select * into v_payment from public.rent_payments where id = v_txn.rent_payment_id;
    if v_payment.id is not null then
      update public.rent_payments
        set reversed = false, reversed_at = null, reversed_by = null, reverse_reason = null
        where id = v_payment.id;
      perform public.knt_rent_apply_allocations(v_payment.id, v_payment.person_id, v_payment.amount_cents);
      v_reapplied := true;
    end if;
  end if;

  insert into public.audit_log (actor, action, entity, entity_id, detail)
  values (auth.uid(), 'restore', 'transactions', p_txn::text, jsonb_build_object('rent_reapplied', v_reapplied));

  return jsonb_build_object('archived', false, 'rent_reapplied', v_reapplied);
end $$;

grant execute on function public.knt_delete_transaction(uuid) to authenticated;
grant execute on function public.knt_restore_transaction(uuid) to authenticated;
