-- Migration 0021: the days a payment covers are remembered, the weeks inside them
-- exist before money goes on them, and undo puts the money back where it was.
--
-- Three holes this closes, all found while proving the covered-days feature:
--
-- 1. Weeks are only generated up to the current week. A payment whose covered
--    days reach past that counted fewer weeks than the days held, and the money
--    for the missing weeks landed in credit instead of paying them.
-- 2. Nothing remembered which days a payment was said to cover, so undo
--    (restoring a deleted bank transaction) re-applied the money oldest-first and
--    could pay different weeks than the ones he chose.
-- 3. The covered days were only ever applied by the app, so any other caller
--    (a Finance transaction, a script) could not say what a payment covered.

alter table public.rent_payments
  add column if not exists cover_from date,
  add column if not exists cover_to date;

-- One person's weeks, up to a date. rent_sync generates for everyone; a payment
-- that reaches into a future week only needs the payer's weeks to exist.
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
      coalesce(v_start, date_trunc('week', r.effective_from)::date),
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

grant execute on function public.knt_rent_sync_person(uuid, date) to authenticated;

-- Apply an amount to a member's weeks against an existing payment. When the
-- payment's covered days are known, those weeks are paid first in week order,
-- then anything left over goes to the oldest unpaid week - the same order the
-- payment was recorded in, so an undo reproduces it exactly.
drop function if exists public.knt_rent_apply_allocations(uuid, uuid, bigint);

create or replace function public.knt_rent_apply_allocations(
  p_payment uuid,
  p_person uuid,
  p_amount bigint,
  p_from date default null,
  p_to date default null
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_remaining bigint := p_amount;
  rec record;
  v_alloc bigint;
begin
  delete from public.rent_allocations where payment_id = p_payment;

  if p_from is not null and p_to is not null then
    for rec in
      select o.id,
        (o.amount_due_cents - coalesce((select sum(al.amount_cents) from public.rent_allocations al where al.obligation_id = o.id), 0)) as due
      from public.rent_obligations o
      where o.person_id = p_person
        and o.status = 'open'
        and o.week_start <= p_to
        and o.week_start + 6 >= p_from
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
      values (p_payment, rec.id, v_alloc);
      v_remaining := v_remaining - v_alloc;
    end if;
  end loop;
end $$;

revoke all on function public.knt_rent_apply_allocations(uuid, uuid, bigint, date, date) from public;

-- The allocation itself. Now it creates the payer's weeks inside the covered
-- days before allocating, and remembers the days on the payment.
drop function if exists public.knt_rent_allocate(uuid, bigint, date, text, text, text, text, jsonb);

create or replace function public.knt_rent_allocate(
  p_person uuid,
  p_amount bigint,
  p_received_on date,
  p_method text default 'bank',
  p_reference text default null,
  p_notes text default null,
  p_receipt text default null,
  p_manual jsonb default null,
  p_cover_from date default null,
  p_cover_to date default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_payment uuid;
  v_remaining bigint := p_amount;
  rec record;
  v_alloc bigint;
begin
  if p_amount <= 0 then raise exception 'amount must be positive'; end if;
  if p_cover_from is not null and p_cover_to is not null and p_cover_to < p_cover_from then
    raise exception 'the covered days are the wrong way round';
  end if;

  -- A week that does not exist yet cannot be paid: without this the money for
  -- those weeks became credit and the covered weeks stayed unpaid.
  if p_cover_to is not null then
    perform public.knt_rent_sync_person(p_person, p_cover_to);
  end if;

  insert into public.rent_payments (
    person_id, amount_cents, received_on, method, bank_reference, notes, receipt_path, created_by, cover_from, cover_to
  ) values (
    p_person, p_amount, coalesce(p_received_on, current_date), coalesce(p_method, 'bank'),
    p_reference, p_notes, p_receipt, auth.uid(), p_cover_from, p_cover_to
  )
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

revoke all on function public.knt_rent_allocate(uuid, bigint, date, text, text, text, text, jsonb, date, date) from public;

-- The rent screen path: permission checked, now carrying the covered days.
drop function if exists public.rent_record_payment(uuid, bigint, date, text, text, text, text, jsonb);

create or replace function public.rent_record_payment(
  p_person uuid,
  p_amount bigint,
  p_received_on date,
  p_method text default 'bank',
  p_reference text default null,
  p_notes text default null,
  p_receipt text default null,
  p_manual jsonb default null,
  p_cover_from date default null,
  p_cover_to date default null
) returns uuid
language plpgsql security definer set search_path = public as $$
begin
  if not public.knt_can('rent.edit') then raise exception 'not permitted'; end if;
  return public.knt_rent_allocate(
    p_person, p_amount, p_received_on, p_method, p_reference, p_notes, p_receipt, p_manual, p_cover_from, p_cover_to
  );
end $$;

grant execute on function public.rent_record_payment(uuid, bigint, date, text, text, text, text, jsonb, date, date) to authenticated;

-- One call that moves both sides: the rent ledger and the bank account.
drop function if exists public.knt_post_rent_payment(uuid, bigint, date, uuid, text, text, text, jsonb);

create or replace function public.knt_post_rent_payment(
  p_person uuid,
  p_amount bigint,
  p_received_on date,
  p_account uuid default null,
  p_method text default 'bank',
  p_reference text default null,
  p_notes text default null,
  p_manual jsonb default null,
  p_cover_from date default null,
  p_cover_to date default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_payment uuid;
  v_txn uuid;
  v_name text;
begin
  if not public.knt_can('rent.edit') then raise exception 'not permitted'; end if;
  if p_account is not null and not public.knt_can('finance.edit') then raise exception 'not permitted'; end if;

  v_payment := public.knt_rent_allocate(
    p_person, p_amount, p_received_on, p_method, p_reference, p_notes, null, p_manual, p_cover_from, p_cover_to
  );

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

grant execute on function public.knt_post_rent_payment(uuid, bigint, date, uuid, text, text, text, jsonb, date, date) to authenticated;

-- The finance path: a transaction marked as rent for a member creates the rent
-- payment and its allocations. Weeks up to the day it was received must exist.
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
      null,
      null,
      new.occurred_on
    );
  end if;
  return new;
end $$;

-- Undo puts the money back on the weeks it was on, not on whatever is oldest now.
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
      if v_payment.cover_to is not null then
        perform public.knt_rent_sync_person(v_payment.person_id, v_payment.cover_to);
      end if;
      update public.rent_payments
        set reversed = false, reversed_at = null, reversed_by = null, reverse_reason = null
        where id = v_payment.id;
      perform public.knt_rent_apply_allocations(
        v_payment.id, v_payment.person_id, v_payment.amount_cents, v_payment.cover_from, v_payment.cover_to
      );
      v_reapplied := true;
    end if;
  end if;

  insert into public.audit_log (actor, action, entity, entity_id, detail)
  values (auth.uid(), 'restore', 'transactions', p_txn::text, jsonb_build_object('rent_reapplied', v_reapplied));

  return jsonb_build_object('archived', false, 'rent_reapplied', v_reapplied);
end $$;
