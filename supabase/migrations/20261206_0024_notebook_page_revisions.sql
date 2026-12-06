-- Store page content and its sync revision in one transaction. The items feed
-- continues to carry only small page headers. Existing pages migrate on write.
create table private.notebook_page_bodies (
  user_id uuid not null references auth.users(id) on delete cascade,
  page_id text not null check (char_length(page_id) between 1 and 80),
  body jsonb not null check (jsonb_typeof(body) = 'object'),
  legacy_body jsonb check (jsonb_typeof(legacy_body) = 'object'),
  primary key (user_id, page_id)
);
alter table private.notebook_page_bodies enable row level security;
revoke all on private.notebook_page_bodies from public, anon, authenticated;

create table private.notebook_page_receipts (
  user_id uuid not null references auth.users(id) on delete cascade,
  mutation uuid not null,
  page_id text not null,
  revision bigint not null,
  primary key (user_id, mutation)
);
alter table private.notebook_page_receipts enable row level security;
revoke all on private.notebook_page_receipts from public, anon, authenticated;

create function public.sync_page_read(p_id text, p_mutation uuid, p_include_legacy boolean default false)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'seq', i.seq::text, 'data', i.data, 'deleted', i.deleted, 'body', b.body,
    'acknowledged', r.mutation is not null,
    'legacy_body', case when p_include_legacy then b.legacy_body end
  )
  from public.items i
  left join private.notebook_page_bodies b on b.user_id = i.user_id and b.page_id = i.id
  left join private.notebook_page_receipts r
    on r.user_id = i.user_id and r.page_id = i.id and r.mutation = p_mutation
  where i.user_id = (select auth.uid()) and i.kind = 'page' and i.id = p_id;
$$;

create function public.sync_page_write(
  p_id text, p_expected bigint, p_mutation uuid, p_data jsonb, p_body jsonb, p_legacy_body jsonb default null
)
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  current_seq bigint;
  current_data jsonb;
  acknowledged_seq bigint;
  next_seq bigint;
  header jsonb;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if p_mutation is null or (p_data is null) <> (p_body is null)
     or (p_data is not null and (jsonb_typeof(p_data) <> 'object'
       or jsonb_typeof(p_body) <> 'object' or p_data ->> 'id' is distinct from p_id
       or jsonb_typeof(p_body -> 'strokes') is distinct from 'array'
       or jsonb_typeof(p_body -> 'texts') is distinct from 'array'
       or jsonb_typeof(p_body -> 'imgs') is distinct from 'array'
       or jsonb_typeof(p_body -> 'shapes') is distinct from 'array'
       or jsonb_typeof(p_body -> 'lines') is distinct from 'array')) then
    raise exception 'invalid page' using errcode = '22023';
  end if;
  -- Use the same account lock as sync_push so feed cursors stay commit-ordered.
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 0));
  select r.revision into acknowledged_seq from private.notebook_page_receipts r
  where r.user_id = uid and r.mutation = p_mutation and r.page_id = p_id;
  if acknowledged_seq is not null then return acknowledged_seq::text; end if;
  select i.seq, i.data into current_seq, current_data from public.items i
  where i.user_id = uid and i.kind = 'page' and i.id = p_id;
  if current_seq is distinct from p_expected then return null; end if;

  next_seq := nextval('public.items_seq');
  header := coalesce(p_data, '{}'::jsonb) || jsonb_build_object(
    'body_revision', next_seq::text, 'has_body', p_body is not null
  );
  insert into public.items (user_id, kind, id, data, deleted, updated_at, seq)
  values (uid, 'page', p_id, header, p_body is null, clock_timestamp(), next_seq)
  on conflict (user_id, kind, id) do update
    set data = excluded.data, deleted = excluded.deleted, updated_at = excluded.updated_at, seq = excluded.seq;

  if p_body is null then
    delete from private.notebook_page_bodies where user_id = uid and page_id = p_id;
  else
    -- Freeze the legacy snapshot so a cached client's later upload cannot change
    -- the baseline used to recover its queued edits after upgrading.
    insert into private.notebook_page_bodies (user_id, page_id, body, legacy_body)
    values (uid, p_id, p_body, case when current_data ? 'body_revision' then null else p_legacy_body end)
    on conflict (user_id, page_id) do update set body = excluded.body;
  end if;
  insert into private.notebook_page_receipts (user_id, mutation, page_id, revision)
  values (uid, p_mutation, p_id, next_seq);
  return next_seq::text;
end;
$$;

revoke all on function public.sync_page_read(text, uuid, boolean) from public, anon, authenticated;
revoke all on function public.sync_page_write(text, bigint, uuid, jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.sync_page_read(text, uuid, boolean) to authenticated;
grant execute on function public.sync_page_write(text, bigint, uuid, jsonb, jsonb, jsonb) to authenticated;

-- Keep the existing API for all other records and for pages not yet converted.
CREATE OR REPLACE FUNCTION public.sync_push(p_items jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := auth.uid();
  n integer;
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if jsonb_typeof(p_items) <> 'array' then raise exception 'p_items must be an array'; end if;
  if jsonb_array_length(p_items) > 500 then raise exception 'too many items (max 500)'; end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 0));

  -- A cached client must keep its queue even when its timestamp would lose.
  if exists (
    select 1 from jsonb_to_recordset(p_items) as x(kind text, id text)
    join public.items i on i.user_id = uid and i.kind = x.kind and i.id = x.id
    where x.kind = 'page' and i.data ? 'body_revision'
  ) then
    raise exception 'Update SABAii before syncing this notebook page.' using errcode = '55000';
  end if;

  with src as (
    select distinct on (x.kind, x.id) x.kind, x.id, x.data, coalesce(x.deleted, false) as deleted, x.updated_at
    from jsonb_to_recordset(p_items) as x(kind text, id text, data jsonb, deleted boolean, updated_at timestamptz)
    where x.kind is not null and x.id is not null and x.updated_at is not null
    order by x.kind, x.id, x.updated_at desc
  ), up as (
    insert into public.items as i (user_id, kind, id, data, deleted, updated_at, seq)
    select uid, s.kind, s.id, case when s.deleted then null else s.data end, s.deleted,
           least(s.updated_at, now() + interval '5 minutes'), nextval('public.items_seq')
    from src s
    on conflict (user_id, kind, id) do update
      set data = excluded.data, deleted = excluded.deleted, updated_at = excluded.updated_at, seq = excluded.seq
      where i.updated_at <= excluded.updated_at
    returning 1
  )
  select count(*) into n from up;
  return n;
end;
$function$;

-- A cached client can discard its local outbox on pull before it ever calls
-- sync_push. Only revision-aware clients may consume converted page rows.
alter policy "items: read own" on public.items
using (
  user_id = (select auth.uid())
  and (
    kind <> 'page' or not (coalesce(data, '{}'::jsonb) ? 'body_revision')
    or nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-client-info' = 'sabaii-notebook-v2'
  )
);
