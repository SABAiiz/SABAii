-- Review only. Confirm private is outside the project's exposed Data API schemas.
-- Verify signed-out, non-admin and admin access in staging before production.
-- Task counts reflect current non-deleted records and their latest completion.
-- Sign-ins are distinct accounts per day. App opens are not collected.
begin;

create function private.northdesk_overview(p_days integer)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  result jsonb;
begin
  if auth.uid() is null or not coalesce(private.is_admin(), false) then
    raise exception 'access denied' using errcode = '42501';
  end if;
  if p_days is null or p_days not in (7, 30) then
    raise exception 'invalid period' using errcode = '22023';
  end if;

  select stats into result
  from (
  with days as (
    select ((now() at time zone 'Asia/Bangkok')::date - offset_day) as day
    from generate_series(0, p_days - 1) as g(offset_day)
  ), task_dates as (
    select
      case
        when created ~ '(Z|[+-][0-9]{2}:[0-9]{2})$'
         and pg_input_is_valid(created, 'timestamp with time zone')
        then (created::timestamptz at time zone 'Asia/Bangkok')::date
      end as created_day,
      case
        when completed ~ '(Z|[+-][0-9]{2}:[0-9]{2})$'
         and pg_input_is_valid(completed, 'timestamp with time zone')
        then (completed::timestamptz at time zone 'Asia/Bangkok')::date
      end as completed_day
    from (
      select data->>'created_at' as created, data->>'completed_at' as completed
      from public.items
      where kind = 'task' and not deleted
    ) as current_tasks
  ), added as (
    select created_day as day, count(*) as total from task_dates group by created_day
  ), finished as (
    select completed_day as day, count(*) as total from task_dates group by completed_day
  ), signed_in as (
    select (created_at at time zone 'Asia/Bangkok')::date as day,
      count(distinct user_id) as total
    from public.account_events
    where type = 'sign_in'
      and created_at >= ((select min(day) from days)::timestamp at time zone 'Asia/Bangkok')
    group by 1
  )
  select jsonb_build_object(
    'accounts', (select count(*) from public.profiles),
    'reports', (select count(*) from public.content_reports),
    'updatedAt', statement_timestamp(),
    'points', jsonb_agg(jsonb_build_object(
      'day', days.day,
      'opens', null,
      'signins', coalesce(signed_in.total, 0),
      'created', coalesce(added.total, 0),
      'completed', coalesce(finished.total, 0)
    ) order by days.day)
  )
  from days
  left join signed_in using (day)
  left join added using (day)
  left join finished using (day)
  ) as overview(stats);
  return result;
end;
$$;

create function public.northdesk_overview(p_days integer default 30)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select private.northdesk_overview(p_days);
$$;

revoke all on function private.northdesk_overview(integer) from public, anon, authenticated;
revoke all on function public.northdesk_overview(integer) from public, anon, authenticated;
grant execute on function private.northdesk_overview(integer) to authenticated;
grant execute on function public.northdesk_overview(integer) to authenticated;

commit;
