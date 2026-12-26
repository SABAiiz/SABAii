// ครูพูดยาว ๆ ท้ายคาบ → หลายงาน (ใช้ตัวแกะของ SABAii เอง ไม่ใช้ AI)
// หลักการเดียวกับ thai-parse: เจออะไรชัด ๆ ค่อยใส่ · ท่อนที่ไม่ใช่งาน ("โอเค วันนี้พอแค่นี้") ทิ้ง
// ทุกงานเก็บ raw = ประโยคที่ครูพูดจริง ไว้ให้ผู้ใช้เช็กว่าแอปจับถูก
import { parseTask } from './thai-parse.js';
import { tasksFromSpeechEn, assignmentPartEn } from './en-parse.js';
import { isEn } from '../i18n.js';
import { toYMD } from './dates.js';

// คำเชื่อมที่ครูใช้ขึ้นเรื่องใหม่ → ตัดท่อน
const CONNECT = /(?:แล้วก็|และก็|แล้วอีกอย่าง|อีกอย่าง(?:นึง|หนึ่ง)?|อีกเรื่อง(?:นึง|หนึ่ง)?|อีกอัน|ต่อมา|นอกจากนี้|แล้วอย่าลืม|อย่าลืม)/g;
// ท่อนที่มีคำพวกนี้ = น่าจะเป็นงาน
const TASK_WORD = /(การบ้าน|แบบฝึก|ใบงาน|ทำ|ส่ง|สอบ|ควิซ|quiz|อ่าน|รายงาน|ท่อง|เขียน|โครงงาน|ชิ้นงาน|เตรียม|เอา.{0,24}มา|ทบทวน|ข้อ\s?\d|หน้า\s?\d|บทที่\s?\d)/i;
// คำเติมที่ไม่ใช่ชื่องาน
const FILLER_HEAD = /^(?:\s|โอเค|โอเคร|ok|เอาล่ะ|เอ้า|เอาละ|งั้น|ทุกคน|นักเรียน|วันนี้พอแค่นี้|พอแค่นี้|ก่อนนะ|นะ|ครับ|ค่ะ|คะ|จ้ะ|จ้า|แล้ว)+/i;
const PARTICLE = /(?:ด้วยนะ|ด้วย|นะครับ|นะคะ|นะจ๊ะ|นะ|ครับ|ค่ะ|คะ|จ้ะ|จ้า|กันด้วย)(?=\s|$)/g;
const NEXT_WEEK = /(?:สัปดาห์หน้า|(?<!วัน)อาทิตย์หน้า)/;
const WEEKDAYS = [['อาทิตย์', 0], ['จันทร์', 1], ['อังคาร', 2], ['พุธ', 3], ['พฤหัสบดี', 4], ['พฤหัส', 4], ['ศุกร์', 5], ['เสาร์', 6]];

/** ข้อความที่ครูพูด → ท่อน (ยังไม่กรอง) */
export function splitSpeech(text) {
  return String(text || '').replace(/\s+/g, ' ').split(CONNECT).map(s => s.trim()).filter(Boolean);
}

/** "อาทิตย์หน้า ... วันอังคาร" = อังคารของสัปดาห์หน้า (สัปดาห์เริ่มวันจันทร์) */
function nextWeekDay(seg, now) {
  if (!NEXT_WEEK.test(seg)) return null;
  const rest = seg.replace(NEXT_WEEK, ' ');
  const hit = WEEKDAYS.find(([k]) => new RegExp(`(?:วัน)?(?<!ดาว|ดวง|พระ)${k}(?!หน้า)`).test(rest) && !(k === 'อาทิตย์' && /อาทิตย์หน้า/.test(seg) && !/วันอาทิตย์/.test(rest)));
  if (!hit) return null;
  const base = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const mon = new Date(base); mon.setDate(base.getDate() - ((base.getDay() + 6) % 7) + 7); // จันทร์สัปดาห์หน้า
  const d = new Date(mon); d.setDate(mon.getDate() + ((hit[1] + 6) % 7));
  return { ymd: toYMD(d), word: hit[0] };
}

const tidy = t => t
  .replace(/ข้อ\s?(\d+)\s?(?:ถึง|-|–)\s?(?:ข้อ\s?)?(\d+)/g, 'ข้อ $1–$2')
  .replace(/หน้า\s?(\d+)\s?(?:ถึง|-|–)\s?(?:หน้า\s?)?(\d+)/g, 'หน้า $1–$2')
  .replace(PARTICLE, ' ')
  .replace(/^(?:การบ้าน)\s+(?=\S)/, '')
  .replace(FILLER_HEAD, '')
  .replace(/\s{2,}/g, ' ')
  .replace(/^[\s·,:;\-–—]+|[\s·,:;\-–—]+$/g, '')
  .trim();

/** ข้อความที่ครูพูด → ร่างงานหลายชิ้น { title, subject_id, type, due_date, due_time, raw } */
export function tasksFromSpeech(text, { now = new Date(), subjects = [] } = {}) {
  if (isEn) return tasksFromSpeechEn(text, { now, subjects });
  const out = [];
  for (const raw of splitSpeech(text)) {
    const seg = raw.replace(FILLER_HEAD, '').trim();
    if (!seg || !TASK_WORD.test(seg)) continue;
    const nw = nextWeekDay(seg, now);
    const forParse = nw ? seg.replace(NEXT_WEEK, ' ').replace(new RegExp(`(?:วัน)?(?<!ดาว|ดวง|พระ)${nw.word}`), ' ') : seg;
    const p = parseTask(forParse, { now, subjects });
    const title = tidy(p.title);
    const d = { title, subject_id: p.subject?.id || null, type: p.type, due_date: nw ? nw.ymd : p.due_date, due_time: p.due_time, raw: seg, ...(p.description ? { description: p.description } : {}) };
    // ท่อนที่มีแค่วัน/เวลา เช่น "ส่งวันศุกร์ก่อนแปดโมง" → เป็นวันส่งของงานก่อนหน้า
    const onlyWhen = !/[ก-๙a-z]{2,}/i.test(tidy(title.replace(/^(?:การบ้าน|สอบ|งานกลุ่ม|กิจกรรม)$/, ''))) || title.length < 3;
    const prev = out[out.length - 1];
    if (onlyWhen && prev) {
      if (!prev.due_date) prev.due_date = d.due_date;
      if (!prev.due_time) prev.due_time = d.due_time;
      prev.raw += ' ' + seg;
      continue;
    }
    if (!title || title.length < 2) continue;
    out.push(d);
  }
  return out;
}


// 0.20 จดตอนครูสอน: ครูสอนเนื้อหายาว ๆ ปนกับสั่งงาน → เก็บเฉพาะท่อนที่ขึ้นต้นด้วยคำสั่งงาน
const ASSIGN_HEAD = /(การบ้าน|ใบงาน|แบบฝึกหัด|แบบฝึก|ควิซ|quiz|สอบ(?!ถาม)|โครงงาน|ชิ้นงาน|งานกลุ่ม|รายงาน)/gi;
/** ข้อความทั้งคาบ → เฉพาะท่อนสั่งงาน (คั่นแต่ละท่อนด้วย "อีกอย่าง" ให้ splitSpeech แยกต่อ) · ไม่มีคำสั่งงาน = '' */
export function assignmentPart(text) {
  if (isEn) return assignmentPartEn(text);
  const t = String(text || '').replace(/\s+/g, ' ');
  const at = [];
  for (const m of t.matchAll(ASSIGN_HEAD)) if (!at.length || m.index - at[at.length - 1] > 24) at.push(m.index); // คำสั่งงานติด ๆ กัน = ท่อนเดียว
  return at.map((a, i) => t.slice(a, at[i + 1] ?? t.length).trim()).join(' อีกอย่าง ');
}
/** ข้อความทั้งคาบ → ร่างงาน (เฉพาะที่ครูสั่ง) */
export const tasksFromLecture = (text, opts) => tasksFromSpeech(assignmentPart(text), opts)
  .map(d => ({ ...d, title: d.title.replace(/^การบ้าน\s*(?=\S{3,})/, '') }));

/** 0.91 เสียงของรอบฟังโตขึ้นเรื่อย ๆ · text = ข้อความในช่องที่ผู้ใช้แก้ไว้ตอนได้ยินถึง before → ต่อท้ายเฉพาะคำที่ได้ยินเพิ่ม ไม่ทับที่แก้
 *  (ตัวถอดเสียงแก้คำท้ายของตัวเองได้ → ต่อจากจุดที่ยังตรงกัน ไม่ตัดกลางคำอังกฤษ/ตัวเลข/สระ) */
export function addSpeech(text, before, now) {
  const join = add => text + (text && add && !/\s$/.test(text) ? ' ' : '') + add;
  if (!before) return join(now.trim());
  let p = 0; while (p < before.length && before[p] === now[p]) p++;
  const more = p === before.length; if (!more && now.length <= before.length) return text;
  const rest = now.slice(p); if (!rest.trim()) return text;
  if (more && !/^\s/.test(rest) && text.endsWith(before.slice(-6))) return text + rest.trimEnd(); // คำเดียวกันที่ยังพูดไม่จบ ("1" → "12") = ต่อติดกัน
  while (p > 0 && (/[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/.test(now[p]) || (/[a-z0-9]/i.test(now[p]) && /[a-z0-9]/i.test(now[p - 1])))) p--;
  return join(now.slice(p).trim());
}

/** 0.93 ชิ้นข้อความจากตัวถอดเสียง → ข้อความเดียว · Chrome บน Android ส่งชิ้นที่ "โตขึ้น" ("คณิต" → "คณิต ใบงาน" → "คณิต ใบงาน 7")
 *  แทนที่จะส่งเฉพาะคำใหม่ → ต่อกันตรง ๆ พูดครั้งเดียวได้ข้อความซ้ำสามรอบ · ชิ้นใหม่ที่ขึ้นต้นด้วยของเดิม = แทนที่ */
export function joinHeard(parts) {
  const flat = s => s.replace(/\s+/g, ''), out = [];
  for (const p of parts) {
    const t = String(p || '').trim(); if (!t) continue;
    const f = flat(t), all = flat(out.join('')), last = flat(out.at(-1) || '');
    if (all.length > 1 && f.startsWith(all)) out.splice(0, out.length, t);
    else if (last.length > 1 && f.startsWith(last)) out[out.length - 1] = t;
    else out.push(t);
  }
  return out.join(' ');
}
