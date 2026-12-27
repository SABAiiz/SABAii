-- SABAii 0.99.81: ผูกห้องกับ Google Classroom → งานของวิชาที่ผูกขึ้นห้องเอง (เจ้าของ: "ทำตามภาพเลย")
-- รันหลัง 0037 · รันซ้ำได้ · ต้อง deploy ฟังก์ชัน classroom รุ่นใหม่ด้วย (map.js ใส่ gc.all) ไม่งั้นไม่มีงานไหนขึ้นห้อง
--   private.room_classroom         ใครผูกวิชาไหนกับห้องไหน · คนผูกเลือกเองทีละวิชา · ออกจากห้อง/เลิกเชื่อม Classroom/ลบบัญชี = หายตาม
--   private.room_classroom_cards   งาน Classroom ชิ้นนี้เคยขึ้นห้องนี้แล้ว (หลายคนผูกวิชาเดียวกัน = การ์ดเดียว · ลบการ์ดแล้วไม่กลับมา)
--   ขึ้นห้องเฉพาะ: ชื่อ คำสั่ง วันส่ง ของงานที่ครูสั่งทั้งห้อง (gc.all) และยังไม่เลยกำหนด · ไม่บอกว่าใครส่งครูแล้ว
--   งานที่ครูสั่งเฉพาะบางคน ไม่ขึ้นห้องเด็ดขาด · สิทธิ์เท่าการโพสต์เอง: หัวห้อง/ผู้ดูแล/คนจด = ขึ้นเลย สมาชิก = รอยืนยัน

create table if not exists private.room_classroom (
  room_id    uuid        not null,
  user_id    uuid        not null references private.classroom_links (user_id) on delete cascade,
  course     text        not null check (course ~ '^[0-9]{1,30}$'),
  name       text        not null default '',
  created_at timestamptz not null default now(),
  primary key (room_id, user_id, course),
  foreign key (room_id, user_id) references public.room_members (room_id, user_id) on delete cascade
);
create index if not exists room_classroom_user on private.room_classroom (user_id);
create table if not exists private.room_classroom_cards (
  room_id uuid    not null references public.rooms (id) on delete cascade,
  gc      text    not null check (gc ~ '^[0-9]+_[0-9]+$'),
  card_id uuid    references public.room_cards (id) on delete set null,
  auto    boolean not null default true, -- false = การ์ดที่เพื่อนโพสต์ไว้ก่อน (ไม่แก้ตามครูให้)
  primary key (room_id, gc)
);
create index if not exists room_classroom_cards_card on private.room_classroom_cards (card_id);
alter table private.room_classroom enable row level security;
alter table private.room_classroom_cards enable row level security;
revoke all on private.room_classroom, private.room_classroom_cards from public, anon, authenticated;

/** งานของคนนี้ในวิชาที่ผูกไว้ → การ์ดห้อง · เรียกหลังดึงงาน และตอนเพิ่งผูก */
create or replace function private.classroom_share(p_user uuid, p_room uuid default null)
returns integer language plpgsql volatile security definer set search_path = '' as $$
declare w record; v_card uuid; v_auto boolean; n integer := 0; v_day date := (now() at time zone 'Asia/Bangkok')::date;
begin
  for w in
    select l.room_id, substr(i.id, 5) as gc, left(btrim(i.data->'gc'->>'t'), 120) as title, private.try_date(i.data->'gc'->>'d') as due,
      nullif(left(btrim(coalesce(i.data->'gc'->>'x', '')), 2000), '') as note, r.kind = 'group' or private.room_role(l.room_id, p_user) in ('head', 'mod', 'scribe') as trusted,
      left(coalesce((select nullif(btrim(s.data->>'name'), '') from public.items s where s.user_id = p_user and s.kind = 'subject' and s.id = i.data->>'subject_id' and not s.deleted), l.name), 40) as subject
    from private.room_classroom l
    join public.rooms r on r.id = l.room_id
    join public.room_members m on m.room_id = l.room_id and m.user_id = l.user_id and coalesce(m.muted_until <= now(), true)
    join public.items i on i.user_id = l.user_id and i.kind = 'task' and i.id like 't\_gc' || l.course || '\_%' and not i.deleted
    where l.user_id = p_user and (p_room is null or l.room_id = p_room)
      and i.data->'gc'->>'all' = 'true' and i.data->>'deleted_at' is null and btrim(coalesce(i.data->'gc'->>'t', '')) <> ''
    order by l.room_id, i.data->'gc'->>'d' nulls last, i.id
  loop
    perform pg_advisory_xact_lock(hashtextextended('room-classroom:' || w.room_id, 0)); -- สองคนดึงพร้อมกัน = การ์ดเดียว
    select x.card_id, x.auto into v_card, v_auto from private.room_classroom_cards x where x.room_id = w.room_id and x.gc = w.gc;
    if found then
      if v_card is null or not v_auto then continue; end if;
      -- ครูแก้ → การ์ดตาม เฉพาะที่คนเพิ่มเห็น และยังไม่มีใครในห้องแก้การ์ดเอง
      update public.room_cards c set title = w.title, due_date = w.due, note = w.note, edited_at = now()
        where c.id = v_card and c.created_by = p_user and c.edited_by is null and (c.title, c.due_date, c.note) is distinct from (w.title, w.due, w.note);
      -- อีกคนเห็นงานเดียวกันใน Classroom ของตัวเอง = ยืนยันแล้ว
      update public.room_cards c set state = 'live' where c.id = v_card and c.state = 'pending' and c.created_by is distinct from p_user;
      continue;
    end if;
    continue when w.due < v_day;
    select c.id into v_card from public.room_cards c where c.room_id = w.room_id and c.kind = 'task' and c.state <> 'hidden' and c.due_date is not distinct from w.due
      and regexp_replace(lower(c.title), '[\s\-–.,()/:]', '', 'g') = regexp_replace(lower(w.title), '[\s\-–.,()/:]', '', 'g') order by c.created_at limit 1;
    if found then
      insert into private.room_classroom_cards (room_id, gc, card_id, auto) values (w.room_id, w.gc, v_card, false);
      continue;
    end if;
    -- เกินวันละ 30 ใบต่อห้อง = รอวันถัดไป
    continue when (select count(*) from private.room_classroom_cards x join public.room_cards c on c.id = x.card_id where x.room_id = w.room_id and x.auto and c.created_at > now() - interval '1 day') >= 30;
    insert into public.room_cards (room_id, created_by, title, subject, due_date, source, state, note, kind)
      values (w.room_id, p_user, w.title, w.subject, w.due, 'online', case when w.trusted then 'live' else 'pending' end, w.note, 'task') returning id into v_card;
    insert into private.room_classroom_cards (room_id, gc, card_id) values (w.room_id, w.gc, v_card);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function private.classroom_share(uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------- ผู้ใช้
/** วิชาที่ฉันผูกกับห้องนี้ = รายการนี้พอดี (ว่าง = เลิกผูก) · การ์ดที่ขึ้นไปแล้วยังอยู่ */
create or replace function public.room_classroom_set(p_room uuid, p_courses text[])
returns integer language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); l private.classroom_links%rowtype;
begin
  if not private.room_member(p_room) then raise exception 'ไม่ได้อยู่ในห้องนี้' using errcode = '42501'; end if;
  select * into l from private.classroom_links where user_id = me;
  if not found then raise exception 'ต้องเชื่อม Google Classroom ก่อน' using errcode = 'P0001'; end if;
  if coalesce(cardinality(p_courses), 0) > 40 then raise exception 'เลือกได้ไม่เกิน 40 วิชา' using errcode = 'P0001'; end if;
  if coalesce(cardinality(p_courses), 0) > 0 and exists (select 1 from public.room_members where room_id = p_room and user_id = me and muted_until > now()) then
    raise exception 'ตอนนี้ยังเพิ่มการ์ดไม่ได้ (ถูกปิดสิทธิ์ชั่วคราว)' using errcode = 'P0001'; end if;
  delete from private.room_classroom where room_id = p_room and user_id = me and not (course = any (coalesce(p_courses, '{}')));
  insert into private.room_classroom (room_id, user_id, course, name)
    select p_room, me, c->>'id', left(coalesce(c->>'name', ''), 80) from jsonb_array_elements(l.courses) c where c->>'id' = any (p_courses)
    on conflict (room_id, user_id, course) do update set name = excluded.name;
  -- วิชาที่เคยปิดการดึงไว้ = เปิดกลับ
  update private.classroom_links k set skip = (select coalesce(array_agg(s), '{}') from unnest(k.skip) s where not (s = any (p_courses))), next_at = least(k.next_at, now())
    where k.user_id = me and k.skip && p_courses;
  return private.classroom_share(me, p_room);
end $$;

/** หัวห้อง/ผู้ดูแล เลิกผูกวิชาที่เพื่อนผูกไว้ */
create or replace function public.room_classroom_remove(p_room uuid, p_course text)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if coalesce(private.room_role(p_room), '') not in ('head', 'mod') then raise exception 'เฉพาะหัวห้องและผู้ดูแล' using errcode = '42501'; end if;
  delete from private.room_classroom where room_id = p_room and course = p_course;
end $$;

/** งาน Classroom ของฉันแต่ละชิ้น ห้องไหนเห็นอยู่ → { "t_gc1_2": ["ม.4/2"] } · ไม่มีในนี้ = ส่วนตัว */
create or replace function public.classroom_rooms()
returns jsonb language sql stable security definer set search_path = '' as $$
  with mine as (
    select i.id, substr(i.id, 5) as gc, substring(i.data->>'draft_key' from '^room:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$')::uuid as card
    from public.items i where i.user_id = (select auth.uid()) and i.kind = 'task' and i.id like 't\_gc%' and not i.deleted
  ), seen as (
    select m.id, c.room_id from mine m join public.room_cards c on c.id = m.card where c.state <> 'hidden'
    union
    select m.id, c.room_id from private.room_classroom_cards x join mine m on m.gc = x.gc join public.room_cards c on c.id = x.card_id and c.state <> 'hidden'
      where exists (select 1 from public.room_members k where k.room_id = x.room_id and k.user_id = (select auth.uid()))
  )
  select coalesce(jsonb_object_agg(t.id, t.names), '{}'::jsonb) from (select s.id, jsonb_agg(r.name order by r.name) as names from seen s join public.rooms r on r.id = s.room_id group by s.id) t;
$$;
revoke all on function public.room_classroom_set(uuid, text[]), public.room_classroom_remove(uuid, text), public.classroom_rooms() from public, anon;
grant execute on function public.room_classroom_set(uuid, text[]), public.room_classroom_remove(uuid, text), public.classroom_rooms() to authenticated;

-- ---------------------------------------------------------------- ดึงงานเสร็จ → ขึ้นห้อง · room_view · แจ้งเตือน (แก้เฉพาะจุด หาข้อความเดิมไม่เจอ = หยุด)
do $mig$
declare
  edits text[][] := array[
    ['public.classroom_apply(uuid, jsonb)',
     $o$  return done;$o$,
     $n$  begin perform private.classroom_share(p_user); -- ขึ้นห้องพลาด ไม่ลากงานส่วนตัวให้หายไปด้วย
  exception when others then raise warning 'classroom_share: %', sqlerrm; end;
  return done;$n$],
    ['public.room_view(uuid)',
     $o$'kind', r.kind, 'theme', r.theme, 'head', hd,$o$,
     $n$'kind', r.kind, 'theme', r.theme, 'head', hd,
               'classroom', (select coalesce(jsonb_agg(jsonb_build_object('id', g.course, 'name', g.name, 'mine', g.mine, 'by', g.by) order by g.name), '[]'::jsonb) from (
                 select l.course, min(l.name) as name, bool_or(l.user_id = me) as mine, min(p.display_name) filter (where l.user_id <> me) as by
                 from private.room_classroom l left join public.profiles p on p.id = l.user_id where l.room_id = p_room group by l.course) g),$n$],
    ['public.room_view(uuid)',
     $o$'edited_at', c.edited_at,$o$,
     $n$'edited_at', c.edited_at,
                  'gc', (select x.gc from private.room_classroom_cards x where x.card_id = c.id limit 1),
                  'gc_auto', exists (select 1 from private.room_classroom_cards x where x.card_id = c.id and x.auto),$n$],
    -- คนที่ได้งานนี้จาก Classroom ของตัวเองอยู่แล้ว ไม่ต้องเด้งจากห้องซ้ำ
    ['public.push_room_due(timestamptz)',
     $o$and not exists (select 1 from public.push_sent x where x.user_id = m.user_id and x.slot = 'rn:' || c.id)$o$,
     $n$and not exists (select 1 from public.push_sent x where x.user_id = m.user_id and x.slot = 'rn:' || c.id)
      and not exists (select 1 from private.room_classroom_cards g join public.items t on t.user_id = m.user_id and t.kind = 'task' and t.id = 't_gc' || g.gc where g.card_id = c.id)$n$],
    ['public.push_room_due(timestamptz)',
     $o$and t.data->>'draft_key' = 'room:' || c.id and t.data->>'deleted_at' is null)$o$,
     $n$and t.data->>'draft_key' = 'room:' || c.id and t.data->>'deleted_at' is null)
      and not exists (select 1 from private.room_classroom_cards g join public.items t on t.user_id = m.user_id and t.kind = 'task' and t.id = 't_gc' || g.gc and not t.deleted and t.data->>'deleted_at' is null where g.card_id = c.id)$n$]
  ];
  def text; i int;
begin
  for i in 1 .. array_length(edits, 1) loop
    def := pg_get_functiondef(edits[i][1]::regprocedure);
    continue when position(edits[i][3] in def) > 0; -- ใส่ไปแล้ว
    if position(edits[i][2] in def) = 0 then raise exception 'migration 0039: ไม่เจอข้อความเดิมใน % (แก้ข้อ %)', edits[i][1], i; end if;
    execute replace(def, edits[i][2], edits[i][3]);
  end loop;
end $mig$;
