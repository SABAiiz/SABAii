-- Run only against the isolated CI database.
begin;

create role authenticated;
create role anon;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
grant usage on schema auth to authenticated;
create table public.items (id text primary key, user_id uuid not null, kind text not null, data jsonb);
alter table public.items enable row level security;
grant select on public.items to authenticated;
create policy "items: read own" on public.items for select to authenticated
using (
  user_id = (select auth.uid())
  and (kind <> 'page' or not (coalesce(data, '{}'::jsonb) ? 'body_revision')
    or nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-client-info' = 'sabaii-notebook-v2')
);
insert into public.items values
  ('own-task', '00000000-0000-0000-0000-000000000001', 'task', '{}'),
  ('own-legacy', '00000000-0000-0000-0000-000000000001', 'page', '{}'),
  ('own-empty', '00000000-0000-0000-0000-000000000001', 'page', null),
  ('own-versioned', '00000000-0000-0000-0000-000000000001', 'page', '{"body_revision":4}'),
  ('other-versioned', '00000000-0000-0000-0000-000000000002', 'page', '{"body_revision":5}');

create function pg_temp.verify_policy() returns void language plpgsql as $$
declare
  c record;
  got text[];
begin
  for c in select * from (values
    ('00000000-0000-0000-0000-000000000001', '', array['own-empty','own-legacy','own-task']),
    ('00000000-0000-0000-0000-000000000001', '{}', array['own-empty','own-legacy','own-task']),
    ('00000000-0000-0000-0000-000000000001', '{"x-client-info":"legacy"}', array['own-empty','own-legacy','own-task']),
    ('00000000-0000-0000-0000-000000000001', '{"x-client-info":"sabaii-notebook-v2"}', array['own-empty','own-legacy','own-task','own-versioned']),
    ('00000000-0000-0000-0000-000000000002', '{"x-client-info":"sabaii-notebook-v2"}', array['other-versioned']),
    ('', '{"x-client-info":"sabaii-notebook-v2"}', array[]::text[])
  ) as cases(user_id, headers, expected) loop
    perform set_config('request.jwt.claim.sub', c.user_id, true);
    perform set_config('request.headers', c.headers, true);
    select coalesce(array_agg(id order by id), '{}') into got from public.items;
    if got is distinct from c.expected then
      raise exception 'Items policy visibility mismatch for fixture case';
    end if;
  end loop;
end;
$$;

set local role authenticated;
select pg_temp.verify_policy();
reset role;
\ir ../supabase/migrations/20261212_0027_items_read_policy_initplan.sql

set local role authenticated;
select pg_temp.verify_policy();
do $$
declare
  plan json;
  step json;
begin
  execute 'explain (verbose, format json) select id from public.items' into plan;
  select x into step
    from json_array_elements(coalesce(plan->0->'Plan'->'Plans', '[]'::json)) as x
    where x->>'Parent Relationship' = 'InitPlan'
      and (x->'Output')::text like '%request.headers%';
  if step is null then
    raise exception 'Expected request.headers to use an InitPlan';
  end if;
end;
$$;
reset role;
do $$
begin
  if has_table_privilege('anon', 'public.items', 'select') then
    raise exception 'Anonymous role gained items access';
  end if;
end;
$$;
select 'POLICY_OK: 6 cases before and after, request header InitPlan, anonymous grant unchanged' as result;
rollback;
