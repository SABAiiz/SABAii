-- 0.53.64 (10 ธ.ค. 69) ตรวจความปลอดภัย + ความเสถียรทั้งแอป — ส่วนฐานข้อมูล
--   รันซ้ำได้: จุดที่แก้ไปแล้วจะข้าม · ถ้าข้อความในฟังก์ชันไม่ตรงกับที่ไฟล์นี้คาด = หยุดทั้งไฟล์ ไม่เปลี่ยนอะไรเลย
--   (แปลว่าฐานข้อมูลจริงไม่ตรงกับ repo → รัน supabase/checks/catalog.sql แล้ว node scripts/db-drift.mjs ดูก่อน)
--   ก่อนไฟล์นี้: กู้ 0016_fk_indexes · 0017_client_errors · 0018_room_chat_fixes กลับเข้า repo (apply ในฐานข้อมูลจริงตั้งแต่ 3 ธ.ค.
--   แต่หายไปตอนกู้โฟลเดอร์โปรเจกต์ → สร้างฐานข้อมูลใหม่จาก repo พังที่ 0019 เพราะไม่มี private.room_mod_folder)
--
--   1) อีโมจิ 😡 ที่แอปให้กด ฐานข้อมูลปฏิเสธทุกครั้ง → อนุญาตให้ตรงกับแอป (src/features/chat.js QUICK)
--   2) คนที่ออก/โดนเอาออกจากห้องแล้ว ยังลบการ์ดเก่าของตัวเองได้ (ลบแชทใต้การ์ดของทุกคนไปด้วย) → ต้องยังอยู่ในห้อง
--   3) ผู้ดูแลแก้/ลบหัวข้อแชท "หัวห้องเท่านั้น" ได้ (ปลดล็อก = ทุกคนพิมพ์ได้ · ลบ = ข้อความหายหมด) → หัวห้องเท่านั้น
--   4) path รูปในแชท/การ์ดเช็กแค่โฟลเดอร์ห้อง (รับ ".." และอักษรอะไรก็ได้) → ใช้ private.room_photo_ok แบบเดียวกับธีมห้อง
--   5) คนที่ถูกปิดสิทธิ์ยังโหวตการ์ดได้ → โหวตไม่ได้ช่วงถูกปิดสิทธิ์
--   6) กดอีโมจิ/แก้ข้อความในแชทใต้การ์ดที่ถูกซ่อนได้ → ใช้ด่านเดียวกับอ่านแชท (private.room_chat_room)
--   7) โดนเอาออกจากห้องแล้วกลับเข้าด้วยรหัสเดิมได้ทันที · ถูกปิดสิทธิ์แล้วออก-เข้าใหม่ = สิทธิ์กลับมา
--      → จำไว้ใน private.room_bans (เอาออก = เข้าใหม่ไม่ได้ช่วงหนึ่ง · ปิดสิทธิ์ติดตัวไปจนหมดเวลา)
--   8) avatar_url ตั้งเป็นลิงก์เว็บไหนก็ได้ (แก้ตรงผ่าน API ได้) → รูปทุกคนที่เห็นชื่อเราโหลดจากเว็บนั้น = รู้ IP/เวลาเปิดของเพื่อน
--      → รับเฉพาะรูปจาก Google/Facebook ที่ใช้ล็อกอิน · ผู้ใช้แก้ช่องนี้ตรงไม่ได้แล้ว (แอปไม่เคยแก้)
--   9) สมัคร 3 บัญชีเข้าห้องแล้วกดรายงาน = ข้อความ/การ์ดของใครก็ได้หายทันที → นับเฉพาะคนที่อยู่ในห้องก่อนโพสต์นั้น
--  10) เดารหัสห้องได้ไม่จำกัด (สคริปต์ยิงรัว ๆ เจอห้องคนอื่น) → ผิด 10 ครั้ง/10 นาที/บัญชี · รหัสใหม่สุ่มแบบปลอดภัย · ห้องเกิน 80 คนไม่ได้แม้เข้าพร้อมกัน
--  11) เครื่องรับแจ้งเตือนเป็น URL อะไรก็ได้ · ลบเครื่องของคนอื่นได้ถ้ารู้ endpoint → บริการ push จริงเท่านั้น · ลบได้แค่ของตัวเอง
--  12) บล็อกแล้วยังโดนเด้งแจ้งเตือนจากการ์ดห้องของคนนั้นได้ → ไม่ส่ง
--  13) ไม่มีเพดานพื้นที่ต่อบัญชี (ไฟล์ · หน้าสมุด) → ไฟล์ของฉันรวม 500 MB (อัปใหม่ + เขียนทับ) · รูปห้อง 100 MB ต่อ 24 ชม. · หน้าสมุดละไม่เกิน 8 MB
--      + รูปย่อของรูปที่คนอื่นอัปไว้ อัปทับไม่ได้
--  14) การ์ดที่เพื่อนยืนยันแล้ว สมาชิกธรรมดาแก้ชื่อ/วันส่งเงียบ ๆ ได้ → เฉพาะหัวห้อง ผู้ดูแล คนจด (ห้องแบบกลุ่มไม่ต้องยืนยัน = แก้ได้ตามเดิม)
--  15) ลบบัญชีตอนเป็นคนสุดท้ายในห้อง → ห้องค้างพร้อมรหัส คนถัดไปได้เป็นหัวห้อง → ลบห้องไปด้วย
--  16) สร้างห้องพร้อมกันหลายคำขอ → เกินเพดาน 10 ห้อง → ใช้ล็อกเดียวกับเข้าห้อง
--   คู่กับ supabase/functions/push-reminders (ต้อง deploy ใหม่): ส่งได้เฉพาะบริการ push จริง · ค้างเกิน 10 วิ = ข้าม · ปุ่มทดสอบเช็ก token ก่อนแตะกุญแจ

-- 7) ตารางจำการเอาออก/ปิดสิทธิ์ (อยู่ใน private: ไม่มีใครอ่านผ่าน API · ห้อง/ผู้ใช้ถูกลบ = แถวหายตาม)
create table if not exists private.room_bans (
  room_id      uuid not null references public.rooms (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade,
  banned_until timestamptz,
  muted_until  timestamptz,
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

-- 8) รูปโปรไฟล์จากผู้ให้บริการล็อกอินเท่านั้น
create or replace function private.meta_avatar(meta jsonb) returns text language sql immutable set search_path = '' as $$
  -- เฉพาะโฮสต์รูปโปรไฟล์ที่ Google/Facebook ส่งมาตอนล็อกอิน (lh3… · platform-lookaside · graph · scontent…)
  -- ไม่รับ *.googleusercontent.com ทั้งหมด: มีตัวดึงรูปจากเว็บอื่น (…-opensocial…/gadgets/proxy?url=) = ติดตาม IP ได้อีก (รอบตรวจ 2)
  select case when char_length(u) < 1000
    and u ~ '^https://(lh[0-9]+\.googleusercontent\.com|platform-lookaside\.fbsbx\.com|graph\.facebook\.com|scontent[a-z0-9-]*(\.[a-z0-9-]+)*\.fbcdn\.net)/' then u end
  from (select coalesce(meta->>'avatar_url', meta->>'picture') as u) x;
$$;
revoke update (avatar_url) on public.profiles from authenticated;
update public.profiles set avatar_url = private.meta_avatar(jsonb_build_object('avatar_url', avatar_url))
  where avatar_url is not null and private.meta_avatar(jsonb_build_object('avatar_url', avatar_url)) is null;

-- 10) รหัสห้องที่ใส่ผิด (ต่อบัญชี · เก็บ 1 วัน · ไม่มีใครอ่านผ่าน API)
create table if not exists private.room_join_fails (
  user_id uuid not null references auth.users (id) on delete cascade,
  at      timestamptz not null default now()
);
alter table private.room_join_fails enable row level security;
revoke all on private.room_join_fails from public, anon, authenticated;
create index if not exists room_join_fails_user_at on private.room_join_fails (user_id, at);

-- 11) เครื่องรับแจ้งเตือนต้องเป็นบริการ push จริงของเบราว์เซอร์ (Chrome/Android · Firefox · Safari/iPhone · Edge/Windows)
--     เดิมรับ URL อะไรก็ได้ → เซิร์ฟเวอร์แจ้งเตือนถูกใช้ยิงคำขอไปเว็บไหนก็ได้ · ค้างนาน = รอบแจ้งเตือนของทุกคนค้าง
create or replace function private.push_endpoint_ok(p_endpoint text) returns boolean language sql immutable set search_path = '' as $$
  select coalesce(char_length(p_endpoint) <= 1000 and p_endpoint ~ ('^https://(fcm\.googleapis\.com|android\.googleapis\.com|updates\.push\.services\.mozilla\.com'
    || '|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)/'), false);
$$;
revoke all on function private.push_endpoint_ok(text) from public, anon, authenticated;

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
    -- 1) อีโมจิที่แอปมีให้กด (คง ✅ ไว้ — รีแอคชันเก่าที่มีอยู่แล้วยังเอาออกได้)
    ['public.room_chat_react(uuid,text,boolean)',
     $o$= any (array['👍', '❤️', '😂', '😮', '😢', '🔥', '✅', '🙏'])$o$,
     $n$= any (array['👍', '❤️', '😂', '😮', '😢', '😡', '🔥', '✅', '🙏'])$n$],
    -- 2)
    ['public.room_card_delete(uuid)',
     $o$if v_by is distinct from (select auth.uid()) then perform private.room_need_mod(rid); end if;$o$,
     $n$if v_by is distinct from (select auth.uid()) or not private.room_member(rid) then perform private.room_need_mod(rid); end if;$n$],
    -- 3)
    ['public.room_channel_edit(uuid,text,boolean)',
     $o$perform private.room_need_mod(rid);$o$,
     $n$if private.room_need_mod(rid) <> 'head' and (select post_role from public.room_channels where id = p_channel) = 'head' then raise exception 'หัวข้อ "หัวห้องเท่านั้น" แก้ได้เฉพาะหัวห้อง' using errcode = '42501'; end if;$n$],
    ['public.room_channel_delete(uuid)',
     $o$perform private.room_need_mod(rid);$o$,
     $n$if private.room_need_mod(rid) <> 'head' and (select post_role from public.room_channels where id = p_channel) = 'head' then raise exception 'หัวข้อ "หัวห้องเท่านั้น" ลบได้เฉพาะหัวห้อง' using errcode = '42501'; end if;$n$],
    -- 4)
    ['public.room_chat_send(uuid,text,text,uuid,uuid[],boolean)',
     $o$(split_part(p_photo, '/', 1) <> rid::text or char_length(p_photo) > 200)$o$,
     $n$not private.room_photo_ok(rid, p_photo)$n$],
    ['public.room_card_add(uuid,text,text,date,text,text,text,text,text,text,uuid[])',
     $o$(split_part(p_photo, '/', 1) <> p_room::text or char_length(p_photo) > 200)$o$,
     $n$not private.room_photo_ok(p_room, p_photo)$n$],
    -- 5)
    ['public.room_card_vote(uuid,text)',
     $o$if c.created_by = me then raise exception 'โหวตการ์ดที่ตัวเองเพิ่มไม่ได้' using errcode = 'P0001'; end if;$o$,
     $n$if c.created_by = me then raise exception 'โหวตการ์ดที่ตัวเองเพิ่มไม่ได้' using errcode = 'P0001'; end if;
  if r not in ('head', 'mod') and exists (select 1 from public.room_members where room_id = c.room_id and user_id = me and muted_until > now()) then
    raise exception 'ตอนนี้ยังโหวตไม่ได้ (ถูกปิดสิทธิ์ชั่วคราว)' using errcode = 'P0001'; end if;$n$],
    -- 6)
    ['public.room_chat_react(uuid,text,boolean)',
     $o$if not private.room_member(m.room_id) then raise exception 'ไม่ได้อยู่ในห้องนี้' using errcode = '42501'; end if;$o$,
     $n$perform private.room_chat_room(m.channel_id);$n$],
    ['public.room_chat_edit(uuid,text)',
     $o$if not private.room_member(m.room_id) then raise exception 'ไม่ได้อยู่ในห้องนี้' using errcode = '42501'; end if;$o$,
     $n$perform private.room_chat_room(m.channel_id);$n$],
    -- 7) เอาออก = จำไว้ · ออกเองตอนถูกปิดสิทธิ์ = จำเวลาที่เหลือ · เข้าใหม่ = เช็ก + ใส่สิทธิ์ที่ค้างกลับ
    ['public.room_kick(uuid,uuid)',
     $o$delete from public.room_members where room_id = p_room and user_id = p_user;$o$,
     $n$insert into private.room_bans (room_id, user_id, banned_until, by) values (p_room, p_user, private.room_kick_until(p_room, p_user), (select auth.uid()))
    on conflict (room_id, user_id) do update set banned_until = excluded.banned_until, by = excluded.by, at = now();
  delete from public.room_members where room_id = p_room and user_id = p_user;$n$],
    ['public.room_leave(uuid)',
     $o$delete from public.room_members where room_id = p_room and user_id = me;$o$,
     $n$insert into private.room_bans (room_id, user_id, muted_until)
    select room_id, user_id, muted_until from public.room_members where room_id = p_room and user_id = me and muted_until > now()
    on conflict (room_id, user_id) do update set muted_until = excluded.muted_until, at = now();
  delete from public.room_members where room_id = p_room and user_id = me;$n$],
    ['public.room_join(text)',
     $o$if not exists (select 1 from public.room_members where room_id = r.id and user_id = me) then$o$,
     $n$if not exists (select 1 from public.room_members where room_id = r.id and user_id = me) then
    if exists (select 1 from private.room_bans b where b.room_id = r.id and b.user_id = me and b.banned_until > now()) then
      raise exception 'หัวห้องเอาคุณออกจากห้องนี้ ตอนนี้ยังเข้าใหม่ไม่ได้' using errcode = '42501'; end if;$n$],
    ['public.room_join(text)',
     $o$insert into public.room_members (room_id, user_id) values (r.id, me);$o$,
     $n$insert into public.room_members (room_id, user_id, muted_until)
      values (r.id, me, (select b.muted_until from private.room_bans b where b.room_id = r.id and b.user_id = me and b.muted_until > now()));
    delete from private.room_bans where room_id = r.id and user_id = me;$n$],
    -- 9) รายงานครบ 3 คน = ซ่อนอัตโนมัติ: นับเฉพาะคนที่อยู่ในห้องก่อนข้อความ/การ์ดนั้นโพสต์ (สมัคร 3 บัญชีเข้าห้องมาลบของใครก็ได้ไม่ได้แล้ว)
    --    + แอดมินกด "ปล่อยไว้/คืน" แล้ว คนเดิมกดรายงานซ้ำ ไม่เปิดเรื่องใหม่ (ไม่งั้นซ่อนซ้ำทันที)
    ['public.report_content(text,text,text,text)',
     $o$select count(distinct reporter) into n from public.content_reports where kind = p_kind and target_id = uid::text and status = 'open' and reporter is not null;$o$,
     $n$select count(distinct cr.reporter) into n from public.content_reports cr
    join public.room_members rm on rm.room_id = rid and rm.user_id = cr.reporter and rm.joined_at < coalesce((snap->>'at')::timestamptz, now())
    where cr.kind = p_kind and cr.target_id = uid::text and cr.status = 'open';$n$],
    ['public.report_content(text,text,text,text)',
     $o$status = 'open', created_at = now(), handled_at = null;$o$,
     $n$status = case when content_reports.status = 'dismissed' then 'dismissed' else 'open' end, created_at = now(),
        handled_at = case when content_reports.status = 'dismissed' then content_reports.handled_at end;$n$],
    -- 10) เดารหัสห้อง: เดิมยิงได้ไม่จำกัด → รหัสผิดเกิน 10 ครั้งใน 10 นาที = ล็อกบัญชีนั้น 10 นาที (ต่อบัญชีทีละคำขอ: ยิงซ้อน = ปฏิเสธทันที)
    --     ไม่ใช้ pg_sleep: แต่ละคำขอที่หลับถือ connection ไว้ · บัญชีฟรี 20 บัญชีวนยิง = connection เต็ม แอปค้างทั้งระบบ
    --     try-lock ไม่ใช่ lock รอ: คำขอซ้อนไม่ค้าง connection (ต่างจาก _care_ok ที่ทุกคนต่อคิวเดียวกัน)
    ['public.room_join(text)',
     $o$select * into r from public.rooms where code = upper(btrim(p_code));$o$,
     $n$if not pg_try_advisory_xact_lock(hashtextextended('room_join:' || me::text, 0)) then
    raise exception 'กำลังเข้าห้องอยู่ ลองอีกครั้งในอีกสักครู่' using errcode = 'P0001'; end if;
  if (select count(*) from private.room_join_fails f where f.user_id = me and f.at > now() - interval '10 minutes') >= 10 then
    raise exception 'ใส่รหัสผิดหลายครั้งเกินไป รอ 10 นาทีแล้วลองใหม่' using errcode = 'P0001'; end if;
  select * into r from public.rooms where code = upper(btrim(p_code));$n$],
    --     รหัสผิด: ไม่ raise (raise = rollback = จดไม่ได้ว่าผิด) → จดแล้วตอบ 404 + {code, message} เหมือน error ของ PostgREST ทุกอย่าง
    --     (PostgREST แปลง P0002 เป็น 404 อยู่แล้ว · response.status + return ปกติ = commit ตามเอกสาร PostgREST v12 "Response Status Code")
    ['public.room_join(text)',
     $o$if r.id is null then raise exception 'ไม่เจอห้องนี้ ลองเช็กรหัสอีกครั้ง' using errcode = 'P0002'; end if;$o$,
     $n$if r.id is null then
    delete from private.room_join_fails where user_id = me and at < now() - interval '1 day';
    insert into private.room_join_fails (user_id) values (me);
    perform set_config('response.status', '404', true);
    return jsonb_build_object('code', 'P0002', 'message', 'ไม่เจอห้องนี้ ลองเช็กรหัสอีกครั้ง', 'details', null, 'hint', null);
  end if;$n$],
    --     เข้าห้องพร้อมกันหลายคนตอนห้องใกล้เต็ม = เกิน 80 คนได้ → ล็อกห้องก่อนนับ
    ['public.room_join(text)',
     $o$if (select count(*) from public.room_members where room_id = r.id) >= 80$o$,
     $n$perform pg_advisory_xact_lock(hashtextextended('room:' || r.id::text, 0));
    if (select count(*) from public.room_members where room_id = r.id) >= 80$n$],
    --     รหัสใหม่สุ่มจากตัวสุ่มที่ปลอดภัย (random() เดาได้ถ้าเห็นผลลัพธ์มากพอ)
    ['private.room_code()',
     $o$substr(a, 1 + floor(random() * length(a))::int, 1)$o$,
     $n$substr(a, 1 + get_byte(uuid_send(gen_random_uuid()), 0) % 32, 1)$n$],
    -- 11) เครื่องรับแจ้งเตือน: รับเฉพาะบริการ push จริง · ลบได้เฉพาะเครื่องของตัวเอง
    ['public.push_subscribe(text,text,text,text,time without time zone)',
     $o$if not exists (select 1 from pg_catalog.pg_timezone_names where name = tz) then tz := 'Asia/Bangkok'; end if;$o$,
     $n$if not private.push_endpoint_ok(p_endpoint) then raise exception 'เบราว์เซอร์นี้ยังรับแจ้งเตือนของ SABAii ไม่ได้' using errcode = '22023'; end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = tz) then tz := 'Asia/Bangkok'; end if;$n$],
    ['public.push_unsubscribe(text)',
     $o$delete from public.push_subs where endpoint = p_endpoint;$o$,
     $n$delete from public.push_subs where endpoint = p_endpoint and user_id = (select auth.uid());$n$],
    -- 12) บล็อกแล้วยังเด้งแจ้งเตือนได้ผ่านการ์ดห้อง (การ์ดใหม่ · มอบงานให้) → ไม่ส่งถ้าคนใดคนหนึ่งบล็อกอีกคน
    ['public.push_room_due(timestamp with time zone)',
     $o$where m.notify = 'all' and c.created_by is distinct from m.user_id$o$,
     $n$where m.notify = 'all' and c.created_by is distinct from m.user_id and not private.blocked_pair(c.created_by, m.user_id)$n$],
    ['public.push_room_due(timestamp with time zone)',
     $o$and o.by is distinct from o.user_id and o.at >$o$,
     $n$and o.by is distinct from o.user_id and not private.blocked_pair(o.by, o.user_id) and o.at >$n$],
    -- 14) การ์ดที่เพื่อน 2 คนยืนยันแล้ว คนเพิ่มแก้ชื่อ/วันส่งได้เงียบ ๆ → งานส่วนตัวของทุกคนที่รับการ์ดไปเปลี่ยนตาม (เลื่อนวันส่งเพื่อนได้)
    --     → ห้องที่ต้องยืนยัน: การ์ดที่ยืนยันแล้ว เปลี่ยนชื่อ/วันได้เฉพาะหัวห้อง ผู้ดูแล คนจด (ไม่ย้อนเป็น "รอยืนยัน" เพราะรอยืนยันเกิน 2 วันหายจากห้อง)
    ['public.room_card_edit(uuid,text,text,date,text,text)',
     $o$if st = 'pending' and r not in ('head', 'mod') and (t is distinct from old_t or p_due is distinct from old_d) then$o$,
     $n$if st = 'live' and r not in ('head', 'mod', 'scribe') and (t is distinct from old_t or p_due is distinct from old_d)
     and (select kind from public.rooms where id = rid) is distinct from 'group' then
    raise exception 'การ์ดที่เพื่อนยืนยันแล้ว เปลี่ยนชื่อหรือวันส่งได้เฉพาะหัวห้อง ผู้ดูแล หรือคนจด' using errcode = '42501'; end if;
  if st = 'pending' and r not in ('head', 'mod') and (t is distinct from old_t or p_due is distinct from old_d) then$n$],
    -- 13) หน้าสมุดหน้าเดียวใหญ่ไม่จำกัด → ไม่เกิน 8 MB (รูปไม่ได้อยู่ในนี้ อยู่ใน Storage · เส้นปากกาล้วนไม่ถึง)
    ['public.sync_page_write(text,bigint,uuid,jsonb,jsonb,jsonb)',
     $o$raise exception 'invalid page' using errcode = '22023';
  end if;$o$,
     $n$raise exception 'invalid page' using errcode = '22023';
  end if;
  if pg_column_size(p_body) > 8 * 1024 * 1024 or pg_column_size(p_data) > 256 * 1024 then
    raise exception 'หน้านี้ใหญ่เกินไป' using errcode = '54000';
  end if;$n$],
    -- 15) ลบบัญชีตอนเป็นคนสุดท้ายในห้อง → ลบห้องด้วย (เดิมห้องค้างพร้อมรหัสเดิม คนถัดไปที่ใส่รหัสได้เป็นหัวห้องและเห็นประวัติทั้งหมด)
    ['public.delete_my_account(text)',
     $o$delete from auth.users where id = uid;$o$,
     $n$delete from public.rooms r where exists (select 1 from public.room_members m where m.room_id = r.id and m.user_id = uid)
    and not exists (select 1 from public.room_members m where m.room_id = r.id and m.user_id <> uid);
  delete from auth.users where id = uid;$n$],
    -- 16) สร้างห้องพร้อมกันหลายคำขอ = เกิน 10 ห้องได้ → ใช้ล็อกเดียวกับเข้าห้อง (นับเพดานเดียวกัน)
    ['public.room_create(text,text)',
     $o$if (select count(*) from public.room_members where user_id = me) >= 10 then$o$,
     $n$if not pg_try_advisory_xact_lock(hashtextextended('room_join:' || me::text, 0)) then
    raise exception 'กำลังเข้าห้องอยู่ ลองอีกครั้งในอีกสักครู่' using errcode = 'P0001'; end if;
  if (select count(*) from public.room_members where user_id = me) >= 10 then$n$]
  ];
  defs jsonb := '{}';
  fn text; def text; i int;
begin
  for i in 1 .. array_length(edits, 1) loop
    fn := edits[i][1];
    def := coalesce(defs->>fn, pg_get_functiondef(fn::regprocedure));
    if position(edits[i][3] in def) > 0 then continue; end if; -- แก้ไปแล้ว (รันซ้ำ)
    if position(edits[i][2] in def) = 0 then raise exception 'migration 0027: ไม่เจอข้อความเดิมใน % (แก้ข้อ %)', fn, i; end if;
    defs := defs || jsonb_build_object(fn, replace(def, edits[i][2], edits[i][3]));
  end loop;
  for fn in select jsonb_object_keys(defs) loop execute defs->>fn; end loop;
end $mig$;
