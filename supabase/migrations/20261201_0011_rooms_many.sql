-- SABAii 0.32: หลายห้อง (แถบห้องบนสุด แบบ A) · ห้องชมรม/กลุ่ม · แจ้งเตือนของห้อง (เจ้าของเลือก A จาก mockups/sabaii-rooms-many.html)
--   rooms.kind            class ห้องเรียน (แบบเดิม) · club ชมรม · group กลุ่ม/โปรเจกต์
--   room_members.seen_at  เปิดห้องนี้ล่าสุดเมื่อไหร่ → room_mine บอก "fresh" = ของใหม่ที่ยังไม่เห็น (เลขแดงบนชิปห้อง)
--   room_members.notify   all ทุกอย่าง · near ใกล้ส่งอย่างเดียว · off ปิด (ตั้งทีละห้อง)
--   room_cards.kind       task งาน · event นัด (วัน = due_date · at_time 'HH:MM' · place) → ตอบ ไปแน่ (going) / ไปไม่ได้ (cant)
--   room_cards.live_at    ขึ้นให้ทั้งห้องเมื่อไหร่ (ตอนเพิ่ม หรือตอนยืนยันครบ) → แจ้งเตือน "งานใหม่"
--   room_card_owners      กลุ่ม: ใครรับผิดชอบการ์ดนี้ (คนเพิ่มเลือกให้ หรือกด "ฉันทำส่วนนี้")
--   กลุ่ม: การ์ดของทุกคนขึ้นทันที ไม่ต้องโหวต
--   push_room_due()       ให้ Edge Function push-reminders: งาน/นัดใหม่ (rn:) · ได้รับมอบงาน (ra:) · พรุ่งนี้ส่ง/นัด ตอน 19:00 (rd:)

alter table public.rooms add column if not exists kind text not null default 'class';
do $$ begin
  alter table public.rooms add constraint rooms_kind check (kind in ('class', 'club', 'group'));
exception when duplicate_object then null; end $$;

alter table public.room_members add column if not exists seen_at timestamptz;
alter table public.room_members add column if not exists notify text not null default 'all';
do $$ begin
  alter table public.room_members add constraint room_members_notify check (notify in ('all', 'near', 'off'));
exception when duplicate_object then null; end $$;

alter table public.room_cards add column if not exists kind text not null default 'task';
alter table public.room_cards add column if not exists at_time text;
alter table public.room_cards add column if not exists place text;
alter table public.room_cards add column if not exists live_at timestamptz;
do $$ begin
  alter table public.room_cards add constraint room_cards_kind check (kind in ('task', 'event'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.room_cards add constraint room_cards_at_time check (at_time is null or at_time ~ '^([01]\d|2[0-3]):[0-5]\d$');
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.room_cards add constraint room_cards_place check (place is null or char_length(place) <= 60);
exception when duplicate_object then null; end $$;
update public.room_cards set live_at = created_at where state = 'live' and live_at is null;

-- เวลาที่การ์ด "ขึ้น" (ใช้แจ้งเตือนงานใหม่)
create or replace function private.room_card_live_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.state = 'live' and (tg_op = 'INSERT' or old.state is distinct from 'live') then new.live_at := now(); end if;
  return new;
end $$;
revoke all on function private.room_card_live_at() from public, anon, authenticated;
drop trigger if exists room_cards_live_at on public.room_cards;
create trigger room_cards_live_at before insert or update of state on public.room_cards
  for each row execute function private.room_card_live_at();

-- สถานะของการ์ดนัด: going ไปแน่ · cant ไปไม่ได้
alter table public.room_card_status drop constraint if exists room_card_status_status_check;
alter table public.room_card_status add constraint room_card_status_status_check check (status in ('todo', 'doing', 'done', 'going', 'cant'));

create table if not exists public.room_card_owners (
  card_id  uuid        not null references public.room_cards (id) on delete cascade,
  user_id  uuid        not null references auth.users (id) on delete cascade,
  by       uuid        references auth.users (id) on delete set null,
  at       timestamptz not null default now(),
  primary key (card_id, user_id)
);
comment on table public.room_card_owners is 'SABAii 0.32: who is responsible for a room card (group rooms). Access only via room_* functions.';
alter table public.room_card_owners enable row level security;
revoke all on public.room_card_owners from anon, authenticated;

-- ---------------------------------------------------------------- ห้องของฉัน (+ ประเภท · ของใหม่ · แจ้งเตือน)
create or replace function public.room_mine()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'code', r.code, 'kind', r.kind, 'notify', m.notify,
           'members', (select count(*) from public.room_members x where x.room_id = r.id),
           'head', private.room_head_id(r.id) = m.user_id,
           'fresh', (select count(*) from public.room_cards c where c.room_id = r.id
                      and ((c.created_by is distinct from m.user_id
                            and ((c.state = 'live' and c.live_at > coalesce(m.seen_at, m.joined_at))
                              or (c.state = 'pending' and c.created_at > coalesce(m.seen_at, m.joined_at) and c.created_at > now() - interval '2 days')))
                        or (c.state = 'live' and exists (select 1 from public.room_card_owners o where o.card_id = c.id and o.user_id = m.user_id
                                                         and o.by is distinct from m.user_id and o.at > coalesce(m.seen_at, m.joined_at))))))
         order by m.joined_at), '[]'::jsonb)
  from public.room_members m join public.rooms r on r.id = m.room_id
  where m.user_id = (select auth.uid());
$$;

-- เปิดห้องแล้ว = เห็นของใหม่แล้ว
create or replace function public.room_seen(p_room uuid)
returns void language sql volatile security definer set search_path = '' as $$
  update public.room_members set seen_at = now() where room_id = p_room and user_id = (select auth.uid());
$$;

drop function if exists public.room_create(text);
create or replace function public.room_create(p_name text, p_kind text default 'class')
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); r public.rooms;
begin
  if me is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if coalesce(p_kind, 'class') not in ('class', 'club', 'group') then raise exception 'ไม่มีห้องแบบนี้' using errcode = 'P0001'; end if;
  if (select count(*) from public.room_members where user_id = me) >= 10 then raise exception 'อยู่ได้สูงสุด 10 ห้อง' using errcode = 'P0001'; end if;
  insert into public.rooms (name, code, created_by, head, kind) values (btrim(p_name), private.room_code(), me, me, coalesce(p_kind, 'class')) returning * into r;
  insert into public.room_members (room_id, user_id, seen_at) values (r.id, me, now());
  return jsonb_build_object('id', r.id, 'name', r.name, 'code', r.code, 'kind', r.kind, 'members', 1, 'head', true, 'fresh', 0, 'notify', 'all');
end $$;

-- หัวห้องเปลี่ยนประเภทห้องได้
create or replace function public.room_set_kind(p_room uuid, p_kind text)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  perform private.room_need_head(p_room);
  if p_kind not in ('class', 'club', 'group') then raise exception 'ไม่มีห้องแบบนี้' using errcode = 'P0001'; end if;
  update public.rooms set kind = p_kind where id = p_room;
end $$;

-- แจ้งเตือนของห้องนี้ (ของฉันคนเดียว)
create or replace function public.room_notify_set(p_room uuid, p_level text)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if p_level not in ('all', 'near', 'off') then raise exception 'ค่าไม่ถูกต้อง' using errcode = 'P0001'; end if;
  if not private.room_member(p_room) then raise exception 'ไม่ได้อยู่ในห้องนี้' using errcode = '42501'; end if;
  update public.room_members set notify = p_level where room_id = p_room and user_id = (select auth.uid());
end $$;

-- ---------------------------------------------------------------- การ์ด: งาน/นัด · คนรับผิดชอบ
drop function if exists public.room_card_add(uuid, text, text, date, text, text, text);
create or replace function public.room_card_add(p_room uuid, p_title text, p_subject text default null, p_due date default null, p_source text default null,
  p_photo text default null, p_tint text default null, p_kind text default 'task', p_time text default null, p_place text default null, p_owners uuid[] default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare id uuid; me uuid := (select auth.uid()); r text := private.room_role(p_room); k text;
begin
  if r is null then raise exception 'ไม่ได้อยู่ในห้องนี้' using errcode = '42501'; end if;
  select kind into k from public.rooms where rooms.id = p_room;
  if exists (select 1 from public.room_members where room_id = p_room and user_id = me and muted_until > now()) then
    raise exception 'ตอนนี้ยังเพิ่มการ์ดไม่ได้ (ถูกปิดสิทธิ์ชั่วคราว)' using errcode = 'P0001'; end if;
  if (select count(*) from public.room_cards where room_id = p_room and created_by = me and created_at > now() - interval '1 day') >= 10 then
    raise exception 'วันนี้เพิ่มครบ 10 การ์ดแล้ว' using errcode = 'P0001'; end if;
  if p_photo is not null and (split_part(p_photo, '/', 1) <> p_room::text or char_length(p_photo) > 200) then
    raise exception 'รูปไม่ถูกต้อง' using errcode = 'P0001'; end if;
  if coalesce(p_kind, 'task') not in ('task', 'event') then raise exception 'ไม่มีการ์ดแบบนี้' using errcode = 'P0001'; end if;
  if p_kind = 'event' and p_due is null then raise exception 'นัดต้องมีวัน' using errcode = 'P0001'; end if;
  insert into public.room_cards (room_id, created_by, title, subject, due_date, source, state, photo, tint, kind, at_time, place)
    values (p_room, me, btrim(p_title), nullif(btrim(coalesce(p_subject, '')), ''), p_due, p_source,
            case when k = 'group' or r in ('head', 'mod', 'scribe') then 'live' else 'pending' end, p_photo,
            case when p_tint ~ '^#[0-9a-fA-F]{6}$' then p_tint end, coalesce(p_kind, 'task'),
            case when p_time ~ '^([01]\d|2[0-3]):[0-5]\d$' then p_time end, nullif(left(btrim(coalesce(p_place, '')), 60), ''))
    returning room_cards.id into id;
  if p_owners is not null then
    insert into public.room_card_owners (card_id, user_id, by)
      select id, u, me from (select distinct unnest(p_owners) u) x
      where exists (select 1 from public.room_members m where m.room_id = p_room and m.user_id = x.u)
      limit 10;
  end if;
  return id;
end $$;

-- "ฉันทำส่วนนี้" / ถอนตัว
create or replace function public.room_card_own(p_card uuid, p_on boolean)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); rid uuid;
begin
  select room_id into rid from public.room_cards where id = p_card;
  if rid is null or not private.room_member(rid) then raise exception 'ไม่ได้อยู่ในห้องนี้' using errcode = '42501'; end if;
  if p_on then insert into public.room_card_owners (card_id, user_id, by) values (p_card, me, me) on conflict do nothing;
  else delete from public.room_card_owners where card_id = p_card and user_id = me; end if;
end $$;

-- ติ๊กสถานะ: งาน = todo/doing/done · นัด = todo/going/cant
create or replace function public.room_card_set(p_card uuid, p_status text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); rid uuid; st text; k text;
begin
  select room_id, state, kind into rid, st, k from public.room_cards where id = p_card;
  if rid is null or not private.room_member(rid) then raise exception 'ไม่ได้อยู่ในห้องนี้' using errcode = '42501'; end if;
  if st <> 'live' then raise exception 'การ์ดนี้ยังรอยืนยันอยู่' using errcode = 'P0001'; end if;
  if (k = 'event' and p_status not in ('todo', 'going', 'cant')) or (k = 'task' and p_status not in ('todo', 'doing', 'done')) then
    raise exception 'สถานะไม่ถูกต้อง' using errcode = 'P0001'; end if;
  if p_status = 'todo' then delete from public.room_card_status where card_id = p_card and user_id = me;
  else insert into public.room_card_status (card_id, user_id, status) values (p_card, me, p_status)
       on conflict (card_id, user_id) do update set status = excluded.status, updated_at = now();
  end if;
end $$;

-- ออก/ถูกเอาออก = ไม่ต้องรับผิดชอบการ์ดของห้องนั้นแล้ว
create or replace function private.room_member_gone()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.room_card_owners o using public.room_cards c where o.card_id = c.id and c.room_id = old.room_id and o.user_id = old.user_id;
  return old;
end $$;
revoke all on function private.room_member_gone() from public, anon, authenticated;
drop trigger if exists room_members_gone on public.room_members;
create trigger room_members_gone after delete on public.room_members for each row execute function private.room_member_gone();

-- ---------------------------------------------------------------- หน้าห้อง (+ kind · my_notify · การ์ดนัด · คนรับผิดชอบ)
create or replace function public.room_view(p_room uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); hd uuid; myrole text;
begin
  if not private.room_member(p_room) then raise exception 'ไม่ได้อยู่ในห้องนี้' using errcode = '42501'; end if;
  hd := private.room_head_id(p_room); myrole := private.room_role(p_room);
  return jsonb_build_object(
    'room', (select jsonb_build_object('id', r.id, 'name', r.name, 'code', r.code, 'kind', r.kind, 'head', hd, 'is_head', hd = me, 'my_role', myrole,
               'my_notify', (select m.notify from public.room_members m where m.room_id = p_room and m.user_id = me),
               'muted_until', (select m.muted_until from public.room_members m where m.room_id = p_room and m.user_id = me and m.muted_until > now()))
             from public.rooms r where r.id = p_room),
    'members', (select coalesce(jsonb_agg(jsonb_build_object('id', m.user_id, 'name', coalesce(nullif(p.display_name, ''), 'เพื่อน'),
                  'avatar', p.avatar_url, 'username', p.username, 'me', m.user_id = me, 'head', m.user_id = hd,
                  'role', case when m.user_id = hd then 'head' else m.role end,
                  'muted', m.muted_until > now(), 'seen', p.last_seen_at) order by (m.user_id = me) desc, p.last_seen_at desc nulls last), '[]'::jsonb)
                from public.room_members m left join public.profiles p on p.id = m.user_id where m.room_id = p_room),
    'cards', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'title', c.title, 'subject', c.subject, 'due_date', c.due_date,
                  'created_at', c.created_at, 'mine', c.created_by = me, 'by_id', c.created_by, 'state', c.state, 'source', c.source, 'photo', c.photo, 'tint', c.tint,
                  'kind', c.kind, 'at_time', c.at_time, 'place', c.place,
                  'owners', (select coalesce(jsonb_agg(o.user_id order by o.at), '[]'::jsonb) from public.room_card_owners o where o.card_id = c.id),
                  'by', (select coalesce(nullif(p.display_name, ''), 'เพื่อน') from public.profiles p where p.id = c.created_by),
                  'yes', (select coalesce(jsonb_agg(v.user_id), '[]'::jsonb) from public.room_card_votes v where v.card_id = c.id and v.vote = 'yes'),
                  'no', (select count(*) from public.room_card_votes v where v.card_id = c.id and v.vote = 'no'),
                  'my_vote', (select v.vote from public.room_card_votes v where v.card_id = c.id and v.user_id = me),
                  'done', (select count(*) from public.room_card_status s join public.room_members x on x.user_id = s.user_id and x.room_id = p_room where s.card_id = c.id and s.status = 'done'),
                  'going', (select coalesce(jsonb_agg(s.user_id), '[]'::jsonb) from public.room_card_status s join public.room_members x on x.user_id = s.user_id and x.room_id = p_room where s.card_id = c.id and s.status = 'going'),
                  'cant', (select count(*) from public.room_card_status s join public.room_members x on x.user_id = s.user_id and x.room_id = p_room where s.card_id = c.id and s.status = 'cant'),
                  'done_by', (select coalesce(jsonb_agg(d.user_id), '[]'::jsonb) from (select s.user_id from public.room_card_status s join public.room_members x on x.user_id = s.user_id and x.room_id = p_room where s.card_id = c.id and s.status = 'done' order by s.updated_at desc limit 8) d),
                  'doing', (select coalesce(jsonb_agg(s.user_id), '[]'::jsonb) from public.room_card_status s join public.room_members x on x.user_id = s.user_id and x.room_id = p_room where s.card_id = c.id and s.status = 'doing'),
                  'status', coalesce((select s.status from public.room_card_status s where s.card_id = c.id and s.user_id = me), 'todo'))
                order by (c.state = 'pending') desc, c.due_date nulls last, c.at_time nulls last, c.created_at desc), '[]'::jsonb)
              from public.room_cards c where c.room_id = p_room
                and (c.state = 'live' or (c.state = 'pending' and c.created_at > now() - interval '2 days')
                     or (c.state = 'hidden' and myrole in ('head', 'mod') and c.created_at > now() - interval '7 days'))));
end $$;

revoke all on function public.room_seen(uuid), public.room_create(text, text), public.room_set_kind(uuid, text), public.room_notify_set(uuid, text),
  public.room_card_add(uuid, text, text, date, text, text, text, text, text, text, uuid[]), public.room_card_own(uuid, boolean) from public, anon;
grant execute on function public.room_seen(uuid), public.room_create(text, text), public.room_set_kind(uuid, text), public.room_notify_set(uuid, text),
  public.room_card_add(uuid, text, text, date, text, text, text, text, text, text, uuid[]), public.room_card_own(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------- แจ้งเตือนของห้อง (Edge Function push-reminders เรียกทุก 5 นาที)
--   rn:<การ์ด>  งาน/นัดใหม่ที่ขึ้นแล้ว (ภายใน 3 ชม.) → สมาชิกที่ตั้ง "ทุกอย่าง" ยกเว้นคนเพิ่มและคนที่ถูกมอบการ์ดนี้ (ได้ ra: แทน)
--   ra:<การ์ด>  มีคนมอบการ์ดให้ (ภายใน 3 ชม.) → คนที่ได้รับ (ปิดแจ้งเตือนห้องนั้น = ไม่ส่ง)
--   rd:<ห้อง>   19:00–22:00 ตามเวลาเครื่อง: การ์ดที่ส่ง/นัดพรุ่งนี้ ที่ฉันยังไม่เสร็จ/ยังไม่บอกว่าไปไม่ได้ และไม่ได้เพิ่มเข้างานของฉัน → "ทุกอย่าง" และ "ใกล้ส่ง"
--   การ์ดที่รอยืนยัน/ซ่อน ไม่เด้ง · ส่งแล้ว = push_mark_sent (กันซ้ำ)
create or replace function public.push_room_due(p_now timestamptz default now())
returns table (user_id uuid, slot text, subject text, local_date date, tasks jsonb, subs jsonb)
language sql security definer set search_path = '' stable as $$
  with u as (
    select distinct on (ps.user_id) ps.user_id, ps.tz, (p_now at time zone ps.tz) as local_ts
    from public.push_subs ps order by ps.user_id, ps.updated_at desc
  ), card as (
    select c.*, r.name as room_name, r.kind as room_kind,
      (select coalesce(nullif(p.display_name, ''), 'เพื่อน') from public.profiles p where p.id = c.created_by) as by_name
    from public.room_cards c join public.rooms r on r.id = c.room_id where c.state = 'live'
  ), rows as (
    select m.user_id, 'rn:' || c.id as slot, c.room_name, u.local_ts::date as d,
      jsonb_build_array(jsonb_build_object('type', 'new', 'room', c.room_id, 'card', c.id, 'title', c.title, 'kind', c.kind, 'time', c.at_time,
        'place', c.place, 'by', c.by_name, 'days', c.due_date - u.local_ts::date)) as tasks
    from card c join public.room_members m on m.room_id = c.room_id join u on u.user_id = m.user_id
    where m.notify = 'all' and c.created_by is distinct from m.user_id
      and c.live_at > p_now - interval '3 hours' and c.live_at <= p_now and c.live_at > m.joined_at
      and (c.due_date is null or c.due_date >= u.local_ts::date)
      and not exists (select 1 from public.room_card_owners o where o.card_id = c.id and o.user_id = m.user_id)
    union all
    select o.user_id, 'ra:' || c.id, c.room_name, u.local_ts::date,
      jsonb_build_array(jsonb_build_object('type', 'own', 'room', c.room_id, 'card', c.id, 'title', c.title, 'kind', c.kind, 'time', c.at_time,
        'by', (select coalesce(nullif(p.display_name, ''), 'เพื่อน') from public.profiles p where p.id = o.by), 'days', c.due_date - u.local_ts::date))
    from public.room_card_owners o join card c on c.id = o.card_id join public.room_members m on m.room_id = c.room_id and m.user_id = o.user_id
      join u on u.user_id = o.user_id
    where m.notify <> 'off' and o.by is distinct from o.user_id and o.at > p_now - interval '3 hours' and o.at <= p_now
    union all
    select m.user_id, 'rd:' || m.room_id, max(c.room_name), u.local_ts::date,
      jsonb_agg(jsonb_build_object('type', 'due', 'room', c.room_id, 'card', c.id, 'title', c.title, 'kind', c.kind, 'time', c.at_time,
        'place', c.place, 'days', 1) order by c.at_time nulls last, c.title)
    from public.room_members m join u on u.user_id = m.user_id join card c on c.room_id = m.room_id
    where m.notify in ('all', 'near')
      and u.local_ts::time >= time '19:00' and u.local_ts::time < time '22:00'
      and c.due_date = u.local_ts::date + 1
      and coalesce((select s.status from public.room_card_status s where s.card_id = c.id and s.user_id = m.user_id), 'todo') not in ('done', 'cant')
      and not exists (select 1 from public.items t where t.user_id = m.user_id and t.kind = 'task' and not t.deleted
                        and t.data->>'draft_key' = 'room:' || c.id and t.data->>'deleted_at' is null)
    group by m.user_id, m.room_id, u.local_ts
  )
  select r.user_id, r.slot, r.room_name, r.d, r.tasks,
    (select jsonb_agg(jsonb_build_object('endpoint', ps.endpoint, 'p256dh', ps.p256dh, 'auth', ps.auth)) from public.push_subs ps where ps.user_id = r.user_id)
  from rows r
  where not exists (select 1 from public.push_sent x where x.user_id = r.user_id and x.slot = r.slot
                    and (x.local_date = r.d or (r.slot not like 'rd:%' and x.local_date >= r.d - 1)));
$$;
revoke all on function public.push_room_due(timestamptz) from public, anon, authenticated;
grant execute on function public.push_room_due(timestamptz) to service_role;
