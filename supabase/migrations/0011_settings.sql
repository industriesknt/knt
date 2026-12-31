-- Migration 0011: settings extras and a keep-alive endpoint for the free plan.

alter table public.app_settings add column if not exists logo_path text;

create table if not exists public.keepalive (
  id int primary key default 1 check (id = 1),
  last_ping timestamptz not null default now()
);

insert into public.keepalive (id) values (1) on conflict (id) do nothing;

alter table public.keepalive enable row level security;

drop policy if exists keepalive_read on public.keepalive;
create policy keepalive_read on public.keepalive for select using (true);

grant select on public.keepalive to anon, authenticated;

-- activity the daily workflow can write to, so the project never pauses on the free plan
create or replace function public.knt_ping()
returns timestamptz
language plpgsql security definer set search_path = public as $$
declare v timestamptz;
begin
  update public.keepalive set last_ping = now() where id = 1 returning last_ping into v;
  return v;
end $$;

grant execute on function public.knt_ping() to anon, authenticated;
