-- SABAii 0.35: คุยในห้อง — คุยใต้การ์ดงาน + แชทของห้อง (ทำได้แบบ Discord หน้าตาแบบ SABAii) · apply แล้ว 2 ธ.ค. 2026 (ทดสอบแบบ rollback ใน DB จริงก่อน)
--   room_channels           ช่องในห้อง (# ทั่วไป · # การบ้าน · # ประกาศ 🔒) · หัวห้อง/ผู้ดูแลเพิ่ม/แก้/ลบช่องได้ · ห้องละไม่เกิน 15 ช่อง
--                           locked = ช่องประกาศ: หัวห้อง/ผู้ดูแลโพสต์ได้เท่านั้น (คนอื่นอ่าน/กดอีโมจิได้)
--   room_messages           ข้อความ (ไม่เกิน 2000 ตัว) · รูป (บัคเก็ต room-photos ใต้โฟลเดอร์ของห้อง) · ตอบกลับ · @แท็กเพื่อน · แก้ไข · ลบ
--                           ลบได้: คนเขียน หรือหัวห้อง/ผู้ดูแล (ข้อความหาย เหลือแค่ "ข้อความถูกลบ")
--   room_message_reactions  อีโมจิใต้ข้อความ (คนละหลายอัน ข้อความละไม่เกิน 20 แบบ)
--   room_channel_reads      อ่านถึงไหนแล้ว → เลขยังไม่อ่าน + เลข @ ถึงฉัน
-- 2 ธ.ค. (เจ้าของ "ไม่ชอบแบบแชททั่ว ๆ ไป ต้องใช้งานง่ายที่สุด" → เลือก A จาก mockups/sabaii-room-talk.html): คุยใต้การ์ดงาน
--   room_channels.card_id   ที่คุยของการ์ดงาน 1 ใบ (สร้างตอนมีคนเปิดครั้งแรก · ลบการ์ด = ที่คุยหายด้วย) · ไม่ขึ้นเป็นแท็บหัวข้อ
--   room_messages.is_q      ข้อความนี้เป็น "คำถาม" (❓) · best = คำตอบที่คนถาม (หรือหัวห้อง/ผู้ดูแล) เลือกว่าใช้ได้
-- กันสแปม/กันแกล้ง: ถูกปิดสิทธิ์ (muted_until) = ส่งข้อความไม่ได้ด้วย · คนละไม่เกิน 20 ข้อความ/นาที
-- เหมือนตารางห้องอื่น: RLS เปิด ไม่มี policy ไม่มีสิทธิ์ตรง — ใช้ผ่านฟังก์ชัน room_chat_* / room_channel_* เท่านั้น

create table if not exists public.room_channels (
  id          uuid        primary key default gen_random_uuid(),
  room_id     uuid        not null references public.rooms (id) on delete cascade,
  name        text        not null check (char_length(btrim(name)) between 1 and 24),
  locked      boolean     not null default false,
  pos         int         not null default 0,
  card_id     uuid        unique references public.room_cards (id) on delete cascade,
  created_at  timestamptz not null default now()
);
create index if not exists room_channels_room on public.room_channels (room_id, pos);
create table if not exists public.room_messages (
  id          uuid        primary key default gen_random_uuid(),
  room_id     uuid        not null references public.rooms (id) on delete cascade,
  channel_id  uuid        not null references public.room_channels (id) on delete cascade,
  user_id     uuid        references auth.users (id) on delete set null,
  body        text        not null default '' check (char_length(body) <= 2000),
  photo       text        check (photo is null or char_length(photo) <= 200),
  reply_to    uuid        references public.room_messages (id) on delete set null,
  mentions    uuid[]      not null default '{}',
  is_q        boolean     not null default false,
  best        uuid        references public.room_messages (id) on delete set null,
  created_at  timestamptz not null default now(),
  edited_at   timestamptz,
  deleted_at  timestamptz
);
create index if not exists room_messages_channel on public.room_messages (channel_id, created_at desc);
create index if not exists room_messages_user on public.room_messages (user_id, created_at desc);
create table if not exists public.room_message_reactions (
  message_id  uuid        not null references public.room_messages (id) on delete cascade,
  user_id     uuid        not null references auth.users (id) on delete cascade,
  emoji       text        not null check (char_length(emoji) between 1 and 16),
  at          timestamptz not null default now(),
  primary key (message_id, user_id, emoji)
);
create table if not exists public.room_channel_reads (
  channel_id  uuid        not null references public.room_channels (id) on delete cascade,
  user_id     uuid        not null references auth.users (id) on delete cascade,
  read_at     timestamptz not null default now(),
  primary key (channel_id, user_id)
);

comment on table public.room_channels is 'SABAii 0.35: chat channels of a room. Access only via room_chat_*/room_channel_* functions.';
comment on table public.room_messages is 'SABAii 0.35: chat messages of a room channel. Access only via room_chat_* functions.';
comment on table public.room_message_reactions is 'SABAii 0.35: emoji reactions on room chat messages. Access only via room_chat_* functions.';
comment on table public.room_channel_reads is 'SABAii 0.35: per-member read position of a channel. Access only via room_chat_* functions.';

alter table public.room_channels enable row level security;
alter table public.room_messages enable row level security;
alter table public.room_message_reactions enable row level security;
alter table public.room_channel_reads enable row level security;
revoke all on public.room_channels, public.room_messages, public.room_message_reactions, public.room_channel_reads from anon, authenticated;

-- ---------------------------------------------------------------- helpers
-- ห้องยังไม่มีช่อง → สร้างช่องเริ่มต้น (# ทั่วไป · # การบ้าน · # ประกาศ 🔒)
create or replace function private.room_chat_ensure(p_room uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if exists (select 1 from public.room_channels where room_id = p_room and card_id is null) then return; end if;
  perform pg_advisory_xact_lock(hashtext('room_chat_ensure:' || p_room::text));
  if exists (select 1 from public.room_channels where room_id = p_room and card_id is null) then return; end if;
  insert into public.room_channels (room_id, name, locked, pos) values
    (p_room, 'ทั่วไป', false, 0),
    (p_room, case (select kind from public.rooms where id = p_room) when 'club' then 'งานที่ต้องส่ง' when 'group' then 'แบ่งงาน' else 'การบ้าน' end, false, 1),
    (p_room, 'ประกาศ', true, 2);
end $$;
revoke all on function private.room_chat_ensure(uuid) from public, anon, authenticated;

-- ช่องนี้อยู่ห้องไหน + ฉันเป็นสมาชิกไหม (ไม่ใช่ = error)
create or replace function private.room_chat_room(p_channel uuid)
returns uuid language plpgsql stable security definer set search_path = '' as $$
declare rid uuid;
begin
  select room_id into rid from public.room_channels where id = p_channel;
  if rid is null then raise exception 'ไม่เจอช่องนี้' using errcode = 'P0002'; end if;
  if not private.room_member(rid) then raise exception 'ไม่ได้อยู่ในห้องนี้' using errcode = '42501'; end if;
  return rid;
end $$;
revoke all on function private.room_chat_room(uuid) from public, anon;
grant execute on function private.room_chat_room(uuid) to authenticated;

-- ข้อความ 1 แถวเป็น JSON (ชื่อ/รูปคนเขียน แอปดึงจากรายชื่อสมาชิกใน room_view)
create or replace function private.room_chat_json(m public.room_messages)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', m.id, 'ch', m.channel_id, 'by', m.user_id, 'at', m.created_at,
    'body', case when m.deleted_at is null then m.body end, 'photo', case when m.deleted_at is null then m.photo end,
    'edited', m.edited_at is not null, 'deleted', m.deleted_at is not null, 'mentions', to_jsonb(m.mentions), 'q', m.is_q, 'best', m.best,
    'reply', (select jsonb_build_object('id', r.id, 'by', r.user_id, 'body', case when r.deleted_at is null then left(r.body, 120) end,
                'photo', r.deleted_at is null and r.photo is not null) from public.room_messages r where r.id = m.reply_to),
    'reactions', (select coalesce(jsonb_agg(jsonb_build_object('e', x.emoji, 'n', x.n, 'me', x.me) order by x.first), '[]'::jsonb)
                  from (select emoji, count(*) as n, bool_or(user_id = (select auth.uid())) as me, min(at) as first
                        from public.room_message_reactions where message_id = m.id group by emoji) x));
$$;
revoke all on function private.room_chat_json(public.room_messages) from public, anon;
grant execute on function private.room_chat_json(public.room_messages) to authenticated;

-- ---------------------------------------------------------------- ช่อง
-- รายชื่อช่อง + ยังไม่อ่านกี่ข้อความ + @ถึงฉันกี่ข้อความ + ข้อความล่าสุด
create or replace function public.room_chat_channels(p_room uuid)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); since timestamptz;
begin
  if not private.room_member(p_room) then raise exception 'ไม่ได้อยู่ในห้องนี้' using errcode = '42501'; end if;
  perform private.room_chat_ensure(p_room);
  select joined_at into since from public.room_members where room_id = p_room and user_id = me;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'locked', c.locked, 'pos', c.pos, 'card', c.card_id,
      'ask', (select jsonb_build_object('id', m.id, 'by', m.user_id, 'body', left(m.body, 80), 'at', m.created_at,
                'answers', (select count(*) from public.room_messages a where a.channel_id = c.id and a.created_at > m.created_at and a.deleted_at is null and a.user_id is distinct from m.user_id))
              from public.room_messages m where m.channel_id = c.id and m.is_q and m.best is null and m.deleted_at is null
              order by m.created_at desc limit 1),
      'unread', (select count(*) from public.room_messages m where m.channel_id = c.id and m.deleted_at is null and m.user_id is distinct from me
                   and m.created_at > coalesce((select r.read_at from public.room_channel_reads r where r.channel_id = c.id and r.user_id = me), since)),
      'mention', (select count(*) from public.room_messages m where m.channel_id = c.id and m.deleted_at is null and m.user_id is distinct from me
                   and m.created_at > coalesce((select r.read_at from public.room_channel_reads r where r.channel_id = c.id and r.user_id = me), since)
                   and (me = any(m.mentions) or exists (select 1 from public.room_messages o where o.id = m.reply_to and o.user_id = me))),
      'last', (select jsonb_build_object('by', m.user_id, 'body', left(m.body, 80), 'photo', m.photo is not null, 'at', m.created_at)
               from public.room_messages m where m.channel_id = c.id and m.deleted_at is null order by m.created_at desc limit 1))
    order by c.pos, c.created_at), '[]'::jsonb) from public.room_channels c where c.room_id = p_room);
end $$;

-- ยังไม่อ่านรวมของทุกห้องที่ฉันอยู่ (เลขบนชิปห้อง + จุดแดงที่แท็บห้อง) · {"<id ห้อง>": {"n": 3, "at": 1}}
create or replace function public.room_chat_unread()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(x.room_id, jsonb_build_object('n', x.n, 'at', x.at)), '{}'::jsonb) from (
    select mb.room_id, count(m.id) as n,
      count(m.id) filter (where (select auth.uid()) = any(m.mentions)) as at
    from public.room_members mb
    join public.room_channels c on c.room_id = mb.room_id
    join public.room_messages m on m.channel_id = c.id and m.deleted_at is null and m.user_id is distinct from mb.user_id
      and m.created_at > coalesce((select r.read_at from public.room_channel_reads r where r.channel_id = c.id and r.user_id = mb.user_id), mb.joined_at)
    where mb.user_id = (select auth.uid())
    group by mb.room_id) x;
$$;

create or replace function public.room_channel_add(p_room uuid, p_name text, p_locked boolean default false)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare id uuid;
begin
  perform private.room_need_mod(p_room);
  perform private.room_chat_ensure(p_room);
  if (select count(*) from public.room_channels where room_id = p_room and card_id is null) >= 15 then raise exception 'ห้องหนึ่งมีได้ไม่เกิน 15 ช่อง' using errcode = 'P0001'; end if;
  insert into public.room_channels (room_id, name, locked, pos)
    values (p_room, btrim(regexp_replace(p_name, '^#+', '')), coalesce(p_locked, false),
            coalesce((select max(pos) + 1 from public.room_channels where room_id = p_room), 0))
    returning room_channels.id into id;
  return id;
end $$;

create or replace function public.room_channel_edit(p_channel uuid, p_name text, p_locked boolean)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare rid uuid := private.room_chat_room(p_channel);
begin
  perform private.room_need_mod(rid);
  update public.room_channels set name = btrim(regexp_replace(p_name, '^#+', '')), locked = coalesce(p_locked, locked) where id = p_channel;
end $$;

create or replace function public.room_channel_delete(p_channel uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare rid uuid := private.room_chat_room(p_channel);
begin
  perform private.room_need_mod(rid);
  if (select card_id from public.room_channels where id = p_channel) is null
     and (select count(*) from public.room_channels where room_id = rid and card_id is null) <= 1 then raise exception 'ต้องเหลืออย่างน้อย 1 ช่อง' using errcode = 'P0001'; end if;
  delete from public.room_channels where id = p_channel;
end $$;

-- ---------------------------------------------------------------- ข้อความ
-- ล่าสุด 50 ข้อความ (หรือก่อนหน้า p_before) เรียงเก่า → ใหม่
create or replace function public.room_chat_list(p_channel uuid, p_before timestamptz default null, p_limit int default 50)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.room_chat_room(p_channel);
  return (select coalesce(jsonb_agg(private.room_chat_json(x) order by x.created_at), '[]'::jsonb) from (
    select * from public.room_messages m where m.channel_id = p_channel and (p_before is null or m.created_at < p_before)
    order by m.created_at desc limit least(greatest(coalesce(p_limit, 50), 1), 100)) x);
end $$;

-- ที่คุยของการ์ดงาน (ยังไม่มี = สร้าง) → id ช่อง
create or replace function public.room_chat_card(p_card uuid)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare c public.room_cards; id uuid;
begin
  select * into c from public.room_cards where room_cards.id = p_card;
  if c.id is null or c.state = 'hidden' then raise exception 'ไม่เจองานนี้' using errcode = 'P0002'; end if;
  if not private.room_member(c.room_id) then raise exception 'ไม่ได้อยู่ในห้องนี้' using errcode = '42501'; end if;
  select x.id into id from public.room_channels x where x.card_id = p_card;
  if id is null then
    insert into public.room_channels (room_id, name, card_id, pos) values (c.room_id, left(btrim(c.title), 24), p_card, 1000)
      on conflict (card_id) do nothing returning room_channels.id into id;
    if id is null then select x.id into id from public.room_channels x where x.card_id = p_card; end if;
  end if;
  return id;
end $$;

-- คำตอบที่ใช้ได้ของคำถาม (คนถาม หรือหัวห้อง/ผู้ดูแล) · p_answer null = ยกเลิก
create or replace function public.room_chat_best(p_q uuid, p_answer uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare q public.room_messages; r text;
begin
  select * into q from public.room_messages where id = p_q;
  if q.id is null or not q.is_q or q.deleted_at is not null then raise exception 'ไม่เจอคำถามนี้' using errcode = 'P0002'; end if;
  r := private.room_role(q.room_id);
  if r is null then raise exception 'ไม่ได้อยู่ในห้องนี้' using errcode = '42501'; end if;
  if q.user_id is distinct from (select auth.uid()) and r not in ('head', 'mod') then raise exception 'เลือกได้เฉพาะคนถาม' using errcode = '42501'; end if;
  if p_answer is not null and not exists (select 1 from public.room_messages a where a.id = p_answer and a.channel_id = q.channel_id and a.deleted_at is null and a.id <> q.id) then
    raise exception 'ไม่เจอคำตอบนี้' using errcode = 'P0002'; end if;
  update public.room_messages set best = p_answer where id = p_q;
end $$;

create or replace function public.room_chat_send(p_channel uuid, p_body text default '', p_photo text default null, p_reply uuid default null, p_mentions uuid[] default null, p_q boolean default false)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); rid uuid := private.room_chat_room(p_channel); r text := private.room_role(rid);
  b text := btrim(coalesce(p_body, '')); m public.room_messages;
begin
  if exists (select 1 from public.room_members where room_id = rid and user_id = me and muted_until > now()) then
    raise exception 'ตอนนี้ยังส่งข้อความไม่ได้ (ถูกปิดสิทธิ์ชั่วคราว)' using errcode = 'P0001'; end if;
  if (select locked from public.room_channels where id = p_channel) and r not in ('head', 'mod') then
    raise exception 'ช่องนี้หัวห้องกับผู้ดูแลโพสต์ได้เท่านั้น' using errcode = '42501'; end if;
  if b = '' and p_photo is null then raise exception 'ยังไม่ได้พิมพ์อะไร' using errcode = 'P0001'; end if;
  if char_length(b) > 2000 then raise exception 'ข้อความยาวเกิน 2000 ตัว' using errcode = 'P0001'; end if;
  if p_photo is not null and (split_part(p_photo, '/', 1) <> rid::text or char_length(p_photo) > 200) then
    raise exception 'รูปไม่ถูกต้อง' using errcode = 'P0001'; end if;
  if p_reply is not null and not exists (select 1 from public.room_messages where id = p_reply and channel_id = p_channel) then p_reply := null; end if;
  if (select count(*) from public.room_messages where user_id = me and created_at > now() - interval '1 minute') >= 20 then
    raise exception 'ส่งเร็วเกินไป รอแป๊บนึงนะ' using errcode = 'P0001'; end if;
  insert into public.room_messages (room_id, channel_id, user_id, body, photo, reply_to, is_q, mentions)
    values (rid, p_channel, me, b, p_photo, p_reply, coalesce(p_q, false),
            coalesce((select array_agg(distinct u) from unnest(p_mentions) u
                      where u <> me and exists (select 1 from public.room_members x where x.room_id = rid and x.user_id = u)), '{}'))
    returning * into m;
  insert into public.room_channel_reads (channel_id, user_id, read_at) values (p_channel, me, now())
    on conflict (channel_id, user_id) do update set read_at = now();
  return private.room_chat_json(m);
end $$;

create or replace function public.room_chat_edit(p_msg uuid, p_body text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare b text := btrim(coalesce(p_body, '')); m public.room_messages;
begin
  select * into m from public.room_messages where id = p_msg;
  if m.id is null or m.deleted_at is not null then raise exception 'ไม่เจอข้อความนี้' using errcode = 'P0002'; end if;
  if m.user_id is distinct from (select auth.uid()) then raise exception 'แก้ได้เฉพาะข้อความของตัวเอง' using errcode = '42501'; end if;
  if not private.room_member(m.room_id) then raise exception 'ไม่ได้อยู่ในห้องนี้' using errcode = '42501'; end if;
  if b = '' and m.photo is null then raise exception 'ยังไม่ได้พิมพ์อะไร' using errcode = 'P0001'; end if;
  if char_length(b) > 2000 then raise exception 'ข้อความยาวเกิน 2000 ตัว' using errcode = 'P0001'; end if;
  update public.room_messages set body = b, edited_at = now() where id = p_msg;
end $$;

-- ลบ: คนเขียน หรือหัวห้อง/ผู้ดูแล
create or replace function public.room_chat_delete(p_msg uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare m public.room_messages; r text;
begin
  select * into m from public.room_messages where id = p_msg;
  if m.id is null then return; end if;
  r := private.room_role(m.room_id);
  if r is null then raise exception 'ไม่ได้อยู่ในห้องนี้' using errcode = '42501'; end if;
  if m.user_id is distinct from (select auth.uid()) and r not in ('head', 'mod') then
    raise exception 'ลบได้เฉพาะข้อความของตัวเอง' using errcode = '42501'; end if;
  update public.room_messages set body = '', photo = null, mentions = '{}', deleted_at = now() where id = p_msg;
  delete from public.room_message_reactions where message_id = p_msg;
end $$;

create or replace function public.room_chat_react(p_msg uuid, p_emoji text, p_on boolean default true)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); m public.room_messages;
begin
  select * into m from public.room_messages where id = p_msg;
  if m.id is null or m.deleted_at is not null then raise exception 'ไม่เจอข้อความนี้' using errcode = 'P0002'; end if;
  if not private.room_member(m.room_id) then raise exception 'ไม่ได้อยู่ในห้องนี้' using errcode = '42501'; end if;
  if not coalesce(p_on, true) then delete from public.room_message_reactions where message_id = p_msg and user_id = me and emoji = p_emoji; return; end if;
  if char_length(coalesce(p_emoji, '')) not between 1 and 16 then raise exception 'อีโมจิไม่ถูกต้อง' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.room_message_reactions where message_id = p_msg and emoji = p_emoji)
     and (select count(distinct emoji) from public.room_message_reactions where message_id = p_msg) >= 20 then
    raise exception 'อีโมจิเต็มแล้ว' using errcode = 'P0001'; end if;
  insert into public.room_message_reactions (message_id, user_id, emoji) values (p_msg, me, p_emoji) on conflict do nothing;
end $$;

create or replace function public.room_chat_read(p_channel uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  perform private.room_chat_room(p_channel);
  insert into public.room_channel_reads (channel_id, user_id, read_at) values (p_channel, (select auth.uid()), now())
    on conflict (channel_id, user_id) do update set read_at = now();
end $$;

revoke all on function public.room_chat_channels(uuid), public.room_chat_unread(), public.room_channel_add(uuid, text, boolean),
  public.room_channel_edit(uuid, text, boolean), public.room_channel_delete(uuid), public.room_chat_list(uuid, timestamptz, int),
  public.room_chat_send(uuid, text, text, uuid, uuid[], boolean), public.room_chat_card(uuid), public.room_chat_best(uuid, uuid), public.room_chat_edit(uuid, text), public.room_chat_delete(uuid),
  public.room_chat_react(uuid, text, boolean), public.room_chat_read(uuid) from public, anon;
grant execute on function public.room_chat_channels(uuid), public.room_chat_unread(), public.room_channel_add(uuid, text, boolean),
  public.room_channel_edit(uuid, text, boolean), public.room_channel_delete(uuid), public.room_chat_list(uuid, timestamptz, int),
  public.room_chat_send(uuid, text, text, uuid, uuid[], boolean), public.room_chat_card(uuid), public.room_chat_best(uuid, uuid), public.room_chat_edit(uuid, text), public.room_chat_delete(uuid),
  public.room_chat_react(uuid, text, boolean), public.room_chat_read(uuid) to authenticated;
