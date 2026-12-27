-- SABAii 0.99.86: หลังบ้าน (/hub/) หน้าการใช้งาน = รายชื่อห้องทั้งหมด + สุขภาพของการเชื่อม Google Classroom
-- รันซ้ำได้ · อ่านอย่างเดียว ไม่แตะตารางหรือฟังก์ชันเดิม · ต้องรัน 0033 มาก่อน
-- เฉพาะผู้ดูแลระบบ · ไม่คืนรหัสเข้าห้อง ข้อความแชท ชื่องาน หรืออีเมล · Classroom คืนแค่จำนวน ไม่มีชื่อคนหรือชื่อวิชา
--   classroom = null ถ้าฐานข้อมูลยังไม่มี 0037
create or replace function public.hub_rooms()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare gc jsonb; shared integer := 0;
begin
  perform private.hub_need_admin();
  if to_regclass('private.classroom_links') is not null then
    if to_regclass('private.room_classroom') is not null then select count(distinct room_id) into shared from private.room_classroom; end if;
    select jsonb_build_object('total', count(*), 'ok', count(*) filter (where l.state = 'ok'), 'retry', count(*) filter (where l.state = 'retry'),
        'blocked', count(*) filter (where l.state = 'blocked'), 'revoked', count(*) filter (where l.state = 'revoked'),
        'late', count(*) filter (where l.state = 'ok' and coalesce(l.synced_at, l.linked_at) < now() - interval '1 day'),
        'new', count(*) filter (where l.linked_at > now() - interval '7 days'), 'last', max(l.synced_at), 'rooms', shared,
        'tasks', (select count(*) from public.items i where i.kind = 'task' and i.id like 't\_gc%' and not i.deleted
          and i.updated_at > now() - interval '7 days' and private.safe_ts(i.data->>'created_at') > now() - interval '7 days')) into gc from private.classroom_links l;
  end if;
  return jsonb_build_object('now', now(), 'total', (select count(*) from public.rooms), 'classroom', gc,
    'alone', (select count(*) from public.rooms r where (select count(*) from public.room_members m where m.room_id = r.id) = 1),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', z.id, 'name', z.name, 'kind', z.kind, 'head', z.head, 'members', z.members, 'cards', z.cards, 'at', z.at, 'created', z.created_at)
        order by z.at desc nulls last, z.created_at desc, z.id), '[]'::jsonb)
      from (select r.id, r.name, r.kind, r.created_at, p.display_name as head,
          (select count(*) from public.room_members m where m.room_id = r.id) as members,
          (select count(*) from public.room_cards c where c.room_id = r.id and c.state = 'live') as cards,
          greatest((select max(c.created_at) from public.room_cards c where c.room_id = r.id), (select max(g.created_at) from public.room_messages g where g.room_id = r.id)) as at
        from public.rooms r left join public.profiles p on p.id = r.head
        order by at desc nulls last, r.created_at desc, r.id limit 200) z));
end $$;
revoke all on function public.hub_rooms() from public, anon;
grant execute on function public.hub_rooms() to authenticated;
