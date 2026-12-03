-- 0.34.2 แก้บั๊กแจ้งเตือน + ห้อง (จากการตรวจทั้งระบบ 2 ธ.ค. 2026 · ทดสอบใน DB จริงแบบ rollback ก่อน apply)
--
-- แจ้งเตือน
--   1) push_mark_sent บันทึกทั้งชุดในคำสั่งเดียว → แถวเดียวเสีย (slot ยาวเกิน 200 จาก remind_at ที่ผู้ใช้ส่งมาแปลก ๆ
--      หรือผู้ใช้ลบบัญชีกลางรอบ) = ทั้งชุดไม่ถูกบันทึก → ทุกคนได้แจ้งเตือนซ้ำทุก 5 นาทีนาน 3 ชม.
--      แก้: ข้ามแถวที่บันทึกไม่ได้ · push_due ไม่หยิบงานที่ remind_at ยาวผิดปกติ
--   2) เครื่องหลายเครื่องคนละเขตเวลา → วันที่ (local_date) ของ slot เดียวกันต่างกัน → เตือนงานเดียวกันซ้ำ
--      แก้: เตือนงาน (t:) เช็กซ้ำด้วย slot อย่างเดียว (slot มีเวลาเตือนเต็มอยู่แล้ว)
-- ห้อง
--   3) ถูกปิดสิทธิ์แล้วได้เป็นผู้ดูแล/หัวห้อง → ยังเพิ่มการ์ดไม่ได้ และไม่มีใครเปิดให้ได้ (ปิดสิทธิ์หัวห้อง/ผู้ดูแลไม่ได้)
--      แก้: ปิดสิทธิ์มีผลกับคนจด/สมาชิกเท่านั้น · ตั้งเป็นผู้ดูแล/หัวห้อง = ล้างการปิดสิทธิ์
--   4) คนที่ออกจากห้องแล้วยังนับเป็นโหวต "ยืนยัน" → การ์ดขึ้น "ยืนยัน 2/2" แต่ยังรอ
--      แก้: ออกจากห้อง = ลบโหวต · room_view นับเฉพาะโหวตของคนที่ยังอยู่

-- ---------- 1) push_mark_sent ข้ามแถวเสีย ----------
create or replace function public.push_mark_sent(p_rows jsonb)
returns void language sql security definer set search_path = '' as $$
  insert into public.push_sent (user_id, slot, local_date)
  select (x->>'user_id')::uuid, x->>'slot', (x->>'local_date')::date from jsonb_array_elements(p_rows) x
  where char_length(x->>'slot') between 1 and 200
    and exists (select 1 from auth.users u where u.id = (x->>'user_id')::uuid)
  on conflict do nothing;
  delete from public.push_sent where local_date < current_date - 30;
$$;

-- ---------- แก้เฉพาะจุดในฟังก์ชันที่ยาว (หาข้อความเดิมไม่เจอ = หยุด migration) ----------
do $mig$
declare
  edits text[][] := array[
    -- push_due: ไม่หยิบ remind_at ยาวผิดปกติ (2) · เช็กซ้ำด้วย slot อย่างเดียว
    ['public.push_due(timestamptz)',
     $o$      and private.try_ts(t.data->>'remind_at') <= p_now$o$,
     $n$      and char_length(t.data->>'remind_at') <= 40
      and private.try_ts(t.data->>'remind_at') <= p_now$n$],
    ['public.push_due(timestamptz)',
     $o$x.slot = tr.slot and x.local_date = tr.d)$o$,
     $n$x.slot = tr.slot)$n$],
    -- room_card_add: ปิดสิทธิ์ไม่มีผลกับหัวห้อง/ผู้ดูแล (3)
    ['public.room_card_add(uuid,text,text,date,text,text,text,text,text,text,uuid[])',
     $o$  if exists (select 1 from public.room_members where room_id = p_room and user_id = me and muted_until > now()) then$o$,
     $n$  if r not in ('head', 'mod') and exists (select 1 from public.room_members where room_id = p_room and user_id = me and muted_until > now()) then$n$],
    -- room_view: ไม่แสดงปิดสิทธิ์ของหัวห้อง/ผู้ดูแล (3) · นับโหวตเฉพาะสมาชิกปัจจุบัน (4)
    ['public.room_view(uuid)',
     $o$'muted_until', (select m.muted_until from public.room_members m where m.room_id = p_room and m.user_id = me and m.muted_until > now())$o$,
     $n$'muted_until', case when myrole in ('head', 'mod') then null else (select m.muted_until from public.room_members m where m.room_id = p_room and m.user_id = me and m.muted_until > now()) end$n$],
    ['public.room_view(uuid)',
     $o$'muted', m.muted_until > now(),$o$,
     $n$'muted', m.muted_until > now() and m.user_id is distinct from hd and m.role <> 'mod',$n$],
    ['public.room_view(uuid)',
     $o$from public.room_card_votes v where v.card_id = c.id and v.vote = 'yes')$o$,
     $n$from public.room_card_votes v join public.room_members x on x.user_id = v.user_id and x.room_id = p_room where v.card_id = c.id and v.vote = 'yes')$n$],
    ['public.room_view(uuid)',
     $o$from public.room_card_votes v where v.card_id = c.id and v.vote = 'no')$o$,
     $n$from public.room_card_votes v join public.room_members x on x.user_id = v.user_id and x.room_id = p_room where v.card_id = c.id and v.vote = 'no')$n$],
    -- room_leave: ลบโหวตของคนที่ออก (4)
    ['public.room_leave(uuid)',
     $o$  delete from public.room_members where room_id = p_room and user_id = me;$o$,
     $n$  delete from public.room_card_votes v using public.room_cards c where v.card_id = c.id and c.room_id = p_room and v.user_id = me;
  delete from public.room_members where room_id = p_room and user_id = me;$n$],
    -- room_set_role / room_head_transfer: ได้เป็นผู้ดูแล/หัวห้อง = ล้างการปิดสิทธิ์ (3)
    ['public.room_set_role(uuid,uuid,text)',
     $o$set role = p_role where$o$,
     $n$set role = p_role, muted_until = case when p_role = 'mod' then null else muted_until end where$n$],
    ['public.room_head_transfer(uuid,uuid)',
     $o$  update public.rooms set head = p_user where id = p_room;$o$,
     $n$  update public.room_members set muted_until = null where room_id = p_room and user_id = p_user;
  update public.rooms set head = p_user where id = p_room;$n$]
  ];
  defs jsonb := '{}';
  fn text; def text; i int;
begin
  for i in 1 .. array_length(edits, 1) loop
    fn := edits[i][1];
    def := coalesce(defs->>fn, pg_get_functiondef(fn::regprocedure));
    if position(edits[i][2] in def) = 0 then raise exception 'migration 0014: ไม่เจอข้อความเดิมใน % (แก้ข้อ %)', fn, i; end if;
    defs := defs || jsonb_build_object(fn, replace(def, edits[i][2], edits[i][3]));
  end loop;
  for fn in select jsonb_object_keys(defs) loop execute defs->>fn; end loop;
end $mig$;
