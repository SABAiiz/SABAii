// 0.20 โหมดท่องจำ — ฟังก์ชันล้วน ไม่แตะ DOM/ที่เก็บข้อมูล (เทสต์ได้ใน Node)
// ของที่ "ไฮไลต์ไว้" กลายเป็นแถบปิดคำตอบ (แบบแผ่นแดงญี่ปุ่น): เส้นปากกาเน้น + ข้อความที่มีพื้นสี (คำสำคัญ/สูตร)
// ไฮไลต์หลายเส้นติดกันในบรรทัดเดียว = แถบเดียว
import { strokeBox } from './pages.js';
import { daysBetween } from './dates.js';

const near = (a, b) => {
  const ov = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0), hmin = Math.min(a.y1 - a.y0, b.y1 - b.y0);
  const gap = Math.max(a.x0, b.x0) - Math.min(a.x1, b.x1);
  return ov > hmin * .5 && gap < 24;
};
/** แถบปิดทั้งหน้า เรียงตามลำดับอ่าน → [{ id, x0, y0, x1, y1, c, ids }] */
export function memoCovers(page, textH = t => t.s * 1.45) {
  const raw = [];
  for (const s of page.strokes || []) if (s.t === 'hl') raw.push({ ...strokeBox(s), c: s.c, ids: [s.id] });
  for (const t of page.texts || []) if (t.bg && (t.v || '').trim()) { const p = t.s * .32; raw.push({ x0: t.x - p, y0: t.y - p * .5, x1: t.x + t.w + p, y1: t.y + textH(t) + p * .5, c: t.bg, ids: [t.id] }); }
  const out = [];
  for (const b of raw.sort((a, c) => a.x0 - c.x0)) {
    const m = out.find(o => near(o, b));
    if (m) { m.x0 = Math.min(m.x0, b.x0); m.y0 = Math.min(m.y0, b.y0); m.x1 = Math.max(m.x1, b.x1); m.y1 = Math.max(m.y1, b.y1); m.ids.push(...b.ids); }
    else out.push({ ...b, ids: [...b.ids] });
  }
  for (const o of out) o.id = o.ids.slice().sort()[0];
  const line = o => Math.round((o.y0 + o.y1) / 2 / 40);
  return out.sort((a, b) => line(a) - line(b) || a.x0 - b.x0);
}
/** แถบที่จุดนั้นแตะโดน (เผื่อขอบ pad) */
export const coverAt = (covers, x, y, pad = 8) => covers.find(o => x >= o.x0 - pad && x <= o.x1 + pad && y >= o.y0 - pad && y <= o.y1 + pad) || null;

/** สีแถบปิด: เข้มกว่าสีไฮไลต์ ทึบ มองไม่ทะลุ */
const DEEP = { '#FFE14D': '#F2B705', '#7CF2B4': '#12A866', '#8FD3FF': '#1C8BE0', '#FFA3C8': '#E2457E', '#FFC078': '#EE7F1A', '#FFF1A8': '#F2B705', '#D3ECFF': '#1C8BE0', '#FFD9E6': '#E2457E', '#D4F7E3': '#12A866' };
export const coverColor = c => DEEP[(c || '').toUpperCase()] || '#7C5CF0';

/** สอบที่ใกล้ที่สุดของวิชานี้ (ภายใน 14 วัน) → { task, days } | null */
export function nextExam(tasks, subjectId, todayYMD) {
  if (!subjectId) return null;
  let best = null;
  for (const t of tasks) {
    if (t.deleted_at || t.status === 'done' || t.type !== 'exam' || t.subject_id !== subjectId || !t.due_date) continue;
    const d = daysBetween(todayYMD, t.due_date);
    if (d >= 0 && d <= 14 && (!best || d < best.days)) best = { task: t, days: d };
  }
  return best;
}
