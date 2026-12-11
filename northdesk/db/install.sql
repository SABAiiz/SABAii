-- Install independently of SABAii migrations. Provision the login separately.
begin;
create schema if not exists northdesk;
revoke all on schema northdesk from public, anon, authenticated, service_role;

do $$
begin
  if not exists (select 1 from pg_catalog.pg_roles where rolname = 'northdesk_gateway') then
    create role northdesk_gateway nologin nosuperuser nocreatedb nocreaterole noinherit nobypassrls;
  end if;
end;
$$;
grant usage on schema northdesk to northdesk_gateway;

create table if not exists northdesk.review_log (
  id bigint generated always as identity primary key,
  report_id bigint not null,
  actor text not null,
  outcome text not null check (outcome in ('actioned', 'dismissed')),
  at timestamptz not null default clock_timestamp()
);
alter table northdesk.review_log enable row level security;
revoke all on northdesk.review_log from public, anon, authenticated, service_role, northdesk_gateway;

create or replace function northdesk.health() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'checkedAt', statement_timestamp(),
    'database', 'reachable',
    'notebookApi', case when to_regprocedure('public.sync_page_read(text,uuid,boolean)') is not null
      and to_regprocedure('public.sync_page_write(text,bigint,uuid,jsonb,jsonb,jsonb)') is not null
      then 'available' else 'missing' end,
    'scheduler', (
      select jsonb_build_object('active', j.active, 'status', r.status, 'at', r.start_time)
      from cron.job j
      left join lateral (
        select status, start_time from cron.job_run_details where jobid = j.jobid
        order by runid desc limit 1
      ) r on true
      where j.jobname = 'sabaii-push-reminders'
    )
  );
$$;

create or replace function northdesk.overview() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'open', count(*) filter (where status = 'open'),
    'reviewed', count(*) filter (where status <> 'open'),
    'health', northdesk.health()
  ) from public.content_reports;
$$;

create or replace function northdesk.reports(filter text, before_id bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  with page as (
    select id, kind, reason, status, created_at from public.content_reports
    where (filter = 'all' or status = filter) and (before_id is null or id < before_id)
    order by id desc limit 21
  ), visible as (
    select * from page order by id desc limit 20
  )
  select jsonb_build_object(
    'items', coalesce((select jsonb_agg(to_jsonb(visible) || jsonb_build_object('id', id::text) order by id desc) from visible), '[]'::jsonb),
    'next', case when (select count(*) from page) > 20 then (select min(id)::text from visible) end
  );
$$;

create or replace function northdesk.report_detail(report bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', id::text, 'kind', kind, 'reason', reason, 'status', status,
    'created_at', created_at, 'details', details,
    'excerpt', case kind
      when 'message' then case when jsonb_typeof(snapshot -> 'body') = 'string' then left(snapshot ->> 'body', 2000) end
      when 'card' then left(snapshot ->> 'title', 200)
      when 'note' then concat_ws(E'\n', left(snapshot ->> 'title', 200),
        case when jsonb_typeof(snapshot -> 'body') = 'string' then left(snapshot ->> 'body', 2000) end)
      when 'profile' then concat_ws(E'\n', left(snapshot ->> 'name', 120), left(snapshot ->> 'bio', 500))
    end
  ) from public.content_reports where id = report;
$$;

create or replace function northdesk.review(report bigint, decision text, version timestamptz, staff_email text) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  current_report public.content_reports%rowtype;
begin
  if decision is null or decision not in ('actioned', 'dismissed') or version is null
     or staff_email is null or char_length(staff_email) not between 3 and 254 then
    raise exception 'Invalid report review' using errcode = '22023';
  end if;
  select * into current_report from public.content_reports where id = report for update;
  if not found then return 'missing'; end if;
  if current_report.status <> 'open' or current_report.created_at is distinct from version then return 'changed'; end if;
  update public.content_reports set status = decision, handled_at = clock_timestamp() where id = report;
  insert into northdesk.review_log (report_id, actor, outcome) values (report, staff_email, decision);
  return decision;
end;
$$;

create or replace function northdesk.history(before_id bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  with page as (
    select id, report_id::text, actor, outcome, at from northdesk.review_log
    where before_id is null or id < before_id order by id desc limit 21
  ), visible as (
    select * from page order by id desc limit 20
  )
  select jsonb_build_object(
    'items', coalesce((select jsonb_agg(to_jsonb(visible) || jsonb_build_object('id', id::text) order by id desc) from visible), '[]'::jsonb),
    'next', case when (select count(*) from page) > 20 then (select min(id)::text from visible) end
  );
$$;

revoke all on all functions in schema northdesk from public, anon, authenticated, service_role;
grant execute on function northdesk.health(), northdesk.overview(), northdesk.reports(text, bigint),
  northdesk.report_detail(bigint), northdesk.review(bigint, text, timestamptz, text), northdesk.history(bigint)
  to northdesk_gateway;
commit;
