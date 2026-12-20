// ข้อความที่ผู้ใช้พิมพ์/พูด → "ร่างงาน" สำหรับหน้าตรวจสอบ (ใช้ตัวแกะของ SABAii เอง: thai-parse.js)
import { parseTask, splitLines } from './thai-parse.js';

/** ข้อความ 1 ท่อน → ร่างงาน 1 ชิ้น */
export function draftFromText(text, { now = new Date(), subjects = [] } = {}) {
  const p = parseTask(text, { now, subjects });
  return {
    title: p.title,
    subject_id: p.subject?.id || null,
    subject_name: '',
    type: p.type,
    due_date: p.due_date,
    due_time: p.due_time,
    raw: String(text),
    ...(p.full ? { description: p.full } : {}),
    flags: p.flags,
  };
}

/** 0.50 ประโยคตัวอย่างในกล่อง "พิมพ์" หน้าแรก (0.50.21) — ใช้วิชาของนักเรียนเอง (ชื่อที่สั้นที่สุดที่ตัวแกะรู้จัก) + รูปงานที่แกะได้จริง
 *  เปลี่ยนตามวัน (ไม่สุ่มทุกครั้ง → ข้อความไม่กระพริบตอนเลื่อน) · ไม่มีวิชา = ประโยคตั้งต้น */
const HINT_TASKS = ['ใบงาน 7 ส่งพน.', 'สอบย่อย พฤหัส', 'แบบฝึก 2.1 ส่งพุธ', 'สรุปบท 3 ส่งจ.', 'รายงาน ส่งศ.'];
export function exampleLine(subjects = [], day = new Date().getDay()) {
  // ชื่อวิชา (ตัด "ภาษา") ถ้าสั้นพอ · ไม่งั้นชื่อเล่นตัวแรกที่ผู้ใช้ตั้ง ("คณิต" ก่อน "เลข") · ไม่มีเลย = ตัวที่สั้นสุด
  const short = s => { const ks = [s.name.replace(/^ภาษา/, ''), ...(s.aliases || [])].filter(k => /[ก-๙]/.test(k) && k.length >= 2); return ks.find(k => k.length <= 7) || ks.sort((a, b) => a.length - b.length)[0] || s.name; };
  if (!subjects.length) return 'เช่น คณิต ใบงาน 7 ส่งพน.';
  return `เช่น ${short(subjects[day % subjects.length])} ${HINT_TASKS[day % HINT_TASKS.length]}`;
}

/** หลายบรรทัด = หลายงาน (หัวเรื่องแบบ "การบ้านประจำสัปดาห์" ไม่นับเป็นงาน) */
export function draftsFromText(text, opts = {}) {
  if (!String(text || '').trim()) return [];
  return splitLines(text, opts.subjects || []).map(s => draftFromText(s, opts));
}
