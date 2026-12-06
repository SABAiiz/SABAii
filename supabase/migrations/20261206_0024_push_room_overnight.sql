-- แจ้งเตือนห้อง (แก้ฝั่งเซิร์ฟเวอร์ ไม่ต้องออกแอปเวอร์ชันใหม่): งานที่เพิ่มตอนกลางคืนหายเงียบ (ทดสอบใน DB จริงแบบ rollback ก่อน apply · 6 ธ.ค. 2026)
--
-- ปัญหา: 22:00–07:00 ไม่เด้ง (push_quiet) แต่ตอนเช้า push_room_due มองย้อนแค่ 3 ชม. (คนที่ยังไม่เคยได้ rn:)
--        → เพื่อนเพิ่มการบ้าน 22:30 = เช้ามา 07:00 ไม่มีแจ้งเตือนเลย · มอบงาน (ra:) ก็หายแบบเดียวกัน
-- แก้:  นับย้อน "ชั่วโมงที่ตื่น" แทนชั่วโมงนาฬิกา — ถ้าช่วงเงียบเพิ่งจบไม่ถึง N ชม. ให้ย้อนเพิ่มอีก 9 ชม. (ความยาวช่วงเงียบ)
--       → รอบ 07:00 รวมงานที่เพิ่มตอนกลางคืนทั้งหมดเป็นเด้งเดียวต่อห้อง (กันซ้ำด้วย rn_last / slot ra:<การ์ด> เหมือนเดิม)

create or replace function private.push_awake_since(p_local timestamp, p_hours int, p_now timestamptz)
returns timestamptz language sql immutable set search_path = '' as $$
  select p_now - make_interval(hours => p_hours)
    - case when p_local::time >= time '07:00' and p_local::time < time '07:00' + make_interval(hours => p_hours)
           then interval '9 hours' else interval '0' end;
$$;
revoke all on function private.push_awake_since(timestamp, int, timestamptz) from public, anon, authenticated;

do $mig$
declare
  edits text[][] := array[
    ['public.push_room_due(timestamptz)',
     $o$p_now - case when m.rn_last = '-infinity' then interval '3 hours' else interval '12 hours' end)$o$,
     $n$private.push_awake_since(m.local_ts, case when m.rn_last = '-infinity' then 3 else 12 end, p_now))$n$],
    ['public.push_room_due(timestamptz)',
     $o$o.at > p_now - interval '3 hours' and o.at <= p_now$o$,
     $n$o.at > private.push_awake_since(m.local_ts, 3, p_now) and o.at <= p_now$n$]
  ];
  defs jsonb := '{}';
  fn text; def text; i int;
begin
  for i in 1 .. array_length(edits, 1) loop
    fn := edits[i][1];
    def := coalesce(defs->>fn, pg_get_functiondef(fn::regprocedure));
    if position(edits[i][2] in def) = 0 then raise exception 'migration 0024: ไม่เจอข้อความเดิมใน % (แก้ข้อ %)', fn, i; end if;
    defs := defs || jsonb_build_object(fn, replace(def, edits[i][2], edits[i][3]));
  end loop;
  for fn in select jsonb_object_keys(defs) loop execute defs->>fn; end loop;
end $mig$;
