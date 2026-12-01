-- SABAii 0.28: ยศในห้องแบบ Discord + ทุกคนช่วยจดแต่กันงานปลอม (เจ้าของ: "ทำคล้าย ๆ ดิส มียศด้วย" · "ทุกคนช่วยจด แบบไม่มีงานปลอม")
--   ยศ: 👑 หัวห้อง (rooms.head) · 🛡️ ผู้ดูแล (mod) · ✏️ คนจด (scribe) · สมาชิก (member)
--   การ์ดของหัวห้อง/ผู้ดูแล/คนจด = ขึ้นทันที · ของสมาชิก = รอยืนยัน → "ครูสั่งจริง" 2 คน (หรือผู้ดูแล/หัวห้อง 1 คน) = ขึ้น
--   "ไม่มีงานนี้" 3 คน (หรือผู้ดูแล/หัวห้อง 1 คน) = ซ่อน · รอยืนยันเกิน 2 วัน = หายจากห้อง · คนเพิ่มโหวตการ์ดตัวเองไม่ได้
--   ตั้งยศ: หัวห้องตั้งผู้ดูแล/คนจดได้ · ผู้ดูแลตั้งคนจดได้ · ปิดสิทธิ์เพิ่มการ์ด (1–7 วัน) และเอาออก: หัวห้อง/ผู้ดูแล (ผู้ดูแลทำกับหัวห้อง/ผู้ดูแลด้วยกันไม่ได้)
--   คนละไม่เกิน 10 การ์ดต่อวันต่อห้อง

alter table public.room_members add column if not exists role text not null default 'member';
alter table public.room_members add column if not exists muted_until timestamptz;
do $$ begin
  alter table public.room_members add constraint room_members_role check (role in ('mod', 'scribe', 'member'));
exception when duplicate_object then null; end $$;
alter table public.room_cards add column if not exists state text not null default 'live';
alter table public.room_cards add column if not exists source text;
do $$ begin
  alter table public.room_cards add constraint room_cards_state check (state in ('pending', 'live', 'hidden'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.room_cards add constraint room_cards_source check (source is null or source in ('board', 'teacher', 'online'));
exception when duplicate_object then null; end $$;
create table if not exists public.room_card_votes (
  card_id  uuid        not null references public.room_cards (id) on delete cascade,
  user_id  uuid        not null references auth.users (id) on delete cascade,
  vote     text        not null check (vote in ('yes', 'no')),
  at       timestamptz not null default now(),
  primary key (card_id, user_id)
);
comment on table public.room_card_votes is 'SABAii 0.28: members confirm (yes) or flag (no) a room card. Access only via room_* functions.';
alter table public.room_card_votes enable row level security;
revoke all on public.room_card_votes from anon, authenticated;

-- ยศของคนในห้อง: head / mod / scribe / member (null = ไม่ได้อยู่ห้องนี้)
create or replace function private.room_role(p_room uuid, p_user uuid default null)
returns text language sql stable security definer set search_path = '' as $$
  select case when m.user_id is null then null when private.room_head_id(p_room) = m.user_id then 'head' else m.role end
  from (select 1) x left join public.room_members m on m.room_id = p_room and m.user_id = coalesce(p_user, (select auth.uid()));
$$;
revoke all on function private.room_role(uuid, uuid) from public, anon;
grant execute on function private.room_role(uuid, uuid) to authenticated;
-- ผู้ดูแลขึ้นไป
create or replace function private.room_need_mod(p_room uuid)
returns text language plpgsql stable security definer set search_path = '' as $$
declare r text := private.room_role(p_room);
begin
  if r is null or r not in ('head', 'mod') then raise exception 'ทำได้เฉพาะหัวห้องและผู้ดูแล' using errcode = '42501'; end if;
  return r;
end $$;
revoke all on function private.room_need_mod(uuid) from public, anon;
grant execute on function private.room_need_mod(uuid) to authenticated;

create or replace function public.room_card_add(p_room uuid, p_title text, p_subject text default null, p_due date default null, p_source text default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare id uuid; me uuid := (select auth.uid()); r text := private.room_role(p_room);
begin
  if r is null then raise exception 'ไม่ได้อยู่ในห้องนี้' using errcode = '42501'; end if;
  if exists (select 1 from public.room_members where room_id = p_room and user_id = me and muted_until > now()) then
    raise exception 'ตอนนี้ยังเพิ่มการ์ดไม่ได้ (ถูกปิดสิทธิ์ชั่วคราว)' using errcode = 'P0001'; end if;
  if (select count(*) from public.room_cards where room_id = p_room and created_by = me and created_at > now() - interval '1 day') >= 10 then
    raise exception 'วันนี้เพิ่มครบ 10 การ์ดแล้ว' using errcode = 'P0001'; end if;
  insert into public.room_cards (room_id, created_by, title, subject, due_date, source, state)
    values (p_room, me, btrim(p_title), nullif(btrim(coalesce(p_subject, '')), ''), p_due, p_source,
            case when r in ('head', 'mod', 'scribe') then 'live' else 'pending' end) returning room_cards.id into id;
  return id;
end $$;

-- โหวต: yes = ครูสั่งจริง · no = ไม่มีงานนี้ · null = ถอนโหวต
create or replace function public.room_card_vote(p_card uuid, p_vote text)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); c public.room_cards; r text; n_yes int; n_no int;
begin
  select * into c from public.room_cards where id = p_card;
  if c.id is null then raise exception 'ไม่เจอการ์ดนี้' using errcode = 'P0002'; end if;
  r := private.room_role(c.room_id);
  if r is null then raise exception 'ไม่ได้อยู่ในห้องนี้' using errcode = '42501'; end if;
  if c.created_by = me then raise exception 'โหวตการ์ดที่ตัวเองเพิ่มไม่ได้' using errcode = 'P0001'; end if;
  if p_vote is null then delete from public.room_card_votes where card_id = p_card and user_id = me;
  else insert into public.room_card_votes (card_id, user_id, vote) values (p_card, me, p_vote)
       on conflict (card_id, user_id) do update set vote = excluded.vote, at = now(); end if;
  select count(*) filter (where v.vote = 'yes'), count(*) filter (where v.vote = 'no') into n_yes, n_no
    from public.room_card_votes v join public.room_members m on m.user_id = v.user_id and m.room_id = c.room_id where v.card_id = p_card;
  if p_vote = 'no' and (r in ('head', 'mod') or n_no >= 3) then update public.room_cards set state = 'hidden' where id = p_card;
  elsif p_vote = 'yes' and c.state = 'pending' and (r in ('head', 'mod') or n_yes >= 2) then update public.room_cards set state = 'live' where id = p_card;
  elsif c.state = 'hidden' and r in ('head', 'mod') and p_vote = 'yes' then update public.room_cards set state = 'live' where id = p_card; end if;
  return (select state from public.room_cards where id = p_card);
end $$;

create or replace function public.room_set_role(p_room uuid, p_user uuid, p_role text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare r text := private.room_need_mod(p_room); t text := private.room_role(p_room, p_user);
begin
  if p_role not in ('mod', 'scribe', 'member') then raise exception 'ไม่มียศนี้' using errcode = 'P0001'; end if;
  if t is null then raise exception 'คนนี้ไม่ได้อยู่ในห้องแล้ว' using errcode = 'P0001'; end if;
  if t = 'head' then raise exception 'เปลี่ยนยศหัวห้องไม่ได้ ใช้ "ตั้งเป็นหัวห้อง" แทน' using errcode = 'P0001'; end if;
  if r = 'mod' and (p_role = 'mod' or t = 'mod') then raise exception 'ผู้ดูแลตั้งได้แค่คนจด' using errcode = '42501'; end if;
  update public.room_members set role = p_role where room_id = p_room and user_id = p_user;
end $$;

create or replace function public.room_mute(p_room uuid, p_user uuid, p_days int)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare r text := private.room_need_mod(p_room); t text := private.room_role(p_room, p_user);
begin
  if t is null then raise exception 'คนนี้ไม่ได้อยู่ในห้องแล้ว' using errcode = 'P0001'; end if;
  if t in ('head', 'mod') then raise exception 'ปิดสิทธิ์หัวห้อง/ผู้ดูแลไม่ได้' using errcode = '42501'; end if;
  update public.room_members set muted_until = case when coalesce(p_days, 0) <= 0 then null else now() + make_interval(days => least(p_days, 7)) end
    where room_id = p_room and user_id = p_user;
end $$;

-- เอาออก: หัวห้อง (ใครก็ได้ยกเว้นตัวเอง) · ผู้ดูแล (เฉพาะคนจด/สมาชิก)
create or replace function public.room_kick(p_room uuid, p_user uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare r text := private.room_need_mod(p_room); t text := private.room_role(p_room, p_user);
begin
  if p_user = (select auth.uid()) then raise exception 'เอาตัวเองออกไม่ได้ ใช้ "ออกจากห้อง" แทน' using errcode = 'P0001'; end if;
  if t is null then return; end if;
  if r = 'mod' and t in ('head', 'mod') then raise exception 'ผู้ดูแลเอาหัวห้อง/ผู้ดูแลออกไม่ได้' using errcode = '42501'; end if;
  delete from public.room_card_status s using public.room_cards c where s.card_id = c.id and c.room_id = p_room and s.user_id = p_user;
  delete from public.room_card_votes v using public.room_cards c where v.card_id = c.id and c.room_id = p_room and v.user_id = p_user;
  delete from public.room_members where room_id = p_room and user_id = p_user;
end $$;

-- ลบการ์ด: คนเพิ่ม · หัวห้อง · ผู้ดูแล
create or replace function public.room_card_delete(p_card uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare rid uuid; v_by uuid;
begin
  select room_id, created_by into rid, v_by from public.room_cards where id = p_card;
  if rid is null then return; end if;
  if v_by is distinct from (select auth.uid()) then perform private.room_need_mod(rid); end if;
  delete from public.room_cards where id = p_card;
end $$;

-- ติ๊กสถานะได้เฉพาะการ์ดที่ขึ้นแล้ว
create or replace function public.room_card_set(p_card uuid, p_status text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); rid uuid; st text;
begin
  select room_id, state into rid, st from public.room_cards where id = p_card;
  if rid is null or not private.room_member(rid) then raise exception 'ไม่ได้อยู่ในห้องนี้' using errcode = '42501'; end if;
  if st <> 'live' then raise exception 'การ์ดนี้ยังรอยืนยันอยู่' using errcode = 'P0001'; end if;
  if p_status = 'todo' then delete from public.room_card_status where card_id = p_card and user_id = me;
  else insert into public.room_card_status (card_id, user_id, status) values (p_card, me, p_status)
       on conflict (card_id, user_id) do update set status = excluded.status, updated_at = now();
  end if;
end $$;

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
                  'created_at', c.created_at, 'mine', c.created_by = me, 'by_id', c.created_by, 'state', c.state, 'source', c.source,
                  'by', (select coalesce(nullif(p.display_name, ''), 'เพื่อน') from public.profiles p where p.id = c.created_by),
                  'yes', (select coalesce(jsonb_agg(v.user_id), '[]'::jsonb) from public.room_card_votes v where v.card_id = c.id and v.vote = 'yes'),
                  'no', (select count(*) from public.room_card_votes v where v.card_id = c.id and v.vote = 'no'),
                  'my_vote', (select v.vote from public.room_card_votes v where v.card_id = c.id and v.user_id = me),
                  'done', (select count(*) from public.room_card_status s join public.room_members x on x.user_id = s.user_id and x.room_id = p_room where s.card_id = c.id and s.status = 'done'),
                  'doing', (select coalesce(jsonb_agg(s.user_id), '[]'::jsonb) from public.room_card_status s join public.room_members x on x.user_id = s.user_id and x.room_id = p_room where s.card_id = c.id and s.status = 'doing'),
                  'status', coalesce((select s.status from public.room_card_status s where s.card_id = c.id and s.user_id = me), 'todo'))
                order by (c.state = 'pending') desc, c.due_date nulls last, c.created_at desc), '[]'::jsonb)
              from public.room_cards c where c.room_id = p_room
                and (c.state = 'live' or (c.state = 'pending' and c.created_at > now() - interval '2 days')
                     or (c.state = 'hidden' and myrole in ('head', 'mod') and c.created_at > now() - interval '7 days'))));
end $$;

revoke all on function public.room_card_add(uuid, text, text, date, text), public.room_card_vote(uuid, text), public.room_set_role(uuid, uuid, text), public.room_mute(uuid, uuid, int) from public, anon;
grant execute on function public.room_card_add(uuid, text, text, date, text), public.room_card_vote(uuid, text), public.room_set_role(uuid, uuid, text), public.room_mute(uuid, uuid, int) to authenticated;
drop function if exists public.room_card_add(uuid, text, text, date);
