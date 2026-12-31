-- Migration 0007: merchandise products, variants, ideas, collections, suppliers.

create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  contact_name text,
  email text,
  phone text,
  lead_time_days int,
  min_order int,
  shipping_cents bigint not null default 0,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  brand text default 'SiKNT',
  description text,
  sku text,
  supplier_id uuid references public.suppliers(id) on delete set null,
  manufacturing_cents bigint not null default 0,
  packaging_cents bigint not null default 0,
  price_cents bigint not null default 0,
  min_reorder int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  size text,
  colour text,
  sku text,
  stock int not null default 0,
  reserved int not null default 0,
  min_stock int not null default 0,
  created_at timestamptz not null default now(),
  unique (product_id, size, colour)
);

create table if not exists public.product_ideas (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  reference_path text,
  suggested_price_cents bigint,
  est_cost_cents bigint,
  supplier_note text,
  status text not null default 'idea'
    check (status in ('idea','research','design','sampling','approved','production','released','archived')),
  submitted_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.idea_votes (
  id uuid primary key default gen_random_uuid(),
  idea_id uuid not null references public.product_ideas(id) on delete cascade,
  member_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (idea_id, member_id)
);

create table if not exists public.collections (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  release_date date,
  preorder_opens date,
  preorder_closes date,
  production_budget_cents bigint not null default 0,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.collection_products (
  collection_id uuid not null references public.collections(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  primary key (collection_id, product_id)
);

create or replace view public.v_product_stock as
select
  p.id as product_id,
  p.name,
  p.brand,
  p.price_cents,
  p.manufacturing_cents,
  p.packaging_cents,
  p.price_cents - p.manufacturing_cents - p.packaging_cents as margin_cents,
  coalesce(sum(v.stock), 0) as stock,
  coalesce(sum(v.reserved), 0) as reserved,
  coalesce(sum(v.stock - v.reserved), 0) as available,
  coalesce(sum(v.stock * p.manufacturing_cents), 0) as stock_value_cents,
  count(v.id) as variant_count
from public.products p
left join public.product_variants v on v.product_id = p.id
group by p.id;

create or replace view public.v_idea_votes as
select i.id as idea_id, count(v.id) as votes
from public.product_ideas i
left join public.idea_votes v on v.idea_id = i.id
group by i.id;

drop trigger if exists products_audit on public.products;
create trigger products_audit after insert or update or delete on public.products
  for each row execute function public.audit_row();

alter table public.suppliers enable row level security;
alter table public.products enable row level security;
alter table public.product_variants enable row level security;
alter table public.product_ideas enable row level security;
alter table public.idea_votes enable row level security;
alter table public.collections enable row level security;
alter table public.collection_products enable row level security;

do $$
declare t text;
begin
  foreach t in array array['suppliers','products','product_variants','product_ideas','collections','collection_products']
  loop
    execute format('drop policy if exists %I_read on public.%I', t, t);
    execute format('create policy %I_read on public.%I for select using (public.knt_can(''merch.view'') or public.knt_can(''merch.edit''))', t, t);
    execute format('drop policy if exists %I_write on public.%I', t, t);
    execute format('create policy %I_write on public.%I for all using (public.knt_can(''merch.edit'')) with check (public.knt_can(''merch.edit''))', t, t);
  end loop;
end $$;

drop policy if exists ideas_read on public.product_ideas;
create policy ideas_read on public.product_ideas for select using (auth.uid() is not null);
drop policy if exists ideas_insert on public.product_ideas;
create policy ideas_insert on public.product_ideas for insert with check (auth.uid() is not null);
drop policy if exists ideas_update on public.product_ideas;
create policy ideas_update on public.product_ideas for update using (public.knt_can('merch.edit')) with check (public.knt_can('merch.edit'));

drop policy if exists votes_read on public.idea_votes;
create policy votes_read on public.idea_votes for select using (auth.uid() is not null);
drop policy if exists votes_write on public.idea_votes;
create policy votes_write on public.idea_votes for all using (auth.uid() = member_id) with check (auth.uid() = member_id);

grant select, insert, update, delete on public.suppliers, public.products, public.product_variants, public.product_ideas,
  public.idea_votes, public.collections, public.collection_products to authenticated;
grant select on public.v_product_stock, public.v_idea_votes to authenticated;
