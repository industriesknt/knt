-- Migration 0024: a voided week is history, not money owed.
--
-- Voiding a week (migration 0022) set its status to not_applicable, which the
-- person summary already ignores, but the owing view still returned the row with
-- its full amount - so Home read "Rent outstanding $0.00" next to "Expected this
-- week $450.00". The view is the list of what is owed, so a voided week is not in
-- it. The row stays in rent_obligations for history.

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
where o.voided_at is null
group by o.id;

alter view public.v_rent_obligations set (security_invoker = true);
