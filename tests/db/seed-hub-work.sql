-- ข้อมูลสมมติของ "ใครจดงานบ้าง" (รันต่อจาก seed-hub-pages.sql · ห้ามรันบนฐานข้อมูลจริง)
--   งานเดิมใน seed ใส่ source = 'type' ซึ่งแอปไม่เคยใช้ → เปลี่ยนเป็นวิธีจดจริง (จำนวนงานไม่เปลี่ยน)
update public.items set data = data || jsonb_build_object('source', (array['text','text','text','photo','voice','teacher'])[1 + abs(hashtext(id || user_id::text)) % 6], 'title', 'ข้อความลับของเด็ก')
where kind = 'task' and data->>'source' is distinct from 'sample';
update public.items set data = data || jsonb_build_object('due_date', to_char(updated_at + interval '3 days', 'YYYY-MM-DD'), 'completed_at', case when data->>'status' = 'done' then updated_at + make_interval(days => abs(hashtext(id)) % 5) end)
where kind = 'task' and id like 'n%';
