-- Use the most recent local occurrence of each subject reminder, including the previous day.
-- Task reminders retain the same slot across device timezone changes.
create or replace function public.push_due(p_now timestamptz default now())
returns table (user_id uuid, slot text, subject text, local_date date, tasks jsonb, subs jsonb)
language sql security definer set search_path = '' stable as $$
  with u as (
    select distinct on (ps.user_id) ps.user_id, ps.tz, (p_now at time zone ps.tz) as local_ts
    from public.push_subs ps order by ps.user_id, ps.updated_at desc
  ), shown as (
    select sj.user_id, sj.id, sj.data
    from public.items sj join u on u.user_id = sj.user_id
    where sj.kind = 'subject' and not sj.deleted and coalesce(sj.data->>'hidden', 'false') <> 'true'
  ), slots as (
    select u.user_id, u.local_ts, s.id as slot, s.data->>'name' as subject, coalesce(s.data->>'remind_at', '19:00') as at
    from u join shown s on s.user_id = u.user_id
    union all
    select u.user_id, u.local_ts, '_none', null,
      coalesce((select p.data->>'value' from public.items p where p.user_id = u.user_id and p.kind = 'pref' and p.id = 'remind_none' and not p.deleted), '19:00')
    from u
  ), subject_times as (
    select s.*, case when s.at ~ '^([01]\d|2[0-3]):[0-5]\d$' then s.at::time end as scheduled_time
    from slots s
  ), subject_occurrences as (
    select s.*, s.local_ts::date - case when s.local_ts::time < s.scheduled_time then 1 else 0 end as d
    from subject_times s
    where s.scheduled_time is not null
  ), ready as (
    select s.* from subject_occurrences s
    where s.local_ts - (s.d + s.scheduled_time) < interval '3 hours'
      and not exists (select 1 from public.push_sent x where x.user_id = s.user_id and x.slot = s.slot and x.local_date = s.d)
  ), task_ready as (   -- เตือนรายงาน (ตั้งจากปุ่มนาฬิกา)
    select u.user_id, t.id, t.data, 't:' || t.id || '@' || (t.data->>'remind_at') as slot,
      (private.try_ts(t.data->>'remind_at') at time zone u.tz)::date as d, u.local_ts::date as today
    from u join public.items t on t.user_id = u.user_id and t.kind = 'task' and not t.deleted
    where t.data->>'deleted_at' is null and coalesce(t.data->>'status', 'todo') <> 'done'
      and private.try_ts(t.data->>'remind_at') <= p_now
      and private.try_ts(t.data->>'remind_at') > p_now - interval '3 hours'
  )
  select r.user_id, r.slot, r.subject, r.d,
    coalesce((
      select jsonb_agg(jsonb_build_object('title', t.data->>'title', 'type', t.data->>'type', 'time', t.data->>'due_time',
                                          'days', private.try_date(t.data->>'due_date') - r.local_ts::date)
                       order by private.try_date(t.data->>'due_date'), t.data->>'due_time' nulls last, t.data->>'title')
      from public.items t
      where t.user_id = r.user_id and t.kind = 'task' and not t.deleted
        and t.data->>'deleted_at' is null and coalesce(t.data->>'status', 'todo') <> 'done'
        and case when r.slot = '_none'
              then not exists (select 1 from shown s where s.user_id = t.user_id and s.id = t.data->>'subject_id')
              else t.data->>'subject_id' = r.slot end
        and private.try_date(t.data->>'due_date') between r.d - 14 and r.d + case when t.data->>'type' = 'exam' then 3 else 1 end
    ), '[]'::jsonb) as tasks,
    (select jsonb_agg(jsonb_build_object('endpoint', ps.endpoint, 'p256dh', ps.p256dh, 'auth', ps.auth))
       from public.push_subs ps where ps.user_id = r.user_id) as subs
  from ready r
  union all
  select tr.user_id, tr.slot, (select s.data->>'name' from shown s where s.user_id = tr.user_id and s.id = tr.data->>'subject_id'), tr.d,
    jsonb_build_array(jsonb_build_object('id', tr.id, 'title', tr.data->>'title', 'type', tr.data->>'type', 'time', tr.data->>'due_time',
      'days', private.try_date(tr.data->>'due_date') - tr.today, 'status', tr.data->>'status')),
    (select jsonb_agg(jsonb_build_object('endpoint', ps.endpoint, 'p256dh', ps.p256dh, 'auth', ps.auth))
       from public.push_subs ps where ps.user_id = tr.user_id)
  from task_ready tr
  -- The task slot already includes the exact scheduled instant, independent of device timezone.
  where not exists (select 1 from public.push_sent x where x.user_id = tr.user_id and x.slot = tr.slot);
$$;

revoke all on function public.push_due(timestamptz) from public, anon, authenticated;
grant execute on function public.push_due(timestamptz) to service_role;
