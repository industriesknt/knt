-- Migration 0004: members, roles, permissions editing, member creation.

alter table public.profiles
  add column if not exists phone text,
  add column if not exists photo_path text,
  add column if not exists joined_on date default current_date,
  add column if not exists contribution text,
  add column if not exists ownership_pct numeric(5,2),
  add column if not exists notes text,
  add column if not exists active boolean not null default true;

-- owners and admins can edit the permission matrix
drop policy if exists permissions_write on public.role_permissions;
create policy permissions_write on public.role_permissions for all
  using (public.knt_can('settings.edit'))
  with check (public.knt_can('settings.edit'));

grant insert, update, delete on public.role_permissions to authenticated;

-- creating a member account, done in the database so the app never holds a service key
create or replace function public.knt_create_member(
  p_email text,
  p_password text,
  p_full_name text,
  p_role public.app_role default 'member'
) returns uuid
language plpgsql security definer set search_path = public, auth, extensions as $$
declare
  v_id uuid := gen_random_uuid();
  v_email text := lower(trim(p_email));
begin
  if not public.knt_can('members.edit') then raise exception 'not permitted'; end if;
  if length(coalesce(p_password, '')) < 8 then raise exception 'password must be at least 8 characters'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'that email address is not valid'; end if;
  if exists (select 1 from auth.users u where lower(u.email) = v_email) then
    raise exception 'an account with that email already exists';
  end if;

  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    created_at, updated_at, raw_app_meta_data, raw_user_meta_data, is_sso_user, is_anonymous
  ) values (
    '00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email,
    crypt(p_password, gen_salt('bf')), now(), now(), now(),
    jsonb_build_object('provider', 'email', 'providers', array['email']),
    jsonb_build_object('full_name', p_full_name), false, false
  );

  insert into auth.identities (id, user_id, provider_id, provider, identity_data, created_at, updated_at, last_sign_in_at)
  values (gen_random_uuid(), v_id, v_id::text, 'email',
    jsonb_build_object('sub', v_id::text, 'email', v_email), now(), now(), now());

  update public.profiles set full_name = p_full_name, role = p_role, joined_on = coalesce(joined_on, current_date)
    where id = v_id;

  insert into public.audit_log (actor, action, entity, entity_id, detail)
    values (auth.uid(), 'create', 'members', v_id::text, jsonb_build_object('email', v_email, 'role', p_role));

  return v_id;
end $$;

grant execute on function public.knt_create_member(text, text, text, public.app_role) to authenticated;

-- a member can read their own profile row; owners and admins read all (already in 0001)
grant select, update on public.profiles to authenticated;
