-- SABAii 0.39: แจ้งเตือนแชทของห้อง + กันปั่น (เจ้าของ 3 ธ.ค. 2026: "อยากให้แจ้งเตือนแชท แต่กลัวเรื่องความปลอดภัย ปิดได้ไหม กลัวคนมาปั่น")
--   room_members.chat_notify  แชทของห้องนี้: all ทุกข้อความ · mention เฉพาะเรียกฉัน/ตอบฉัน/ประกาศ (ค่าเริ่มต้น) · off ปิด
--   room_members.snooze_until พักแจ้งเตือนห้องนี้ทั้งหมดชั่วคราว (1 ชม. / ถึงเช้า) · ไม่เกิน 7 วัน
--   push_chat_due()           ให้ Edge Function push-reminders ทุก 5 นาที → รวมเป็น 1 แจ้งเตือนต่อห้อง (rc:<ห้อง>@<เวลา>)
-- กันปั่น / ความปลอดภัย
--   • ไม่มีข้อความแชทในแจ้งเตือน (บอกแค่ว่าใครเรียก/กี่ข้อความ) — คำหยาบหรือรูปแกล้งไม่ขึ้นบนหน้าจอล็อก
--   • ห้องละไม่เกิน 1 แจ้งเตือน / 10 นาที (เรียกฉัน/ตอบฉัน/ประกาศ: 5 นาที) ต่อให้ส่งรัวแค่ไหน
--   • ข้อความต้องอยู่ครบ 1 นาทีก่อนเด้ง (ส่งผิดแล้วลบทัน = ไม่เด้ง) · ข้อความที่อ่านแล้วไม่เด้ง
--   • คนที่ถูกปิดสิทธิ์ หรือออก/ถูกเอาออกจากห้องแล้ว = ข้อความที่ค้างไม่เด้ง
--   • 22:00–07:00 ตามเวลาเครื่อง แชทและงานใหม่ไม่เด้ง (ให้นอน)
--   • @ แท็กได้ไม่เกิน 10 คนต่อข้อความ
--   • งานใหม่ (rn:) รวมเป็น 1 แจ้งเตือนต่อห้องเช่นกัน (เดิม 1 การ์ด = 1 เด้ง → เพิ่มรัว 20 การ์ด = เด้ง 20 ครั้ง)
-- ทดสอบใน DB จริงแบบ rollback ก่อน apply (ข้อความเดิมไม่ตรง = หยุด)

alter table public.room_members add column if not exists chat_notify text not null default 'mention';
alter table public.room_members add column if not exists snooze_until timestamptz;
do $$ begin
  alter table public.room_members add constraint room_members_chat_notify check (chat_notify in ('all', 'mention', 'off'));
exception when duplicate_object then null; end $$;
create index if not exists room_messages_room_at on public.room_messages (room_id, created_at desc);

-- เวลาของ slot แบบ '<ชนิด>:<ห้อง>@<epoch>' (ส่งถึงข้อความ/การ์ดไหนแล้ว)
create or replace function private.push_slot_at(p_slot text)
returns timestamptz language sql immutable set search_path = '' as $$
  select case when split_part(p_slot, '@', 2) ~ '^\d{1,12}$' then to_timestamp(split_part(p_slot, '@', 2)::bigint) end;
$$;
-- เงียบไหม: พักห้องนี้อยู่ หรือ 22:00–07:00 ตามเวลาเครื่อง
create or replace function private.push_quiet(p_local timestamp, p_snooze timestamptz, p_now timestamptz)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(p_snooze > p_now, false) or p_local::time >= time '22:00' or p_local::time < time '07:00';
$$;
revoke all on function private.push_slot_at(text), private.push_quiet(timestamp, timestamptz, timestamptz) from public, anon, authenticated;

-- ---------------------------------------------------------------- ตั้งค่า (ของฉันคนเดียว)
create or replace function public.room_chat_notify_set(p_room uuid, p_level text)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if p_level not in ('all', 'mention', 'off') then raise exception 'ค่าไม่ถูกต้อง' using errcode = 'P0001'; end if;
  if not private.room_member(p_room) then raise exception 'ไม่ได้อยู่ในห้องนี้' using errcode = '42501'; end if;
  update public.room_members set chat_notify = p_level where room_id = p_room and user_id = (select auth.uid());
end $$;
-- พักแจ้งเตือนห้องนี้ p_minutes นาที (0 = เลิกพัก · สูงสุด 7 วัน) → คืนเวลาที่พักถึง
create or replace function public.room_snooze(p_room uuid, p_minutes int)
returns timestamptz language plpgsql volatile security definer set search_path = '' as $$
declare t timestamptz;
begin
  if p_minutes is null or p_minutes < 0 or p_minutes > 10080 then raise exception 'ค่าไม่ถูกต้อง' using errcode = 'P0001'; end if;
  if not private.room_member(p_room) then raise exception 'ไม่ได้อยู่ในห้องนี้' using errcode = '42501'; end if;
  t := case when p_minutes = 0 then null else now() + make_interval(mins => p_minutes) end;
  update public.room_members set snooze_until = t where room_id = p_room and user_id = (select auth.uid());
  return t;
end $$;
revoke all on function public.room_chat_notify_set(uuid, text), public.room_snooze(uuid, int) from public, anon;
grant execute on function public.room_chat_notify_set(uuid, text), public.room_snooze(uuid, int) to authenticated;

-- ---------------------------------------------------------------- แก้เฉพาะจุด (หาข้อความเดิมไม่เจอ = หยุด migration)
do $mig$
declare
  edits text[][] := array[
    -- room_view: ส่งค่าแชท/พักให้หน้าตั้งค่า
    ['public.room_view(uuid)',
     $o$'my_notify', (select m.notify from public.room_members m where m.room_id = p_room and m.user_id = me),$o$,
     $n$'my_notify', (select m.notify from public.room_members m where m.room_id = p_room and m.user_id = me),
               'my_chat_notify', (select m.chat_notify from public.room_members m where m.room_id = p_room and m.user_id = me),
               'my_snooze', (select m.snooze_until from public.room_members m where m.room_id = p_room and m.user_id = me and m.snooze_until > now()),$n$],
    -- room_chat_send: @ ได้ไม่เกิน 10 คนต่อข้อความ
    ['public.room_chat_send(uuid,text,text,uuid,uuid[],boolean)',
     $o$coalesce((select array_agg(distinct u) from unnest(p_mentions) u$o$,
     $n$coalesce((select (array_agg(distinct u))[1:10] from unnest(p_mentions) u$n$]
  ];
  defs jsonb := '{}';
  fn text; def text; i int;
begin
  for i in 1 .. array_length(edits, 1) loop
    fn := edits[i][1];
    def := coalesce(defs->>fn, pg_get_functiondef(fn::regprocedure));
    if position(edits[i][2] in def) = 0 then raise exception 'migration 0016: ไม่เจอข้อความเดิมใน % (แก้ข้อ %)', fn, i; end if;
    defs := defs || jsonb_build_object(fn, replace(def, edits[i][2], edits[i][3]));
  end loop;
  for fn in select jsonb_object_keys(defs) loop execute defs->>fn; end loop;
end $mig$;

-- ---------------------------------------------------------------- แจ้งเตือนของห้อง (เขียนใหม่ทั้งฟังก์ชัน)
--   rn:<ห้อง>@<เวลา>  งาน/นัดใหม่ที่ขึ้นแล้ว รวมทุกใบตั้งแต่ครั้งก่อน → 1 เด้งต่อห้อง · ห่างกันอย่างน้อย 10 นาที · ไม่เด้งตอนพัก/22–07
--                     (slot เดิม rn:<การ์ด> ที่เคยส่งแล้ว ยังนับว่าส่งแล้ว — ไม่เด้งซ้ำตอนเปลี่ยนระบบ)
--   ra:<การ์ด>        มีคนมอบการ์ดให้ (ภายใน 3 ชม.) · ไม่เด้งตอนพัก/22–07 (รอบหน้าที่ยังไม่เกิน 3 ชม. ค่อยเด้ง)
--   rd:<ห้อง>         19:00–22:00 พรุ่งนี้ส่ง/นัด · ไม่เด้งตอนพัก
create or replace function public.push_room_due(p_now timestamptz default now())
returns table (user_id uuid, slot text, subject text, local_date date, tasks jsonb, subs jsonb)
language sql security definer set search_path = '' stable as $$
  with u as (
    select distinct on (ps.user_id) ps.user_id, ps.tz, (p_now at time zone ps.tz) as local_ts
    from public.push_subs ps order by ps.user_id, ps.updated_at desc
  ), card as (
    select c.*, r.name as room_name, r.kind as room_kind,
      (select coalesce(nullif(p.display_name, ''), 'เพื่อน') from public.profiles p where p.id = c.created_by) as by_name
    from public.room_cards c join public.rooms r on r.id = c.room_id where c.state = 'live'
  ), mem as (
    select m.*, u.local_ts,
      coalesce((select max(private.push_slot_at(x.slot)) from public.push_sent x
                where x.user_id = m.user_id and x.slot like 'rn:' || m.room_id || '@%'), '-infinity'::timestamptz) as rn_last
    from public.room_members m join u on u.user_id = m.user_id
  ), rows as (
    select m.user_id, 'rn:' || m.room_id || '@' || floor(extract(epoch from p_now))::bigint as slot, max(c.room_name) as room_name, m.local_ts::date as d,
      jsonb_agg(jsonb_build_object('type', 'new', 'room', c.room_id, 'card', c.id, 'title', c.title, 'kind', c.kind, 'time', c.at_time,
        'place', c.place, 'by', c.by_name, 'days', c.due_date - m.local_ts::date) order by c.live_at desc) as tasks
    from card c join mem m on m.room_id = c.room_id
    where m.notify = 'all' and c.created_by is distinct from m.user_id
      and not private.push_quiet(m.local_ts, m.snooze_until, p_now) and m.rn_last <= p_now - interval '10 minutes'
      and c.live_at <= p_now and c.live_at > greatest(m.joined_at, m.rn_last, p_now - case when m.rn_last = '-infinity' then interval '3 hours' else interval '12 hours' end)
      and (c.due_date is null or c.due_date >= m.local_ts::date)
      and not exists (select 1 from public.room_card_owners o where o.card_id = c.id and o.user_id = m.user_id)
      and not exists (select 1 from public.push_sent x where x.user_id = m.user_id and x.slot = 'rn:' || c.id)
    group by m.user_id, m.room_id, m.local_ts
    union all
    select o.user_id, 'ra:' || c.id, c.room_name, m.local_ts::date,
      jsonb_build_array(jsonb_build_object('type', 'own', 'room', c.room_id, 'card', c.id, 'title', c.title, 'kind', c.kind, 'time', c.at_time,
        'by', (select coalesce(nullif(p.display_name, ''), 'เพื่อน') from public.profiles p where p.id = o.by), 'days', c.due_date - m.local_ts::date))
    from public.room_card_owners o join card c on c.id = o.card_id join mem m on m.room_id = c.room_id and m.user_id = o.user_id
    where m.notify <> 'off' and not private.push_quiet(m.local_ts, m.snooze_until, p_now)
      and o.by is distinct from o.user_id and o.at > p_now - interval '3 hours' and o.at <= p_now
    union all
    select m.user_id, 'rd:' || m.room_id, max(c.room_name), m.local_ts::date,
      jsonb_agg(jsonb_build_object('type', 'due', 'room', c.room_id, 'card', c.id, 'title', c.title, 'kind', c.kind, 'time', c.at_time,
        'place', c.place, 'days', 1) order by c.at_time nulls last, c.title)
    from mem m join card c on c.room_id = m.room_id
    where m.notify in ('all', 'near') and coalesce(m.snooze_until <= p_now, true)
      and m.local_ts::time >= time '19:00' and m.local_ts::time < time '22:00'
      and c.due_date = m.local_ts::date + 1
      and coalesce((select s.status from public.room_card_status s where s.card_id = c.id and s.user_id = m.user_id), 'todo') not in ('done', 'cant')
      and not exists (select 1 from public.items t where t.user_id = m.user_id and t.kind = 'task' and not t.deleted
                        and t.data->>'draft_key' = 'room:' || c.id and t.data->>'deleted_at' is null)
    group by m.user_id, m.room_id, m.local_ts
  )
  select r.user_id, r.slot, r.room_name, r.d, r.tasks,
    (select jsonb_agg(jsonb_build_object('endpoint', ps.endpoint, 'p256dh', ps.p256dh, 'auth', ps.auth)) from public.push_subs ps where ps.user_id = r.user_id)
  from rows r
  where not exists (select 1 from public.push_sent x where x.user_id = r.user_id and x.slot = r.slot
                    and (x.local_date = r.d or (r.slot not like 'rd:%' and x.local_date >= r.d - 1)));
$$;
revoke all on function public.push_room_due(timestamptz) from public, anon, authenticated;
grant execute on function public.push_room_due(timestamptz) to service_role;

-- ---------------------------------------------------------------- แจ้งเตือนแชท
--   rc:<ห้อง>@<เวลา>  ข้อความใหม่ที่ยังไม่อ่าน ตั้งแต่ครั้งก่อน (ไม่เกิน 12 ชม.) → 1 เด้งต่อห้อง
--   tasks[0] = ข้อความที่สำคัญสุด (เรียกฉัน > ตอบฉัน > ประกาศ > ล่าสุด) + จำนวน · ไม่มีเนื้อข้อความ
create or replace function public.push_chat_due(p_now timestamptz default now())
returns table (user_id uuid, slot text, subject text, local_date date, tasks jsonb, subs jsonb)
language sql security definer set search_path = '' stable as $$
  with u as (
    select distinct on (ps.user_id) ps.user_id, ps.tz, (p_now at time zone ps.tz) as local_ts
    from public.push_subs ps order by ps.user_id, ps.updated_at desc
  ), mem as (
    select m.user_id, m.room_id, m.chat_notify, m.joined_at, u.local_ts, r.name as room_name,
      coalesce((select max(private.push_slot_at(x.slot)) from public.push_sent x
                where x.user_id = m.user_id and x.slot like 'rc:' || m.room_id || '@%'), '-infinity'::timestamptz) as last_at
    from public.room_members m join u on u.user_id = m.user_id join public.rooms r on r.id = m.room_id
    where m.chat_notify <> 'off' and not private.push_quiet(u.local_ts, m.snooze_until, p_now)
  ), msg as (
    select mem.*, g.id as mid, g.user_id as sender, g.channel_id, g.created_at, ch.name as chan_name, ch.card_id,
      case when mem.user_id = any(g.mentions) then 'at'
           when exists (select 1 from public.room_messages o where o.id = g.reply_to and o.user_id = mem.user_id) then 're'
           when ch.locked then 'ann' end as why
    from mem join public.room_messages g on g.room_id = mem.room_id join public.room_channels ch on ch.id = g.channel_id
    where g.deleted_at is null and g.user_id is not null and g.user_id <> mem.user_id
      and g.created_at <= p_now - interval '1 minute'
      and g.created_at > greatest(mem.last_at, mem.joined_at, p_now - interval '12 hours')
      and g.created_at > coalesce((select rd.read_at from public.room_channel_reads rd where rd.channel_id = g.channel_id and rd.user_id = mem.user_id), '-infinity'::timestamptz)
      and exists (select 1 from public.room_members s where s.room_id = mem.room_id and s.user_id = g.user_id and coalesce(s.muted_until <= p_now, true))
  ), pick as (
    select m.*, (m.why is not null) as direct from msg m where m.why is not null or m.chat_notify = 'all'
  ), agg as (
    select p.user_id, p.room_id, max(p.room_name) as room_name, max(p.local_ts) as local_ts, max(p.last_at) as last_at,
      bool_or(p.direct) as direct, count(*) as n, count(distinct p.channel_id) as nchan, count(distinct p.sender) as nby,
      (array_agg(jsonb_build_object('chan', p.channel_id, 'chan_name', p.chan_name, 'card', p.card_id,
          'card_title', (select c.title from public.room_cards c where c.id = p.card_id),
          'by', (select coalesce(nullif(pr.display_name, ''), 'เพื่อน') from public.profiles pr where pr.id = p.sender), 'why', p.why)
        order by case p.why when 'at' then 0 when 're' then 1 when 'ann' then 2 else 3 end, p.created_at desc))[1] as top
    from pick p group by p.user_id, p.room_id
  )
  select a.user_id, 'rc:' || a.room_id || '@' || floor(extract(epoch from p_now - interval '1 minute'))::bigint, a.room_name, a.local_ts::date,
    jsonb_build_array(a.top || jsonb_build_object('type', 'chat', 'room', a.room_id, 'n', a.n, 'nchan', a.nchan, 'nby', a.nby)),
    (select jsonb_agg(jsonb_build_object('endpoint', ps.endpoint, 'p256dh', ps.p256dh, 'auth', ps.auth)) from public.push_subs ps where ps.user_id = a.user_id)
  from agg a
  where a.last_at <= p_now - case when a.direct then interval '5 minutes' else interval '10 minutes' end;
$$;
revoke all on function public.push_chat_due(timestamptz) from public, anon, authenticated;
grant execute on function public.push_chat_due(timestamptz) to service_role;
