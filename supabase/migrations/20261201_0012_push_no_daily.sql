-- SABAii: เอาเตือนรายวิชารายวัน (19:00) ออก — เจ้าของ 1 ธ.ค. 69: "ลบไอแจ้งเตือนทีเดียว1ทุ่มอะ มันเด้งรั่วๆ"
--   เดิม push_due() ส่งวิชาละ 1 อัน + อีก 1 อัน (_none) ตอน 19:00 ทุกวัน → เด้งพร้อมกันหลายอัน (ไม่มีหน้าตั้งแล้วตั้งแต่ 0.23.1)
--   ตอนนี้ push_due() = เฉพาะเตือนรายงานที่ตั้งเองจากปุ่มนาฬิกา (0005) · แจ้งเตือนของห้อง (push_room_due) ไม่แตะ

drop function if exists public.push_due(timestamptz);
create function public.push_due(p_now timestamptz default now())
returns table (user_id uuid, slot text, subject text, local_date date, tasks jsonb, subs jsonb)
language sql security definer set search_path = '' stable as $$
  with u as (
    select distinct on (ps.user_id) ps.user_id, ps.tz
    from public.push_subs ps order by ps.user_id, ps.updated_at desc
  ), task_ready as (   -- เตือนรายงาน (ตั้งจากปุ่มนาฬิกา)
    select u.user_id, t.id, t.data, 't:' || t.id || '@' || (t.data->>'remind_at') as slot,
      (private.try_ts(t.data->>'remind_at') at time zone u.tz)::date as d, (p_now at time zone u.tz)::date as today
    from u join public.items t on t.user_id = u.user_id and t.kind = 'task' and not t.deleted
    where t.data->>'deleted_at' is null and coalesce(t.data->>'status', 'todo') <> 'done'
      and private.try_ts(t.data->>'remind_at') <= p_now
      and private.try_ts(t.data->>'remind_at') > p_now - interval '3 hours'
  )
  select tr.user_id, tr.slot,
    (select s.data->>'name' from public.items s
      where s.user_id = tr.user_id and s.kind = 'subject' and not s.deleted and s.id = tr.data->>'subject_id'),
    tr.d,
    jsonb_build_array(jsonb_build_object('id', tr.id, 'title', tr.data->>'title', 'type', tr.data->>'type', 'time', tr.data->>'due_time',
      'days', private.try_date(tr.data->>'due_date') - tr.today, 'status', tr.data->>'status')),
    (select jsonb_agg(jsonb_build_object('endpoint', ps.endpoint, 'p256dh', ps.p256dh, 'auth', ps.auth))
       from public.push_subs ps where ps.user_id = tr.user_id)
  from task_ready tr
  where not exists (select 1 from public.push_sent x where x.user_id = tr.user_id and x.slot = tr.slot and x.local_date = tr.d);
$$;

revoke all on function public.push_due(timestamptz) from public, anon, authenticated;
grant execute on function public.push_due(timestamptz) to service_role;
