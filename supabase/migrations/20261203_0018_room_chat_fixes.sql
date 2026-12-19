-- 0.35.1 แก้แชทของห้อง (จากการตรวจรอบสอง 3 ธ.ค. 2026 · ลองใน DB จริงแบบ rollback ก่อน apply)
--   1) ถูกปิดสิทธิ์แล้วยังโพสต์ได้ด้วยการแก้ข้อความเก่า (และแก้ในช่องที่ล็อกแล้วได้) → แก้ไม่ได้ ยกเว้นหัวห้อง/ผู้ดูแล
--   2) แชทใต้การ์ดที่ถูกซ่อน/หมดอายุยังขึ้นให้ทุกคน (ชื่อ = หัวข้อการ์ดที่ซ่อน) และนับยังไม่อ่านค้างตลอด → ซ่อนตามการ์ด
--      (หัวห้อง/ผู้ดูแลยังเห็น — ใช้ตัดสินการ์ดที่ถูกซ่อน)
--   3) ลบข้อความที่มีรูป → ไฟล์ยังอยู่ ทุกคนในห้องยังเปิดได้ และไม่มีใครลบได้ → เจ้าของรูป/หัวห้อง/ผู้ดูแล ลบไฟล์ได้ (แอปลบตอนลบข้อความ)
--   4) ถูกปิดสิทธิ์แล้วกลายเป็นหัวห้องเอง (หัวห้องเดิมออก) → ส่งข้อความไม่ได้ และไม่มีใครเปิดให้ได้ → ปิดสิทธิ์ไม่มีผลกับหัวห้อง/ผู้ดูแล
--   5) ส่งพร้อมกันหลายสายหลุดเพดาน 20 ข้อความ/นาที → ต่อคิวต่อคน
--   6) รีแอคชันเป็นข้อความอะไรก็ได้ (ด่าใต้ข้อความคนอื่นได้) → เฉพาะอีโมจิที่แอปมีให้กด
--   7) ฟังก์ชันช่วยใน private ไม่ต้องให้ authenticated เรียกตรง

-- ---------- ตัวช่วย ----------
-- ช่องของการ์ดแสดงเมื่อการ์ดยังแสดงในห้อง (live / รอยืนยันไม่เกิน 2 วัน) · หัวห้อง/ผู้ดูแลเห็นเสมอ · ช่องทั่วไป (ไม่มีการ์ด) เห็นเสมอ
create or replace function private.room_chat_visible(p_card uuid, p_room uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_card is null
    or exists (select 1 from public.room_cards k where k.id = p_card
               and (k.state = 'live' or (k.state = 'pending' and k.created_at > now() - interval '2 days')))
    or private.room_role(p_room) in ('head', 'mod');
$$;
revoke all on function private.room_chat_visible(uuid, uuid) from public, anon, authenticated;

-- หัวห้อง/ผู้ดูแลของห้องจากชื่อโฟลเดอร์รูป (ชื่อผิดรูป = ไม่ใช่)
create or replace function private.room_mod_folder(p_name text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare rid uuid;
begin
  begin rid := split_part(p_name, '/', 1)::uuid; exception when others then return false; end;
  return coalesce(private.room_role(rid) in ('head', 'mod'), false);
end $$;
revoke all on function private.room_mod_folder(text) from public, anon;
grant execute on function private.room_mod_folder(text) to authenticated;

-- 3) ลบรูปในห้อง: เจ้าของไฟล์ (ยังอยู่ในห้อง) หรือหัวห้อง/ผู้ดูแลของห้องนั้น
drop policy if exists "room-photos: delete own or mod" on storage.objects;
create policy "room-photos: delete own or mod" on storage.objects for delete to authenticated
  using (bucket_id = 'room-photos' and (
    (owner_id = (select auth.uid())::text and private.room_member_folder(name)) or private.room_mod_folder(name)));

-- ---------- แก้เฉพาะจุดในฟังก์ชันเดิม (หาข้อความเดิมไม่เจอ = หยุด migration) ----------
do $mig$
declare
  edits text[][] := array[
    -- 2) ช่องของการ์ดที่ซ่อน/หมดอายุ: ไม่อยู่ในรายการ · ไม่นับยังไม่อ่าน · เปิด/ส่งไม่ได้
    ['public.room_chat_channels(uuid)',
     $o$from public.room_channels c where c.room_id = p_room);$o$,
     $n$from public.room_channels c where c.room_id = p_room and private.room_chat_visible(c.card_id, p_room));$n$],
    ['public.room_chat_unread()',
     $o$    join public.room_channels c on c.room_id = mb.room_id
$o$,
     $n$    join public.room_channels c on c.room_id = mb.room_id and private.room_chat_visible(c.card_id, mb.room_id)
$n$],
    ['private.room_chat_room(uuid)',
     $o$  if not private.room_member(rid) then raise exception 'ไม่ได้อยู่ในห้องนี้' using errcode = '42501'; end if;
  return rid;$o$,
     $n$  if not private.room_member(rid) then raise exception 'ไม่ได้อยู่ในห้องนี้' using errcode = '42501'; end if;
  if not private.room_chat_visible((select card_id from public.room_channels where id = p_channel), rid) then
    raise exception 'ไม่เจอช่องนี้' using errcode = 'P0002'; end if;
  return rid;$n$],
    -- 1) แก้ข้อความ: ถูกปิดสิทธิ์ / ช่องล็อก = แก้ไม่ได้ (ยกเว้นหัวห้อง/ผู้ดูแล)
    ['public.room_chat_edit(uuid,text)',
     $o$  if not private.room_member(m.room_id) then raise exception 'ไม่ได้อยู่ในห้องนี้' using errcode = '42501'; end if;
$o$,
     $n$  if not private.room_member(m.room_id) then raise exception 'ไม่ได้อยู่ในห้องนี้' using errcode = '42501'; end if;
  if private.room_role(m.room_id) not in ('head', 'mod') and (
       exists (select 1 from public.room_members where room_id = m.room_id and user_id = m.user_id and muted_until > now())
       or coalesce((select locked from public.room_channels where id = m.channel_id), false)) then
    raise exception 'ตอนนี้แก้ข้อความไม่ได้' using errcode = 'P0001'; end if;
$n$],
    -- 4) ปิดสิทธิ์ไม่มีผลกับหัวห้อง/ผู้ดูแล
    ['public.room_chat_send(uuid,text,text,uuid,uuid[],boolean)',
     $o$  if exists (select 1 from public.room_members where room_id = rid and user_id = me and muted_until > now()) then$o$,
     $n$  if r not in ('head', 'mod') and exists (select 1 from public.room_members where room_id = rid and user_id = me and muted_until > now()) then$n$],
    -- 5) นับเพดานส่งทีละคำขอต่อคน (ไม่ให้ส่งพร้อมกันแล้วหลุด)
    ['public.room_chat_send(uuid,text,text,uuid,uuid[],boolean)',
     $o$  if (select count(*) from public.room_messages where user_id = me and created_at > now() - interval '1 minute') >= 20 then$o$,
     $n$  perform pg_advisory_xact_lock(hashtext('room_chat_send:' || me::text));
  if (select count(*) from public.room_messages where user_id = me and created_at > now() - interval '1 minute') >= 20 then$n$],
    -- 6) รีแอคชัน = อีโมจิที่แอปมีให้กด (src/features/chat.js QUICK)
    ['public.room_chat_react(uuid,text,boolean)',
     $o$  if char_length(coalesce(p_emoji, '')) not between 1 and 16 then raise exception 'อีโมจิไม่ถูกต้อง' using errcode = 'P0001'; end if;$o$,
     $n$  if not (coalesce(p_emoji, '') = any (array['👍', '❤️', '😂', '😮', '😢', '🔥', '✅', '🙏'])) then raise exception 'อีโมจิไม่ถูกต้อง' using errcode = 'P0001'; end if;$n$]
  ];
  defs jsonb := '{}';
  fn text; def text; i int;
begin
  for i in 1 .. array_length(edits, 1) loop
    fn := edits[i][1];
    def := coalesce(defs->>fn, pg_get_functiondef(fn::regprocedure));
    if position(edits[i][2] in def) = 0 then raise exception 'migration 0018: ไม่เจอข้อความเดิมใน % (แก้ข้อ %)', fn, i; end if;
    defs := defs || jsonb_build_object(fn, replace(def, edits[i][2], edits[i][3]));
  end loop;
  for fn in select jsonb_object_keys(defs) loop execute defs->>fn; end loop;
end $mig$;

-- 7) ตัวช่วยที่ฟังก์ชันหลัก (security definer) เรียกเอง — ไม่ต้องเปิดให้ผู้ใช้เรียกตรง
revoke execute on function private.room_chat_room(uuid) from authenticated;
revoke execute on function private.room_chat_json(public.room_messages) from authenticated;
