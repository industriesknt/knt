-- Migration 0017: receipts.
--
-- Snap or upload a receipt, it waits in a pile, he confirms it into an expense.
-- Additive only: one table and one private bucket. No existing table or policy
-- is touched, so nothing already in the app changes behaviour.
--
-- The photo lives in the private receipts bucket. The row is the pile entry: it
-- holds what was read off the photo (read_fields, kept for audit) and, once he
-- confirms, the transaction it became.

create table if not exists public.receipts (
  id uuid primary key default gen_random_uuid(),
  status text not null default 'to_sort' check (status in ('to_sort','filed','archived')),
  storage_path text not null,
  original_name text,
  mime_type text,
  size_bytes bigint,
  captured_on date not null default current_date,
  supplier text,
  amount_cents bigint,
  gst_cents bigint,
  occurred_on date,
  read_fields jsonb,
  transaction_id uuid references public.transactions(id) on delete set null,
  uploaded_by uuid references public.profiles(id) on delete set null,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists receipts_status_idx on public.receipts (status, captured_on desc);
create index if not exists receipts_txn_idx on public.receipts (transaction_id);

drop trigger if exists receipts_touch on public.receipts;
create trigger receipts_touch before update on public.receipts
  for each row execute function public.touch_updated_at();

alter table public.receipts enable row level security;

drop policy if exists receipts_read on public.receipts;
create policy receipts_read on public.receipts for select
  using (public.knt_can('finance.view'));

drop policy if exists receipts_write on public.receipts;
create policy receipts_write on public.receipts for all
  using (public.knt_can('finance.edit'))
  with check (public.knt_can('finance.edit'));

-- Private bucket for the photos. Nothing public: a receipt is a supplier, an
-- amount and a date, which is the same information the finance screens guard.
insert into storage.buckets (id, name, public)
values ('receipts', 'receipts', false)
on conflict (id) do nothing;

drop policy if exists "receipts files read" on storage.objects;
create policy "receipts files read" on storage.objects for select
  using (bucket_id = 'receipts' and public.knt_can('finance.view'));

drop policy if exists "receipts files write" on storage.objects;
create policy "receipts files write" on storage.objects for insert
  with check (bucket_id = 'receipts' and public.knt_can('finance.edit'));

drop policy if exists "receipts files update" on storage.objects;
create policy "receipts files update" on storage.objects for update
  using (bucket_id = 'receipts' and public.knt_can('finance.edit'));

drop policy if exists "receipts files delete" on storage.objects;
create policy "receipts files delete" on storage.objects for delete
  using (bucket_id = 'receipts' and public.knt_can('finance.edit'));
