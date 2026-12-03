-- SABAii 0.41: รายงาน + บล็อก + ลบบัญชีให้หมดจริง (เตรียมขึ้น Google Play — นโยบาย User Generated Content)
--   user_blocks       ใครบล็อกใคร · บล็อก = ไม่เห็นข้อความแชท/โน้ตที่แชร์ของกันและกัน · แอดเพื่อนกันไม่ได้ · ค้นหาไม่เจอ · ไม่เด้งแจ้งเตือนแชทจากคนนั้น
--                     (ยังอยู่ห้องเดียวกันได้ การ์ดงานของห้องยังเห็น — ถ้าเกินไปให้หัวห้อง/ผู้ดูแลปิดสิทธิ์หรือเอาออก)
--   content_reports   รายงานข้อความ · การ์ดห้อง · โน้ตที่แชร์ · โปรไฟล์ → ผู้ดูแลระบบ (profiles.role = 'admin') ตรวจใน Table Editor
--                     เก็บสำเนาเนื้อหาตอนรายงาน (snapshot) ไว้ตรวจแม้เจ้าของแก้/ลบทีหลัง · ลบเองหลัง 180 วัน
--                     ข้อความ/การ์ดที่ถูกรายงานครบ 3 คน = ซ่อนทันที (ผู้ดูแลระบบคืนได้)
--   delete_my_account ลบข้อความแชททั้งหมดของบัญชีด้วย (เดิมเหลือไว้แบบไม่มีชื่อ) · การ์ดห้องที่เพิ่มไว้ยังอยู่ให้เพื่อนแต่ไม่มีชื่อ/ไม่มีรูป
--   room-photos       เจ้าของรูปลบรูปตัวเองได้แม้ออกจากห้องแล้ว + my_room_photos() ให้แอปลบรูปทั้งหมดก่อนลบบัญชี
-- เหมือนตารางอื่น: RLS เปิด ไม่มีสิทธิ์ตรง (ยกเว้นผู้ดูแลระบบอ่าน/ปิดรายงาน) — ใช้ผ่านฟังก์ชันเท่านั้น

create table if not exists public.user_blocks (
  blocker    uuid        not null references auth.users (id) on delete cascade,
  blocked    uuid        not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked),
  check (blocker <> blocked)
);
create index if not exists user_blocks_blocked on public.user_blocks (blocked);
comment on table public.user_blocks is 'SABAii 0.41: who blocked whom. Access only via user_block / blocks_mine.';
alter table public.user_blocks enable row level security;
revoke all on public.user_blocks from anon, authenticated;

create table if not exists public.content_reports (
  id          bigint      generated always as identity primary key,
  reporter    uuid        references auth.users (id) on delete set null,
  target_user uuid        references auth.users (id) on delete set null,
  kind        text        not null check (kind in ('message', 'card', 'note', 'profile')),
  target_id   text        not null check (char_length(target_id) between 1 and 80),
  room_id     uuid        references public.rooms (id) on delete set null,
  reason      text        not null check (reason in ('spam', 'bully', 'sexual', 'violence', 'hate', 'self_harm', 'other')),
  details     text        check (details is null or char_length(details) <= 500),
  snapshot    jsonb       check (snapshot is null or pg_column_size(snapshot) < 16384),
  status      text        not null default 'open' check (status in ('open', 'actioned', 'dismissed')),
  created_at  timestamptz not null default now(),
  handled_at  timestamptz
);
create unique index if not exists content_reports_once on public.content_reports (reporter, kind, target_id);
create index if not exists content_reports_open on public.content_reports (status, created_at desc);
create index if not exists content_reports_target on public.content_reports (kind, target_id);
create index if not exists content_reports_target_user on public.content_reports (target_user);
create index if not exists content_reports_room on public.content_reports (room_id);
comment on table public.content_reports is 'SABAii 0.41: user reports of chat messages, room cards, shared notes and profiles. Reviewed by admins; purged after 180 days.';
alter table public.content_reports enable row level security;
revoke all on public.content_reports from anon, authenticated;
grant select on public.content_reports to authenticated;
grant update (status, handled_at) on public.content_reports to authenticated;
drop policy if exists "content_reports: admin read" on public.content_reports;
create policy "content_reports: admin read" on public.content_reports for select to authenticated using ((select private.is_admin()));
drop policy if exists "content_reports: admin handle" on public.content_reports;
create policy "content_reports: admin handle" on public.content_reports for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- ---------------------------------------------------------------- helpers
create or replace function private.i_blocked(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_blocks b where b.blocker = (select auth.uid()) and b.blocked = p_user);
$$;
create or replace function private.blocked_pair(p_a uuid, p_b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_blocks b where (b.blocker = p_a and b.blocked = p_b) or (b.blocker = p_b and b.blocked = p_a));
$$;
revoke all on function private.i_blocked(uuid), private.blocked_pair(uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------- บล็อก
create or replace function public.user_block(p_user uuid, p_on boolean default true)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if p_user is null or p_user = me then raise exception 'บล็อกตัวเองไม่ได้' using errcode = 'P0001'; end if;
  if not coalesce(p_on, true) then
    delete from public.user_blocks where blocker = me and blocked = p_user;
    return;
  end if;
  if not exists (select 1 from public.profiles where id = p_user) then raise exception 'ไม่เจอผู้ใช้นี้' using errcode = 'P0002'; end if;
  if (select count(*) from public.user_blocks where blocker = me) >= 1000 then raise exception 'บล็อกไว้เยอะเกินไปแล้ว' using errcode = 'P0001'; end if;
  insert into public.user_blocks (blocker, blocked) values (me, p_user) on conflict do nothing;
  delete from public.friendships where a = least(me, p_user) and b = greatest(me, p_user); -- เป็นเพื่อน/คำขอค้าง → หายทั้งคู่
  delete from public.saved_notes v using public.shared_notes s where v.user_id = me and v.note_id = s.id and s.owner = p_user;
end $$;
revoke all on function public.user_block(uuid, boolean) from public, anon;
grant execute on function public.user_block(uuid, boolean) to authenticated;

create or replace function public.blocks_mine()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(private.person(b.blocked) || jsonb_build_object('at', b.created_at) order by b.created_at desc), '[]'::jsonb)
  from public.user_blocks b where b.blocker = (select auth.uid()) and exists (select 1 from public.profiles p where p.id = b.blocked);
$$;
revoke all on function public.blocks_mine() from public, anon;
grant execute on function public.blocks_mine() to authenticated;

-- ---------------------------------------------------------------- รายงาน
create or replace function public.report_content(p_kind text, p_id text, p_reason text, p_details text default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); uid uuid; tgt uuid; rid uuid; snap jsonb; n int;
begin
  if me is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if p_kind not in ('message', 'card', 'note', 'profile') then raise exception 'ชนิดไม่ถูกต้อง' using errcode = 'P0001'; end if;
  if p_reason not in ('spam', 'bully', 'sexual', 'violence', 'hate', 'self_harm', 'other') then raise exception 'เลือกเหตุผลก่อน' using errcode = 'P0001'; end if;
  begin uid := p_id::uuid; exception when others then raise exception 'ไม่เจอสิ่งที่จะรายงาน' using errcode = 'P0002'; end;
  perform pg_advisory_xact_lock(hashtext('report_content:' || me::text));
  if (select count(*) from public.content_reports where reporter = me and created_at > now() - interval '1 day') >= 30 then
    raise exception 'วันนี้รายงานครบ 30 ครั้งแล้ว ลองใหม่พรุ่งนี้' using errcode = 'P0001'; end if;

  if p_kind = 'message' then
    select m.user_id, m.room_id, jsonb_build_object('body', m.body, 'photo', m.photo, 'channel', m.channel_id, 'at', m.created_at, 'edited_at', m.edited_at)
      into tgt, rid, snap from public.room_messages m where m.id = uid;
    if rid is null or not private.room_member(rid) then raise exception 'ไม่เจอสิ่งที่จะรายงาน' using errcode = 'P0002'; end if;
  elsif p_kind = 'card' then
    select c.created_by, c.room_id, jsonb_build_object('title', c.title, 'subject', c.subject, 'photo', c.photo, 'source', c.source, 'due_date', c.due_date, 'at', c.created_at)
      into tgt, rid, snap from public.room_cards c where c.id = uid;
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

  -- รายงานครบ 3 คน → ซ่อนไว้ก่อนผู้ดูแลระบบตรวจ (ข้อความ = "ข้อความถูกลบ" · การ์ด = ซ่อน)
  select count(distinct reporter) into n from public.content_reports where kind = p_kind and target_id = uid::text and status = 'open' and reporter is not null;
  if n >= 3 then
    if p_kind = 'message' then update public.room_messages set deleted_at = now() where id = uid and deleted_at is null;
    elsif p_kind = 'card' then update public.room_cards set state = 'hidden' where id = uid and state <> 'hidden';
    end if;
  end if;
  return jsonb_build_object('ok', true, 'user', tgt, 'hidden', n >= 3 and p_kind in ('message', 'card'));
end $$;
revoke all on function public.report_content(text, text, text, text) from public, anon;
grant execute on function public.report_content(text, text, text, text) to authenticated;

-- ---------------------------------------------------------------- บล็อกมีผลที่ไหนบ้าง
-- เห็นโน้ตที่แชร์ (และรูปของโน้ตนั้นใน Storage ผ่าน shared_file) = ไม่ได้บล็อกกันฝั่งใดฝั่งหนึ่ง
create or replace function private.can_view(p_owner uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_owner = (select auth.uid())
    or (not private.blocked_pair(p_owner, (select auth.uid())) and (
      exists (select 1 from public.friendships f where f.status = 'accepted'
              and f.a = least(p_owner, (select auth.uid())) and f.b = greatest(p_owner, (select auth.uid())))
      or exists (select 1 from public.room_members x join public.room_members y on y.room_id = x.room_id
                 where x.user_id = p_owner and y.user_id = (select auth.uid()))));
$$;

create or replace function public.user_find(p_q text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(private.person(p.id) || jsonb_build_object('relation', private.relation(p.id)) order by p.username), '[]'::jsonb)
  from (select id, username from public.profiles
        where char_length(lower(btrim(ltrim(coalesce(p_q, ''), '@')))) >= 2
          and username like replace(replace(lower(btrim(ltrim(p_q, '@'))), '_', '\_'), '%', '\%') || '%'
          and not private.blocked_pair(id, (select auth.uid()))
        order by username limit 10) p;
$$;

do $mig$
declare
  edits text[][] := array[
    ['public.friend_request(uuid)',
     $o$  rel := private.relation(p_user);$o$,
     $n$  if private.blocked_pair(me, p_user) then raise exception 'ส่งคำขอเป็นเพื่อนไม่ได้' using errcode = 'P0001'; end if;
  rel := private.relation(p_user);$n$],
    ['public.profile_card(uuid,text)',
     $o$    'relation', private.relation(who),$o$,
     $n$    'relation', private.relation(who),
    'blocked', exists (select 1 from public.user_blocks b where b.blocker = me and b.blocked = who),$n$],
    ['public.room_chat_list(uuid,timestamp with time zone,integer)',
     $o$(p_before is null or m.created_at < p_before)$o$,
     $n$(p_before is null or m.created_at < p_before) and not private.i_blocked(m.user_id)$n$],
    ['private.room_chat_json(public.room_messages)',
     $o$from public.room_messages r where r.id = m.reply_to)$o$,
     $n$from public.room_messages r where r.id = m.reply_to and not private.i_blocked(r.user_id))$n$],
    ['public.room_chat_channels(uuid)',
     $o$m.deleted_at is null and m.user_id is distinct from me
$o$,
     $n$m.deleted_at is null and m.user_id is distinct from me and not private.i_blocked(m.user_id)
$n$],
    ['public.room_chat_channels(uuid)',
     $o$m.is_q and m.best is null and m.deleted_at is null
$o$,
     $n$m.is_q and m.best is null and m.deleted_at is null and not private.i_blocked(m.user_id)
$n$],
    ['public.room_chat_channels(uuid)',
     $o$where m.channel_id = c.id and m.deleted_at is null order by m.created_at desc limit 1))$o$,
     $n$where m.channel_id = c.id and m.deleted_at is null and not private.i_blocked(m.user_id) order by m.created_at desc limit 1))$n$],
    ['public.room_chat_unread()',
     $o$and m.user_id is distinct from mb.user_id
$o$,
     $n$and m.user_id is distinct from mb.user_id and not private.i_blocked(m.user_id)
$n$],
    ['public.push_chat_due(timestamp with time zone)',
     $o$where g.deleted_at is null and g.user_id is not null and g.user_id <> mem.user_id$o$,
     $n$where g.deleted_at is null and g.user_id is not null and g.user_id <> mem.user_id
      and not exists (select 1 from public.user_blocks b where b.blocker = mem.user_id and b.blocked = g.user_id)$n$]
  ];
  defs jsonb := '{}';
  fn text; def text; i int;
begin
  for i in 1 .. array_length(edits, 1) loop
    fn := edits[i][1];
    def := coalesce(defs->>fn, pg_get_functiondef(fn::regprocedure));
    if position(edits[i][2] in def) = 0 then raise exception 'migration 0019: ไม่เจอข้อความเดิมใน % (แก้ข้อ %)', fn, i; end if;
    defs := defs || jsonb_build_object(fn, replace(def, edits[i][2], edits[i][3]));
  end loop;
  for fn in select jsonb_object_keys(defs) loop execute defs->>fn; end loop;
end $mig$;

-- ---------------------------------------------------------------- ลบบัญชี
-- รูปในบัคเก็ต room-photos ที่ฉันอัปโหลด (การ์ด + แชท) — แอปลบผ่าน Storage API ก่อนเรียก delete_my_account
create or replace function public.my_room_photos()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(o.name order by o.name), '[]'::jsonb)
  from storage.objects o where o.bucket_id = 'room-photos' and o.owner_id = (select auth.uid())::text;
$$;
revoke all on function public.my_room_photos() from public, anon;
grant execute on function public.my_room_photos() to authenticated;

drop policy if exists "room-photos: delete own or mod" on storage.objects;
create policy "room-photos: delete own or mod" on storage.objects for delete to authenticated
  using (bucket_id = 'room-photos' and (owner_id = (select auth.uid())::text or private.room_mod_folder(name)));

create or replace function public.delete_my_account(p_reason text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  insert into private.deleted_accounts (account_age_days, providers, items_count, reason)
  select (now()::date - u.created_at::date), private.meta_providers(u.raw_app_meta_data),
         (select count(*) from public.items i where i.user_id = uid and not i.deleted),
         nullif(left(btrim(p_reason), 500), '')
  from auth.users u where u.id = uid;
  delete from public.room_messages where user_id = uid;                                        -- ข้อความแชท (คำตอบ/อีโมจิที่ผูกกับข้อความนั้นหายตาม)
  update public.room_cards set photo = null where created_by = uid and photo is not null;     -- รูปถูกลบจาก Storage แล้ว
  delete from auth.users where id = uid; -- profiles · items · account_events · push_subs · friendships · shared_notes · user_blocks · ห้องที่เป็นสมาชิก หายตาม (cascade)
end $$;
revoke all on function public.delete_my_account(text) from public, anon;
grant execute on function public.delete_my_account(text) to authenticated;

-- รายงานเก่าเกิน 180 วันลบเอง (เหมือน account_events)
select cron.schedule('sabaii-purge-content-reports', '23 20 * * *',
  $$delete from public.content_reports where created_at < now() - interval '180 days'$$);
