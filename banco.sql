-- EVOLVE: cole tudo no SQL Editor do Supabase e toque em RUN (uma única vez).
create table public.categories(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check (length(trim(name)) between 1 and 40),
  unique(user_id, name));
create table public.goals(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  scope text not null check (scope in ('daily','weekly')),
  position bigint not null default (extract(epoch from clock_timestamp())*1000)::bigint,
  unique(id, user_id));
-- Cada edição vira uma versão com data de início: o passado não muda.
create table public.goal_versions(
  goal_id uuid not null, user_id uuid not null default auth.uid(),
  valid_from date not null,
  active boolean not null default true,
  title text not null check (length(trim(title)) between 1 and 120),
  description text not null default '' check (length(description) <= 1000),
  category_id uuid, category_name text,
  at_time text, duration_min int check (duration_min between 1 and 10080),
  target int not null default 1 check (target between 1 and 100),
  repeats boolean not null default true,
  days int[] not null default '{}',
  deadline date,
  primary key(goal_id, valid_from),
  foreign key(goal_id, user_id) references public.goals(id, user_id) on delete cascade);
-- Um registro por conclusão (ex.: 1/3, 2/3, 3/3).
create table public.checkins(
  goal_id uuid not null, user_id uuid not null default auth.uid(),
  period date not null, n int not null check (n between 1 and 100),
  done_at timestamptz not null default now(),
  primary key(goal_id, period, n),
  foreign key(goal_id, user_id) references public.goals(id, user_id) on delete cascade);
create table public.preferences(
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  data jsonb not null default '{}');

do $$ declare t text; begin
  foreach t in array array['categories','goals','goal_versions','checkins','preferences'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('create policy own on public.%I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;
grant select, insert, update, delete on public.categories, public.checkins to authenticated;
-- Sem permissão de apagar objetivos: o histórico é preservado.
grant select, insert, update on public.goals, public.goal_versions, public.preferences to authenticated;

-- Grava objetivo + versão de uma vez só.
create function public.save_goal(p_id uuid, p_scope text, p jsonb) returns uuid
language plpgsql security invoker set search_path = public as $$
declare gid uuid := p_id;
begin
  if gid is null then insert into goals(scope) values (p_scope) returning id into gid; end if;
  insert into goal_versions(goal_id,valid_from,active,title,description,category_id,category_name,at_time,duration_min,target,repeats,days,deadline)
  values (gid,(p->>'valid_from')::date,(p->>'active')::boolean,p->>'title',coalesce(p->>'description',''),
    (p->>'category_id')::uuid,p->>'category_name',p->>'at_time',(p->>'duration_min')::int,(p->>'target')::int,
    (p->>'repeats')::boolean,
    array(select jsonb_array_elements_text(coalesce(p->'days','[]'))::int),(p->>'deadline')::date)
  on conflict (goal_id,valid_from) do update set active=excluded.active,title=excluded.title,description=excluded.description,
    category_id=excluded.category_id,category_name=excluded.category_name,at_time=excluded.at_time,
    duration_min=excluded.duration_min,target=excluded.target,repeats=excluded.repeats,days=excluded.days,deadline=excluded.deadline;
  -- Editar/excluir "deste período em diante" também alcança versões já agendadas.
  update goal_versions f set active=n.active,title=n.title,description=n.description,category_id=n.category_id,
    category_name=n.category_name,at_time=n.at_time,duration_min=n.duration_min,target=n.target,
    repeats=n.repeats,days=n.days,deadline=n.deadline
  from goal_versions n where n.goal_id=gid and n.valid_from=(p->>'valid_from')::date
    and f.goal_id=gid and f.valid_from>n.valid_from;
  return gid;
end $$;
revoke all on function public.save_goal(uuid,text,jsonb) from public, anon;
grant execute on function public.save_goal(uuid,text,jsonb) to authenticated;
