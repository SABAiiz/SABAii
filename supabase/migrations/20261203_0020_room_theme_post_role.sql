-- SABAii 0.42: ตกแต่งห้อง + ยศเลือกได้ว่าใครพิมพ์ในหัวข้อคุยได้
--   rooms.theme               หน้าตาแถบบนของห้อง (เหมือนกันทุกคนในห้อง)
--                             {"p": "<ชุดสี>", "photo": "<ห้อง>/<ไฟล์>.jpg" | null, "logo": "<ห้อง>/<ไฟล์>.jpg" | null, "emoji": "🏫" | null}
--                             เปลี่ยนได้เฉพาะหัวห้อง (room_set_theme) · รูปต้องอยู่ในโฟลเดอร์ของห้องในบัคเก็ต room-photos
--   room_channels.post_role   ใครพิมพ์ในหัวข้อนี้ได้: all ทุกคน · scribe คนจดขึ้นไป · mod ผู้ดูแลขึ้นไป · head หัวห้องเท่านั้น
--                             (ทุกคนยังอ่านและกดอีโมจิได้) · locked เดิม = mod · ทริกเกอร์ทำให้ locked ตรงกับ post_role เสมอ
--                             (แอปรุ่นเก่าที่ส่ง p_locked ยังใช้ได้ · แจ้งเตือนแชทยังดู locked = หัวข้อประกาศ)
--   ผู้ดูแลตั้ง "หัวห้องเท่านั้น" ไม่ได้ และแก้หัวข้อที่หัวห้องตั้งไว้แบบนั้นไม่ได้

alter table public.rooms add column if not exists theme jsonb not null default '{}'::jsonb;
alter table public.rooms drop constraint if exists rooms_theme_ok;
alter table public.rooms add constraint rooms_theme_ok check (pg_column_size(theme) < 900);

alter table public.room_channels add column if not exists post_role text not null default 'all';
alter table public.room_channels drop constraint if exists room_channels_post_role_ok;
alter table public.room_channels add constraint room_channels_post_role_ok check (post_role in ('all', 'scribe', 'mod', 'head'));
update public.room_channels set post_role = 'mod' where locked and post_role = 'all';

create or replace function private.room_channel_sync()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.locked is distinct from old.locked and new.post_role = old.post_role then
    new.post_role := case when new.locked then 'mod' else 'all' end; -- แอปรุ่นเก่าติ๊ก/เอาติ๊ก "หัวข้อประกาศ"
  elsif tg_op = 'INSERT' and new.locked and new.post_role = 'all' then
    new.post_role := 'mod';
  end if;
  new.locked := new.post_role in ('mod', 'head');
  return new;
end $$;
revoke all on function private.room_channel_sync() from public, anon, authenticated;
drop trigger if exists room_channels_sync on public.room_channels;
create trigger room_channels_sync before insert or update on public.room_channels for each row execute function private.room_channel_sync();

-- ยศ → ลำดับ (สมาชิก 0 · คนจด 1 · ผู้ดูแล 2 · หัวห้อง 3) · post_role → ลำดับขั้นต่ำ
create or replace function private.room_rank(p_role text)
returns int language sql immutable set search_path = '' as $$
  select case p_role when 'head' then 3 when 'mod' then 2 when 'scribe' then 1 else 0 end;
$$;
revoke all on function private.room_rank(text) from public, anon, authenticated;

create or replace function public.room_channel_post_role(p_channel uuid, p_role text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare rid uuid := private.room_chat_room(p_channel); r text; cur text;
begin
  perform private.room_need_mod(rid);
  if p_role is null or p_role not in ('all', 'scribe', 'mod', 'head') then raise exception 'ค่าไม่ถูกต้อง' using errcode = '22023'; end if;
  r := private.room_role(rid);
  select post_role into cur from public.room_channels where id = p_channel and card_id is null;
  if cur is null then raise exception 'ไม่เจอหัวข้อนี้' using errcode = 'P0002'; end if;
  if r <> 'head' and (p_role = 'head' or cur = 'head') then raise exception 'ตั้ง "หัวห้องเท่านั้น" ได้เฉพาะหัวห้อง' using errcode = '42501'; end if;
  update public.room_channels set post_role = p_role where id = p_channel;
end $$;
revoke all on function public.room_channel_post_role(uuid, text) from public, anon;
grant execute on function public.room_channel_post_role(uuid, text) to authenticated;

-- รูปของห้อง (พื้นหลัง) + โลโก้ห้อง (รูปหรืออีโมจิ) · รูปต้องอยู่ในโฟลเดอร์ของห้องนั้นในบัคเก็ต room-photos
create or replace function private.room_photo_ok(p_room uuid, p_path text)
returns boolean language sql immutable set search_path = '' as $$
  select p_path is null or (char_length(p_path) <= 200 and split_part(p_path, '/', 1) = p_room::text
                            and p_path ~ '^[0-9a-f-]{36}/[A-Za-z0-9._-]{1,120}$' and p_path !~ '\.\.');
$$;
revoke all on function private.room_photo_ok(uuid, text) from public, anon, authenticated;

drop function if exists public.room_set_theme(uuid, text, text);
create or replace function public.room_set_theme(p_room uuid, p_preset text, p_photo text default null, p_logo text default null, p_emoji text default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare t jsonb;
begin
  if (select auth.uid()) is null or private.room_head_id(p_room) is distinct from (select auth.uid()) then raise exception 'ตกแต่งห้องได้เฉพาะหัวห้อง' using errcode = '42501'; end if;
  if p_preset is null or p_preset !~ '^[a-z0-9-]{1,16}$' then raise exception 'ชุดสีไม่ถูกต้อง' using errcode = '22023'; end if;
  if not private.room_photo_ok(p_room, p_photo) or not private.room_photo_ok(p_room, p_logo) then raise exception 'รูปไม่ถูกต้อง' using errcode = '22023'; end if;
  -- อีโมจิ: 1–8 ตัวอักษร ไม่มีตัวอักษร ASCII เลย (กันแท็ก/สคริปต์ — แอปก็ไม่ใส่เป็น HTML อยู่แล้ว)
  if p_emoji is not null and (char_length(p_emoji) > 8 or p_emoji !~ '^[^\x01-\x7f]+$') then raise exception 'อีโมจิไม่ถูกต้อง' using errcode = '22023'; end if;
  t := jsonb_build_object('p', p_preset, 'photo', p_photo, 'logo', p_logo, 'emoji', p_emoji);
  update public.rooms set theme = t where id = p_room;
  return t;
end $$;
revoke all on function public.room_set_theme(uuid, text, text, text, text) from public, anon;
grant execute on function public.room_set_theme(uuid, text, text, text, text) to authenticated;

-- ---------------------------------------------------------------- แก้เฉพาะจุด (หาข้อความเดิมไม่เจอ = หยุด migration)
do $mig$
declare
  edits text[][] := array[
    ['public.room_view(uuid)',
     $o$'kind', r.kind, 'head', hd,$o$,
     $n$'kind', r.kind, 'theme', r.theme, 'head', hd,$n$],
    ['public.room_mine()',
     $o$'kind', r.kind, 'notify', m.notify,$o$,
     $n$'kind', r.kind, 'theme', r.theme, 'notify', m.notify,$n$],
    ['public.room_chat_channels(uuid)',
     $o$'locked', c.locked,$o$,
     $n$'locked', c.locked, 'post_role', c.post_role,$n$],
    ['public.room_chat_send(uuid,text,text,uuid,uuid[],boolean)',
     $o$if (select locked from public.room_channels where id = p_channel) and r not in ('head', 'mod') then
    raise exception 'ช่องนี้หัวห้องกับผู้ดูแลโพสต์ได้เท่านั้น' using errcode = '42501'; end if;$o$,
     $n$if private.room_rank(r) < private.room_rank((select post_role from public.room_channels where id = p_channel)) then
    raise exception 'หัวข้อนี้ยศของคุณยังพิมพ์ไม่ได้ (อ่านและกดอีโมจิได้)' using errcode = '42501'; end if;$n$]
  ];
  defs jsonb := '{}';
  fn text; def text; i int;
begin
  for i in 1 .. array_length(edits, 1) loop
    fn := edits[i][1];
    def := coalesce(defs->>fn, pg_get_functiondef(fn::regprocedure));
    if position(edits[i][2] in def) = 0 then raise exception 'migration 0020: ไม่เจอข้อความเดิมใน % (แก้ข้อ %)', fn, i; end if;
    defs := defs || jsonb_build_object(fn, replace(def, edits[i][2], edits[i][3]));
  end loop;
  for fn in select jsonb_object_keys(defs) loop execute defs->>fn; end loop;
end $mig$;
