-- Apply after install.sql. Authenticated presence calls already come from the app.
begin;
create table if not exists northdesk.activity_start (
  singleton boolean primary key default true check (singleton),
  started_on date not null default (now() at time zone 'Asia/Bangkok')::date
);
insert into northdesk.activity_start default values on conflict do nothing;

create table if not exists northdesk.daily_activity (
  day date not null,
  account uuid not null references auth.users(id) on delete cascade,
  primary key (day, account)
);
create index if not exists northdesk_daily_activity_account on northdesk.daily_activity (account);
alter table northdesk.activity_start enable row level security;
alter table northdesk.daily_activity enable row level security;
revoke all on northdesk.activity_start, northdesk.daily_activity from public, anon, authenticated, service_role, northdesk_gateway;

create or replace function public.touch_last_seen()
returns void language sql volatile security definer set search_path = '' as $$
  with actor as (select auth.uid() as id)
  update public.profiles set last_seen_at = now()
  where id = (select id from actor) and (last_seen_at is null or last_seen_at < now() - interval '10 minutes');

  insert into northdesk.daily_activity (day, account)
  select (now() at time zone 'Asia/Bangkok')::date, a.id
  from public.profiles a where a.id = (select auth.uid())
  on conflict do nothing;
$$;
revoke all on function public.touch_last_seen() from public, anon;
grant execute on function public.touch_last_seen() to authenticated;

create or replace function northdesk.analytics(days integer) returns jsonb
language sql stable security definer set search_path = '' as $$
  with limits as (
    select (now() at time zone 'Asia/Bangkok')::date as today,
      (select started_on from northdesk.activity_start) as since,
      case when days = 7 then 7 else 30 end as span
  ), calendar as (
    select today - offsets.num as day from limits, generate_series(0, span - 1) offsets(num)
  ), active as (
    select day, count(*) as total from northdesk.daily_activity, limits
    where day between today - (span - 1) and today group by day
  ), signins as (
    select (created_at at time zone 'Asia/Bangkok')::date as day, count(distinct user_id) as total
    from public.account_events, limits
    where type = 'sign_in'
      and created_at >= (today - (span - 1))::timestamp at time zone 'Asia/Bangkok'
      and created_at < (today + 1)::timestamp at time zone 'Asia/Bangkok'
    group by 1
  )
  select jsonb_build_object('since', limits.since, 'points', (
    select jsonb_agg(jsonb_build_object(
      'day', c.day,
      'active', case when c.day >= limits.since then coalesce(a.total, 0) end,
      'signins', coalesce(s.total, 0)
    ) order by c.day) from calendar c left join active a on a.day = c.day left join signins s on s.day = c.day
  )) from limits;
$$;
revoke all on function northdesk.analytics(integer) from public, anon, authenticated, service_role;
grant execute on function northdesk.analytics(integer) to northdesk_gateway;

select cron.schedule('northdesk-activity-retention', '37 20 * * *',
  $job$delete from northdesk.daily_activity where day < (now() at time zone 'Asia/Bangkok')::date - 89$job$);
commit;
