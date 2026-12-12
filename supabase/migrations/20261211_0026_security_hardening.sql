-- SABAii: ตรวจความปลอดภัยฝั่งเซิร์ฟเวอร์ 11 ธ.ค. 2026 — แก้หลายจุดในไฟล์เดียว (ทดสอบด้วยการ replay migration ทั้งชุดในเครื่อง)
--   1  push_subscribe   รับเฉพาะ endpoint ของบริการ push จริง (FCM · Mozilla · Apple · Windows) · คนละไม่เกิน 10 เครื่อง (เกิน = ลบเก่าสุด)
--                       (หมายเหตุ: endpoint ซ้ำ = ย้ายไปเป็นของคนที่เรียก — ยอมได้เพราะ endpoint เป็นความลับของเครื่องนั้น)
--   3  avatar_url       รูปโปรไฟล์ต้องมาจาก Google / Facebook / Storage ของโปรเจกต์เท่านั้น (กันลิงก์รูปดัก IP เด็กที่เปิดดู) · ค่าเดิมที่ไม่ผ่าน = ล้าง
--   4  report_content   ซ่อนอัตโนมัติเมื่อมี "คนรายงานที่น่าเชื่อถือ" ครบ 3 คน: บัญชีอายุ ≥ 3 วัน และ (ข้อความ/การ์ด) อยู่ในห้องก่อนเนื้อหานั้นถูกโพสต์
--                       → สมัครบัญชีทิ้ง 3 บัญชีแล้วเข้าห้องมากดรายงาน ซ่อนของใครไม่ได้อีก · รายงานทุกอันยังเข้าคิวผู้ดูแลระบบตามเดิม
--   5  ปิดสิทธิ์        ออกห้อง/ถูกเอาออกแล้วเข้าใหม่ = ปิดสิทธิ์เดิมยังอยู่ (private.room_mutes เก็บไว้ระหว่างที่ไม่ได้อยู่ห้อง)
--   6  room_join        ใส่รหัสผิดได้ไม่เกิน 20 ครั้ง/ชม./คน (กันเดารหัสห้อง)
--   7  room_channel_edit/delete  ผู้ดูแลแก้/ลบหัวข้อ "หัวห้องเท่านั้น" ไม่ได้ (เดิมส่ง p_locked=false แล้วทริกเกอร์เปลี่ยนเป็น all ได้)
--   8  room_chat_unread ไม่นับที่คุยใต้การ์ด (ให้ตรงกับเลขในห้อง chatRow/chatInfo)
--  10  room_chat_edit   ถูกปิดสิทธิ์ = แก้ข้อความไม่ได้ (เหมือน room_card_edit)
--  11  ข้อตกลง         room_chat_send · room_card_add · note_share ต้องยอมรับข้อตกลงรุ่นปัจจุบันแล้ว (profiles.terms_version ≥ '2026-12-03')
--  12  หัวห้อง          head กลายเป็น null (หัวห้องลบบัญชี) → ตั้งผู้ดูแลที่อยู่นานสุด ไม่มีก็สมาชิกที่อยู่นานสุด · ห้องที่ไม่มีหัวอยู่แล้ว = ตั้งให้
--  13  สมุด             notebook_page_receipts ล้างเก่าตอนเขียน (เกิน 30 วัน หรือเกิน 100 ใบต่อหน้า) · เนื้อหาหน้าไม่เกิน 5 MB
--  14  user_find        ค้นได้เมื่อพิมพ์ ≥ 3 ตัว (ชื่อผู้ใช้สั้นสุด 3 ตัวอยู่แล้ว) · คนละไม่เกิน 120 ครั้ง / 10 นาที
--   9  private.room_mod_folder อยู่ใน 20261203_0018b_room_mod_folder.sql (ต้องมาก่อน 0019)
-- จุดที่แก้ในฟังก์ชันยาว ใช้วิธีเดิมของ repo: หาข้อความเดิมไม่เจอ = หยุด migration (กันทับของที่ฐานจริงต่างจาก repo)

-- ================================================================ 1) push_subscribe
create or replace function private.push_endpoint_ok(p text)
returns boolean language sql immutable set search_path = '' as $$
  select p is not null and char_length(p) < 1000 and p ~ ('^https://(fcm\.googleapis\.com|android\.googleapis\.com|updates\.push\.services\.mozilla\.com'
    || '|web\.push\.apple\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)/[^\s]*$');
$$;
revoke all on function private.push_endpoint_ok(text) from public, anon, authenticated;

delete from public.push_subs where not private.push_endpoint_ok(endpoint);
delete from public.push_subs ps using (
  select endpoint, row_number() over (partition by user_id order by updated_at desc, created_at desc) as n from public.push_subs) x
where x.endpoint = ps.endpoint and x.n > 10;
alter table public.push_subs drop constraint if exists push_subs_endpoint_host;
alter table public.push_subs add constraint push_subs_endpoint_host check (private.push_endpoint_ok(endpoint));

create or replace function public.push_subscribe(p_endpoint text, p_p256dh text, p_auth text, p_tz text default 'Asia/Bangkok', p_remind_at time default '19:00')
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); tz text := coalesce(p_tz, 'Asia/Bangkok');
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if not private.push_endpoint_ok(p_endpoint) then raise exception 'บริการแจ้งเตือนนี้ใช้ไม่ได้' using errcode = '22023'; end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = tz) then tz := 'Asia/Bangkok'; end if;
  perform pg_advisory_xact_lock(hashtext('push_subscribe:' || uid::text));
  -- endpoint เดิม = ย้ายมาเป็นของบัญชีที่เรียก (เปลี่ยนบัญชีในเครื่องเดิม) — endpoint เป็นความลับของเครื่อง เดาของคนอื่นไม่ได้
  insert into public.push_subs (endpoint, user_id, p256dh, auth, tz, remind_at)
  values (p_endpoint, uid, p_p256dh, p_auth, tz, coalesce(p_remind_at, '19:00'))
  on conflict (endpoint) do update set user_id = uid, p256dh = excluded.p256dh, auth = excluded.auth,
    tz = excluded.tz, remind_at = excluded.remind_at, updated_at = now(),
    last_sent = case when public.push_subs.remind_at = excluded.remind_at then public.push_subs.last_sent end;
  -- คนละไม่เกิน 10 เครื่อง: เกิน = ลบเครื่องที่ไม่ได้อัปเดตนานสุด
  delete from public.push_subs ps where ps.user_id = uid and ps.endpoint in (
    select x.endpoint from public.push_subs x where x.user_id = uid and x.endpoint <> p_endpoint
    order by x.updated_at desc, x.created_at desc offset 9);
end $$;
revoke all on function public.push_subscribe(text, text, text, text, time) from public, anon;
grant execute on function public.push_subscribe(text, text, text, text, time) to authenticated;

-- ================================================================ 3) avatar_url
create or replace function private.avatar_ok(p text)
returns boolean language sql immutable set search_path = '' as $$
  select p is null or (char_length(p) < 1000 and p ~ ('^https://(lh[0-9]{1,2}\.googleusercontent\.com|platform-lookaside\.fbsbx\.com|graph\.facebook\.com'
    || '|scontent[a-z0-9.-]*\.fbcdn\.net|mojdvfzalfemenpxsoub\.supabase\.co/storage/v1)/[^\s]*$'));
$$;
revoke all on function private.avatar_ok(text) from public, anon;
grant execute on function private.avatar_ok(text) to authenticated;

-- รูปจากผู้ให้บริการตอนสมัคร/เข้าสู่ระบบ: ไม่ผ่าน = ไม่ใส่ (ไม่ให้ทริกเกอร์ auth.users ล้ม)
create or replace function private.meta_avatar(meta jsonb)
returns text language sql immutable set search_path = '' as $$
  select case when u ~ '^https://' and char_length(u) < 1000 and private.avatar_ok(u) then u end
  from (select coalesce(meta->>'avatar_url', meta->>'picture') as u) x;
$$;

update public.profiles set avatar_url = null where not private.avatar_ok(avatar_url);
alter table public.profiles drop constraint if exists profiles_avatar_host;
alter table public.profiles add constraint profiles_avatar_host check (private.avatar_ok(avatar_url));

-- ================================================================ 4) report_content (ซ่อนอัตโนมัติ = นับเฉพาะคนรายงานที่น่าเชื่อถือ)
create or replace function public.report_content(p_kind text, p_id text, p_reason text, p_details text default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); uid uuid; tgt uuid; rid uuid; snap jsonb; n int; posted timestamptz;
begin
  if me is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if p_kind not in ('message', 'card', 'note', 'profile') then raise exception 'ชนิดไม่ถูกต้อง' using errcode = 'P0001'; end if;
  if p_reason not in ('spam', 'bully', 'sexual', 'violence', 'hate', 'self_harm', 'other') then raise exception 'เลือกเหตุผลก่อน' using errcode = 'P0001'; end if;
  begin uid := p_id::uuid; exception when others then raise exception 'ไม่เจอสิ่งที่จะรายงาน' using errcode = 'P0002'; end;
  perform pg_advisory_xact_lock(hashtext('report_content:' || me::text));
  if (select count(*) from public.content_reports where reporter = me and created_at > now() - interval '1 day') >= 30 then
    raise exception 'วันนี้รายงานครบ 30 ครั้งแล้ว ลองใหม่พรุ่งนี้' using errcode = 'P0001'; end if;

  if p_kind = 'message' then
    select m.user_id, m.room_id, m.created_at, jsonb_build_object('body', m.body, 'photo', m.photo, 'channel', m.channel_id, 'at', m.created_at, 'edited_at', m.edited_at)
      into tgt, rid, posted, snap from public.room_messages m where m.id = uid;
    if rid is null or not private.room_member(rid) then raise exception 'ไม่เจอสิ่งที่จะรายงาน' using errcode = 'P0002'; end if;
  elsif p_kind = 'card' then
    select c.created_by, c.room_id, c.created_at, jsonb_build_object('title', c.title, 'subject', c.subject, 'photo', c.photo, 'source', c.source, 'due_date', c.due_date, 'at', c.created_at)
      into tgt, rid, posted, snap from public.room_cards c where c.id = uid;
    if rid is null or not private.room_member(rid) then raise exception 'ไม่เจอสิ่งที่จะรายงาน' using errcode = 'P0002'; end if;
  elsif p_kind = 'note' then
    select s.owner, jsonb_build_object('kind', s.kind, 'body', s.body, 'title', s.title, 'subject', s.subject, 'file', s.owner || '/' || s.attachment_id, 'at', s.created_at)
      into tgt, snap from public.shared_notes s where s.id = uid;
    if tgt is null or not private.can_view(tgt) then raise exception 'ไม่เจอสิ่งที่จะรายงาน' using errcode = 'P0002'; end if;
  else
    select p.id, jsonb_build_object('name', p.display_name, 'username', p.username, 'bio', p.bio, 'avatar', p.avatar_url)
      into tgt, snap from public.profiles p where p.id = uid;
    if tgt is null then raise exception 'ไม่เจอสิ่งที่จะรายงาน' using errcode = 'P0002'; end if;
  end if;
  if tgt = me then raise exception 'รายงานของตัวเองไม่ได้' using errcode = 'P0001'; end if;

  insert into public.content_reports (reporter, target_user, kind, target_id, room_id, reason, details, snapshot)
  values (me, tgt, p_kind, uid::text, rid, p_reason, nullif(left(btrim(coalesce(p_details, '')), 500), ''), snap)
  on conflict (reporter, kind, target_id) do update
    set reason = excluded.reason, details = excluded.details, snapshot = excluded.snapshot, status = 'open', created_at = now(), handled_at = null;

  -- ข้อความ/การ์ด: คนรายงานที่น่าเชื่อถือครบ 3 คน → ซ่อนไว้ก่อนผู้ดูแลระบบตรวจ
  --   น่าเชื่อถือ = บัญชีสมัครมาแล้ว ≥ 3 วัน และยังอยู่ในห้อง โดยเข้าห้องก่อนเนื้อหานี้ถูกโพสต์
  n := 0;
  if p_kind in ('message', 'card') then
    select count(distinct cr.reporter) into n
    from public.content_reports cr
    join public.profiles p on p.id = cr.reporter and p.created_at <= now() - interval '3 days'
    join public.room_members m on m.room_id = rid and m.user_id = cr.reporter and m.joined_at <= posted
    where cr.kind = p_kind and cr.target_id = uid::text and cr.status = 'open';
    if n >= 3 then
      if p_kind = 'message' then update public.room_messages set deleted_at = now() where id = uid and deleted_at is null;
      else update public.room_cards set state = 'hidden' where id = uid and state <> 'hidden'; end if;
    end if;
  end if;
  return jsonb_build_object('ok', true, 'user', tgt, 'hidden', n >= 3);
end $$;
revoke all on function public.report_content(text, text, text, text) from public, anon;
grant execute on function public.report_content(text, text, text, text) to authenticated;

-- ================================================================ 5) ปิดสิทธิ์ติดตัวแม้ออกแล้วเข้าห้องใหม่
create table if not exists private.room_mutes (
  room_id  uuid        not null references public.rooms (id) on delete cascade,
  user_id  uuid        not null references auth.users (id) on delete cascade,
  until    timestamptz not null,
  primary key (room_id, user_id)
);
comment on table private.room_mutes is 'SABAii: room mutes of people who left/were removed while muted; re-applied when they join again.';
revoke all on private.room_mutes from public, anon, authenticated;

create or replace function private.room_mute_stash()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- ห้องถูกลบ/บัญชีถูกลบ (cascade) = ไม่ต้องเก็บ
  if old.muted_until > now() and exists (select 1 from public.rooms where id = old.room_id)
     and exists (select 1 from auth.users where id = old.user_id) then
    insert into private.room_mutes (room_id, user_id, until) values (old.room_id, old.user_id, old.muted_until)
      on conflict (room_id, user_id) do update set until = greatest(private.room_mutes.until, excluded.until);
  end if;
  return old;
end $$;
create or replace function private.room_mute_restore()
returns trigger language plpgsql security definer set search_path = '' as $$
declare t timestamptz;
begin
  delete from private.room_mutes where room_id = new.room_id and user_id = new.user_id returning until into t;
  if t > now() then new.muted_until := greatest(coalesce(new.muted_until, t), t); end if;
  return new;
end $$;
revoke all on function private.room_mute_stash(), private.room_mute_restore() from public, anon, authenticated;
drop trigger if exists room_members_mute_stash on public.room_members;
create trigger room_members_mute_stash before delete on public.room_members for each row execute function private.room_mute_stash();
drop trigger if exists room_members_mute_restore on public.room_members;
create trigger room_members_mute_restore before insert on public.room_members for each row execute function private.room_mute_restore();
select cron.unschedule('sabaii-purge-room-mutes') where exists (select 1 from cron.job where jobname = 'sabaii-purge-room-mutes');
select cron.schedule('sabaii-purge-room-mutes', '29 20 * * *', $$delete from private.room_mutes where until < now()$$);

-- ================================================================ 6) room_join: เดารหัสไม่ได้
--   รหัสผิด = จดไว้ แล้ว "ตอบ error แบบไม่ rollback" (PostgREST: response.status 404 + {"message": ...} → แอปขึ้นข้อความเดิม)
--   เพราะถ้า raise exception การจดจะถูก rollback ไปด้วย · ผิดครบ 20 ครั้งใน 1 ชม. = เข้าห้องด้วยรหัสไม่ได้จนกว่าจะครบชั่วโมง
create table if not exists private.room_join_fails (
  user_id  uuid        not null references auth.users (id) on delete cascade,
  at       timestamptz not null default now()
);
create index if not exists room_join_fails_user on private.room_join_fails (user_id, at);
revoke all on private.room_join_fails from public, anon, authenticated;

create or replace function public.room_join(p_code text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); r public.rooms;
begin
  if me is null then raise exception 'not signed in' using errcode = '28000'; end if;
  perform pg_advisory_xact_lock(hashtext('room_join:' || me::text));
  if (select count(*) from private.room_join_fails where user_id = me and at > now() - interval '1 hour') >= 20 then
    raise exception 'ใส่รหัสผิดหลายครั้งเกินไป รอสักชั่วโมงแล้วลองใหม่ หรือขอลิงก์ชวนจากเพื่อน' using errcode = 'P0001'; end if;
  select * into r from public.rooms where code = upper(btrim(coalesce(p_code, '')));
  if r.id is null then
    delete from private.room_join_fails where user_id = me and at < now() - interval '1 hour';
    insert into private.room_join_fails (user_id) values (me);
    perform set_config('response.status', '404', true);
    return jsonb_build_object('message', 'ไม่เจอห้องนี้ ลองเช็กรหัสอีกครั้ง', 'code', 'room_not_found');
  end if;
  if not exists (select 1 from public.room_members where room_id = r.id and user_id = me) then
    if (select count(*) from public.room_members where user_id = me) >= 10 then raise exception 'อยู่ได้สูงสุด 10 ห้อง' using errcode = 'P0001'; end if;
    if (select count(*) from public.room_members where room_id = r.id) >= 80 then raise exception 'ห้องนี้เต็มแล้ว (80 คน)' using errcode = 'P0001'; end if;
    insert into public.room_members (room_id, user_id) values (r.id, me);
  end if;
  return jsonb_build_object('id', r.id, 'name', r.name, 'code', r.code, 'members', (select count(*) from public.room_members where room_id = r.id));
end $$;
revoke all on function public.room_join(text) from public, anon;
grant execute on function public.room_join(text) to authenticated;

-- ================================================================ 7) หัวข้อ "หัวห้องเท่านั้น": ผู้ดูแลแก้/ลบไม่ได้
create or replace function public.room_channel_edit(p_channel uuid, p_name text, p_locked boolean)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare rid uuid := private.room_chat_room(p_channel); r text;
begin
  r := private.room_need_mod(rid);
  if r <> 'head' and (select post_role from public.room_channels where id = p_channel) = 'head' then
    raise exception 'หัวข้อ "หัวห้องเท่านั้น" แก้ได้เฉพาะหัวห้อง' using errcode = '42501'; end if;
  update public.room_channels set name = btrim(regexp_replace(p_name, '^#+', '')), locked = coalesce(p_locked, locked) where id = p_channel;
end $$;

-- ================================================================ 11) ข้อตกลงการใช้งาน (รุ่นเดียวกับ TERMS_VERSION ใน src/features/safety.js)
create or replace function private.terms_ok(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select p.terms_version >= '2026-12-03' from public.profiles p where p.id = p_user), false);
$$;
revoke all on function private.terms_ok(uuid) from public, anon;
grant execute on function private.terms_ok(uuid) to authenticated;

-- ================================================================ 12) หัวห้องหาย (ลบบัญชี) → ตั้งคนใหม่ทันที
-- หัวห้องตัวจริง: head ที่ยังอยู่ในห้อง ไม่งั้นผู้ดูแลที่อยู่นานสุด ไม่งั้นสมาชิกที่อยู่นานสุด
create or replace function private.room_head_id(p_room uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select r.head from public.rooms r where r.id = p_room and exists (select 1 from public.room_members m where m.room_id = r.id and m.user_id = r.head)),
    (select m.user_id from public.room_members m where m.room_id = p_room order by (m.role = 'mod') desc, m.joined_at limit 1));
$$;

create or replace function private.room_head_fill()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.head is null then
    select m.user_id into new.head from public.room_members m join auth.users u on u.id = m.user_id
      where m.room_id = new.id and m.user_id is distinct from old.head
      order by (m.role = 'mod') desc, m.joined_at limit 1;
    if new.head is not null then
      update public.room_members set muted_until = null where room_id = new.id and user_id = new.head;
    end if;
  end if;
  return new;
end $$;
revoke all on function private.room_head_fill() from public, anon, authenticated;
drop trigger if exists rooms_head_fill on public.rooms;
create trigger rooms_head_fill before update of head on public.rooms
  for each row when (new.head is null) execute function private.room_head_fill();

update public.rooms r set head = x.user_id
from (select distinct on (m.room_id) m.room_id, m.user_id from public.room_members m
      order by m.room_id, (m.role = 'mod') desc, m.joined_at) x
where x.room_id = r.id and (r.head is null or not exists (select 1 from public.room_members m where m.room_id = r.id and m.user_id = r.head));

-- ================================================================ 13) สมุด: ใบรับเก่า + ขนาดหน้า
alter table private.notebook_page_receipts add column if not exists created_at timestamptz not null default now();
create index if not exists notebook_page_receipts_page on private.notebook_page_receipts (user_id, page_id, revision desc);
delete from private.notebook_page_receipts r using (
  select user_id, mutation, row_number() over (partition by user_id, page_id order by revision desc) as n from private.notebook_page_receipts) x
where x.user_id = r.user_id and x.mutation = r.mutation and x.n > 100;
alter table private.notebook_page_bodies drop constraint if exists notebook_page_bodies_size;
alter table private.notebook_page_bodies add constraint notebook_page_bodies_size
  check (octet_length(body::text) <= 5242880 and (legacy_body is null or octet_length(legacy_body::text) <= 5242880)) not valid;

-- ================================================================ 14) user_find
create table if not exists private.user_find_hits (
  user_id  uuid        not null references auth.users (id) on delete cascade,
  at       timestamptz not null default now()
);
create index if not exists user_find_hits_user on private.user_find_hits (user_id, at);
revoke all on private.user_find_hits from public, anon, authenticated;

create or replace function public.user_find(p_q text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); q text := lower(btrim(ltrim(btrim(coalesce(p_q, '')), '@')));
begin
  if me is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if char_length(q) < 3 then return '[]'::jsonb; end if;   -- ชื่อผู้ใช้สั้นสุด 3 ตัว · พิมพ์ 1–2 ตัว = ยังไม่ค้น (กันไล่ดูรายชื่อทั้งหมด)
  if (select count(*) from private.user_find_hits where user_id = me and at > now() - interval '10 minutes') >= 120 then
    raise exception 'ค้นบ่อยเกินไป รอสักครู่แล้วลองใหม่' using errcode = 'P0001'; end if;
  delete from private.user_find_hits where user_id = me and at < now() - interval '10 minutes';
  insert into private.user_find_hits (user_id) values (me);
  return (select coalesce(jsonb_agg(private.person(p.id) || jsonb_build_object('relation', private.relation(p.id)) order by p.username = q desc, p.username), '[]'::jsonb)
    from (select id, username from public.profiles
          where username like replace(replace(replace(q, '\', '\\'), '_', '\_'), '%', '\%') || '%'
            and not private.blocked_pair(id, me)
          order by username = q desc, username limit 10) p);
end $$;
revoke all on function public.user_find(text) from public, anon;
grant execute on function public.user_find(text) to authenticated;

-- ================================================================ แก้เฉพาะจุด (หาข้อความเดิมไม่เจอ = หยุด migration)
do $mig$
declare
  edits text[][] := array[
    -- 7) ลบหัวข้อ "หัวห้องเท่านั้น" ได้เฉพาะหัวห้อง
    ['public.room_channel_delete(uuid)',
     $o$  perform private.room_need_mod(rid);$o$,
     $n$  if private.room_need_mod(rid) <> 'head' and (select post_role from public.room_channels where id = p_channel) = 'head' then
    raise exception 'หัวข้อ "หัวห้องเท่านั้น" ลบได้เฉพาะหัวห้อง' using errcode = '42501'; end if;$n$],
    -- 8) เลขยังไม่อ่านบนชิปห้อง = แชทของห้องเท่านั้น (ไม่รวมที่คุยใต้การ์ด)
    ['public.room_chat_unread()',
     $o$join public.room_channels c on c.room_id = mb.room_id$o$,
     $n$join public.room_channels c on c.room_id = mb.room_id and c.card_id is null$n$],
    -- 10) ถูกปิดสิทธิ์ = แก้ข้อความไม่ได้
    ['public.room_chat_edit(uuid,text)',
     $o$  if not private.room_member(m.room_id) then raise exception 'ไม่ได้อยู่ในห้องนี้' using errcode = '42501'; end if;$o$,
     $n$  if not private.room_member(m.room_id) then raise exception 'ไม่ได้อยู่ในห้องนี้' using errcode = '42501'; end if;
  if private.room_role(m.room_id) not in ('head', 'mod') and exists (select 1 from public.room_members where room_id = m.room_id and user_id = m.user_id and muted_until > now()) then
    raise exception 'ตอนนี้ยังแก้ข้อความไม่ได้ (ถูกปิดสิทธิ์ชั่วคราว)' using errcode = 'P0001'; end if;$n$],
    -- 11) ต้องยอมรับข้อตกลงก่อนโพสต์
    ['public.room_chat_send(uuid,text,text,uuid,uuid[],boolean)',
     $o$  if exists (select 1 from public.room_members where room_id = rid and user_id = me and muted_until > now()) then$o$,
     $n$  if not private.terms_ok(me) then raise exception 'ยอมรับข้อตกลงการใช้งานก่อนโพสต์นะ' using errcode = 'P0001', hint = 'terms_required'; end if;
  if exists (select 1 from public.room_members where room_id = rid and user_id = me and muted_until > now()) then$n$],
    ['public.room_card_add(uuid,text,text,date,text,text,text,text,text,text,uuid[])',
     $o$  if r is null then raise exception 'ไม่ได้อยู่ในห้องนี้' using errcode = '42501'; end if;$o$,
     $n$  if r is null then raise exception 'ไม่ได้อยู่ในห้องนี้' using errcode = '42501'; end if;
  if not private.terms_ok(me) then raise exception 'ยอมรับข้อตกลงการใช้งานก่อนโพสต์นะ' using errcode = 'P0001', hint = 'terms_required'; end if;$n$],
    ['public.note_share(text,text,text,text,text)',
     $o$  if me is null then raise exception 'not signed in' using errcode = '28000'; end if;$o$,
     $n$  if me is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if not private.terms_ok(me) then raise exception 'ยอมรับข้อตกลงการใช้งานก่อนโพสต์นะ' using errcode = 'P0001', hint = 'terms_required'; end if;$n$],
    -- 13) หน้าไม่เกิน 5 MB · ล้างใบรับเก่าของหน้านี้ (เกิน 30 วัน หรือเกิน 100 ใบล่าสุด)
    ['public.sync_page_write(text,bigint,uuid,jsonb,jsonb,jsonb)',
     $o$  -- Use the same account lock as sync_push so feed cursors stay commit-ordered.$o$,
     $n$  if octet_length(p_body::text) > 5242880 or octet_length(p_legacy_body::text) > 5242880 then
    raise exception 'page too large' using errcode = '22023';
  end if;
  -- Use the same account lock as sync_push so feed cursors stay commit-ordered.$n$],
    ['public.sync_page_write(text,bigint,uuid,jsonb,jsonb,jsonb)',
     $o$  values (uid, p_mutation, p_id, next_seq);$o$,
     $n$  values (uid, p_mutation, p_id, next_seq);
  delete from private.notebook_page_receipts r
  where r.user_id = uid and r.page_id = p_id and r.mutation <> p_mutation
    and (r.created_at < now() - interval '30 days'
         or r.revision <= (select x.revision from private.notebook_page_receipts x
                           where x.user_id = uid and x.page_id = p_id order by x.revision desc offset 100 limit 1));$n$]
  ];
  defs jsonb := '{}';
  fn text; def text; i int;
begin
  for i in 1 .. array_length(edits, 1) loop
    fn := edits[i][1];
    def := coalesce(defs->>fn, pg_get_functiondef(fn::regprocedure));
    continue when position(edits[i][3] in def) > 0;   -- แก้ไปแล้ว (รันซ้ำ) = ข้าม
    if position(edits[i][2] in def) = 0 then raise exception 'migration 0026: ไม่เจอข้อความเดิมใน % (แก้ข้อ %)', fn, i; end if;
    defs := defs || jsonb_build_object(fn, replace(def, edits[i][2], edits[i][3]));
  end loop;
  for fn in select jsonb_object_keys(defs) loop execute defs->>fn; end loop;
end $mig$;
