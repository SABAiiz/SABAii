// 0.61 ผู้ช่วย AI จัดงาน (edge function ai-task → Gemini / Claude)
//   ข้อความที่พิมพ์ / พูด / วางจาก LINE / แชร์จากแอปโน้ต / แชทในห้อง / รูปใบงาน → ร่างงาน: ชื่อสั้นชัด · วิชา · ประเภท · วันส่ง · รายละเอียด
//   ต้องเข้าระบบ · ออฟไลน์/ยังไม่เข้าระบบ/AI ล้ม = ใช้ตัวแกะในเครื่องแบบเดิม (ไม่มีอะไรหาย)
import { tr, isEn } from '../i18n.js';
import { today, app, visibleSubjects } from './shared.js';
import { TYPES } from '../domain/tasks.js';
import { subjText } from '../ui/kit.js';

export const aiReady = () => !!app.cloud?.user() && navigator.onLine !== false;

const norm = s => String(s || '').toLowerCase().replace(/^ภาษา/, '').replace(/[\s.]/g, '');
/** ชื่อวิชาที่ AI ตอบ → วิชาของนักเรียน (ชื่อ · ชื่อเล่น · ตัด "ภาษา") · ไม่เจอ = null (ไม่สร้างวิชาใหม่ให้รก) */
export function matchSubject(name, subjects = visibleSubjects()) {
  const n = norm(name); if (!n) return null;
  const live = subjects;
  const keys = s => [s.name, subjText(s.name), ...(s.aliases || [])].map(norm).filter(Boolean);
  return live.find(s => keys(s).includes(n))
    || live.find(s => keys(s).some(k => k.length >= 2 && (n.startsWith(k) || k.startsWith(n))))
    || null;
}

/** รายละเอียดจาก AI → ข้อความรายละเอียดของงาน · เฉพาะที่ครูสั่งจริง ไม่ซ้ำวันส่ง/เวลา/วิชาที่โชว์อยู่แล้ว (0.61 เจ้าของ: "ข้อความซ้ำสองที่") */
const DUP_EN = /^[•\-\s]*(?:due|deadline|hand in)\b\s*:?\s*(?:on|by|before)?\s*(?:today|tomorrow|(?:next |this )?(?:mon|tue|wed|thu|fri|sat|sun)|\d)[^.]{0,24}$/i;
const DUP = /^[•\-\s]*(ส่ง|กำหนดส่ง|due)\s*(วัน|ภายใน|ก่อน)?\s*(วันนี้|พรุ่งนี้|มะรืน|จันทร์|อังคาร|พุธ|พฤหัส|ศุกร์|เสาร์|อาทิตย์|\d{1,2}[:.]\d{2}|\d{1,2}\s*(โมง|น\.)|\d{1,2}\s*[ก-ฮ]\.?[ก-ฮ]?\.?)[^,]*$/i;
export function detailText(t) {
  return String(t.details || '').split('\n').map(l => l.trim()).filter(l => l && !DUP.test(l) && !(isEn && DUP_EN.test(l))).join('\n').slice(0, 2000);
}

async function b64(blob) {
  const buf = blob instanceof Uint8Array ? blob : new Uint8Array(await blob.arrayBuffer());
  let s = '';
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
}

// 0.99.66 วิชาที่ตั้งจากชื่อห้อง Classroom ไม่ส่งให้ AI (Limited Use ของ Google)
const subjNames = () => visibleSubjects().filter(s => !String(s.id).startsWith('s_gc')).map(s => subjText(s.name));

/** 0.99.103 เสียงพูดหนึ่งท่อน (WAV) → ข้อความ · ไม่มีคำพูด = '' · ล้ม = throw */
export async function aiHear(wav) {
  const r = await app.cloud.fn('ai-task', { mode: 'hear', audio: await b64(wav), subjects: subjNames(), ...(isEn ? { lang: 'en' } : {}) });
  return String(r?.text || '').trim();
}

/** เรียก AI · คืน { drafts, note } · ล้ม = throw (ข้อความภาษาไทยพร้อมแสดง) */
export async function aiDrafts({ text = '', image = null } = {}) {
  if (!aiReady()) throw new Error(navigator.onLine === false ? tr`ต่อเน็ตก่อนนะ แล้วค่อยให้ AI ช่วย` : tr`เข้าสู่ระบบก่อน ถึงจะใช้ AI ได้`);
  const body = { text: String(text).slice(0, 4000), today: today(), subjects: subjNames(), ...(isEn ? { lang: 'en' } : {}) };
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

/** 0.65 ตัวถาม AI แบบเงียบ ๆ ใช้ร่วมกัน (พิมพ์งาน · พูดงาน · เพิ่มการ์ดในห้อง)
 *  sched(input, ms) = รอผู้ใช้หยุดก่อนค่อยถาม · ข้อความเดิม = ใช้ผลเดิม (ไม่เสียโควตาซ้ำ) · ผลเก่าที่มาช้ากว่าข้อความใหม่ = ทิ้ง
 *  input = { text, image? } · onResult(key, r) เรียกเมื่อได้ผลของข้อความล่าสุด · flush(input, ms) = ถามเลยแล้วรอไม่เกิน ms (ตอนกดบันทึก) */
export function aiAuto({ onResult, min = 3 } = {}) {
  const cache = new Map();
  let timer = 0, seq = 0, pending = null, pendKey = '';
  const keyOf = ({ text = '', image = null } = {}) => String(text).trim() + (image ? '#img' : '');
  const ok = inp => aiReady() && (!!inp.image || [...String(inp.text || '').trim()].length >= min);
  function fire(inp) {
    const k = keyOf(inp), s = ++seq;
    if (cache.has(k)) { onResult?.(k, cache.get(k)); return Promise.resolve(cache.get(k)); }
    if (pending && pendKey === k) return pending;
    pendKey = k;
    pending = aiDrafts({ text: inp.text, image: inp.image }).then(r => { cache.set(k, r); if (s === seq) onResult?.(k, r); return r; })
      .catch(() => null).finally(() => { if (s === seq) { pending = null; pendKey = ''; } });
    return pending;
  }
  return {
    keyOf,
    result: inp => cache.get(keyOf(inp)) || null,
    sched(inp, ms = 1100) { clearTimeout(timer); if (!ok(inp)) { seq++; return; } timer = setTimeout(() => fire(inp), ms); },
    async flush(inp, ms = 2500) {
      clearTimeout(timer);
      if (!ok(inp)) return null;
      if (cache.has(keyOf(inp))) return cache.get(keyOf(inp));
      return Promise.race([fire(inp), new Promise(r => setTimeout(() => r(null), ms))]);
    },
    stop() { clearTimeout(timer); seq++; },
  };
}
