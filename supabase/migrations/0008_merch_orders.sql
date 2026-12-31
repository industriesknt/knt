-- Migration 0008: orders, preorders, supplier quotes, artwork, merch financials.

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text,
  customer_name text not null,
  email text,
  phone text,
  status text not null default 'awaiting_payment'
    check (status in ('awaiting_payment','paid','in_production','ready_to_pack','ready_for_collection','shipped','completed','cancelled','refunded')),
  delivery_method text not null default 'pickup' check (delivery_method in ('pickup','post')),
  address text,
  tracking text,
  is_comp boolean not null default false,
  notes text,
  placed_on date not null default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  variant_id uuid references public.product_variants(id) on delete set null,
  product_id uuid references public.products(id) on delete set null,
  description text,
  quantity int not null default 1 check (quantity > 0),
  unit_price_cents bigint not null default 0,
  reserved boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.supplier_quotes (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references public.suppliers(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  quantity int not null default 0,
  unit_cents bigint not null default 0,
  shipping_cents bigint not null default 0,
  lead_time_days int,
  quoted_on date not null default current_date,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.artwork (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  product_id uuid references public.products(id) on delete set null,
  kind text not null default 'original' check (kind in ('original','print_ready','mockup','branding')),
  version text,
  print_dimensions text,
  print_location text,
  colours text,
  file_path text,
  approved boolean not null default false,
  notes text,
  created_at timestamptz not null default now()
);

-- move an order through its lifecycle, reserving and releasing stock
create or replace function public.order_set_status(p_order uuid, p_status text)
returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_prev text;
  r record;
begin
  if not public.knt_can('merch.edit') then raise exception 'not permitted'; end if;
  select status into v_prev from public.orders where id = p_order;
  if v_prev is null then raise exception 'order not found'; end if;
  if p_status not in ('awaiting_payment','paid','in_production','ready_to_pack','ready_for_collection','shipped','completed','cancelled','refunded') then
    raise exception 'unknown status';
  end if;

  update public.orders set status = p_status where id = p_order;

  -- reserve stock when the order is paid
  if p_status = 'paid' and v_prev = 'awaiting_payment' then
    for r in select variant_id, quantity from public.order_items where order_id = p_order and variant_id is not null loop
      update public.product_variants set reserved = reserved + r.quantity where id = r.variant_id;
      update public.order_items set reserved = true where order_id = p_order and variant_id = r.variant_id;
    end loop;
  end if;

  -- take stock off the shelf when it ships or is collected
  if p_status in ('shipped','completed') and v_prev in ('paid','in_production','ready_to_pack','ready_for_collection') then
    for r in select variant_id, quantity from public.order_items where order_id = p_order and variant_id is not null and reserved loop
      update public.product_variants set reserved = greatest(0, reserved - r.quantity), stock = greatest(0, stock - r.quantity) where id = r.variant_id;
      update public.order_items set reserved = false where order_id = p_order and variant_id = r.variant_id;
    end loop;
  end if;

  -- cancelling or refunding releases anything held
  if p_status in ('cancelled','refunded') then
    for r in select variant_id, quantity from public.order_items where order_id = p_order and variant_id is not null and reserved loop
      update public.product_variants set reserved = greatest(0, reserved - r.quantity) where id = r.variant_id;
      update public.order_items set reserved = false where order_id = p_order and variant_id = r.variant_id;
    end loop;
  end if;

  return true;
end $$;

grant execute on function public.order_set_status(uuid, text) to authenticated;

create or replace view public.v_order_totals as
select o.id, o.order_number, o.customer_name, o.status, o.delivery_method, o.placed_on, o.is_comp,
  coalesce(sum(i.quantity * i.unit_price_cents), 0) as total_cents,
  coalesce(sum(i.quantity), 0) as units
from public.orders o
left join public.order_items i on i.order_id = o.id
group by o.id;

create or replace view public.v_preorder_quantities as
select p.name as product_name, v.size, v.colour, sum(i.quantity) as quantity
from public.order_items i
join public.orders o on o.id = i.order_id
join public.product_variants v on v.id = i.variant_id
join public.products p on p.id = v.product_id
where o.status in ('awaiting_payment','paid','in_production')
group by p.name, v.size, v.colour
order by p.name, v.size;

create or replace view public.v_merch_financials as
with paid as (
  select coalesce(sum(i.quantity * i.unit_price_cents), 0) as revenue_cents,
         coalesce(sum(i.quantity), 0) as units
  from public.order_items i
  join public.orders o on o.id = i.order_id
  where o.status in ('paid','in_production','ready_to_pack','ready_for_collection','shipped','completed')
    and not o.is_comp
), cogs as (
  select coalesce(sum(i.quantity * (p.manufacturing_cents + p.packaging_cents)), 0) as cogs_cents
  from public.order_items i
  join public.orders o on o.id = i.order_id
  join public.products p on p.id = i.product_id
  where o.status in ('paid','in_production','ready_to_pack','ready_for_collection','shipped','completed')
    and not o.is_comp
), spend as (
  select coalesce(sum(t.amount_cents), 0) as spend_cents
  from public.transactions t
  join public.expense_categories c on c.id = t.category_id
  where t.direction = 'out' and not t.archived
    and c.name in ('Merchandise','Advertising')
), stock as (
  select coalesce(sum(v.stock * p.manufacturing_cents), 0) as stock_value_cents
  from public.product_variants v
  join public.products p on p.id = v.product_id
)
select
  paid.revenue_cents,
  paid.units,
  cogs.cogs_cents,
  spend.spend_cents,
  stock.stock_value_cents,
  paid.revenue_cents - cogs.cogs_cents as gross_profit_cents,
  paid.revenue_cents - cogs.cogs_cents - spend.spend_cents as net_profit_cents,
  case when paid.units > 0 then round(paid.revenue_cents::numeric / paid.units)::bigint else 0 end as revenue_per_unit_cents,
  case when paid.units > 0 then round((paid.revenue_cents - cogs.cogs_cents)::numeric / paid.units)::bigint else 0 end as profit_per_unit_cents,
  case
    when paid.units > 0 and (paid.revenue_cents - cogs.cogs_cents) > 0
      then ceil(spend.spend_cents::numeric / ((paid.revenue_cents - cogs.cogs_cents)::numeric / paid.units))::bigint
    else 0
  end as break_even_units
from paid, cogs, spend, stock;

drop trigger if exists orders_touch on public.orders;
create trigger orders_touch before update on public.orders
  for each row execute function public.touch_updated_at();
drop trigger if exists orders_audit on public.orders;
create trigger orders_audit after insert or update or delete on public.orders
  for each row execute function public.audit_row();

alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.supplier_quotes enable row level security;
alter table public.artwork enable row level security;

do $$
declare t text;
begin
  foreach t in array array['orders','order_items','supplier_quotes','artwork']
  loop
    execute format('drop policy if exists %I_read on public.%I', t, t);
    execute format('create policy %I_read on public.%I for select using (public.knt_can(''merch.view'') or public.knt_can(''merch.edit''))', t, t);
    execute format('drop policy if exists %I_write on public.%I', t, t);
    execute format('create policy %I_write on public.%I for all using (public.knt_can(''merch.edit'')) with check (public.knt_can(''merch.edit''))', t, t);
  end loop;
end $$;

grant select, insert, update, delete on public.orders, public.order_items, public.supplier_quotes, public.artwork to authenticated;
grant select on public.v_order_totals, public.v_preorder_quantities, public.v_merch_financials to authenticated;
