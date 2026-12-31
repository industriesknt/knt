-- Migration 0014: rent payments and the bank are one record, not two.
--
-- Before this, rent payments and finance transactions were separate islands.
-- Recording a payment in the rent screens moved the rent ledger but not the bank
-- balance; recording an income transaction in Finance moved the bank balance but
-- left the member's outstanding rent untouched. Olly hit the second on 31 Dec:
-- a $150 rent payment in Finance left outstanding rent at $450.
--
-- Now a rent payment writes both sides in one call, and a transaction marked as
-- rent with a member writes the rent side too, so neither can drift again.

alter table public.transactions
  add column if not exists rent_person_id uuid references public.rent_people(id) on delete set null,
  add column if not exists rent_payment_id uuid references public.rent_payments(id) on delete set null;

alter table public.rent_payments
  add column if not exists transaction_id uuid references public.transactions(id) on delete set null;

create index if not exists transactions_rent_person_idx on public.transactions (rent_person_id) where rent_person_id is not null;

-- The allocation itself, without the permission check, so the transaction
-- trigger can use it: the caller has already been allowed to write the
-- transaction, and the payment row is written by this function as definer.
create or replace function public.knt_rent_allocate(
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

revoke all on function public.knt_rent_allocate(uuid, bigint, date, text, text, text, text, jsonb) from public;

-- The rent screen path: still permission checked, now delegating the allocation.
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
begin
  if not public.knt_can('rent.edit') then raise exception 'not permitted'; end if;
  return public.knt_rent_allocate(p_person, p_amount, p_received_on, p_method, p_reference, p_notes, p_receipt, p_manual);
end $$;

-- One call that moves both sides: the rent ledger and the bank account.
create or replace function public.knt_post_rent_payment(
  p_person uuid,
  p_amount bigint,
  p_received_on date,
  p_account uuid default null,
  p_method text default 'bank',
  p_reference text default null,
  p_notes text default null,
  p_manual jsonb default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_payment uuid;
  v_txn uuid;
  v_name text;
begin
  if not public.knt_can('rent.edit') then raise exception 'not permitted'; end if;
  if p_account is not null and not public.knt_can('finance.edit') then raise exception 'not permitted'; end if;

  v_payment := public.knt_rent_allocate(p_person, p_amount, p_received_on, p_method, p_reference, p_notes, null, p_manual);

  select full_name into v_name from public.rent_people where id = p_person;

  if p_account is not null then
    insert into public.transactions (
      account_id, occurred_on, description, amount_cents, direction, kind,
      supplier, notes, rent_person_id, rent_payment_id, source, created_by
    ) values (
      p_account,
      coalesce(p_received_on, current_date),
      'Rent — ' || coalesce(v_name, 'member'),
      p_amount,
      'in',
      'rent',
      v_name,
      coalesce(p_notes, p_reference),
      p_person,
      v_payment,
      'manual',
      auth.uid()
    )
    returning id into v_txn;

    update public.rent_payments set transaction_id = v_txn where id = v_payment;
  end if;

  return v_payment;
end $$;

grant execute on function public.knt_post_rent_payment(uuid, bigint, date, uuid, text, text, text, jsonb) to authenticated;

-- The finance path: a transaction marked as rent for a member creates the rent
-- payment and its allocations, so recording it in Finance is enough.
create or replace function public.knt_transaction_rent_before()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.kind = 'rent'
     and new.direction = 'in'
     and new.rent_person_id is not null
     and new.rent_payment_id is null then
    new.rent_payment_id := public.knt_rent_allocate(
      new.rent_person_id,
      new.amount_cents,
      new.occurred_on,
      'bank',
      null,
      coalesce(new.notes, 'Recorded in Finance'),
      null,
      null
    );
  end if;
  return new;
end $$;

drop trigger if exists transactions_rent_before on public.transactions;
create trigger transactions_rent_before before insert on public.transactions
  for each row execute function public.knt_transaction_rent_before();

create or replace function public.knt_transaction_rent_after()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.rent_payment_id is not null then
    update public.rent_payments set transaction_id = new.id
    where id = new.rent_payment_id and transaction_id is distinct from new.id;
  end if;
  return null;
end $$;

drop trigger if exists transactions_rent_after on public.transactions;
create trigger transactions_rent_after after insert on public.transactions
  for each row execute function public.knt_transaction_rent_after();

-- Reversing a rent payment takes the money back off the bank too, otherwise the
-- bank and the ledger disagree in the other direction.
create or replace function public.rent_reverse_payment(p_payment uuid, p_reason text default null)
returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_txn uuid;
begin
  if not public.knt_can('rent.edit') then raise exception 'not permitted'; end if;

  select transaction_id into v_txn from public.rent_payments where id = p_payment and not reversed;

  update public.rent_payments
    set reversed = true, reversed_at = now(), reversed_by = auth.uid(), reverse_reason = p_reason
    where id = p_payment and not reversed;
  delete from public.rent_allocations where payment_id = p_payment;

  if v_txn is not null then
    update public.transactions set archived = true, notes = coalesce(notes, '') || ' (rent payment reversed)' where id = v_txn;
  end if;

  insert into public.audit_log (actor, action, entity, entity_id, detail)
    values (auth.uid(), 'reverse', 'rent_payments', p_payment::text, jsonb_build_object('reason', p_reason));
  return true;
end $$;
