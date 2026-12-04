-- SABAii 0.46 แก้การ์ดของห้องได้ (ไม่ต้องลบแล้วเพิ่มใหม่) + คนเพิ่งเข้าห้อง
--   room_cards.edited_at / edited_by   แก้ล่าสุดเมื่อไหร่ ใครแก้ (การ์ดบอก "แก้แล้ว" · งานของฉันที่ผูกกับการ์ดตามไปเอง)
--   room_card_edit(...)                คนเพิ่มการ์ด หรือหัวห้อง/ผู้ดูแล · ถูกปิดสิทธิ์ = แก้ไม่ได้ (ยกเว้นหัวห้อง/ผู้ดูแล)
--                                      การ์ดรอยืนยันที่ชื่อ/วันเปลี่ยน = ล้างโหวตเดิม (เพื่อนยืนยันของเก่า ไม่ใช่ของใหม่)
--                                      ไม่มีแจ้งเตือนตอนแก้ (กันใช้แก้การ์ดเป็นช่องปั่น)
--   room_view: room.joined_at (ฉันเข้าห้องเมื่อไหร่ → พับงานที่เลยกำหนดก่อนฉันเข้า) · card.edited_at
alter table public.room_cards add column if not exists edited_at timestamptz;
alter table public.room_cards add column if not exists edited_by uuid references auth.users (id) on delete set null;

create or replace function public.room_card_edit(p_card uuid, p_title text, p_subject text default null, p_due date default null,
  p_time text default null, p_place text default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); rid uuid; v_by uuid; st text; k text; old_t text; old_d date; r text; t text := btrim(coalesce(p_title, ''));
begin
  select room_id, created_by, state, kind, title, due_date into rid, v_by, st, k, old_t, old_d from public.room_cards where id = p_card;
  if rid is null then raise exception 'ไม่พบการ์ดนี้' using errcode = 'P0002'; end if;
  r := private.room_role(rid);
  if r is null then raise exception 'ไม่ได้อยู่ในห้องนี้' using errcode = '42501'; end if;
  if v_by is distinct from me and r not in ('head', 'mod') then raise exception 'แก้ได้เฉพาะคนเพิ่มการ์ด หัวห้อง และผู้ดูแล' using errcode = '42501'; end if;
  if r not in ('head', 'mod') and exists (select 1 from public.room_members where room_id = rid and user_id = me and muted_until > now()) then
    raise exception 'ตอนนี้ยังแก้การ์ดไม่ได้ (ถูกปิดสิทธิ์ชั่วคราว)' using errcode = 'P0001'; end if;
  if char_length(t) < 1 or char_length(t) > 120 then raise exception 'ชื่องานยาว 1–120 ตัวอักษร' using errcode = '22023'; end if;
  if p_subject is not null and char_length(btrim(p_subject)) > 40 then raise exception 'ชื่อวิชายาวเกินไป' using errcode = '22023'; end if;
  if k = 'event' and p_due is null then raise exception 'นัดต้องมีวัน' using errcode = 'P0001'; end if;
  if st = 'pending' and r not in ('head', 'mod') and (t is distinct from old_t or p_due is distinct from old_d) then
    delete from public.room_card_votes where card_id = p_card;
  end if;
  update public.room_cards set title = t, subject = nullif(btrim(coalesce(p_subject, '')), ''), due_date = p_due,
      at_time = case when k = 'event' and p_time ~ '^([01]\d|2[0-3]):[0-5]\d$' then p_time end,
      place = case when k = 'event' then nullif(left(btrim(coalesce(p_place, '')), 60), '') end,
      edited_at = now(), edited_by = me
    where id = p_card;
end $$;
revoke all on function public.room_card_edit(uuid, text, text, date, text, text) from public, anon;
grant execute on function public.room_card_edit(uuid, text, text, date, text, text) to authenticated;

-- ---------------------------------------------------------------- room_view แก้เฉพาะจุด (หาข้อความเดิมไม่เจอ = หยุด migration)
do $mig$
declare
  edits text[][] := array[
    [$o$'kind', r.kind, 'theme', r.theme, 'head', hd,$o$,
     $n$'kind', r.kind, 'theme', r.theme, 'head', hd, 'joined_at', (select m.joined_at from public.room_members m where m.room_id = p_room and m.user_id = me),$n$],
    [$o$'kind', c.kind, 'at_time', c.at_time, 'place', c.place,$o$,
     $n$'kind', c.kind, 'at_time', c.at_time, 'place', c.place, 'edited_at', c.edited_at,$n$]
  ];
  def text := pg_get_functiondef('public.room_view(uuid)'::regprocedure); i int;
begin
  for i in 1 .. array_length(edits, 1) loop
    if position(edits[i][1] in def) = 0 then raise exception 'migration 0022: ไม่เจอข้อความเดิมใน room_view (แก้ข้อ %)', i; end if;
    def := replace(def, edits[i][1], edits[i][2]);
  end loop;
  execute def;
end $mig$;
