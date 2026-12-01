-- SABAii 0.24: ห้อง (แทนแท็บสมุด) — กระดานงานของห้องเรียน
--
--   rooms              ห้อง 1 ห้อง = 1 ห้องเรียน (เช่น ม.4/2) · รหัสเชิญ 6 ตัว (ไม่มี 0 O 1 I)
--   room_members       ใครอยู่ห้องไหน · 1 คนอยู่ได้สูงสุด 10 ห้อง · ห้องละไม่เกิน 80 คน
--   room_cards         การ์ดงานของห้อง (ชื่องาน · วิชา · กำหนดส่ง) ทุกคนในห้องเพิ่มได้ · ลบได้เฉพาะคนเพิ่ม
--   room_card_status   ของใครของมัน: ต้องทำ / กำลังทำ / เสร็จ → การ์ดบอกว่าเสร็จแล้วกี่คน
--
-- ตารางทั้งหมดปิดไว้ (RLS เปิด ไม่มี policy · ไม่มีสิทธิ์ตรง) — แอปใช้ผ่านฟังก์ชัน room_* เท่านั้น
-- ทุกฟังก์ชันเช็กว่าคนเรียกเป็นสมาชิกห้องนั้นจริง · ชื่อ/รูปสมาชิกดึงจาก profiles (display_name · avatar_url)

create table if not exists public.rooms (
  id          uuid        primary key default gen_random_uuid(),
  name        text        not null check (char_length(btrim(name)) between 1 and 40),
  code        text        not null unique check (code ~ '^[A-HJ-NP-Z2-9]{6}$'),
  created_by  uuid        references auth.users (id) on delete set null,
  created_at  timestamptz not null default now()
);
create table if not exists public.room_members (
  room_id    uuid        not null references public.rooms (id) on delete cascade,
  user_id    uuid        not null references auth.users (id) on delete cascade,
  joined_at  timestamptz not null default now(),
  primary key (room_id, user_id)
);
create index if not exists room_members_user on public.room_members (user_id);
create table if not exists public.room_cards (
  id          uuid        primary key default gen_random_uuid(),
  room_id     uuid        not null references public.rooms (id) on delete cascade,
  created_by  uuid        references auth.users (id) on delete set null,
  title       text        not null check (char_length(btrim(title)) between 1 and 120),
  subject     text        check (subject is null or char_length(subject) <= 40),
  due_date    date,
  created_at  timestamptz not null default now()
);
create index if not exists room_cards_room on public.room_cards (room_id, created_at desc);
create table if not exists public.room_card_status (
  card_id     uuid        not null references public.room_cards (id) on delete cascade,
  user_id     uuid        not null references auth.users (id) on delete cascade,
  status      text        not null check (status in ('todo', 'doing', 'done')),
  updated_at  timestamptz not null default now(),
  primary key (card_id, user_id)
);
create index if not exists room_card_status_user on public.room_card_status (user_id);

comment on table public.rooms is 'SABAii 0.24: class rooms (shared task board). Access only via room_* functions.';
comment on table public.room_members is 'SABAii 0.24: room membership. Access only via room_* functions.';
comment on table public.room_cards is 'SABAii 0.24: shared task cards of a room. Access only via room_* functions.';
comment on table public.room_card_status is 'SABAii 0.24: per-member status of a room card. Access only via room_* functions.';

alter table public.rooms enable row level security;
alter table public.room_members enable row level security;
alter table public.room_cards enable row level security;
alter table public.room_card_status enable row level security;
revoke all on public.rooms, public.room_members, public.room_cards, public.room_card_status from anon, authenticated;

-- ---------------------------------------------------------------- helpers
create or replace function private.room_member(p_room uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.room_members m where m.room_id = p_room and m.user_id = (select auth.uid()));
$$;
revoke all on function private.room_member(uuid) from public, anon;
grant execute on function private.room_member(uuid) to authenticated;

create or replace function private.room_code()
returns text language plpgsql volatile set search_path = '' as $$
declare a text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; c text; i int;
begin
  loop
    c := '';
    for i in 1..6 loop c := c || substr(a, 1 + floor(random() * length(a))::int, 1); end loop;
    exit when not exists (select 1 from public.rooms r where r.code = c);
  end loop;
  return c;
end $$;
revoke all on function private.room_code() from public, anon, authenticated;

-- ---------------------------------------------------------------- ห้องของฉัน
create or replace function public.room_mine()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'code', r.code,
           'members', (select count(*) from public.room_members x where x.room_id = r.id)) order by m.joined_at), '[]'::jsonb)
  from public.room_members m join public.rooms r on r.id = m.room_id
  where m.user_id = (select auth.uid());
$$;

create or replace function public.room_create(p_name text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); r public.rooms;
begin
  if me is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if (select count(*) from public.room_members where user_id = me) >= 10 then raise exception 'อยู่ได้สูงสุด 10 ห้อง' using errcode = 'P0001'; end if;
  insert into public.rooms (name, code, created_by) values (btrim(p_name), private.room_code(), me) returning * into r;
  insert into public.room_members (room_id, user_id) values (r.id, me);
  return jsonb_build_object('id', r.id, 'name', r.name, 'code', r.code, 'members', 1);
end $$;

create or replace function public.room_join(p_code text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); r public.rooms;
begin
  if me is null then raise exception 'not signed in' using errcode = '28000'; end if;
  select * into r from public.rooms where code = upper(btrim(p_code));
  if r.id is null then raise exception 'ไม่เจอห้องนี้ ลองเช็กรหัสอีกครั้ง' using errcode = 'P0002'; end if;
  if not exists (select 1 from public.room_members where room_id = r.id and user_id = me) then
    if (select count(*) from public.room_members where user_id = me) >= 10 then raise exception 'อยู่ได้สูงสุด 10 ห้อง' using errcode = 'P0001'; end if;
    if (select count(*) from public.room_members where room_id = r.id) >= 80 then raise exception 'ห้องนี้เต็มแล้ว (80 คน)' using errcode = 'P0001'; end if;
    insert into public.room_members (room_id, user_id) values (r.id, me);
  end if;
  return jsonb_build_object('id', r.id, 'name', r.name, 'code', r.code, 'members', (select count(*) from public.room_members where room_id = r.id));
end $$;

-- ออกจากห้อง · คนสุดท้ายออก = ห้องหายไปพร้อมการ์ด
create or replace function public.room_leave(p_room uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  delete from public.room_card_status s using public.room_cards c where s.card_id = c.id and c.room_id = p_room and s.user_id = me;
  delete from public.room_members where room_id = p_room and user_id = me;
  if not exists (select 1 from public.room_members where room_id = p_room) then delete from public.rooms where id = p_room; end if;
end $$;

-- ---------------------------------------------------------------- หน้าห้อง: สมาชิก + การ์ด (ไม่เห็นอีเมล)
create or replace function public.room_view(p_room uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if not private.room_member(p_room) then raise exception 'ไม่ได้อยู่ในห้องนี้' using errcode = '42501'; end if;
  return jsonb_build_object(
    'room', (select jsonb_build_object('id', r.id, 'name', r.name, 'code', r.code) from public.rooms r where r.id = p_room),
    'members', (select coalesce(jsonb_agg(jsonb_build_object('id', m.user_id, 'name', coalesce(nullif(p.display_name, ''), 'เพื่อน'),
                  'avatar', p.avatar_url, 'me', m.user_id = me, 'seen', p.last_seen_at) order by (m.user_id = me) desc, p.last_seen_at desc nulls last), '[]'::jsonb)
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

create or replace function public.room_card_add(p_room uuid, p_title text, p_subject text default null, p_due date default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare id uuid;
begin
  if not private.room_member(p_room) then raise exception 'ไม่ได้อยู่ในห้องนี้' using errcode = '42501'; end if;
  if (select count(*) from public.room_cards where room_id = p_room and created_at > now() - interval '1 day') >= 100 then
    raise exception 'วันนี้เพิ่มการ์ดเยอะเกินไปแล้ว' using errcode = 'P0001'; end if;
  insert into public.room_cards (room_id, created_by, title, subject, due_date)
    values (p_room, (select auth.uid()), btrim(p_title), nullif(btrim(coalesce(p_subject, '')), ''), p_due) returning room_cards.id into id;
  return id;
end $$;

create or replace function public.room_card_set(p_card uuid, p_status text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); rid uuid;
begin
  select room_id into rid from public.room_cards where id = p_card;
  if rid is null or not private.room_member(rid) then raise exception 'ไม่ได้อยู่ในห้องนี้' using errcode = '42501'; end if;
  if p_status = 'todo' then delete from public.room_card_status where card_id = p_card and user_id = me;
  else insert into public.room_card_status (card_id, user_id, status) values (p_card, me, p_status)
       on conflict (card_id, user_id) do update set status = excluded.status, updated_at = now();
  end if;
end $$;

create or replace function public.room_card_delete(p_card uuid)
returns void language sql volatile security definer set search_path = '' as $$
  delete from public.room_cards where id = p_card and created_by = (select auth.uid());
$$;

revoke all on function public.room_mine(), public.room_create(text), public.room_join(text), public.room_leave(uuid), public.room_view(uuid),
  public.room_card_add(uuid, text, text, date), public.room_card_set(uuid, text), public.room_card_delete(uuid) from public, anon;
grant execute on function public.room_mine(), public.room_create(text), public.room_join(text), public.room_leave(uuid), public.room_view(uuid),
  public.room_card_add(uuid, text, text, date), public.room_card_set(uuid, text), public.room_card_delete(uuid) to authenticated;
