-- SABAii 0.53.26: อ่านแล้ว (read receipts) ในแชทห้อง
-- room_channel_reads เก็บ "อ่านถึงเมื่อไร" ของแต่ละคนต่อช่องอยู่แล้ว (0.35 · ใช้นับเลขยังไม่อ่าน)
-- ฟังก์ชันนี้แค่เปิดให้สมาชิกในห้องเห็นตำแหน่งที่เพื่อนอ่านถึง → หน้าแชทโชว์หน้าเพื่อนใต้ข้อความที่อ่านถึง + "อ่านแล้ว"
-- อ่านอย่างเดียว · เฉพาะสมาชิกของห้องนั้น (private.room_chat_room ตรวจให้) · เฉพาะคนที่ยังอยู่ในห้อง · ไม่รวมตัวเอง

create or replace function public.room_chat_reads(p_channel uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare rid uuid := private.room_chat_room(p_channel);
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('user', r.user_id, 'at', r.read_at)), '[]'::jsonb)
    from public.room_channel_reads r
    join public.room_members mb on mb.room_id = rid and mb.user_id = r.user_id
    where r.channel_id = p_channel and r.user_id <> (select auth.uid()) and r.read_at >= mb.joined_at);
end $$;

revoke all on function public.room_chat_reads(uuid) from public, anon;
grant execute on function public.room_chat_reads(uuid) to authenticated;
