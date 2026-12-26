-- SABAii 0.99.66: Google Classroom → งานเข้าแอปเอง (ตัวดึง: supabase/functions/classroom · วิธีตั้ง: docs/CLASSROOM.md)
-- รันซ้ำได้ · เพิ่มอย่างเดียว ไม่แก้ของเดิม
--   private.classroom_links = 1 แถว/บัญชีที่เชื่อม · token เข้ารหัสจากตัวฟังก์ชันแล้ว ฐานข้อมูลอ่านไม่ออก · ลบบัญชี = หายตาม
--   งานที่ดึงมาอยู่ใน public.items เหมือนงานอื่น (id ขึ้นต้น t_gc) → ซิงก์ แจ้งเตือน วิดเจ็ต ใช้ของเดิมทั้งหมด
--   ผู้ใช้เรียกได้แค่ classroom_status() ของตัวเอง · ที่เหลือ service_role เท่านั้น

create table if not exists private.classroom_links (
  user_id   uuid        primary key references auth.users (id) on delete cascade,
  token     text        not null check (char_length(token) between 20 and 4000),
  email     text        not null default '',
  state     text        not null default 'ok' check (state in ('ok', 'retry', 'blocked', 'revoked')),
  linked_at timestamptz not null default now(),
  tried_at  timestamptz,
  synced_at timestamptz,
  next_at   timestamptz not null default now(),
  fails     integer     not null default 0
);
-- courses = ห้องเรียนที่เจอรอบล่าสุด [{id,name}] · skip = ห้องที่นักเรียนปิด (ไม่ดึงงานจากห้องนั้น)
alter table private.classroom_links add column if not exists courses jsonb not null default '[]', add column if not exists skip text[] not null default '{}';
create index if not exists classroom_links_next on private.classroom_links (next_at) where state <> 'revoked';
alter table private.classroom_links enable row level security;
revoke all on private.classroom_links from public, anon, authenticated;

-- ---------------------------------------------------------------- ผู้ใช้: เชื่อมอยู่ไหม
create or replace function public.classroom_status()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('email', l.email, 'state', l.state, 'synced_at', l.synced_at, 'courses', l.courses, 'skip', to_jsonb(l.skip))
  from private.classroom_links l where l.user_id = (select auth.uid());
$$;
revoke all on function public.classroom_status() from public, anon;
grant execute on function public.classroom_status() to authenticated;

/** เปิด/ปิดห้องเรียนที่จะดึงงาน · เปิดกลับ = ดึงรอบถัดไปเลย */
create or replace function public.classroom_skip(p_course text, p_skip boolean)
returns void language sql security definer set search_path = '' as $$
  update private.classroom_links l set
    skip = case when p_skip then (array_append(array_remove(l.skip, p_course), p_course)) else array_remove(l.skip, p_course) end,
    next_at = case when p_skip then l.next_at else least(l.next_at, now()) end
  where l.user_id = (select auth.uid()) and p_course ~ '^[0-9]{1,30}$' and (not p_skip or cardinality(l.skip) < 200);
$$;
revoke all on function public.classroom_skip(text, boolean) from public, anon;
grant execute on function public.classroom_skip(text, boolean) to authenticated;

-- ---------------------------------------------------------------- ตัวดึง (service_role)
create or replace function public.classroom_save(p_user uuid, p_token text, p_email text)
returns void language sql security definer set search_path = '' as $$
  insert into private.classroom_links as l (user_id, token, email, tried_at, next_at)
  values (p_user, p_token, coalesce(p_email, ''), now(), now() + interval '30 minutes')
  on conflict (user_id) do update set token = excluded.token, email = excluded.email, state = 'ok', linked_at = now(), tried_at = now(), next_at = excluded.next_at, fails = 0;
$$;

create or replace function public.classroom_drop(p_user uuid)
returns text language sql security definer set search_path = '' as $$
  delete from private.classroom_links where user_id = p_user returning token;
$$;

/** เปิดแอป/กดดึงเดี๋ยวนี้: คนละไม่เกินนาทีละครั้ง */
create or replace function public.classroom_take(p_user uuid)
returns text language sql security definer set search_path = '' as $$
  update private.classroom_links set tried_at = now(), next_at = now() + interval '30 minutes'
  where user_id = p_user and state <> 'revoked' and coalesce(tried_at < now() - interval '1 minute', true) returning token;
$$;

/** คนที่ถึงรอบ · หยิบแล้วเลื่อนรอบถัดไปทันที = สองรอบซ้อนกันไม่ดึงคนเดียวกันซ้ำ */
create or replace function public.classroom_due(p_limit integer default 20)
returns table (user_id uuid, token text) language sql security definer set search_path = '' as $$
  update private.classroom_links l set tried_at = now(), next_at = now() + interval '30 minutes'
  from (select k.user_id from private.classroom_links k where k.next_at <= now() and k.state <> 'revoked'
        order by k.next_at limit least(greatest(p_limit, 1), 100) for update skip locked) d
  where l.user_id = d.user_id returning l.user_id, l.token;
$$;

/** จดผล · พลาดติดกัน = เว้นนานขึ้น (1 → 2 → 4 … ไม่เกิน 24 ชม.) */
create or replace function public.classroom_mark(p_user uuid, p_state text)
returns void language sql security definer set search_path = '' as $$
  update private.classroom_links set state = p_state,
    synced_at = case when p_state = 'ok' then now() else synced_at end,
    fails = case when p_state = 'ok' then 0 else fails + 1 end,
    next_at = case when p_state = 'ok' then next_at else now() + interval '1 hour' * least(24, power(2, least(fails, 5))) end
  where user_id = p_user;
$$;

create or replace function public.classroom_courses(p_user uuid, p_courses jsonb)
returns void language sql security definer set search_path = '' as $$
  update private.classroom_links set courses = p_courses where user_id = p_user and jsonb_typeof(p_courses) = 'array' and courses is distinct from p_courses;
$$;

/** ของที่ตัวดึงต้องรู้: งานจาก Classroom ที่เคยดึง (รวมที่ลบแล้ว) + วิชา + เปิดแจ้งเตือนไว้ไหม · ไม่อ่านงานอื่น โน้ต หรือรูป */
create or replace function public.classroom_state(p_user uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'skip', coalesce((select to_jsonb(l.skip) from private.classroom_links l where l.user_id = p_user), '[]'::jsonb),
    'push', exists (select 1 from public.push_subs s where s.user_id = p_user),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('kind', i.kind, 'id', i.id, 'data', i.data, 'deleted', i.deleted, 'seq', i.seq))
      from public.items i where i.user_id = p_user and (i.kind = 'subject' or (i.kind = 'task' and i.id like 't\_gc%'))), '[]'::jsonb));
$$;

/** เขียนงาน/วิชา · แถวใหม่ = ยังไม่มีเท่านั้น · แถวเดิม = seq ต้องยังเป็นรุ่นที่อ่านมา (ผู้ใช้เพิ่งแก้ = ข้าม รอบหน้าค่อยว่ากัน) · คืน id ที่เขียนได้ */
create or replace function public.classroom_apply(p_user uuid, p_ops jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare op jsonb; n integer; done jsonb := '[]';
begin
  if jsonb_typeof(p_ops) <> 'array' then raise exception 'p_ops must be an array'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_user::text, 0)); -- เหมือน sync_push
  for op in select value from jsonb_array_elements(p_ops) limit 1000 loop
    continue when not coalesce((op->>'kind' = 'task' and op->>'id' ~ '^t_gc[0-9]+_[0-9]+$') or (op->>'kind' = 'subject' and op->>'id' ~ '^s_gc[0-9]+$'), false);
    if op->>'seq' is null then
      insert into public.items (user_id, kind, id, data, deleted, updated_at, seq)
      values (p_user, op->>'kind', op->>'id', op->'data', false, now(), nextval('public.items_seq')) on conflict do nothing;
    else
      update public.items set data = op->'data', updated_at = now(), seq = nextval('public.items_seq')
      where user_id = p_user and kind = op->>'kind' and id = op->>'id' and not deleted and seq = (op->>'seq')::bigint;
    end if;
    get diagnostics n = row_count;
    if n > 0 then done := done || jsonb_build_array(op->>'id'); end if;
  end loop;
  return done;
end;
$$;

create or replace function public.classroom_cron_ok(p_key text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from vault.decrypted_secrets where name = 'classroom_cron_key' and decrypted_secret = p_key);
$$;

-- ---------------------------------------------------------------- แจ้งเตือน "ครูสั่งงานใหม่" (push-reminders เรียกทุกรอบ)
--   gn:@<เวลา> = งานใหม่ตั้งแต่เด้งครั้งก่อน รวมเป็นอันเดียว · งานที่ดึงตอนเชื่อมครั้งแรกไม่เด้ง · 22:00–07:00 เงียบ แล้วรวมเด้งตอนเช้า
create or replace function public.push_classroom_due(p_now timestamptz default now())
returns table (user_id uuid, slot text, subject text, local_date date, tasks jsonb, subs jsonb)
language sql security definer set search_path = '' stable as $$
  with u as (
    select distinct on (ps.user_id) ps.user_id, (p_now at time zone ps.tz) as local_ts, l.linked_at
    from public.push_subs ps join private.classroom_links l on l.user_id = ps.user_id order by ps.user_id, ps.updated_at desc
  ), m as (
    select u.*, coalesce((select max(private.push_slot_at(x.slot)) from public.push_sent x where x.user_id = u.user_id and x.slot like 'gn:@%'), '-infinity'::timestamptz) as last_at
    from u where not private.push_quiet(u.local_ts, null, p_now)
  ), t as (
    select m.user_id, m.local_ts, i.id, i.data, private.try_ts(i.data->>'created_at') as at,
      private.try_date(i.data->>'due_date') - m.local_ts::date as days
    from m join public.items i on i.user_id = m.user_id and i.kind = 'task' and i.id like 't\_gc%' and not i.deleted
    where i.data->>'deleted_at' is null and coalesce(i.data->>'status', 'todo') <> 'done'
      and private.try_ts(i.data->>'created_at') > greatest(m.last_at, m.linked_at + interval '3 minutes', private.push_awake_since(m.local_ts, 3, p_now))
      and private.try_ts(i.data->>'created_at') <= p_now - interval '2 minutes' -- เผื่อตัวดึงกำลังเขียนอยู่ = ไม่ตกหล่นระหว่างสองรอบ
  )
  select t.user_id, 'gn:@' || floor(extract(epoch from p_now - interval '2 minutes'))::bigint, null::text, t.local_ts::date,
    jsonb_agg(jsonb_build_object('type', 'new', 'id', t.id, 'title', t.data->>'title', 'days', t.days) order by t.days nulls last, t.at),
    (select jsonb_agg(jsonb_build_object('endpoint', ps.endpoint, 'p256dh', ps.p256dh, 'auth', ps.auth)) from public.push_subs ps where ps.user_id = t.user_id)
  from t group by t.user_id, t.local_ts;
$$;

revoke all on function public.classroom_save(uuid, text, text), public.classroom_drop(uuid), public.classroom_take(uuid), public.classroom_due(integer), public.classroom_mark(uuid, text), public.classroom_courses(uuid, jsonb),
  public.classroom_state(uuid), public.classroom_apply(uuid, jsonb), public.classroom_cron_ok(text), public.push_classroom_due(timestamptz) from public, anon, authenticated;
grant execute on function public.classroom_save(uuid, text, text), public.classroom_drop(uuid), public.classroom_take(uuid), public.classroom_due(integer), public.classroom_mark(uuid, text), public.classroom_courses(uuid, jsonb),
  public.classroom_state(uuid), public.classroom_apply(uuid, jsonb), public.classroom_cron_ok(text), public.push_classroom_due(timestamptz) to service_role;

-- ---------------------------------------------------------------- รอบเวลา
do $$ begin
  if not exists (select 1 from vault.secrets where name = 'classroom_cron_key') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'classroom_cron_key', 'SABAii classroom cron → edge function');
  end if;
end $$;
select cron.unschedule('sabaii-classroom') where exists (select 1 from cron.job where jobname = 'sabaii-classroom');
-- ไม่มีใครถึงรอบ = ไม่เรียกฟังก์ชันเลย
select cron.schedule('sabaii-classroom', '2-59/5 * * * *', $$
  select net.http_post(
    url := 'https://mojdvfzalfemenpxsoub.supabase.co/functions/v1/classroom',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-key', (select decrypted_secret from vault.decrypted_secrets where name = 'classroom_cron_key' limit 1)),
    body := '{"run":"cron"}'::jsonb,
    timeout_milliseconds := 100000)
  where exists (select 1 from private.classroom_links where next_at <= now() and state <> 'revoked');
$$);
