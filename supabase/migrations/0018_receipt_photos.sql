-- Migration 0018: a receipt can hold more than one photo.
--
-- A wide shot gets the shop and the date; a close-up gets the total and the GST
-- line. The reader runs over every photo of the receipt and takes the best value
-- for each field. receipts.storage_path stays as the first photo so nothing that
-- already reads it has to change.
--
-- Additive only: one table and its policies.

create table if not exists public.receipt_photos (
  id uuid primary key default gen_random_uuid(),
  receipt_id uuid not null references public.receipts(id) on delete cascade,
  storage_path text not null,
  position int not null default 0,
  mime_type text,
  size_bytes bigint,
  created_at timestamptz not null default now()
);

create index if not exists receipt_photos_receipt_idx on public.receipt_photos (receipt_id, position);

alter table public.receipt_photos enable row level security;

drop policy if exists receipt_photos_read on public.receipt_photos;
create policy receipt_photos_read on public.receipt_photos for select
  using (public.knt_can('finance.view'));

drop policy if exists receipt_photos_write on public.receipt_photos;
create policy receipt_photos_write on public.receipt_photos for all
  using (public.knt_can('finance.edit'))
  with check (public.knt_can('finance.edit'));
