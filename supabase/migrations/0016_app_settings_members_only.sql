-- Attempted: limit app_settings reads to KNT members.
--
-- Result of testing: this does not close anything, because every account created
-- in this project is turned into a KNT member automatically by the
-- on_auth_user_created trigger (handle_new_user inserts a profile with role
-- 'member'). "Members only" and "any signed-in account" are therefore the same
-- set, and a policy change cannot tell them apart.
--
-- So this migration deliberately restores the original policy and removes the
-- helper it introduced. The real options are written up in BUILD-NOTES:
--   1. leave it (safe today: sign-ups are disabled and he creates every account)
--   2. stop auto-provisioning a profile for new accounts, then a members-only
--      policy actually bites - but that changes how he adds staff, so it is his call
--   3. give stash. its own Supabase project (the paid plan)

drop policy if exists settings_read on public.app_settings;
create policy settings_read on public.app_settings
  for select
  using (auth.uid() is not null);

drop function if exists public.knt_is_member();
