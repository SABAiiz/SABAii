-- SABAii 0.25: โปรไฟล์แบบไอจี — @ชื่อผู้ใช้ · เพื่อน (ขอ → อีกฝ่ายยอมรับ) · โน้ตที่แชร์ลงโปรไฟล์ · เก็บโน้ตของเพื่อน
--
-- เจ้าของเลือก (30 พ.ย. 69): โน้ตที่แชร์ = เห็นได้ทั้ง "เพื่อนที่ยอมรับแล้ว" และ "คนในห้องเดียวกัน" · แอดเพื่อนต้องรออีกฝ่ายยอมรับ · ตั้ง @ชื่อเอง
--
--   profiles.username / bio   ตั้งผ่าน profile_set เท่านั้น (a-z 0-9 . _ · 3–20 ตัว · ไม่ซ้ำ)
--   friendships               1 แถวต่อ 1 คู่ (a < b) · pending (รอยอมรับ) / accepted
--   shared_notes              โน้ตที่เจ้าของเลือกแชร์ (รูป = ไฟล์เดิมใน Storage "attachments/<owner>/<attachment id>" · ข้อความ = เก็บในแถว)
--   saved_notes               "เก็บไว้" โน้ตของคนอื่น (ยังต้องมีสิทธิ์เห็นอยู่ ถึงจะเปิดได้)
--   storage policy            เปิดไฟล์รูปของคนอื่นได้เฉพาะรูปที่ถูกแชร์ และคนเปิดมีสิทธิ์เห็น
--
-- ทุกตารางปิด (RLS ไม่มี policy) ใช้ผ่านฟังก์ชันเท่านั้น · ไม่ส่งอีเมลของใครให้ใคร

alter table public.profiles add column if not exists username text;
alter table public.profiles add column if not exists bio text;
do $$ begin
  alter table public.profiles add constraint profiles_username_format check (username is null or username ~ '^[a-z0-9._]{3,20}$');
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.profiles add constraint profiles_bio_len check (bio is null or char_length(bio) <= 80);
exception when duplicate_object then null; end $$;
create unique index if not exists profiles_username_key on public.profiles (username) where username is not null;

create table if not exists public.friendships (
  a            uuid        not null references auth.users (id) on delete cascade,
  b            uuid        not null references auth.users (id) on delete cascade,
  requested_by uuid        not null references auth.users (id) on delete cascade,
  status       text        not null default 'pending' check (status in ('pending', 'accepted')),
  created_at   timestamptz not null default now(),
  accepted_at  timestamptz,
  primary key (a, b),
  check (a < b)
);
create index if not exists friendships_b on public.friendships (b);
create table if not exists public.shared_notes (
  id             uuid        primary key default gen_random_uuid(),
  owner          uuid        not null references auth.users (id) on delete cascade,
  attachment_id  text        not null check (char_length(attachment_id) between 1 and 80),
  kind           text        not null check (kind in ('image', 'text')),
  body           text        check (body is null or char_length(body) <= 2000),
  subject        text        check (subject is null or char_length(subject) <= 40),
  title          text        check (title is null or char_length(title) <= 120),
  created_at     timestamptz not null default now(),
  unique (owner, attachment_id)
);
create index if not exists shared_notes_owner on public.shared_notes (owner, created_at desc);
create table if not exists public.saved_notes (
  user_id    uuid        not null references auth.users (id) on delete cascade,
  note_id    uuid        not null references public.shared_notes (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, note_id)
);
comment on table public.friendships is 'SABAii 0.25: friend pairs (a<b), pending until the other side accepts. Access only via friend_* functions.';
comment on table public.shared_notes is 'SABAii 0.25: notes a user shared to their profile (visible to accepted friends and room-mates). Access only via functions.';
comment on table public.saved_notes is 'SABAii 0.25: notes a user saved from someone else''s profile. Access only via functions.';
alter table public.friendships enable row level security;
alter table public.shared_notes enable row level security;
alter table public.saved_notes enable row level security;
revoke all on public.friendships, public.shared_notes, public.saved_notes from anon, authenticated;

-- ---------------------------------------------------------------- สิทธิ์เห็น: ตัวเอง · เพื่อนที่ยอมรับแล้ว · อยู่ห้องเดียวกัน
create or replace function private.can_view(p_owner uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_owner = (select auth.uid())
    or exists (select 1 from public.friendships f where f.status = 'accepted'
               and f.a = least(p_owner, (select auth.uid())) and f.b = greatest(p_owner, (select auth.uid())))
    or exists (select 1 from public.room_members x join public.room_members y on y.room_id = x.room_id
               where x.user_id = p_owner and y.user_id = (select auth.uid()));
$$;
revoke all on function private.can_view(uuid) from public, anon;
grant execute on function private.can_view(uuid) to authenticated;

create or replace function private.relation(p_user uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case when p_user = (select auth.uid()) then 'self'
    else coalesce((select case when f.status = 'accepted' then 'friend' when f.requested_by = (select auth.uid()) then 'sent' else 'incoming' end
                   from public.friendships f where f.a = least(p_user, (select auth.uid())) and f.b = greatest(p_user, (select auth.uid()))), 'none') end;
$$;
revoke all on function private.relation(uuid) from public, anon;
grant execute on function private.relation(uuid) to authenticated;

create or replace function private.person(p_user uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', p.id, 'name', coalesce(nullif(p.display_name, ''), 'เพื่อน'), 'avatar', p.avatar_url, 'username', p.username)
  from public.profiles p where p.id = p_user;
$$;
revoke all on function private.person(uuid) from public, anon;
grant execute on function private.person(uuid) to authenticated;

-- ---------------------------------------------------------------- ตั้ง @ชื่อ + คำแนะนำตัว
create or replace function public.profile_set(p_username text, p_bio text default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare u text := lower(btrim(coalesce(p_username, ''))); me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if u !~ '^[a-z0-9._]{3,20}$' then raise exception 'ชื่อผู้ใช้ใช้ได้แค่ a-z 0-9 . _ ยาว 3–20 ตัว' using errcode = 'P0001'; end if;
  if exists (select 1 from public.profiles where username = u and id <> me) then raise exception 'ชื่อ @% มีคนใช้แล้ว ลองชื่ออื่น', u using errcode = 'P0001'; end if;
  update public.profiles set username = u, bio = nullif(btrim(coalesce(p_bio, '')), '') where id = me;
  return private.person(me) || jsonb_build_object('bio', nullif(btrim(coalesce(p_bio, '')), ''));
end $$;

-- ---------------------------------------------------------------- หน้าโปรไฟล์ (ของตัวเองหรือของคนอื่น)
create or replace function public.profile_card(p_user uuid default null, p_username text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); who uuid; see boolean;
begin
  if me is null then raise exception 'not signed in' using errcode = '28000'; end if;
  who := coalesce(p_user, (select id from public.profiles where username = lower(btrim(ltrim(btrim(p_username), '@')))), case when p_user is null and p_username is null then me end);
  if who is null or not exists (select 1 from public.profiles where id = who) then raise exception 'ไม่เจอผู้ใช้นี้' using errcode = 'P0002'; end if;
  see := private.can_view(who);
  return private.person(who) || jsonb_build_object(
    'bio', (select bio from public.profiles where id = who),
    'relation', private.relation(who),
    'can_view', see,
    'friends', (select count(*) from public.friendships f where f.status = 'accepted' and (f.a = who or f.b = who)),
    'shared', (select count(*) from public.shared_notes where owner = who),
    'incoming', case when who = me then (select count(*) from public.friendships f where f.status = 'pending' and f.requested_by <> me and (f.a = me or f.b = me)) end,
    'notes', case when see then (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'attachment_id', s.attachment_id, 'kind', s.kind, 'body', s.body,
                  'subject', s.subject, 'title', s.title, 'created_at', s.created_at,
                  'saved', exists (select 1 from public.saved_notes v where v.user_id = me and v.note_id = s.id)) order by s.created_at desc), '[]'::jsonb)
                from (select * from public.shared_notes where owner = who order by created_at desc limit 300) s) else '[]'::jsonb end);
end $$;

create or replace function public.user_find(p_q text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(private.person(p.id) || jsonb_build_object('relation', private.relation(p.id)) order by p.username), '[]'::jsonb)
  from (select id, username from public.profiles
        where char_length(lower(btrim(ltrim(coalesce(p_q, ''), '@')))) >= 2
          and username like replace(replace(lower(btrim(ltrim(p_q, '@'))), '_', '\_'), '%', '\%') || '%'
        order by username limit 10) p;
$$;

-- ---------------------------------------------------------------- เพื่อน
create or replace function public.friend_request(p_user uuid)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); rel text;
begin
  if me is null or p_user is null or p_user = me then raise exception 'แอดตัวเองไม่ได้' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.profiles where id = p_user) then raise exception 'ไม่เจอผู้ใช้นี้' using errcode = 'P0002'; end if;
  rel := private.relation(p_user);
  if rel = 'incoming' then  -- อีกฝ่ายขอมาก่อนแล้ว = ยอมรับเลย
    update public.friendships set status = 'accepted', accepted_at = now() where a = least(me, p_user) and b = greatest(me, p_user);
    return 'friend';
  end if;
  if rel <> 'none' then return rel; end if;
  if (select count(*) from public.friendships where requested_by = me and status = 'pending') >= 50 then
    raise exception 'ส่งคำขอค้างไว้เยอะแล้ว รอเพื่อนยอมรับก่อน' using errcode = 'P0001'; end if;
  insert into public.friendships (a, b, requested_by) values (least(me, p_user), greatest(me, p_user), me);
  return 'sent';
end $$;

create or replace function public.friend_respond(p_user uuid, p_accept boolean)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if private.relation(p_user) <> 'incoming' then return private.relation(p_user); end if;
  if p_accept then
    update public.friendships set status = 'accepted', accepted_at = now() where a = least(me, p_user) and b = greatest(me, p_user);
    return 'friend';
  end if;
  delete from public.friendships where a = least(me, p_user) and b = greatest(me, p_user);
  return 'none';
end $$;

-- เลิกเป็นเพื่อน / ยกเลิกคำขอ
create or replace function public.friend_remove(p_user uuid)
returns void language sql volatile security definer set search_path = '' as $$
  delete from public.friendships where a = least(p_user, (select auth.uid())) and b = greatest(p_user, (select auth.uid()));
$$;

create or replace function public.friends_mine()
returns jsonb language sql stable security definer set search_path = '' as $$
  with mine as (select case when f.a = (select auth.uid()) then f.b else f.a end as other, f.status, f.requested_by, coalesce(f.accepted_at, f.created_at) as at
                from public.friendships f where f.a = (select auth.uid()) or f.b = (select auth.uid()))
  select jsonb_build_object(
    'friends',  coalesce((select jsonb_agg(private.person(other) order by at desc) from mine where status = 'accepted'), '[]'::jsonb),
    'incoming', coalesce((select jsonb_agg(private.person(other) order by at desc) from mine where status = 'pending' and requested_by <> (select auth.uid())), '[]'::jsonb),
    'sent',     coalesce((select jsonb_agg(private.person(other) order by at desc) from mine where status = 'pending' and requested_by = (select auth.uid())), '[]'::jsonb));
$$;

-- ---------------------------------------------------------------- แชร์โน้ตลงโปรไฟล์ / เก็บโน้ตของคนอื่น
create or replace function public.note_share(p_attachment text, p_kind text, p_body text default null, p_subject text default null, p_title text default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); nid uuid;
begin
  if me is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if (select count(*) from public.shared_notes where owner = me) >= 1000 then raise exception 'แชร์ได้สูงสุด 1,000 ชิ้น' using errcode = 'P0001'; end if;
  insert into public.shared_notes (owner, attachment_id, kind, body, subject, title)
    values (me, p_attachment, p_kind, case when p_kind = 'text' then left(p_body, 2000) end, left(nullif(btrim(coalesce(p_subject, '')), ''), 40), left(nullif(btrim(coalesce(p_title, '')), ''), 120))
    on conflict (owner, attachment_id) do update set body = excluded.body, subject = excluded.subject, title = excluded.title
    returning id into nid;
  return nid;
end $$;

create or replace function public.note_unshare(p_attachment text)
returns void language sql volatile security definer set search_path = '' as $$
  delete from public.shared_notes where owner = (select auth.uid()) and attachment_id = p_attachment;
$$;

create or replace function public.note_save(p_note uuid, p_on boolean)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); o uuid;
begin
  select owner into o from public.shared_notes where id = p_note;
  if o is null or not private.can_view(o) then raise exception 'โน้ตนี้ไม่ได้แชร์ให้คุณเห็นแล้ว' using errcode = '42501'; end if;
  if p_on then insert into public.saved_notes (user_id, note_id) values (me, p_note) on conflict do nothing;
  else delete from public.saved_notes where user_id = me and note_id = p_note; end if;
  return p_on;
end $$;

-- โน้ตที่เก็บไว้ (เฉพาะที่ยังมีสิทธิ์เห็น)
create or replace function public.notes_saved()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'owner', private.person(s.owner), 'attachment_id', s.attachment_id, 'kind', s.kind, 'body', s.body,
           'subject', s.subject, 'title', s.title, 'created_at', s.created_at, 'saved', true) order by v.created_at desc), '[]'::jsonb)
  from public.saved_notes v join public.shared_notes s on s.id = v.note_id
  where v.user_id = (select auth.uid()) and private.can_view(s.owner);
$$;

revoke all on function public.profile_set(text, text), public.profile_card(uuid, text), public.user_find(text), public.friend_request(uuid), public.friend_respond(uuid, boolean),
  public.friend_remove(uuid), public.friends_mine(), public.note_share(text, text, text, text, text), public.note_unshare(text), public.note_save(uuid, boolean), public.notes_saved() from public, anon;
grant execute on function public.profile_set(text, text), public.profile_card(uuid, text), public.user_find(text), public.friend_request(uuid), public.friend_respond(uuid, boolean),
  public.friend_remove(uuid), public.friends_mine(), public.note_share(text, text, text, text, text), public.note_unshare(text), public.note_save(uuid, boolean), public.notes_saved() to authenticated;

-- ---------------------------------------------------------------- รูปที่แชร์: เปิดได้เฉพาะคนที่มีสิทธิ์เห็น
create or replace function private.shared_file(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.shared_notes s
                 where s.kind = 'image' and s.owner::text = split_part(p_name, '/', 1) and s.attachment_id = split_part(p_name, '/', 2)
                   and private.can_view(s.owner));
$$;
revoke all on function private.shared_file(text) from public, anon;
grant execute on function private.shared_file(text) to authenticated;

drop policy if exists "attachments: read shared" on storage.objects;
create policy "attachments: read shared" on storage.objects for select to authenticated
  using (bucket_id = 'attachments' and private.shared_file(name));
