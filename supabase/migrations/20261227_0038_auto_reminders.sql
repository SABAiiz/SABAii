-- SABAii 0.99.73: เตือนอัตโนมัติ (เจ้าของ 27 ธ.ค. 69: "ต้องมี 2 ส่วนคือตั้งเวลาเอง กับเตือนอัตโนมัติ … ดูด้วยว่ามันชนกันกับที่ตั้งเองรึเปล่า")
--   push_due()       = เฉพาะเวลาที่ผู้ใช้ตั้งเอง (remind_auto = true ไม่ส่งจากตรงนี้แล้ว · เดิมเด้งแยกทีละงานตอน 19:00)
--   push_auto_due()  = ข้อมูลของคนที่อยู่ในช่วงเตือน (06:00–11:00 · 17:00–22:00) และรอบนั้นยังไม่ส่ง → Edge Function คิดเวลาเอง (plan.js)
--                      slot 'a:<วัน>m' / 'a:<วัน>e' ใน push_sent = วันละไม่เกิน 2 ครั้ง
--   ค่าตั้งของผู้ใช้ (items kind='pref'): remind_auto = 'off' ปิดทั้งหมด · remind_ai = คำแนะนำจาก AI ต่องาน · งาน.remind_off = ไม่เตือนงานนี้
--   remind_ready()   = แอปถามว่าเซิร์ฟเวอร์พร้อมหรือยัง (ยังไม่รันไฟล์นี้ = แอปไม่โชว์ส่วนอัตโนมัติ)
--   ⚠ deploy push-reminders กับ ai-task ก่อน แล้วค่อยรันไฟล์นี้ (docs/REMINDERS.md) · รันซ้ำได้

-- ---------------------------------------------------------------- เวลาที่ตั้งเอง
do $mig$
declare
  fn constant text := 'public.push_due(timestamp with time zone)';
  o constant text := $o$      and char_length(t.data->>'remind_at') <= 40$o$;
  n constant text := $n$      and coalesce(t.data->>'remind_auto', 'false') <> 'true'
      and char_length(t.data->>'remind_at') <= 40$n$;
  def text := pg_get_functiondef(fn::regprocedure);
begin
  if position($x$t.data->>'remind_auto'$x$ in def) > 0 then return; end if;
  if position(o in def) = 0 then raise exception 'migration 0038: ไม่เจอข้อความเดิมใน push_due'; end if;
  execute replace(def, o, n);
end $mig$;

-- ---------------------------------------------------------------- อัตโนมัติ
create or replace function public.push_auto_due(p_now timestamptz default now())
returns jsonb language sql security definer set search_path = '' stable as $$
  with u as (
    select distinct on (ps.user_id) ps.user_id, ps.tz, (p_now at time zone ps.tz) as l
    from public.push_subs ps order by ps.user_id, ps.updated_at desc
  ), w as (
    select u.*, case when u.l::time >= time '06:00' and u.l::time < time '11:00' then 'm'
                     when u.l::time >= time '17:00' and u.l::time < time '22:00' then 'e' end as part from u
  ), ok as (
    select w.* from w
    where w.part is not null
      and not exists (select 1 from public.push_sent x where x.user_id = w.user_id and x.slot = 'a:' || w.l::date || w.part)
      and not exists (select 1 from public.items p where p.user_id = w.user_id and p.kind = 'pref' and p.id = 'remind_auto' and not p.deleted and p.data->>'value' = 'off')
  ), t as (
    select ok.user_id, ok.tz, ok.l, i.id, i.data, private.try_date(i.data->>'due_date') as due,
      i.data->>'status' is distinct from 'done' as open,
      case when coalesce(i.data->>'remind_auto', 'false') <> 'true' and char_length(i.data->>'remind_at') <= 40
           then private.try_ts(i.data->>'remind_at') at time zone ok.tz end as ring
    from ok join public.items i on i.user_id = ok.user_id and i.kind = 'task' and not i.deleted
    where i.data->>'deleted_at' is null
  ), one as (
    select ok.user_id, jsonb_build_object(
      'user_id', ok.user_id,
      'now', to_char(ok.l, 'YYYY-MM-DD"T"HH24:MI'),
      'tasks', (select jsonb_agg(jsonb_build_object('id', t.id, 'title', left(t.data->>'title', 200), 'type', coalesce(t.data->>'type', 'homework'),
          'due', t.due, 'time', left(t.data->>'due_time', 5), 'est', t.data->'est_min', 'off', coalesce(t.data->>'remind_off', 'false') = 'true',
          'created', to_char(private.try_ts(t.data->>'created_at') at time zone t.tz, 'YYYY-MM-DD"T"HH24:MI'),
          'manual', to_char(t.ring, 'YYYY-MM-DD"T"HH24:MI'),
          'subject', (select s.data->>'name' from public.items s where s.user_id = t.user_id and s.kind = 'subject' and s.id = t.data->>'subject_id' and not s.deleted)) order by t.due, t.id)
        from t where t.user_id = ok.user_id and t.open and t.due between ok.l::date - 1 and ok.l::date + 16),
      'rings', coalesce((select jsonb_agg(jsonb_build_object('at', to_char(t.ring, 'YYYY-MM-DD"T"HH24:MI'), 'open', t.open))
        from t where t.user_id = ok.user_id and t.ring between ok.l - interval '45 days' and ok.l + interval '16 days'), '[]'),
      'done', coalesce((select jsonb_agg(to_char(d.at, 'YYYY-MM-DD"T"HH24:MI')) from (
          select private.try_ts(t.data->>'completed_at') at time zone t.tz as at from t where t.user_id = ok.user_id and not t.open) d
        where d.at between ok.l - interval '45 days' and ok.l), '[]'),
      'ai', (select p.data->'value' from public.items p where p.user_id = ok.user_id and p.kind = 'pref' and p.id = 'remind_ai' and not p.deleted),
      -- แจ้งเตือนอื่นเพิ่งเด้งไปกี่นาที (แชทไม่นับ ไม่งั้นห้องที่คุยกันทั้งคืน = ไม่ได้เตือนเลย)
      'recent', (select floor(extract(epoch from p_now - max(x.sent_at)) / 60) from public.push_sent x
        where x.user_id = ok.user_id and x.slot not like 'rc:%' and x.sent_at <= p_now and x.sent_at > p_now - interval '2 hours'),
      'subs', (select jsonb_agg(jsonb_build_object('endpoint', ps.endpoint, 'p256dh', ps.p256dh, 'auth', ps.auth)) from public.push_subs ps where ps.user_id = ok.user_id)
    ) as j
    from ok
    where exists (select 1 from t where t.user_id = ok.user_id and t.open and t.due between ok.l::date - 1 and ok.l::date + 16)
  )
  select coalesce(jsonb_agg(one.j), '[]') from one;
$$;

create or replace function public.remind_ready()
returns boolean language sql stable security definer set search_path = '' as $$ select true $$;

-- ---------------------------------------------------------------- โควตา AI ของการวางแผนเตือน (แยกจาก 40 ครั้งของการจดงาน)
alter table private.ai_usage add column if not exists remind int not null default 0;
create or replace function public.ai_take_remind(p_user uuid)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare used int;
begin
  insert into private.ai_usage (user_id, day, remind) values (p_user, (now() at time zone 'Asia/Bangkok')::date, 1)
    on conflict (user_id, day) do update set remind = private.ai_usage.remind + 1
    returning remind into used;
  return used <= 12;
end $$;

revoke all on function public.push_auto_due(timestamptz), public.ai_take_remind(uuid), public.remind_ready() from public, anon, authenticated;
grant execute on function public.push_auto_due(timestamptz), public.ai_take_remind(uuid) to service_role;
grant execute on function public.remind_ready() to authenticated;
