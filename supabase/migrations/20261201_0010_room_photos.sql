-- SABAii 0.31: รูปกระดานเป็นหน้าการ์ดของห้อง (เจ้าของเลือกแบบ 1+2 จาก mockups/sabaii-room-vibe.html)
--   Storage "room-photos" (ส่วนตัว): ไฟล์อยู่ที่ <room id>/<ชื่อไฟล์> · คนในห้องนั้นเท่านั้นที่อัปโหลด/เปิดได้ · ไม่เกิน 3 MB · JPEG/PNG/WebP
--   room_cards.photo = path ในบัคเก็ต · room_cards.tint = สีพื้นที่ดึงจากรูป (#rrggbb) ใช้เป็นสีใต้ชื่องานแบบธีมโน้ต
--   room_card_add รับ p_photo, p_tint เพิ่ม (path ต้องอยู่ในโฟลเดอร์ของห้องนั้น)

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('room-photos', 'room-photos', false, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

alter table public.room_cards add column if not exists photo text;
alter table public.room_cards add column if not exists tint text;
do $$ begin
  alter table public.room_cards add constraint room_cards_tint check (tint is null or tint ~ '^#[0-9a-fA-F]{6}$');
exception when duplicate_object then null; end $$;

-- สมาชิกห้องจากชื่อโฟลเดอร์ (ชื่อผิดรูป = ไม่ใช่)
create or replace function private.room_member_folder(p_name text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare rid uuid;
begin
  begin rid := split_part(p_name, '/', 1)::uuid; exception when others then return false; end;
  return private.room_member(rid);
end $$;
revoke all on function private.room_member_folder(text) from public, anon;
grant execute on function private.room_member_folder(text) to authenticated;

drop policy if exists "room-photos: read members" on storage.objects;
create policy "room-photos: read members" on storage.objects for select to authenticated
  using (bucket_id = 'room-photos' and private.room_member_folder(name));
drop policy if exists "room-photos: upload members" on storage.objects;
create policy "room-photos: upload members" on storage.objects for insert to authenticated
  with check (bucket_id = 'room-photos' and private.room_member_folder(name));

create or replace function public.room_card_add(p_room uuid, p_title text, p_subject text default null, p_due date default null, p_source text default null, p_photo text default null, p_tint text default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare id uuid; me uuid := (select auth.uid()); r text := private.room_role(p_room);
begin
  if r is null then raise exception 'ไม่ได้อยู่ในห้องนี้' using errcode = '42501'; end if;
  if exists (select 1 from public.room_members where room_id = p_room and user_id = me and muted_until > now()) then
    raise exception 'ตอนนี้ยังเพิ่มการ์ดไม่ได้ (ถูกปิดสิทธิ์ชั่วคราว)' using errcode = 'P0001'; end if;
  if (select count(*) from public.room_cards where room_id = p_room and created_by = me and created_at > now() - interval '1 day') >= 10 then
    raise exception 'วันนี้เพิ่มครบ 10 การ์ดแล้ว' using errcode = 'P0001'; end if;
  if p_photo is not null and (split_part(p_photo, '/', 1) <> p_room::text or char_length(p_photo) > 200) then
    raise exception 'รูปไม่ถูกต้อง' using errcode = 'P0001'; end if;
  insert into public.room_cards (room_id, created_by, title, subject, due_date, source, state, photo, tint)
    values (p_room, me, btrim(p_title), nullif(btrim(coalesce(p_subject, '')), ''), p_due, p_source,
            case when r in ('head', 'mod', 'scribe') then 'live' else 'pending' end, p_photo,
            case when p_tint ~ '^#[0-9a-fA-F]{6}$' then p_tint end) returning room_cards.id into id;
  return id;
end $$;
revoke all on function public.room_card_add(uuid, text, text, date, text, text, text) from public, anon;
grant execute on function public.room_card_add(uuid, text, text, date, text, text, text) to authenticated;
drop function if exists public.room_card_add(uuid, text, text, date, text);

-- room_view ส่ง photo/tint + done_by (คนที่ทำเสร็จล่าสุด 8 คน สำหรับการ์ดพระเอก) ด้วย
create or replace function public.room_view(p_room uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); hd uuid; myrole text;
begin
  if not private.room_member(p_room) then raise exception 'ไม่ได้อยู่ในห้องนี้' using errcode = '42501'; end if;
  hd := private.room_head_id(p_room); myrole := private.room_role(p_room);
  return jsonb_build_object(
    'room', (select jsonb_build_object('id', r.id, 'name', r.name, 'code', r.code, 'head', hd, 'is_head', hd = me, 'my_role', myrole,
               'muted_until', (select m.muted_until from public.room_members m where m.room_id = p_room and m.user_id = me and m.muted_until > now()))
             from public.rooms r where r.id = p_room),
    'members', (select coalesce(jsonb_agg(jsonb_build_object('id', m.user_id, 'name', coalesce(nullif(p.display_name, ''), 'เพื่อน'),
                  'avatar', p.avatar_url, 'username', p.username, 'me', m.user_id = me, 'head', m.user_id = hd,
                  'role', case when m.user_id = hd then 'head' else m.role end,
                  'muted', m.muted_until > now(), 'seen', p.last_seen_at) order by (m.user_id = me) desc, p.last_seen_at desc nulls last), '[]'::jsonb)
                from public.room_members m left join public.profiles p on p.id = m.user_id where m.room_id = p_room),
    'cards', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'title', c.title, 'subject', c.subject, 'due_date', c.due_date,
                  'created_at', c.created_at, 'mine', c.created_by = me, 'by_id', c.created_by, 'state', c.state, 'source', c.source, 'photo', c.photo, 'tint', c.tint,
                  'by', (select coalesce(nullif(p.display_name, ''), 'เพื่อน') from public.profiles p where p.id = c.created_by),
                  'yes', (select coalesce(jsonb_agg(v.user_id), '[]'::jsonb) from public.room_card_votes v where v.card_id = c.id and v.vote = 'yes'),
                  'no', (select count(*) from public.room_card_votes v where v.card_id = c.id and v.vote = 'no'),
                  'my_vote', (select v.vote from public.room_card_votes v where v.card_id = c.id and v.user_id = me),
                  'done', (select count(*) from public.room_card_status s join public.room_members x on x.user_id = s.user_id and x.room_id = p_room where s.card_id = c.id and s.status = 'done'),
                  'done_by', (select coalesce(jsonb_agg(d.user_id), '[]'::jsonb) from (select s.user_id from public.room_card_status s join public.room_members x on x.user_id = s.user_id and x.room_id = p_room where s.card_id = c.id and s.status = 'done' order by s.updated_at desc limit 8) d),
                  'doing', (select coalesce(jsonb_agg(s.user_id), '[]'::jsonb) from public.room_card_status s join public.room_members x on x.user_id = s.user_id and x.room_id = p_room where s.card_id = c.id and s.status = 'doing'),
                  'status', coalesce((select s.status from public.room_card_status s where s.card_id = c.id and s.user_id = me), 'todo'))
                order by (c.state = 'pending') desc, c.due_date nulls last, c.created_at desc), '[]'::jsonb)
              from public.room_cards c where c.room_id = p_room
                and (c.state = 'live' or (c.state = 'pending' and c.created_at > now() - interval '2 days')
                     or (c.state = 'hidden' and myrole in ('head', 'mod') and c.created_at > now() - interval '7 days'))));
end $$;
