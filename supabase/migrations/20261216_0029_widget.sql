-- SABAii วิดเจ็ต Android (0.60): วิดเจ็ตหน้าจอหลัก "ใกล้ส่ง" + จดงานจากจอล็อก
--
-- แอป Android ส่วน native (วิดเจ็ต · แจ้งเตือนจดงาน) ไม่มี session ของเว็บ → ใช้ "กุญแจวิดเจ็ต" ของแต่ละเครื่อง
--   ได้จาก widget_link() ตอนผู้ใช้ที่เข้าสู่ระบบแล้วกด "เชื่อมวิดเจ็ต" ในแอป · เซิร์ฟเวอร์เก็บแค่ sha256 · คนละไม่เกิน 5 เครื่อง (เกิน = ลบที่ไม่ได้ใช้นานสุด)
--   กุญแจทำได้ 3 อย่างเท่านั้น: widget_feed อ่านงานที่ยังไม่เสร็จ 8 ชิ้น · widget_done ติ๊กงานว่าเสร็จ · widget_add จดงานใหม่ (ข้อความดิบ)
--   อ่านโน้ต รูป ห้อง แชท หรือแก้อย่างอื่นไม่ได้ · ออกจากระบบ/ปิดวิดเจ็ต = widget_unlink ลบกุญแจทั้งหมดของบัญชี
--   แถวที่เขียนผ่านกุญแจ เดินทางเหมือน sync_push (seq ใหม่ · updated_at ใหม่) → เครื่องอื่นดึงไปตามปกติ
--   งานที่จดจากจอล็อกมี needs_parse = true → แอปแกะวันส่ง/วิชาด้วยตัวแกะเดิม (src/domain/quick.js) ตอนเปิดครั้งถัดไป

create table if not exists private.widget_keys (
  key_hash    text        primary key check (key_hash ~ '^[0-9a-f]{64}$'),
  user_id     uuid        not null references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  used_at     timestamptz not null default now(),
  adds        integer     not null default 0,
  adds_from   timestamptz not null default now()
);
create index if not exists widget_keys_user on private.widget_keys (user_id);
alter table private.widget_keys enable row level security;
revoke all on private.widget_keys from public, anon, authenticated;

create or replace function private.widget_hash(p_key text)
returns text language sql immutable set search_path = '' as $$
  select encode(pg_catalog.sha256(pg_catalog.convert_to(p_key, 'UTF8')), 'hex');
$$;
revoke all on function private.widget_hash(text) from public, anon, authenticated;

create or replace function private.widget_now()
returns text language sql stable set search_path = '' as $$
  select pg_catalog.to_char(pg_catalog.now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
$$;
revoke all on function private.widget_now() from public, anon, authenticated;

/** กุญแจ → user_id (และบันทึกว่าใช้ล่าสุดเมื่อไหร่) · กุญแจผิดรูป/ไม่มี = error เดียวกัน (ไม่บอกว่าผิดตรงไหน) */
create or replace function private.widget_user(p_key text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare uid uuid;
begin
  if p_key is null or p_key !~ '^[0-9a-f]{64}$' then raise exception 'widget key invalid' using errcode = '28000'; end if;
  update private.widget_keys set used_at = now() where key_hash = private.widget_hash(p_key) returning user_id into uid;
  if uid is null then raise exception 'widget key invalid' using errcode = '28000'; end if;
  return uid;
end;
$$;
revoke all on function private.widget_user(text) from public, anon, authenticated;

-- ---------------------------------------------------------------- เชื่อม / ยกเลิก (ผู้ใช้ที่เข้าสู่ระบบ)
create or replace function public.widget_link()
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  k text := pg_catalog.replace(gen_random_uuid()::text, '-', '') || pg_catalog.replace(gen_random_uuid()::text, '-', '');
begin
  if uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  insert into private.widget_keys (key_hash, user_id) values (private.widget_hash(k), uid);
  delete from private.widget_keys w using (
    select key_hash, row_number() over (order by used_at desc, created_at desc) as n from private.widget_keys where user_id = uid) x
  where w.key_hash = x.key_hash and x.n > 5;
  return k;
end;
$$;
revoke all on function public.widget_link() from public, anon;
grant execute on function public.widget_link() to authenticated;

create or replace function public.widget_unlink()
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '28000'; end if;
  delete from private.widget_keys where user_id = auth.uid();
end;
$$;
revoke all on function public.widget_unlink() from public, anon;
grant execute on function public.widget_unlink() to authenticated;

-- ---------------------------------------------------------------- ใช้จากวิดเจ็ต (anon + กุญแจ)
/** งานที่ยังไม่เสร็จ 8 ชิ้น เรียงกำหนดส่ง (ไม่มีกำหนด = ท้าย) + จำนวนทั้งหมด · วิชา = ชื่อกับสี */
create or replace function public.widget_feed(p_key text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.widget_user(p_key);
begin
  return (
    with open as (
      select t.id, t.data from public.items t
      where t.user_id = uid and t.kind = 'task' and not t.deleted
        and t.data->>'deleted_at' is null and coalesce(t.data->>'status', 'todo') <> 'done'
    )
    select jsonb_build_object(
      'open', (select count(*) from open),
      'tasks', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'id', o.id, 'title', o.data->>'title', 'type', o.data->>'type',
                 'due_date', o.data->>'due_date', 'due_time', o.data->>'due_time',
                 'subject', s.data->>'name', 'color', s.data->>'color')
               order by o.data->>'due_date' nulls last, o.data->>'due_time' nulls last, o.data->>'created_at')
        from (select * from open order by data->>'due_date' nulls last, data->>'due_time' nulls last, data->>'created_at' limit 8) o
        left join public.items s on s.user_id = uid and s.kind = 'subject' and s.id = o.data->>'subject_id' and not s.deleted
      ), '[]'::jsonb))
  );
end;
$$;
revoke all on function public.widget_feed(text) from public;
grant execute on function public.widget_feed(text) to anon, authenticated;

/** ติ๊กงานว่าเสร็จ · งานเสร็จแล้ว/ไม่มี = false */
create or replace function public.widget_done(p_key text, p_id text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare uid uuid := private.widget_user(p_key); ts text := private.widget_now(); n integer;
begin
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 0)); -- เหมือน sync_push: seq ของผู้ใช้คนเดียวเรียงตามลำดับที่บันทึก
  update public.items
     set data = data || jsonb_build_object('status', 'done', 'completed_at', ts, 'updated_at', ts),
         updated_at = now(), seq = nextval('public.items_seq')
   where user_id = uid and kind = 'task' and id = p_id and not deleted
     and data->>'deleted_at' is null and coalesce(data->>'status', 'todo') <> 'done';
  get diagnostics n = row_count;
  return n > 0;
end;
$$;
revoke all on function public.widget_done(text, text) from public;
grant execute on function public.widget_done(text, text) to anon, authenticated;

/** จดงานใหม่จากจอล็อก (ข้อความดิบ ≤ 200 ตัว) · กุญแจละไม่เกิน 60 งาน/ชม. · คืน id ของงาน */
create or replace function public.widget_add(p_key text, p_text text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.widget_user(p_key);
  txt text := pg_catalog.left(pg_catalog.btrim(pg_catalog.regexp_replace(coalesce(p_text, ''), '\s+', ' ', 'g')), 200);
  ts text := private.widget_now();
  tid text := 't_w' || pg_catalog.left(pg_catalog.replace(gen_random_uuid()::text, '-', ''), 20);
  ok boolean;
begin
  if txt = '' then raise exception 'empty task' using errcode = '22023'; end if;
  update private.widget_keys
     set adds = case when adds_from < now() - interval '1 hour' then 1 else adds + 1 end,
         adds_from = case when adds_from < now() - interval '1 hour' then now() else adds_from end
   where key_hash = private.widget_hash(p_key)
  returning adds <= 60 into ok;
  if not ok then raise exception 'too many tasks from widget, try again later' using errcode = '54000'; end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 0));
  insert into public.items (user_id, kind, id, data, deleted, updated_at, seq)
  values (uid, 'task', tid, jsonb_build_object(
    'id', tid, 'title', txt, 'raw', txt, 'needs_parse', true, 'subject_id', null, 'description', '', 'type', 'homework',
    'due_date', null, 'due_time', null, 'end_time', null, 'place', '', 'status', 'todo', 'est_min', null, 'source', 'quick',
    'created_at', ts, 'updated_at', ts, 'completed_at', null, 'deleted_at', null), false, now(), nextval('public.items_seq'));
  return tid;
end;
$$;
revoke all on function public.widget_add(text, text) from public;
grant execute on function public.widget_add(text, text) to anon, authenticated;
