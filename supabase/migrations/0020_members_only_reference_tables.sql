-- Migration 0020: reference tables are for members only.
--
-- Until now "signed in" and "KNT member" were the same thing, so policies that
-- only checked auth.uid() were harmless (that is the trap written up in 0016).
-- Now that people can sign up for stash. on this same project, they are not the
-- same thing any more, and four tables were readable by any account:
--
--   app_settings        the workshop's own settings
--   expense_categories  the bookkeeping categories
--   role_permissions    which role can do what
--   keepalive           a heartbeat row, readable by anyone at all
--
-- Each of those is KNT's, so each is now behind a real membership check. A stash
-- account has no profile, so it gets nothing.

create or replace function public.knt_is_member()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
     where id = auth.uid() and coalesce(active, true)
  );
$$;

revoke all on function public.knt_is_member() from public;
revoke all on function public.knt_is_member() from anon;
grant execute on function public.knt_is_member() to authenticated;

drop policy if exists settings_read on public.app_settings;
create policy settings_read on public.app_settings
  for select using (public.knt_is_member());

drop policy if exists categories_read on public.expense_categories;
create policy categories_read on public.expense_categories
  for select using (public.knt_is_member());

drop policy if exists permissions_read on public.role_permissions;
create policy permissions_read on public.role_permissions
  for select using (public.knt_is_member());

-- keepalive is a heartbeat row for the database, not a client read
drop policy if exists keepalive_read on public.keepalive;
