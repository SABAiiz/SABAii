// 0.60 งานที่จดจากจอล็อก/วิดเจ็ต Android (supabase widget_add) มาถึงเป็น "ข้อความดิบ" + needs_parse
//   เปิดแอปครั้งถัดไป = แกะด้วยตัวแกะเดียวกับช่องพิมพ์หน้าแรก (วิชา · วันส่ง · เวลา · ชนิดงาน)
//   "พรุ่งนี้" นับจากตอนที่จด ไม่ใช่ตอนที่เปิดแอป · แกะไม่ได้อะไร = เก็บชื่อตามที่พิมพ์ แค่ปิดธง
import { draftFromText } from './parse.js';

/** งานนี้ต้องแกะไหม */
export const needsParse = t => !!t && t.needs_parse === true && !t.deleted_at;

/** งาน → patch ที่ใส่กลับ (ปิดธง needs_parse เสมอ) */
export function quickPatch(t, subjects = []) {
  const raw = String(t.raw || t.title || '');
  const made = new Date(t.created_at);
  const d = draftFromText(raw, { now: Number.isNaN(+made) ? new Date() : made, subjects });
  const patch = { needs_parse: false };
  if (d.title && d.title.trim()) patch.title = d.title.trim().slice(0, 200);
  if (d.description && !t.description) patch.description = d.description;
  if (d.subject_id && !t.subject_id) patch.subject_id = d.subject_id;
  if (d.type && d.type !== t.type) patch.type = d.type;
  if (d.due_date && !t.due_date) patch.due_date = d.due_date;
  if (d.due_time && !t.due_time) patch.due_time = d.due_time;
  return patch;
}
