-- 0.34.2 — ช่องสดของห้อง (Supabase Realtime) เป็น "ช่องส่วนตัว" (private channel)
--
-- ปัญหาเดิม (live.js ต่อแบบ private:false):
--   ช่อง realtime:sabaii-room-<uuid> เปิดสาธารณะ → ใครก็ตามที่รู้ UUID ห้อง + มี token ผู้ใช้ใด ๆ
--   สามารถเข้าช่องเพื่อ (1) ดู id ผู้ใช้ที่ออนไลน์อยู่ (2) ปลอม presence เป็น id คนอื่น
--   (3) ยิง broadcast สั่งให้เครื่องสมาชิกคนอื่นโหลดใหม่/เด้งสติกเกอร์ และ "คนที่ถูกเตะออกจากห้องแล้ว" ยังค้างเข้าช่องได้
--   (เนื้อหาการ์ดจริงยังปลอดภัยเพราะดึงผ่าน room_view ที่เช็กสมาชิก — ช่องนี้รั่วแค่ presence/broadcast)
--
-- แก้: client ต่อแบบ private:true (src/data/live.js) + นโยบายด้านล่างตรวจ "เป็นสมาชิกห้องนั้นจริง" ทุกครั้งที่รับ/ส่งในช่อง
--   ตรวจด้วย private.room_member(<uuid จากชื่อ topic>) ซึ่งอิง auth.uid() ของผู้ต่อ — ปลอมไม่ได้ · คนถูกเตะหลุดทันที
--
-- ⚠️ ลำดับการ deploy สำคัญ: ต้อง apply migration นี้ "ก่อน" ปล่อยฝั่ง client ที่ตั้ง private:true
--    ถ้า client private:true แต่ DB ยังไม่มี policy นี้ → เข้าช่องไม่ได้ = จุดเขียว/อัปเดตสดของห้องจะไม่ทำงาน
--    ควรทดสอบบน Supabase branch/preview ก่อนขึ้นจริง (เข้าห้องด้วย 2 บัญชี เห็นจุดเขียวกัน = ผ่าน)

alter table realtime.messages enable row level security;

-- ดึง uuid ของห้องจากชื่อ topic "sabaii-room-<uuid>" (topic อื่น/รูปแบบผิด → null → ไม่ผ่าน)
-- รับข้อความในช่อง (presence_state · broadcast cards/สติกเกอร์) — เฉพาะสมาชิกห้องนั้น
drop policy if exists "sabaii room members read" on realtime.messages;
create policy "sabaii room members read"
  on realtime.messages for select to authenticated
  using (
    realtime.topic() like 'sabaii-room-%'
    and private.room_member(nullif(substring(realtime.topic() from '^sabaii-room-(.*)$'), '')::uuid)
  );

-- ส่งข้อความในช่อง (track presence · broadcast) — เฉพาะสมาชิกห้องนั้น
drop policy if exists "sabaii room members write" on realtime.messages;
create policy "sabaii room members write"
  on realtime.messages for insert to authenticated
  with check (
    realtime.topic() like 'sabaii-room-%'
    and private.room_member(nullif(substring(realtime.topic() from '^sabaii-room-(.*)$'), '')::uuid)
  );
