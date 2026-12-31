-- Migration 0002: finance core. All money is integer cents (AUD).

create table if not exists public.bank_accounts (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  institution text,
  kind text not null default 'bank' check (kind in ('bank','cash','other')),
  opening_balance_cents bigint not null default 0,
  opened_on date,
  last_reconciled_on date,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.expense_categories (
  id serial primary key,
  name text not null unique,
  sort_order int not null default 100
);

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.bank_accounts(id) on delete restrict,
  occurred_on date not null default current_date,
  description text not null,
  amount_cents bigint not null,
  direction text not null check (direction in ('in','out')),
  kind text not null default 'general'
    check (kind in ('general','income','expense','transfer','rent','storage','merch','reimbursement')),
  category_id int references public.expense_categories(id) on delete set null,
  supplier text,
  paid_by uuid references public.profiles(id) on delete set null,
  receipt_path text,
  gst_cents bigint,
  notes text,
  transfer_group uuid,
  reconciled boolean not null default false,
  source text not null default 'manual' check (source in ('manual','import')),
  external_ref text,
  archived boolean not null default false,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists transactions_date_idx on public.transactions (occurred_on desc);
create index if not exists transactions_account_idx on public.transactions (account_id, occurred_on desc);

create table if not exists public.transaction_splits (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null references public.transactions(id) on delete cascade,
  member_id uuid references public.profiles(id) on delete set null,
  category_id int references public.expense_categories(id) on delete set null,
  amount_cents bigint not null
);

create table if not exists public.reimbursements (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.profiles(id) on delete cascade,
  description text not null,
  amount_cents bigint not null,
  paid_on date not null default current_date,
  receipt_path text,
  expense_id uuid references public.transactions(id) on delete set null,
  status text not null default 'pending' check (status in ('pending','approved','rejected','paid')),
  approved_by uuid references public.profiles(id) on delete set null,
  approved_at timestamptz,
  reimbursed_cents bigint not null default 0,
  reimbursed_on date,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.recurring_bills (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  amount_cents bigint not null,
  category_id int references public.expense_categories(id) on delete set null,
  account_id uuid references public.bank_accounts(id) on delete set null,
  supplier text,
  interval text not null default 'monthly' check (interval in ('weekly','fortnightly','monthly','quarterly','yearly')),
  next_due_on date not null,
  active boolean not null default true,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  target_cents bigint not null default 0,
  target_date date,
  auto_rule jsonb,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.savings_allocations (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references public.savings_goals(id) on delete cascade,
  amount_cents bigint not null,
  allocated_on date not null default current_date,
  note text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.purchases (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  supplier text,
  product_url text,
  image_path text,
  estimated_cents bigint not null default 0,
  purpose text,
  priority text not null default 'normal' check (priority in ('low','normal','high','urgent')),
  quotes jsonb,
  status text not null default 'proposed'
    check (status in ('proposed','awaiting_approval','approved','ordered','collected','completed','rejected')),
  required_approvals int not null default 3,
  requested_by uuid references public.profiles(id) on delete set null,
  expense_id uuid references public.transactions(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.purchase_votes (
  id uuid primary key default gen_random_uuid(),
  purchase_id uuid not null references public.purchases(id) on delete cascade,
  member_id uuid not null references public.profiles(id) on delete cascade,
  vote text not null check (vote in ('approve','reject')),
  comment text,
  created_at timestamptz not null default now(),
  unique (purchase_id, member_id)
);

create table if not exists public.purchase_comments (
  id uuid primary key default gen_random_uuid(),
  purchase_id uuid not null references public.purchases(id) on delete cascade,
  member_id uuid references public.profiles(id) on delete set null,
  body text not null,
  created_at timestamptz not null default now()
);

-- ---------- derived views: balances come from records, never stored ----------

create or replace view public.v_account_balances as
select
  a.id,
  a.name,
  a.institution,
  a.kind,
  a.archived,
  a.last_reconciled_on,
  a.opening_balance_cents
    + coalesce(sum(case when t.direction = 'in' then t.amount_cents else -t.amount_cents end) filter (where not t.archived), 0)
    as balance_cents
from public.bank_accounts a
left join public.transactions t on t.account_id = a.id
group by a.id;

create or replace view public.v_savings_progress as
select g.id, g.name, g.target_cents, g.target_date, g.archived,
  coalesce(sum(sa.amount_cents), 0) as allocated_cents
from public.savings_goals g
left join public.savings_allocations sa on sa.goal_id = g.id
group by g.id;

create or replace view public.v_purchase_votes as
select p.id as purchase_id,
  count(*) filter (where v.vote = 'approve') as approvals,
  count(*) filter (where v.vote = 'reject') as rejections
from public.purchases p
left join public.purchase_votes v on v.purchase_id = p.id
group by p.id;

-- ---------- triggers ----------

drop trigger if exists bank_accounts_touch on public.bank_accounts;
create trigger bank_accounts_touch before update on public.bank_accounts
  for each row execute function public.touch_updated_at();
drop trigger if exists transactions_touch on public.transactions;
create trigger transactions_touch before update on public.transactions
  for each row execute function public.touch_updated_at();
drop trigger if exists purchases_touch on public.purchases;
create trigger purchases_touch before update on public.purchases
  for each row execute function public.touch_updated_at();

drop trigger if exists transactions_audit on public.transactions;
create trigger transactions_audit after insert or update or delete on public.transactions
  for each row execute function public.audit_row();
drop trigger if exists purchases_audit on public.purchases;
create trigger purchases_audit after insert or update or delete on public.purchases
  for each row execute function public.audit_row();
drop trigger if exists reimbursements_audit on public.reimbursements;
create trigger reimbursements_audit after insert or update or delete on public.reimbursements
  for each row execute function public.audit_row();

-- ---------- row level security ----------

do $$
declare t text;
begin
  foreach t in array array['bank_accounts','expense_categories','transactions','transaction_splits','reimbursements','recurring_bills','savings_goals','savings_allocations','purchases','purchase_votes','purchase_comments']
  loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

drop policy if exists finance_read on public.bank_accounts;
create policy finance_read on public.bank_accounts for select using (public.knt_can('finance.view'));
drop policy if exists finance_write on public.bank_accounts;
create policy finance_write on public.bank_accounts for all using (public.knt_can('finance.edit')) with check (public.knt_can('finance.edit'));

drop policy if exists categories_read on public.expense_categories;
create policy categories_read on public.expense_categories for select using (auth.uid() is not null);
drop policy if exists categories_write on public.expense_categories;
create policy categories_write on public.expense_categories for all using (public.knt_can('settings.edit')) with check (public.knt_can('settings.edit'));

drop policy if exists tx_read on public.transactions;
create policy tx_read on public.transactions for select using (public.knt_can('finance.view'));
drop policy if exists tx_write on public.transactions;
create policy tx_write on public.transactions for all using (public.knt_can('finance.edit')) with check (public.knt_can('finance.edit'));

drop policy if exists splits_read on public.transaction_splits;
create policy splits_read on public.transaction_splits for select using (public.knt_can('finance.view'));
drop policy if exists splits_write on public.transaction_splits;
create policy splits_write on public.transaction_splits for all using (public.knt_can('finance.edit')) with check (public.knt_can('finance.edit'));

drop policy if exists reimb_read on public.reimbursements;
create policy reimb_read on public.reimbursements for select using (public.knt_can('finance.view') or member_id = auth.uid());
drop policy if exists reimb_write on public.reimbursements;
create policy reimb_write on public.reimbursements for all using (public.knt_can('finance.edit')) with check (public.knt_can('finance.edit'));

drop policy if exists bills_read on public.recurring_bills;
create policy bills_read on public.recurring_bills for select using (public.knt_can('finance.view'));
drop policy if exists bills_write on public.recurring_bills;
create policy bills_write on public.recurring_bills for all using (public.knt_can('finance.edit')) with check (public.knt_can('finance.edit'));

drop policy if exists goals_read on public.savings_goals;
create policy goals_read on public.savings_goals for select using (public.knt_can('finance.view'));
drop policy if exists goals_write on public.savings_goals;
create policy goals_write on public.savings_goals for all using (public.knt_can('finance.edit')) with check (public.knt_can('finance.edit'));

drop policy if exists alloc_read on public.savings_allocations;
create policy alloc_read on public.savings_allocations for select using (public.knt_can('finance.view'));
drop policy if exists alloc_write on public.savings_allocations;
create policy alloc_write on public.savings_allocations for all using (public.knt_can('finance.edit')) with check (public.knt_can('finance.edit'));

drop policy if exists purchases_read on public.purchases;
create policy purchases_read on public.purchases for select using (auth.uid() is not null);
drop policy if exists purchases_write on public.purchases;
create policy purchases_write on public.purchases for all using (public.knt_can('finance.edit')) with check (public.knt_can('finance.edit'));

drop policy if exists votes_read on public.purchase_votes;
create policy votes_read on public.purchase_votes for select using (auth.uid() is not null);
drop policy if exists votes_write on public.purchase_votes;
create policy votes_write on public.purchase_votes for all using (auth.uid() = member_id) with check (auth.uid() = member_id);

drop policy if exists comments_read on public.purchase_comments;
create policy comments_read on public.purchase_comments for select using (auth.uid() is not null);
drop policy if exists comments_write on public.purchase_comments;
create policy comments_write on public.purchase_comments for insert with check (auth.uid() = member_id);

grant select, insert, update, delete on public.bank_accounts, public.transactions, public.transaction_splits, public.reimbursements,
  public.recurring_bills, public.savings_goals, public.savings_allocations, public.purchases, public.purchase_votes, public.purchase_comments to authenticated;
grant select on public.expense_categories to authenticated;
grant select on public.v_account_balances, public.v_savings_progress, public.v_purchase_votes to authenticated;

insert into public.expense_categories (name, sort_order) values
  ('Workshop equipment',10),('Tools',20),('Vehicle parts',30),('Consumables',40),('Rent',50),
  ('Electricity',60),('Internet',70),('Transport',80),('Repairs',90),('Merchandise',100),
  ('Advertising',110),('Software subscriptions',120),('Events',130),('Miscellaneous',140)
on conflict (name) do nothing;
