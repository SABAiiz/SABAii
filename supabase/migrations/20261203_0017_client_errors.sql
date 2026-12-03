-- 0.35.1 เก็บ error ที่เกิดบนเครื่องผู้ใช้ (ไม่ต้องใช้บริการภายนอก) — เดิมแอปพังบนเครื่องใคร ทีมไม่มีทางรู้
--   เก็บ: ข้อความ error · ตำแหน่งในโค้ด · ชื่อหน้า (ไม่มี id) · รุ่นแอป · ชนิดเบราว์เซอร์ · ออนไลน์ไหม · ไม่เก็บเนื้อหางาน/โน้ต
--   ดูได้จาก Supabase dashboard (Table editor → client_errors) หรือ SQL: select * from client_errors order by at desc
--   เรียกได้แม้ยังไม่เข้าสู่ระบบ (แอปอาจพังที่หน้าเข้าสู่ระบบ) → กันยิงขยะ: ทั้งระบบ ≤ 100 รายการ/10 นาที และ ≤ 2,000 รายการ/วัน
--   · คนละ ≤ 20 รายการ/ชั่วโมง · แต่ละช่องตัดความยาว · เก็บ 7 วัน → แย่สุดไม่เกิน ~20 MB
create table if not exists public.client_errors (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  user_id uuid,
  version text, route text, message text not null, stack text, ua text, online boolean
);
alter table public.client_errors enable row level security;
revoke all on public.client_errors from anon, authenticated;
create index if not exists client_errors_at on public.client_errors (at desc);
create index if not exists client_errors_user on public.client_errors (user_id, at desc);

create or replace function public.log_client_error(p jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if jsonb_typeof(p) is distinct from 'object' or coalesce(btrim(p->>'msg'), '') = '' then return; end if;
  if (select count(*) from public.client_errors where at > now() - interval '10 minutes') >= 100 then return; end if;
  if (select count(*) from public.client_errors where at > now() - interval '1 day') >= 2000 then return; end if;
  if me is not null and (select count(*) from public.client_errors where user_id = me and at > now() - interval '1 hour') >= 20 then return; end if;
  insert into public.client_errors (user_id, version, route, message, stack, ua, online)
  values (me, left(p->>'v', 20), left(p->>'route', 40), left(p->>'msg', 300), left(p->>'stack', 1000), left(p->>'ua', 200),
          case when p->>'online' in ('true', 'false') then (p->>'online')::boolean end);
  if random() < 0.05 then delete from public.client_errors where at < now() - interval '7 days'; end if;
end $$;
revoke all on function public.log_client_error(jsonb) from public;
grant execute on function public.log_client_error(jsonb) to anon, authenticated;
