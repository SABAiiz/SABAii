-- SABAii 0.61 รายละเอียดของการ์ดห้อง + โควตาผู้ช่วย AI
--   room_cards.note                   รายละเอียดงาน (ครูสั่งอะไร หน้าไหน ส่งยังไง) ≤ 2000 ตัวอักษร · เพื่อนทุกคนในห้องเห็น
--   room_card_note(card, note)        ใส่/แก้รายละเอียด: คนเพิ่มการ์ด หรือหัวห้อง/ผู้ดูแล (สิทธิ์เดียวกับ room_card_edit)
--                                     ไม่แยก/เปลี่ยนลายเซ็น room_card_add เดิม (แอปเก่ายังเรียกได้เหมือนเดิม) · ไม่แจ้งเตือนตอนแก้
--   room_view: card.note
--   private.ai_usage + ai_take(user)  นับครั้งที่ใช้ AI ต่อวัน (เขตเวลาไทย) · เรียกได้เฉพาะ service role (edge function ai-task)
alter table public.room_cards add column if not exists note text;
do $$ begin
  alter table public.room_cards add constraint room_cards_note check (note is null or char_length(note) <= 2000);
exception when duplicate_object then null; end $$;

create or replace function public.room_card_note(p_card uuid, p_note text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); rid uuid; v_by uuid; r text; n text := nullif(btrim(coalesce(p_note, '')), '');
begin
  select room_id, created_by into rid, v_by from public.room_cards where id = p_card;
  if rid is null then raise exception 'ไม่พบการ์ดนี้' using errcode = 'P0002'; end if;
  r := private.room_role(rid);
  if r is null then raise exception 'ไม่ได้อยู่ในห้องนี้' using errcode = '42501'; end if;
  if v_by is distinct from me and r not in ('head', 'mod') then raise exception 'แก้ได้เฉพาะคนเพิ่มการ์ด หัวห้อง และผู้ดูแล' using errcode = '42501'; end if;
  if r not in ('head', 'mod') and exists (select 1 from public.room_members where room_id = rid and user_id = me and muted_until > now()) then
    raise exception 'ตอนนี้ยังแก้การ์ดไม่ได้ (ถูกปิดสิทธิ์ชั่วคราว)' using errcode = 'P0001'; end if;
  if char_length(coalesce(n, '')) > 2000 then raise exception 'รายละเอียดยาวเกิน 2000 ตัวอักษร' using errcode = '22023'; end if;
  update public.room_cards set note = n,
      edited_at = case when note is distinct from n and created_at < now() - interval '2 minutes' then now() else edited_at end,
      edited_by = case when note is distinct from n and created_at < now() - interval '2 minutes' then me else edited_by end
    where id = p_card;
end $$;
revoke all on function public.room_card_note(uuid, text) from public, anon;
grant execute on function public.room_card_note(uuid, text) to authenticated;

-- ---------------------------------------------------------------- room_view แก้เฉพาะจุด (หาข้อความเดิมไม่เจอ = หยุด migration)
do $mig$
declare
  o text := $o$'place', c.place, 'edited_at', c.edited_at,$o$;
  n text := $n$'place', c.place, 'edited_at', c.edited_at, 'note', c.note,$n$;
  def text := pg_get_functiondef('public.room_view(uuid)'::regprocedure);
begin
  if position($x$'note', c.note$x$ in def) > 0 then return; end if; -- ใส่ไปแล้ว
  if position(o in def) = 0 then raise exception 'migration 0030: ไม่เจอข้อความเดิมใน room_view'; end if;
  execute replace(def, o, n);
end $mig$;

-- ---------------------------------------------------------------- โควตา AI
create table if not exists private.ai_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day     date not null,
  n       int  not null default 0,
  primary key (user_id, day)
);
alter table private.ai_usage enable row level security;
revoke all on private.ai_usage from public, anon, authenticated;

create or replace function public.ai_take(p_user uuid)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare d date := (now() at time zone 'Asia/Bangkok')::date; used int;
begin
  insert into private.ai_usage (user_id, day, n) values (p_user, d, 1)
    on conflict (user_id, day) do update set n = private.ai_usage.n + 1
    returning n into used;
  delete from private.ai_usage where user_id = p_user and day < d - 30;
  return used <= 40;
end $$;
revoke all on function public.ai_take(uuid) from public, anon, authenticated;
grant execute on function public.ai_take(uuid) to service_role;
