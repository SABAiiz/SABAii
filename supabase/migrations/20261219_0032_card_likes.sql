-- SABAii หัวใจบนโพสต์ในฟีดห้อง (เจ้าของ: "เพิ่มปุ่มหัวใจ")
--   room_card_likes                ใครกดหัวใจการ์ดไหน (1 คน 1 ครั้งต่อการ์ด) · ลบการ์ด/บัญชี = หายตาม
--   room_card_like(card, on)       กด/เอาออก · เฉพาะสมาชิกห้อง และการ์ดที่ขึ้นแล้ว (live) · คนถูกปิดสิทธิ์โพสต์ยังกดได้ (เหมือนอีโมจิในแชท)
--   room_view: card.likes (กี่คน · นับเฉพาะคนที่ยังอยู่ในห้อง) · card.liked (ฉันกดไหม)
--   ไม่แจ้งเตือน · แอปที่ยังไม่อัปเดตไม่กระทบ · ยังไม่รันไฟล์นี้ = แอปไม่แสดงปุ่มหัวใจ
create table if not exists public.room_card_likes (
  card_id uuid not null references public.room_cards (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  at      timestamptz not null default now(),
  primary key (card_id, user_id)
);
create index if not exists room_card_likes_user on public.room_card_likes (user_id);
comment on table public.room_card_likes is 'SABAii: hearts on room feed posts. Access only via room_* functions.';
alter table public.room_card_likes enable row level security;
revoke all on public.room_card_likes from public, anon, authenticated;

create or replace function public.room_card_like(p_card uuid, p_on boolean default true)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); rid uuid; st text;
begin
  select room_id, state into rid, st from public.room_cards where id = p_card;
  if rid is null then raise exception 'ไม่พบการ์ดนี้' using errcode = 'P0002'; end if;
  if not private.room_member(rid) then raise exception 'ไม่ได้อยู่ในห้องนี้' using errcode = '42501'; end if;
  if not coalesce(p_on, true) then delete from public.room_card_likes where card_id = p_card and user_id = me; return; end if;
  if st <> 'live' then raise exception 'การ์ดนี้ยังไม่ขึ้นห้อง' using errcode = 'P0001'; end if;
  insert into public.room_card_likes (card_id, user_id) values (p_card, me) on conflict do nothing;
end $$;
revoke all on function public.room_card_like(uuid, boolean) from public, anon;
grant execute on function public.room_card_like(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------- room_view แก้เฉพาะจุด (หาข้อความเดิมไม่เจอ = หยุด migration)
do $mig$
declare
  o text := $o$'edited_at', c.edited_at, 'note', c.note,$o$;
  n text := $n$'edited_at', c.edited_at, 'note', c.note,
                  'likes', (select count(*) from public.room_card_likes l join public.room_members x on x.user_id = l.user_id and x.room_id = p_room where l.card_id = c.id),
                  'liked', exists (select 1 from public.room_card_likes l where l.card_id = c.id and l.user_id = me),$n$;
  def text := pg_get_functiondef('public.room_view(uuid)'::regprocedure);
begin
  if position($x$public.room_card_likes$x$ in def) > 0 then return; end if; -- ใส่ไปแล้ว
  if position(o in def) = 0 then raise exception 'migration 0032: ไม่เจอข้อความเดิมใน room_view'; end if;
  execute replace(def, o, n);
end $mig$;
