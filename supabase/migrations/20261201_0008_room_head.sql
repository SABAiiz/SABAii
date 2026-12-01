-- SABAii 0.27: หัวห้อง (เจ้าของ: "ให้คนสร้างเป็นหัวห้อง")
--   rooms.head   คนสร้าง = หัวห้อง · หัวห้องออก/ลบบัญชี → คนที่อยู่ห้องนานสุดเป็นแทนเอง
--   หัวห้องทำได้: เปลี่ยนชื่อห้อง · เปลี่ยนรหัสเชิญ (รหัสเก่าใช้ไม่ได้) · เอาคนออกจากห้อง · ลบการ์ดของใครก็ได้ · ตั้งคนอื่นเป็นหัวห้อง
--   room_view / room_mine บอกว่าใครเป็นหัวห้อง

alter table public.rooms add column if not exists head uuid references auth.users (id) on delete set null;
update public.rooms r set head = coalesce(
  (select r.created_by where exists (select 1 from public.room_members m where m.room_id = r.id and m.user_id = r.created_by)),
  (select m.user_id from public.room_members m where m.room_id = r.id order by m.joined_at limit 1))
where head is null;

-- หัวห้องตัวจริง: head ที่ยังอยู่ในห้อง ไม่งั้นคนที่อยู่นานสุด
create or replace function private.room_head_id(p_room uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select r.head from public.rooms r where r.id = p_room and exists (select 1 from public.room_members m where m.room_id = r.id and m.user_id = r.head)),
    (select m.user_id from public.room_members m where m.room_id = p_room order by m.joined_at limit 1));
$$;
revoke all on function private.room_head_id(uuid) from public, anon;
grant execute on function private.room_head_id(uuid) to authenticated;

create or replace function private.room_need_head(p_room uuid)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if private.room_head_id(p_room) is distinct from (select auth.uid()) then raise exception 'ทำได้เฉพาะหัวห้อง' using errcode = '42501'; end if;
end $$;
revoke all on function private.room_need_head(uuid) from public, anon;
grant execute on function private.room_need_head(uuid) to authenticated;

create or replace function public.room_mine()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'code', r.code,
           'members', (select count(*) from public.room_members x where x.room_id = r.id),
           'head', private.room_head_id(r.id) = (select auth.uid())) order by m.joined_at), '[]'::jsonb)
  from public.room_members m join public.rooms r on r.id = m.room_id
  where m.user_id = (select auth.uid());
$$;

create or replace function public.room_create(p_name text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); r public.rooms;
begin
  if me is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if (select count(*) from public.room_members where user_id = me) >= 10 then raise exception 'อยู่ได้สูงสุด 10 ห้อง' using errcode = 'P0001'; end if;
  insert into public.rooms (name, code, created_by, head) values (btrim(p_name), private.room_code(), me, me) returning * into r;
  insert into public.room_members (room_id, user_id) values (r.id, me);
  return jsonb_build_object('id', r.id, 'name', r.name, 'code', r.code, 'members', 1, 'head', true);
end $$;

-- ออกจากห้อง · หัวห้องออก = คนที่อยู่นานสุดเป็นแทน · คนสุดท้ายออก = ห้องหายไปพร้อมการ์ด
create or replace function public.room_leave(p_room uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  delete from public.room_card_status s using public.room_cards c where s.card_id = c.id and c.room_id = p_room and s.user_id = me;
  delete from public.room_members where room_id = p_room and user_id = me;
  if not exists (select 1 from public.room_members where room_id = p_room) then delete from public.rooms where id = p_room;
  else update public.rooms set head = private.room_head_id(p_room) where id = p_room and (head = me or head is null); end if;
end $$;

create or replace function public.room_view(p_room uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); hd uuid;
begin
  if not private.room_member(p_room) then raise exception 'ไม่ได้อยู่ในห้องนี้' using errcode = '42501'; end if;
  hd := private.room_head_id(p_room);
  return jsonb_build_object(
    'room', (select jsonb_build_object('id', r.id, 'name', r.name, 'code', r.code, 'head', hd, 'is_head', hd = me) from public.rooms r where r.id = p_room),
    'members', (select coalesce(jsonb_agg(jsonb_build_object('id', m.user_id, 'name', coalesce(nullif(p.display_name, ''), 'เพื่อน'),
                  'avatar', p.avatar_url, 'me', m.user_id = me, 'head', m.user_id = hd, 'seen', p.last_seen_at) order by (m.user_id = me) desc, p.last_seen_at desc nulls last), '[]'::jsonb)
                from public.room_members m left join public.profiles p on p.id = m.user_id where m.room_id = p_room),
    'cards', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'title', c.title, 'subject', c.subject, 'due_date', c.due_date,
                  'created_at', c.created_at, 'mine', c.created_by = me,
                  'by', (select coalesce(nullif(p.display_name, ''), 'เพื่อน') from public.profiles p where p.id = c.created_by),
                  'done', (select count(*) from public.room_card_status s join public.room_members x on x.user_id = s.user_id and x.room_id = p_room where s.card_id = c.id and s.status = 'done'),
                  'doing', (select coalesce(jsonb_agg(s.user_id), '[]'::jsonb) from public.room_card_status s join public.room_members x on x.user_id = s.user_id and x.room_id = p_room where s.card_id = c.id and s.status = 'doing'),
                  'status', coalesce((select s.status from public.room_card_status s where s.card_id = c.id and s.user_id = me), 'todo'))
                order by c.due_date nulls last, c.created_at desc), '[]'::jsonb)
              from public.room_cards c where c.room_id = p_room));
end $$;

-- ลบการ์ด: คนเพิ่ม หรือหัวห้อง
create or replace function public.room_card_delete(p_card uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare rid uuid; v_by uuid;
begin
  select room_id, created_by into rid, v_by from public.room_cards where id = p_card;
  if rid is null then return; end if;
  if v_by is distinct from (select auth.uid()) then perform private.room_need_head(rid); end if;
  delete from public.room_cards where id = p_card;
end $$;

create or replace function public.room_rename(p_room uuid, p_name text)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  perform private.room_need_head(p_room);
  update public.rooms set name = btrim(p_name) where id = p_room;
end $$;

create or replace function public.room_code_reset(p_room uuid)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare c text;
begin
  perform private.room_need_head(p_room);
  c := private.room_code();
  update public.rooms set code = c where id = p_room;
  return c;
end $$;

create or replace function public.room_kick(p_room uuid, p_user uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  perform private.room_need_head(p_room);
  if p_user = (select auth.uid()) then raise exception 'หัวห้องเอาตัวเองออกไม่ได้ ใช้ "ออกจากห้อง" แทน' using errcode = 'P0001'; end if;
  delete from public.room_card_status s using public.room_cards c where s.card_id = c.id and c.room_id = p_room and s.user_id = p_user;
  delete from public.room_members where room_id = p_room and user_id = p_user;
end $$;

create or replace function public.room_head_transfer(p_room uuid, p_user uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  perform private.room_need_head(p_room);
  if not exists (select 1 from public.room_members where room_id = p_room and user_id = p_user) then raise exception 'คนนี้ไม่ได้อยู่ในห้องแล้ว' using errcode = 'P0001'; end if;
  update public.rooms set head = p_user where id = p_room;
end $$;

revoke all on function public.room_rename(uuid, text), public.room_code_reset(uuid), public.room_kick(uuid, uuid), public.room_head_transfer(uuid, uuid) from public, anon;
grant execute on function public.room_rename(uuid, text), public.room_code_reset(uuid), public.room_kick(uuid, uuid), public.room_head_transfer(uuid, uuid) to authenticated;
