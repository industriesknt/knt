-- Migration 0027: the same receipt photo added twice is one receipt.
--
-- He added two photos of the same docket and got four rows in To sort: each photo
-- became its own receipt. A photo is identified by its own bytes, so a repeat is
-- recognised before a row is made.

alter table public.receipts
  add column if not exists photo_hash text;

create index if not exists receipts_photo_hash_idx on public.receipts (photo_hash) where photo_hash is not null;
