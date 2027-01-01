-- Migration 0019: a new login is no longer a KNT member.
--
-- Why: stash. is about to let people sign up on this same project. Until now
-- every account created here was turned into a KNT member automatically, which
-- meant "members only" and "any signed-in account" were the same set (this is
-- the problem written up in 0016). With strangers signing up for stash, that
-- becomes a data leak: a stash account would carry a KNT profile with a member
-- role.
--
-- What changes:
--   1. the on_auth_user_created trigger is dropped, and handle_new_user is
--      reduced to a no-op, so a new login creates nothing in public.
--   2. the owner's add-member action (knt_create_member, owner/admin only)
--      creates the profile itself, so adding staff works exactly as before.
--
-- What does not change: every existing profile, role and permission stays
-- exactly as it is. His own account keeps its owner profile.
--
-- Anything else that creates an auth user (the dashboard, an invite) no longer
-- produces a KNT profile: adding someone to KNT now means using the app's
-- add-member action, which is the only way it should have been.

drop trigger if exists on_auth_user_created on auth.users;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- deliberately empty: signing up is not joining KNT
  return new;
end $$;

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

  -- the profile is created here now, not by the trigger
  insert into public.profiles (id, full_name, email, role, joined_on)
  values (v_id, p_full_name, v_email, p_role, current_date)
  on conflict (id) do update
    set full_name = excluded.full_name,
        email = excluded.email,
        role = excluded.role,
        joined_on = coalesce(public.profiles.joined_on, excluded.joined_on);

  insert into public.audit_log (actor, action, entity, entity_id, detail)
    values (auth.uid(), 'create', 'members', v_id::text, jsonb_build_object('email', v_email, 'role', p_role));

  return v_id;
end $$;

grant execute on function public.knt_create_member(text, text, text, public.app_role) to authenticated;
