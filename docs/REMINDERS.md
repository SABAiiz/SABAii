# เปิดใช้เตือนอัตโนมัติ (0.99.73)

ทำครั้งเดียว ตามลำดับ · ทำก่อนหรือหลังแอปขึ้นเว็บก็ได้ (แอปถามเซิร์ฟเวอร์เองว่าพร้อมหรือยัง)

1. Deploy ฟังก์ชันสองตัว จากโฟลเดอร์ของ repo

```bash
supabase functions deploy push-reminders --no-verify-jwt --project-ref mojdvfzalfemenpxsoub
```

```bash
supabase functions deploy ai-task --no-verify-jwt --project-ref mojdvfzalfemenpxsoub
```

2. **ทำท้ายสุด** Supabase › SQL Editor › วางทั้งไฟล์ `supabase/migrations/20261227_0038_auto_reminders.sql` › Run (รันซ้ำได้)
   - รันเสร็จ ทุกคนที่เปิดการแจ้งเตือนไว้จะเริ่มได้เตือนอัตโนมัติ (ปิดได้ที่ ฉัน › ตั้งค่า › การแจ้งเตือน)
   - ถ้ารันก่อน deploy: เตือนที่แอปรุ่นก่อนตั้งให้ (หนึ่งทุ่มก่อนวันส่ง) จะไม่เด้งจนกว่าจะ deploy

AI ใช้กุญแจเดิมของ `ai-task` (`GEMINI_API_KEY` / `ANTHROPIC_API_KEY`) ไม่ต้องใส่เพิ่ม

## ดูว่าทำงานไหม

- เด้งไปกี่ครั้ง: `select local_date, right(slot, 1) as part, count(*) from public.push_sent where slot like 'a:%' group by 1, 2 order by 1 desc;`
- AI ถูกใช้: `select day, sum(remind) from private.ai_usage group by 1 order by 1 desc;` (คนละไม่เกิน 12 ครั้งต่อวัน แยกจากการจดงาน)

## ปิดทั้งระบบ

```sql
create or replace function public.remind_ready() returns boolean language sql stable security definer set search_path = '' as $$ select false $$;
create or replace function public.push_auto_due(p_now timestamptz default now()) returns jsonb language sql security definer set search_path = '' stable as $$ select '[]'::jsonb $$;
```
