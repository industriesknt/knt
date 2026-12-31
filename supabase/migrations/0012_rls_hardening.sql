-- Migration 0012: security hardening.
-- 1. Views were running with the owner's rights, which bypassed row level security.
--    Anyone holding the public anon key could read rent balances and financial summaries.
--    security_invoker makes every view run as the signed-in user, so RLS applies.

alter view public.v_account_balances set (security_invoker = true);
alter view public.v_approvals set (security_invoker = true);
alter view public.v_bay_board set (security_invoker = true);
alter view public.v_business_idea_votes set (security_invoker = true);
alter view public.v_idea_votes set (security_invoker = true);
alter view public.v_merch_financials set (security_invoker = true);
alter view public.v_order_totals set (security_invoker = true);
alter view public.v_preorder_quantities set (security_invoker = true);
alter view public.v_product_stock set (security_invoker = true);
alter view public.v_purchase_votes set (security_invoker = true);
alter view public.v_rent_obligations set (security_invoker = true);
alter view public.v_rent_person_summary set (security_invoker = true);
alter view public.v_savings_progress set (security_invoker = true);
alter view public.v_storage_ledger set (security_invoker = true);

-- 2. Policies that only asked "is this someone signed in?" now ask for a real permission,
--    so a storage customer account cannot read finance, merch, workshop or member records.

drop policy if exists purchases_read on public.purchases;
create policy purchases_read on public.purchases for select
  using (public.knt_can('finance.view') or requested_by = auth.uid());

drop policy if exists votes_read on public.purchase_votes;
create policy votes_read on public.purchase_votes for select using (public.knt_can('finance.view'));

drop policy if exists comments_read on public.purchase_comments;
create policy comments_read on public.purchase_comments for select using (public.knt_can('finance.view'));

drop policy if exists ideas_read on public.product_ideas;
create policy ideas_read on public.product_ideas for select
  using (public.knt_can('merch.view') or public.knt_can('merch.edit'));

drop policy if exists votes_read on public.idea_votes;
create policy votes_read on public.idea_votes for select
  using (public.knt_can('merch.view') or public.knt_can('merch.edit'));

drop policy if exists documents_read on public.documents;
create policy documents_read on public.documents for select using (
  public.knt_can('members.view')
  or public.knt_can('settings.edit')
  or (access_role is not null and access_role = public.knt_role())
);

drop policy if exists tasks_read on public.tasks;
create policy tasks_read on public.tasks for select using (
  public.knt_can('workshop.view') or public.knt_can('merch.view') or public.knt_can('finance.view') or public.knt_can('members.view')
);

do $$
declare t text;
begin
  foreach t in array array['content_items','events','event_attendees','business_ideas']
  loop
    execute format('drop policy if exists %I_read on public.%I', t, t);
    execute format('create policy %I_read on public.%I for select using (
      public.knt_can(''workshop.view'') or public.knt_can(''merch.view'') or public.knt_can(''finance.view'') or public.knt_can(''members.view'')
    )', t, t);
  end loop;
end $$;

drop policy if exists idea_votes_read on public.business_idea_votes;
create policy idea_votes_read on public.business_idea_votes for select using (
  public.knt_can('members.view') or public.knt_can('settings.edit')
);

-- 3. Private files: only roles with a real permission can read or write the bucket.
drop policy if exists "knt files read" on storage.objects;
create policy "knt files read" on storage.objects for select using (
  bucket_id = 'knt' and (
    public.knt_can('workshop.view') or public.knt_can('merch.view') or public.knt_can('finance.view')
    or public.knt_can('members.view') or public.knt_can('settings.edit') or public.knt_can('rent.view')
  )
);

drop policy if exists "knt files write" on storage.objects;
create policy "knt files write" on storage.objects for insert with check (
  bucket_id = 'knt' and (
    public.knt_can('workshop.edit') or public.knt_can('merch.edit') or public.knt_can('finance.edit')
    or public.knt_can('settings.edit') or public.knt_can('rent.edit')
  )
);

drop policy if exists "knt files update" on storage.objects;
create policy "knt files update" on storage.objects for update using (
  bucket_id = 'knt' and (
    public.knt_can('workshop.edit') or public.knt_can('merch.edit') or public.knt_can('finance.edit')
    or public.knt_can('settings.edit') or public.knt_can('rent.edit')
  )
);
