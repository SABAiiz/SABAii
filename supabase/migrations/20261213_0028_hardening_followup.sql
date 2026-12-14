-- SABAii 0.55.1 (13 ธ.ค. 69) — ส่วนที่เหลือของการตรวจความปลอดภัยรอบสาขา room-order (เดิม 20261210_0027_hardening.sql ไม่เคย apply)
--   รันหลัง 20261211_0026_security_hardening.sql ของ main (apply แล้ว 12 ธ.ค.) · ตัดข้อที่ 0026 ทำแล้วออก:
--     push_endpoint_ok/push_subscribe · avatar_url (avatar_ok + constraint) · รายงานครบ 3 คน · ปิดสิทธิ์ติดตัว (ทริกเกอร์ room_mutes)
--     เดารหัสห้อง (room_join_fails 20 ครั้ง/ชม.) · หัวข้อหัวห้องเท่านั้น · ขนาดหน้าสมุด 5 MB
--   ที่เหลือ = ข้อที่ main ยังไม่มี · แก้ตามข้อความในฟังก์ชันหลัง 0026 (หาไม่เจอ = หยุดทั้งไฟล์ ไม่เปลี่ยนอะไร) · รันซ้ำได้
--   ทดสอบ: tests/migrations.test.mjs replay ทั้งชุดตามลำดับชื่อไฟล์ (ไม่ต้องมีฐานข้อมูล)

-- 7) ตารางจำการเอาออก/ปิดสิทธิ์ (อยู่ใน private: ไม่มีใครอ่านผ่าน API · ห้อง/ผู้ใช้ถูกลบ = แถวหายตาม)
create table if not exists private.room_bans (
  room_id      uuid not null references public.rooms (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade,
  banned_until timestamptz,
  by           uuid,
  at           timestamptz not null default now(),
  primary key (room_id, user_id)
);
alter table private.room_bans enable row level security;
revoke all on private.room_bans from public, anon, authenticated;
create index if not exists room_bans_user on private.room_bans (user_id);

-- 7) โดนเอาออกแล้วเข้าห้องเดิมใหม่ได้เมื่อไหร่ (null = เข้าได้ทันที เหมือนเดิม)
create or replace function private.room_kick_until(p_room uuid, p_user uuid) returns timestamptz language plpgsql stable set search_path = '' as $$
begin
  -- 7 วัน: นานพอให้คนป่วนไม่วนกลับมาทุกวัน · สั้นพอถ้าหัวห้องกดผิด (ยังไม่มีปุ่ม "ปลดแบน")
  -- ถ้าต้องกันถาวร หัวห้องกด "เปลี่ยนรหัสห้อง" ได้อยู่แล้ว
  return now() + interval '7 days';
end $$;
revoke all on function private.room_kick_until(uuid, uuid) from public, anon, authenticated;

-- 8) แอปไม่เคยแก้ avatar_url ตรง (รูปของฉันไปทาง profile_set_avatar ใน 0030) → ปิดการแก้ช่องนี้ผ่าน API ซ้อนกับ constraint ของ 0026
revoke update (avatar_url) on public.profiles from authenticated;

-- 13) ที่เก็บไฟล์: กันบัญชีเดียวอัปจนเต็ม (เดิมไม่มีเพดาน — ไฟล์ละ 5 MB/3 MB แต่กี่ไฟล์ก็ได้)
--     ไฟล์ของฉัน (attachments): รวมไม่เกิน 500 MB — แอปลบไฟล์ได้ = คืนพื้นที่ได้
--     รูปในห้อง (room-photos): ไม่เกิน 100 MB ต่อ 24 ชม. — แอปไม่มีที่ลบรูปเก่า เพดานตลอดชีพ = สมาชิกที่ใช้บ่อยโดนล็อกถาวร (รอบตรวจ 2)
--     + รูปย่อ "<ชื่อ>.s.jpg" ของรูปที่คนอื่นอัปไว้ อัปทับไม่ได้ (เดิมคนในห้องวางรูปย่อปลอมใต้ชื่อเพื่อนได้)
--     ขนาดไฟล์ที่กำลังอัปยังไม่อยู่ในตารางตอนเช็ก → เกินเพดานได้อีกไม่เกิน 1 ไฟล์
create or replace function private.storage_upload_ok(p_bucket text, p_name text) returns boolean language sql stable security definer set search_path = '' as $$
  select case p_bucket
    when 'attachments' then (select coalesce(sum((o.metadata->>'size')::bigint), 0) from storage.objects o
      where o.bucket_id = 'attachments' and o.owner_id = (select auth.uid())::text) < 500 * 1024 * 1024
    else (select coalesce(sum((o.metadata->>'size')::bigint), 0) from storage.objects o
      where o.bucket_id = p_bucket and o.owner_id = (select auth.uid())::text and o.created_at > now() - interval '1 day') < 100 * 1024 * 1024
  end
  and (p_name !~ '\.s\.jpg$' or not exists (select 1 from storage.objects f where f.bucket_id = p_bucket
         and f.name = regexp_replace(p_name, '\.s\.jpg$', '.jpg') and f.owner_id is distinct from (select auth.uid())::text));
$$;
revoke all on function private.storage_upload_ok(text, text) from public, anon;
grant execute on function private.storage_upload_ok(text, text) to authenticated;
drop policy if exists "attachments: insert own" on storage.objects;
create policy "attachments: insert own" on storage.objects for insert to authenticated
  with check (bucket_id = 'attachments' and (storage.foldername(name))[1] = (select auth.uid())::text and private.storage_upload_ok(bucket_id, name));
-- แอปอัปไฟล์ของฉันแบบ x-upsert (= update ได้) → เช็กเพดานตอนเขียนทับด้วย · เดิมอัปไฟล์ 1 ไบต์หลายพันไฟล์แล้วเขียนทับเป็น 5 MB = หลบเพดาน (รอบตรวจ 2)
drop policy if exists "attachments: update own" on storage.objects;
create policy "attachments: update own" on storage.objects for update to authenticated
  using (bucket_id = 'attachments' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'attachments' and (storage.foldername(name))[1] = (select auth.uid())::text and private.storage_upload_ok(bucket_id, name));
drop policy if exists "room-photos: upload members" on storage.objects;
create policy "room-photos: upload members" on storage.objects for insert to authenticated
  with check (bucket_id = 'room-photos' and private.room_member_folder(name) and private.storage_upload_ok(bucket_id, name));
-- index ให้นับพื้นที่ต่อบัญชีได้เร็ว · ตาราง storage เป็นของ Supabase — สร้างไม่ได้ (ไม่มีสิทธิ์) ก็ข้าม ไม่ล้มทั้งไฟล์
do $idx$ begin
  create index if not exists objects_owner_bucket_created on storage.objects (owner_id, bucket_id, created_at);
exception when insufficient_privilege then
  raise notice 'ข้าม index storage.objects (ไม่มีสิทธิ์) — เพดานยังทำงาน แค่ช้าลงเมื่อไฟล์เยอะมาก';
end $idx$;

do $mig$
declare
  edits text[][] := array[
    -- 1) อีโมจิ 😡 ที่แอปให้กด
    ['public.room_chat_react(uuid,text,boolean)',
     $o$= any (array['👍', '❤️', '😂', '😮', '😢', '🔥', '✅', '🙏'])$o$,
     $n$= any (array['👍', '❤️', '😂', '😮', '😢', '😡', '🔥', '✅', '🙏'])$n$],
    -- 2) ออกจากห้องแล้วลบการ์ดเก่า (+ แชทใต้การ์ดของทุกคน) ไม่ได้
    ['public.room_card_delete(uuid)',
     $o$if v_by is distinct from (select auth.uid()) then perform private.room_need_mod(rid); end if;$o$,
     $n$if v_by is distinct from (select auth.uid()) or not private.room_member(rid) then perform private.room_need_mod(rid); end if;$n$],
    -- 4) path รูปในแชท = room_photo_ok
    ['public.room_chat_send(uuid,text,text,uuid,uuid[],boolean)',
     $o$(split_part(p_photo, '/', 1) <> rid::text or char_length(p_photo) > 200)$o$,
     $n$not private.room_photo_ok(rid, p_photo)$n$],
    -- 4) path รูปบนการ์ด = room_photo_ok
    ['public.room_card_add(uuid,text,text,date,text,text,text,text,text,text,uuid[])',
     $o$(split_part(p_photo, '/', 1) <> p_room::text or char_length(p_photo) > 200)$o$,
     $n$not private.room_photo_ok(p_room, p_photo)$n$],
    -- 5) ถูกปิดสิทธิ์ = โหวตการ์ดไม่ได้
    ['public.room_card_vote(uuid,text)',
     $o$if c.created_by = me then raise exception 'โหวตการ์ดที่ตัวเองเพิ่มไม่ได้' using errcode = 'P0001'; end if;$o$,
     $n$if c.created_by = me then raise exception 'โหวตการ์ดที่ตัวเองเพิ่มไม่ได้' using errcode = 'P0001'; end if;
  if r not in ('head', 'mod') and exists (select 1 from public.room_members where room_id = c.room_id and user_id = me and muted_until > now()) then
    raise exception 'ตอนนี้ยังโหวตไม่ได้ (ถูกปิดสิทธิ์ชั่วคราว)' using errcode = 'P0001'; end if;$n$],
    -- 6) รีแอคชันใต้การ์ดที่ถูกซ่อน = ใช้ด่านเดียวกับอ่านแชท
    ['public.room_chat_react(uuid,text,boolean)',
     $o$if not private.room_member(m.room_id) then raise exception 'ไม่ได้อยู่ในห้องนี้' using errcode = '42501'; end if;$o$,
     $n$perform private.room_chat_room(m.channel_id);$n$],
    -- 6) แก้ข้อความใต้การ์ดที่ถูกซ่อน = ใช้ด่านเดียวกับอ่านแชท (เช็กปิดสิทธิ์ของ 0026 ยังอยู่ต่อท้าย)
    ['public.room_chat_edit(uuid,text)',
     $o$if not private.room_member(m.room_id) then raise exception 'ไม่ได้อยู่ในห้องนี้' using errcode = '42501'; end if;$o$,
     $n$perform private.room_chat_room(m.channel_id);$n$],
    -- 7) เอาออก = จำไว้ 7 วัน
    ['public.room_kick(uuid,uuid)',
     $o$delete from public.room_members where room_id = p_room and user_id = p_user;$o$,
     $n$insert into private.room_bans (room_id, user_id, banned_until, by) values (p_room, p_user, private.room_kick_until(p_room, p_user), (select auth.uid()))
    on conflict (room_id, user_id) do update set banned_until = excluded.banned_until, by = excluded.by, at = now();
  delete from public.room_members where room_id = p_room and user_id = p_user;$n$],
    -- 7) เข้าใหม่ระหว่างโดนเอาออก = ไม่ได้
    ['public.room_join(text)',
     $o$if not exists (select 1 from public.room_members where room_id = r.id and user_id = me) then$o$,
     $n$if not exists (select 1 from public.room_members where room_id = r.id and user_id = me) then
    if exists (select 1 from private.room_bans b where b.room_id = r.id and b.user_id = me and b.banned_until > now()) then
      raise exception 'หัวห้องเอาคุณออกจากห้องนี้ ตอนนี้ยังเข้าใหม่ไม่ได้' using errcode = '42501'; end if;$n$],
    -- 9) แอดมินกด "ปล่อยไว้" แล้ว คนเดิมรายงานซ้ำไม่เปิดเรื่องใหม่
    ['public.report_content(text,text,text,text)',
     $o$status = 'open', created_at = now(), handled_at = null;$o$,
     $n$status = case when content_reports.status = 'dismissed' then 'dismissed' else 'open' end, created_at = now(),
        handled_at = case when content_reports.status = 'dismissed' then content_reports.handled_at end;$n$],
    -- 10) ห้องใกล้เต็ม เข้าพร้อมกันเกิน 80 คนไม่ได้
    ['public.room_join(text)',
     $o$if (select count(*) from public.room_members where room_id = r.id) >= 80$o$,
     $n$perform pg_advisory_xact_lock(hashtextextended('room:' || r.id::text, 0));
    if (select count(*) from public.room_members where room_id = r.id) >= 80$n$],
    -- 10) รหัสห้องใหม่สุ่มแบบปลอดภัย
    ['private.room_code()',
     $o$substr(a, 1 + floor(random() * length(a))::int, 1)$o$,
     $n$substr(a, 1 + get_byte(uuid_send(gen_random_uuid()), 0) % 32, 1)$n$],
    -- 11) ลบได้เฉพาะเครื่องรับแจ้งเตือนของตัวเอง
    ['public.push_unsubscribe(text)',
     $o$delete from public.push_subs where endpoint = p_endpoint;$o$,
     $n$delete from public.push_subs where endpoint = p_endpoint and user_id = (select auth.uid());$n$],
    -- 12) บล็อกแล้วไม่เด้งแจ้งเตือนการ์ดใหม่
    ['public.push_room_due(timestamp with time zone)',
     $o$where m.notify = 'all' and c.created_by is distinct from m.user_id$o$,
     $n$where m.notify = 'all' and c.created_by is distinct from m.user_id and not private.blocked_pair(c.created_by, m.user_id)$n$],
    -- 12) บล็อกแล้วไม่เด้งแจ้งเตือนมอบงาน
    ['public.push_room_due(timestamp with time zone)',
     $o$and o.by is distinct from o.user_id and o.at >$o$,
     $n$and o.by is distinct from o.user_id and not private.blocked_pair(o.by, o.user_id) and o.at >$n$],
    -- 14) การ์ดที่ยืนยันแล้ว สมาชิกธรรมดาแก้ชื่อ/วันส่งไม่ได้
    ['public.room_card_edit(uuid,text,text,date,text,text)',
     $o$if st = 'pending' and r not in ('head', 'mod') and (t is distinct from old_t or p_due is distinct from old_d) then$o$,
     $n$if st = 'live' and r not in ('head', 'mod', 'scribe') and (t is distinct from old_t or p_due is distinct from old_d)
     and (select kind from public.rooms where id = rid) is distinct from 'group' then
    raise exception 'การ์ดที่เพื่อนยืนยันแล้ว เปลี่ยนชื่อหรือวันส่งได้เฉพาะหัวห้อง ผู้ดูแล หรือคนจด' using errcode = '42501'; end if;
  if st = 'pending' and r not in ('head', 'mod') and (t is distinct from old_t or p_due is distinct from old_d) then$n$],
    -- 15) ลบบัญชีตอนเป็นคนสุดท้าย = ลบห้อง
    ['public.delete_my_account(text)',
     $o$delete from auth.users where id = uid;$o$,
     $n$delete from public.rooms r where exists (select 1 from public.room_members m where m.room_id = r.id and m.user_id = uid)
    and not exists (select 1 from public.room_members m where m.room_id = r.id and m.user_id <> uid);
  delete from auth.users where id = uid;$n$],
    -- 16) สร้างห้องใช้ล็อกเดียวกับเข้าห้อง (0026)
    ['public.room_create(text,text)',
     $o$if (select count(*) from public.room_members where user_id = me) >= 10 then$o$,
     $n$perform pg_advisory_xact_lock(hashtext('room_join:' || me::text));
  if (select count(*) from public.room_members where user_id = me) >= 10 then$n$]
  ];
  defs jsonb := '{}';
  fn text; def text; i int;
begin
  for i in 1 .. array_length(edits, 1) loop
    fn := edits[i][1];
    def := coalesce(defs->>fn, pg_get_functiondef(fn::regprocedure));
    if position(edits[i][3] in def) > 0 then continue; end if; -- แก้ไปแล้ว (รันซ้ำ)
    if position(edits[i][2] in def) = 0 then raise exception 'migration 0028: ไม่เจอข้อความเดิมใน % (แก้ข้อ %)', fn, i; end if;
    defs := defs || jsonb_build_object(fn, replace(def, edits[i][2], edits[i][3]));
  end loop;
  for fn in select jsonb_object_keys(defs) loop execute defs->>fn; end loop;
end $mig$;
