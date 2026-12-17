// 0.61 ผู้ช่วย AI จัดงาน (edge function ai-task → Claude)
//   ข้อความที่พิมพ์ / วางจาก LINE / แชร์จากแอปโน้ต / รูปใบงาน → ร่างงาน: ชื่อสั้นชัด · วิชา · ประเภท · วันส่ง · รายละเอียด (สรุป + ขั้นแรก)
//   ต้องเข้าระบบ · ออฟไลน์/ยังไม่เข้าระบบ/AI ล้ม = ใช้ตัวแกะในเครื่องแบบเดิม (ไม่มีอะไรหาย)
import { today, app, visibleSubjects } from './shared.js';
import { TYPES } from '../domain/tasks.js';

export const aiReady = () => !!app.cloud?.user() && navigator.onLine !== false;

const norm = s => String(s || '').toLowerCase().replace(/^ภาษา/, '').replace(/[\s.]/g, '');
/** ชื่อวิชาที่ AI ตอบ → วิชาของนักเรียน (ชื่อ · ชื่อเล่น · ตัด "ภาษา") · ไม่เจอ = null (ไม่สร้างวิชาใหม่ให้รก) */
export function matchSubject(name, subjects = visibleSubjects()) {
  const n = norm(name); if (!n) return null;
  const live = subjects;
  const keys = s => [s.name, ...(s.aliases || [])].map(norm).filter(Boolean);
  return live.find(s => keys(s).includes(n))
    || live.find(s => keys(s).some(k => k.length >= 2 && (n.startsWith(k) || k.startsWith(n))))
    || null;
}

/** รายละเอียด + ขั้นแรก → ข้อความรายละเอียดของงาน (ขั้นแรกเป็นช่องติ๊ก ☐ ใช้กับหน้าโน้ตได้เลย) */
export function detailText(t) {
  const lines = [];
  if (t.details?.trim()) lines.push(t.details.trim());
  if (t.steps?.length) lines.push((lines.length ? '\n' : '') + 'เริ่มยังไง\n' + t.steps.map(s => '☐ ' + s).join('\n'));
  return lines.join('\n').slice(0, 2000);
}

async function b64(blob) {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let s = '';
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
}

/** เรียก AI · คืน { drafts, note } · ล้ม = throw (ข้อความภาษาไทยพร้อมแสดง) */
export async function aiDrafts({ text = '', image = null } = {}) {
  if (!aiReady()) throw new Error(navigator.onLine === false ? 'ต่อเน็ตก่อนนะ แล้วค่อยให้ AI ช่วย' : 'เข้าสู่ระบบก่อน ถึงจะใช้ AI ได้');
  const subjects = visibleSubjects().map(s => s.name);
  const body = { text: String(text).slice(0, 4000), today: today(), subjects };
  if (image) { const pick = image.size > 1_400_000 && image.thumb ? image.thumb : image.blob || image; body.image = await b64(pick); }
  const r = await app.cloud.fn('ai-task', body);
  const drafts = (r?.tasks || []).map(t => {
    const s = matchSubject(t.subject);
    return {
      title: t.title, subject_id: s?.id || null, subject_guess: s ? '' : t.subject || '',
      type: TYPES[t.type] ? t.type : 'homework', due_date: t.due_date || null, due_time: t.due_time || null,
      description: detailText(t), ai: true,
    };
  });
  return { drafts, note: r?.note || '' };
}
