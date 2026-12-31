-- Migration 0010: content planning, events, documents, business planning.

create table if not exists public.content_items (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  hook text,
  caption text,
  reference_url text,
  filming_notes text,
  featured_vehicle_id uuid references public.vehicles(id) on delete set null,
  assigned_to uuid references public.profiles(id) on delete set null,
  post_on date,
  published boolean not null default false,
  views bigint not null default 0,
  reach bigint not null default 0,
  likes bigint not null default 0,
  comments bigint not null default 0,
  shares bigint not null default 0,
  saves bigint not null default 0,
  watch_seconds bigint not null default 0,
  follower_growth bigint not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind text not null default 'car_meet' check (kind in ('track_day','car_meet','filming','business','other')),
  starts_at timestamptz,
  location text,
  entry_cents bigint not null default 0,
  budget_cents bigint not null default 0,
  actual_cents bigint not null default 0,
  transport_notes text,
  checklist jsonb,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.event_attendees (
  event_id uuid not null references public.events(id) on delete cascade,
  member_id uuid not null references public.profiles(id) on delete cascade,
  primary key (event_id, member_id)
);

create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  folder text,
  tags text[],
  expires_on date,
  file_path text,
  access_role public.app_role,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.business_ideas (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  kind text not null default 'service'
    check (kind in ('service','investment','equipment','premises','property','other')),
  est_cost_cents bigint not null default 0,
  expected_income_cents bigint not null default 0,
  expected_return text,
  research text,
  status text not null default 'idea' check (status in ('idea','researching','approved','rejected','converted')),
  converted_project_id uuid references public.projects(id) on delete set null,
  converted_goal_id uuid references public.savings_goals(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.business_idea_votes (
  idea_id uuid not null references public.business_ideas(id) on delete cascade,
  member_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (idea_id, member_id)
);

create or replace view public.v_business_idea_votes as
select i.id as idea_id, count(v.member_id) as votes
from public.business_ideas i
left join public.business_idea_votes v on v.idea_id = i.id
group by i.id;

-- convert an approved idea into a project or a savings goal without retyping it
create or replace function public.business_idea_convert(p_idea uuid, p_target text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_idea record;
  v_id uuid;
begin
  if not public.knt_can('settings.edit') then raise exception 'not permitted'; end if;
  select * into v_idea from public.business_ideas where id = p_idea;
  if v_idea is null then raise exception 'idea not found'; end if;

  if p_target = 'project' then
    insert into public.projects (name, status, budget_cents, notes)
    values (v_idea.title, 'planning', v_idea.est_cost_cents, v_idea.research)
    returning id into v_id;
    update public.business_ideas set status = 'converted', converted_project_id = v_id where id = p_idea;
  elsif p_target = 'goal' then
    insert into public.savings_goals (name, target_cents)
    values (v_idea.title, v_idea.est_cost_cents)
    returning id into v_id;
    update public.business_ideas set status = 'converted', converted_goal_id = v_id where id = p_idea;
  else
    raise exception 'unknown target';
  end if;

  insert into public.audit_log (actor, action, entity, entity_id, detail)
    values (auth.uid(), 'convert', 'business_ideas', p_idea::text, jsonb_build_object('target', p_target, 'created', v_id));
  return v_id;
end $$;

grant execute on function public.business_idea_convert(uuid, text) to authenticated;

alter table public.content_items enable row level security;
alter table public.events enable row level security;
alter table public.event_attendees enable row level security;
alter table public.documents enable row level security;
alter table public.business_ideas enable row level security;
alter table public.business_idea_votes enable row level security;

do $$
declare t text;
begin
  foreach t in array array['content_items','events','event_attendees','business_ideas']
  loop
    execute format('drop policy if exists %I_read on public.%I', t, t);
    execute format('create policy %I_read on public.%I for select using (auth.uid() is not null)', t, t);
    execute format('drop policy if exists %I_write on public.%I', t, t);
    execute format('create policy %I_write on public.%I for all using (public.knt_can(''settings.edit'') or public.knt_can(''merch.edit'') or public.knt_can(''workshop.edit'')) with check (public.knt_can(''settings.edit'') or public.knt_can(''merch.edit'') or public.knt_can(''workshop.edit''))', t, t);
  end loop;
end $$;

drop policy if exists documents_read on public.documents;
create policy documents_read on public.documents for select using (
  auth.uid() is not null and (access_role is null or access_role = public.knt_role() or public.knt_can('members.view'))
);
drop policy if exists documents_write on public.documents;
create policy documents_write on public.documents for all using (public.knt_can('settings.edit')) with check (public.knt_can('settings.edit'));

drop policy if exists idea_votes_read on public.business_idea_votes;
create policy idea_votes_read on public.business_idea_votes for select using (auth.uid() is not null);
drop policy if exists idea_votes_write on public.business_idea_votes;
create policy idea_votes_write on public.business_idea_votes for all using (auth.uid() = member_id) with check (auth.uid() = member_id);

grant select, insert, update, delete on public.content_items, public.events, public.event_attendees, public.documents,
  public.business_ideas, public.business_idea_votes to authenticated;
grant select on public.v_business_idea_votes to authenticated;
