-- KNT Industries app, migration 0001: core identity, settings, permissions, audit.
-- Money is stored in integer cents in every later table.

create extension if not exists pgcrypto;

do $$ begin
  create type public.app_role as enum ('owner','admin','finance','workshop','merch','member','storage_customer');
exception when duplicate_object then null; end $$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text,
  role public.app_role not null default 'member',
  accent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.app_settings (
  id integer primary key default 1 check (id = 1),
  business_name text not null default 'KNT Industries',
  accent_colour text not null default '#111111',
  timezone text not null default 'Australia/Brisbane',
  currency text not null default 'AUD',
  week_starts_on integer not null default 1,
  approval_threshold integer not null default 3,
  rent_due_weekday integer not null default 1,
  rent_grace_days integer not null default 0,
  onboarded boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.role_permissions (
  role public.app_role not null,
  permission text not null,
  primary key (role, permission)
);

create table if not exists public.audit_log (
  id bigserial primary key,
  actor uuid references auth.users(id) on delete set null,
  action text not null,
  entity text not null,
  entity_id text,
  detail jsonb,
  created_at timestamptz not null default now()
);

create index if not exists audit_log_entity_idx on public.audit_log (entity, created_at desc);

-- ---------- helpers ----------

create or replace function public.knt_role()
returns public.app_role
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid();
$$;

create or replace function public.knt_can(perm text)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.role_permissions rp
    where rp.role = (select role from public.profiles where id = auth.uid())
      and rp.permission = perm
  );
$$;

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

create or replace function public.audit_row()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  row_json jsonb;
  rec_id text;
begin
  if tg_op = 'DELETE' then
    row_json := to_jsonb(old);
  else
    row_json := to_jsonb(new);
  end if;
  rec_id := row_json->>'id';
  insert into public.audit_log (actor, action, entity, entity_id, detail)
  values (auth.uid(), lower(tg_op), tg_table_name, rec_id, row_json);
  return null;
end $$;

-- ---------- bootstrap: first account becomes owner ----------

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  owner_exists boolean;
begin
  select exists (select 1 from public.profiles where role = 'owner') into owner_exists;
  insert into public.profiles (id, full_name, email, role)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data->>'full_name', ''), split_part(coalesce(new.email, ''), '@', 1)),
    new.email,
    case when owner_exists then 'member'::public.app_role else 'owner'::public.app_role end
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

drop trigger if exists settings_touch on public.app_settings;
create trigger settings_touch before update on public.app_settings
  for each row execute function public.touch_updated_at();

drop trigger if exists profiles_audit on public.profiles;
create trigger profiles_audit after insert or update or delete on public.profiles
  for each row execute function public.audit_row();

drop trigger if exists settings_audit on public.app_settings;
create trigger settings_audit after update on public.app_settings
  for each row execute function public.audit_row();

-- ---------- row level security ----------

alter table public.profiles enable row level security;
alter table public.app_settings enable row level security;
alter table public.role_permissions enable row level security;
alter table public.audit_log enable row level security;

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select
  using (id = auth.uid() or public.knt_can('members.view'));

drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles for update
  using (id = auth.uid())
  with check (id = auth.uid() and role = public.knt_role());

drop policy if exists profiles_manage on public.profiles;
create policy profiles_manage on public.profiles for update
  using (public.knt_can('members.edit'))
  with check (public.knt_can('members.edit'));

drop policy if exists profiles_insert_self on public.profiles;
create policy profiles_insert_self on public.profiles for insert
  with check (id = auth.uid());

drop policy if exists settings_read on public.app_settings;
create policy settings_read on public.app_settings for select
  using (auth.uid() is not null);

drop policy if exists settings_write on public.app_settings;
create policy settings_write on public.app_settings for update
  using (public.knt_can('settings.edit'))
  with check (public.knt_can('settings.edit'));

drop policy if exists permissions_read on public.role_permissions;
create policy permissions_read on public.role_permissions for select
  using (auth.uid() is not null);

drop policy if exists audit_read on public.audit_log;
create policy audit_read on public.audit_log for select
  using (public.knt_can('members.view'));

-- ---------- grants ----------

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.profiles to authenticated;
grant select, update on public.app_settings to authenticated;
grant select on public.role_permissions to authenticated;
grant select on public.audit_log to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- ---------- seed ----------

insert into public.app_settings (id) values (1) on conflict (id) do nothing;

insert into public.role_permissions (role, permission) values
  ('owner','finance.view'),('owner','finance.edit'),('owner','finance.approve'),
  ('owner','rent.view'),('owner','rent.edit'),
  ('owner','workshop.view'),('owner','workshop.edit'),
  ('owner','merch.view'),('owner','merch.edit'),
  ('owner','members.view'),('owner','members.edit'),
  ('owner','records.delete'),('owner','settings.edit'),
  ('admin','finance.view'),('admin','finance.edit'),('admin','finance.approve'),
  ('admin','rent.view'),('admin','rent.edit'),
  ('admin','workshop.view'),('admin','workshop.edit'),
  ('admin','merch.view'),('admin','merch.edit'),
  ('admin','members.view'),('admin','members.edit'),('admin','settings.edit'),
  ('finance','finance.view'),('finance','finance.edit'),('finance','finance.approve'),
  ('finance','rent.view'),('finance','rent.edit'),('finance','members.view'),
  ('workshop','workshop.view'),('workshop','workshop.edit'),('workshop','members.view'),
  ('merch','merch.view'),('merch','merch.edit'),('merch','finance.view'),('merch','members.view'),
  ('member','workshop.view'),('member','merch.view')
on conflict (role, permission) do nothing;
