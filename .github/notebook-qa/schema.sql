create role anon nologin;
create role authenticated nologin;
create schema auth;
create schema private;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''), nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid;
$$;
create sequence public.items_seq;
create table public.items (
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null,
  id text not null,
  data jsonb check (data is null or pg_column_size(data) < 65536),
  deleted boolean not null,
  updated_at timestamptz not null,
  seq bigint not null,
  primary key (user_id, kind, id)
);
grant usage on schema auth to authenticated;
grant select on public.items to authenticated;
alter table public.items enable row level security;
create policy "items: read own" on public.items for select to authenticated using (user_id = auth.uid());
insert into auth.users values ('00000000-0000-0000-0000-000000000001'), ('00000000-0000-0000-0000-000000000002');
insert into public.items values (
  '00000000-0000-0000-0000-000000000001', 'page', 'p', '{"id":"p","has_body":true}', false,
  now(), nextval('public.items_seq')
);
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
