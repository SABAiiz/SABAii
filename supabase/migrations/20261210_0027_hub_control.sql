-- SABAii Hub ขั้น 2 (10 ธ.ค. 69): ให้ hub "รู้ครบ คุมครบ"
--   app_switches          สวิตช์ฉุกเฉินทั้งแอป: แชท · สร้างห้องใหม่ (ปิด = ทุกคนทำไม่ได้ทันที ข้อความบอกเด็กตรง ๆ)
--   private.client_errors ปัญหาที่เกิดในเครื่องเด็ก (แอปส่งมาเอง: ข้อความ error + รุ่น + หน้า — ไม่มีเนื้อหางาน/โน้ต)
--   log_client_error()    แอปเรียก · คนละไม่เกิน 30 ครั้ง/วัน · รวมเป็น 1 แถวต่อปัญหา
--   hub_errors() / hub_error_set()      ดู / ทำเครื่องหมายว่าแก้แล้ว / ไม่สนใจ
--   hub_users(q) / hub_user_set(...)    ค้นหาผู้ใช้ · ระงับ/เลิกระงับ (auth.users.banned_until + ตัด session) · ตั้ง/เลิกผู้ดูแล
--   hub_switch_set()       เปิด/ปิดสวิตช์
--   hub_overview()         เพิ่ม: สวิตช์ · ปัญหาใหม่ · คนที่ถูกระงับ
-- ทุกฟังก์ชันของ hub เช็ก private.hub_guard() (role = admin) · ทุกการกระทำลง private.hub_log

-- ---------------------------------------------------------------- สวิตช์
create table if not exists public.app_switches (
  key        text        primary key check (key in ('chat', 'rooms_new')),
  on_        boolean     not null default true,
  note       text        check (note is null or char_length(note) <= 200),
  updated_at timestamptz not null default now()
);
alter table public.app_switches enable row level security;
revoke all on public.app_switches from anon, authenticated;
insert into public.app_switches (key) values ('chat'), ('rooms_new') on conflict do nothing;

create or replace function private.switch_on(p_key text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select on_ from public.app_switches where key = p_key), true);
$$;
revoke all on function private.switch_on(text) from public, anon, authenticated;

-- ใส่ด่านสวิตช์ที่ต้นฟังก์ชัน (ถ้าสร้างฟังก์ชันเหล่านี้ใหม่ใน migration หลังจากนี้ ต้องใส่ด่านเดิมกลับด้วย)
do $mig$
declare
  fns text[][] := array[
    ['public.room_chat_send(uuid,text,text,uuid,uuid[],boolean)', 'chat', 'ตอนนี้ปิดแชทชั่วคราว ลองใหม่ภายหลัง'],
    ['public.room_create(text,text)', 'rooms_new', 'ตอนนี้ปิดการสร้างห้องใหม่ชั่วคราว ลองใหม่ภายหลัง']];
  def text; i int;
begin
  for i in 1 .. array_length(fns, 1) loop
    def := pg_get_functiondef(fns[i][1]::regprocedure);
    if position('private.switch_on(' in def) > 0 then continue; end if;
    if (length(def) - length(replace(def, E'\nbegin', ''))) / 6 <> 1 then
      raise exception 'migration 0027: หา begin ใน % ไม่เจอหรือเจอหลายที่', fns[i][1]; end if;
    execute replace(def, E'\nbegin', E'\nbegin\n  if not private.switch_on(''' || fns[i][2] || ''') then raise exception ''' || fns[i][3] || ''' using errcode = ''P0001''; end if;');
  end loop;
end $mig$;

create or replace function public.hub_switch_set(p_key text, p_on boolean)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := private.hub_guard();
begin
  if p_key not in ('chat', 'rooms_new') or p_on is null then raise exception 'bad switch' using errcode = '22023'; end if;
  update public.app_switches set on_ = p_on, updated_at = now() where key = p_key;
  insert into private.hub_log (actor, action, detail) values (me, 'switch', jsonb_build_object('key', p_key, 'on', p_on));
  return (select jsonb_object_agg(key, jsonb_build_object('on', on_, 'at', updated_at)) from public.app_switches);
end $$;
revoke all on function public.hub_switch_set(text, boolean) from public, anon;
grant execute on function public.hub_switch_set(text, boolean) to authenticated;

-- ---------------------------------------------------------------- ปัญหาในเครื่องเด็ก
create table if not exists private.client_errors (
  fp         text        primary key,
  message    text        not null,
  stack      text,
  version    text,
  page       text,
  ua         text,
  count      integer     not null default 1,
  status     text        not null default 'open' check (status in ('open', 'fixed', 'ignored')),
  first_at   timestamptz not null default now(),
  last_at    timestamptz not null default now()
);
create index if not exists client_errors_last on private.client_errors (last_at desc);
create table if not exists private.client_error_seen (
  fp      text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  day     date not null default current_date,
  n       integer not null default 1,
  primary key (fp, user_id, day)
);
create index if not exists client_error_seen_user_day on private.client_error_seen (user_id, day);

create or replace function public.log_client_error(p_message text, p_stack text default null, p_version text default null, p_page text default null, p_ua text default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); msg text := left(btrim(coalesce(p_message, '')), 300); f text;
begin
  if me is null or msg = '' then return; end if;
  if (select coalesce(sum(n), 0) from private.client_error_seen where user_id = me and day = current_date) >= 30 then return; end if;
  -- ปัญหาเดียวกัน = ข้อความเดียวกัน (ตัดตัวเลข/รหัสที่เปลี่ยนทุกครั้งออก) + บรรทัดแรกของ stack
  f := md5(regexp_replace(msg, '[0-9a-f]{8,}|\d+', '#', 'g') || '|' || coalesce(regexp_replace(split_part(left(p_stack, 2000), E'\n', 2), ':\d+:\d+', '', 'g'), ''));
  insert into private.client_errors as e (fp, message, stack, version, page, ua)
  values (f, msg, left(p_stack, 2000), left(p_version, 20), left(p_page, 80), left(p_ua, 160))
  on conflict (fp) do update set count = e.count + 1, last_at = now(), version = excluded.version, page = excluded.page, ua = excluded.ua,
    stack = coalesce(excluded.stack, e.stack),
    status = case when e.status = 'fixed' and excluded.version is distinct from e.version then 'open' else e.status end; -- แก้แล้วแต่รุ่นใหม่ยังเจอ = กลับมาเปิด
  insert into private.client_error_seen as s (fp, user_id) values (f, me)
  on conflict (fp, user_id, day) do update set n = s.n + 1;
end $$;
revoke all on function public.log_client_error(text, text, text, text, text) from public, anon;
grant execute on function public.log_client_error(text, text, text, text, text) to authenticated;

create or replace function public.hub_errors(p_status text default 'open')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.hub_guard();
  if p_status not in ('open', 'fixed', 'ignored') then raise exception 'bad status' using errcode = '22023'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
      'fp', e.fp, 'message', e.message, 'stack', e.stack, 'version', e.version, 'page', e.page, 'ua', e.ua,
      'count', e.count, 'first', e.first_at, 'last', e.last_at, 'status', e.status,
      'people', (select count(distinct s.user_id) from private.client_error_seen s where s.fp = e.fp),
      'people_7d', (select count(distinct s.user_id) from private.client_error_seen s where s.fp = e.fp and s.day > current_date - 7))
    order by e.last_at desc), '[]'::jsonb)
    from (select * from private.client_errors where status = p_status order by last_at desc limit 100) e);
end $$;
revoke all on function public.hub_errors(text) from public, anon;
grant execute on function public.hub_errors(text) to authenticated;

create or replace function public.hub_error_set(p_fp text, p_status text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := private.hub_guard();
begin
  if p_status not in ('open', 'fixed', 'ignored') then raise exception 'bad status' using errcode = '22023'; end if;
  update private.client_errors set status = p_status where fp = p_fp;
  insert into private.hub_log (actor, action, detail)
  values (me, 'error_' || p_status, jsonb_build_object('message', (select left(message, 120) from private.client_errors where fp = p_fp)));
end $$;
revoke all on function public.hub_error_set(text, text) from public, anon;
grant execute on function public.hub_error_set(text, text) to authenticated;

-- ปัญหาที่ไม่เกิดมา 90 วันลบเอง
select cron.schedule('sabaii-purge-client-errors', '47 20 * * *',
  $$delete from private.client_error_seen where day < current_date - 90; delete from private.client_errors where last_at < now() - interval '90 days'$$);

-- ---------------------------------------------------------------- ผู้ใช้
create or replace function private.hub_user_json(p_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', p.id, 'name', p.display_name, 'username', p.username, 'email', p.email, 'avatar', p.avatar_url,
    'role', p.role, 'providers', p.providers, 'created', p.created_at, 'last_seen', p.last_seen_at,
    'onboarded', p.onboarded_at is not null,
    'suspended', coalesce(u.banned_until > now(), false),
    'tasks', (select count(*) from public.items i where i.user_id = p.id and i.kind = 'task' and not i.deleted),
    'done', (select count(*) from public.items i where i.user_id = p.id and i.kind = 'task' and not i.deleted and i.data->>'status' = 'done'),
    'rooms', (select count(*) from public.room_members m where m.user_id = p.id),
    'friends', (select count(*) from public.friendships f where f.status = 'accepted' and (f.a = p.id or f.b = p.id)),
    'reported', (select count(*) from public.content_reports c where c.target_user = p.id),
    'push', exists (select 1 from public.push_subs s where s.user_id = p.id))
  from public.profiles p left join auth.users u on u.id = p.id where p.id = p_id;
$$;
revoke all on function private.hub_user_json(uuid) from public, anon, authenticated;

-- ค้นจากชื่อ / @ชื่อผู้ใช้ / อีเมล · ว่าง = คนที่เปิดแอปล่าสุด · "!" = คนที่ถูกระงับ · "@admin" = ผู้ดูแล
create or replace function public.hub_users(p_q text default '')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare q text := lower(btrim(coalesce(p_q, '')));
begin
  perform private.hub_guard();
  return (select coalesce(jsonb_agg(private.hub_user_json(x.id) order by x.ord), '[]'::jsonb) from (
    select p.id, row_number() over (order by p.last_seen_at desc nulls last, p.created_at desc) ord
    from public.profiles p left join auth.users u on u.id = p.id
    where case
      when q = '' then true
      when q = '!' then u.banned_until > now()
      when q = '@admin' then p.role = 'admin'
      else lower(coalesce(p.display_name, '')) like '%' || replace(replace(q, '%', '\%'), '_', '\_') || '%'
        or coalesce(p.username, '') like replace(replace(ltrim(q, '@'), '%', '\%'), '_', '\_') || '%'
        or lower(coalesce(p.email, '')) like '%' || replace(replace(q, '%', '\%'), '_', '\_') || '%'
        or p.id::text = q
    end
    order by p.last_seen_at desc nulls last, p.created_at desc
    limit 40) x);
end $$;
revoke all on function public.hub_users(text) from public, anon;
grant execute on function public.hub_users(text) to authenticated;

create or replace function public.hub_user_set(p_user uuid, p_action text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := private.hub_guard();
begin
  if p_action not in ('suspend', 'unsuspend', 'make_admin', 'remove_admin') then raise exception 'bad action' using errcode = '22023'; end if;
  if not exists (select 1 from public.profiles where id = p_user) then raise exception 'ไม่เจอผู้ใช้นี้' using errcode = 'P0002'; end if;
  if p_user = me and p_action in ('suspend', 'remove_admin') then raise exception 'ทำกับบัญชีตัวเองไม่ได้' using errcode = 'P0001'; end if;
  if p_action = 'suspend' then
    if (select role from public.profiles where id = p_user) = 'admin' then raise exception 'เลิกเป็นผู้ดูแลก่อน แล้วค่อยระงับ' using errcode = 'P0001'; end if;
    update auth.users set banned_until = 'infinity' where id = p_user;
    delete from auth.sessions where user_id = p_user;          -- หลุดจากทุกเครื่องภายใน ~1 ชม. (token ที่ออกไปแล้วหมดอายุ)
    delete from public.push_subs where user_id = p_user;       -- ไม่เด้งแจ้งเตือนต่อ
  elsif p_action = 'unsuspend' then
    update auth.users set banned_until = null where id = p_user;
  elsif p_action = 'make_admin' then
    update public.profiles set role = 'admin' where id = p_user;
  else
    update public.profiles set role = 'user' where id = p_user;
  end if;
  insert into private.hub_log (actor, action, detail)
  values (me, 'user_' || p_action, jsonb_build_object('user', p_user,
    'name', (select coalesce(display_name, username, email) from public.profiles where id = p_user)));
  return private.hub_user_json(p_user);
end $$;
revoke all on function public.hub_user_set(uuid, text) from public, anon;
grant execute on function public.hub_user_set(uuid, text) to authenticated;

-- ---------------------------------------------------------------- ภาพรวม: เพิ่มสวิตช์ · ปัญหา · ระงับ
do $mig$
declare def text := pg_get_functiondef('public.hub_overview()'::regprocedure);
  old text := $o$    'me', (select$o$;
begin
  if position('''switches''' in def) > 0 then return; end if;
  if position(old in def) = 0 then raise exception 'migration 0027: ไม่เจอจุดแทรกใน hub_overview'; end if;
  execute replace(def, old, $n$    'switches', (select jsonb_object_agg(key, jsonb_build_object('on', on_, 'at', updated_at)) from public.app_switches),
    'errors', jsonb_build_object(
        'open',     (select count(*) from private.client_errors where status = 'open'),
        'new_24h',  (select count(*) from private.client_errors where status = 'open' and first_at > now() - interval '1 day'),
        'people_24h', (select count(distinct user_id) from private.client_error_seen where day >= current_date - 1)),
    'suspended', (select count(*) from auth.users where banned_until > now()),
$n$ || old);
end $mig$;
