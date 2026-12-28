// ครูพูดยาว ๆ ท้ายคาบ → หลายงาน (ใช้ตัวแกะของ SABAii เอง ไม่ใช้ AI)
// หลักการเดียวกับ thai-parse: เจออะไรชัด ๆ ค่อยใส่ · ท่อนที่ไม่ใช่งาน ("โอเค วันนี้พอแค่นี้") ทิ้ง
// ทุกงานเก็บ raw = ประโยคที่ครูพูดจริง ไว้ให้ผู้ใช้เช็กว่าแอปจับถูก
import { parseTask, splitRunOn, splitByDue, findDate, findSubject } from './thai-parse.js';
import { draftsFromText } from './parse.js';
import { unhead, unpolite } from './thai-words.js';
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

/** 0.99.95 "ฉันพูดเอง" → ร่างงาน (เหมือนพิมพ์ แต่แปลงเลขที่พูดเป็นคำ "หน้าสี่สิบห้า" → หน้า 45) */
export const draftsFromVoice = (text, opts = {}) => draftsFromText(text, { ...opts, spoken: true });

// 0.99.95 ครูถาม/เล่า/สั่งในห้อง ไม่ใช่การบ้าน: "ใครทำการบ้านมาแล้วบ้าง" "เปิดหนังสือหน้า 30" "วันนี้เรียนเรื่อง…"
const NOT_TASK = /(?:ไหม|มั้ย|หรือยัง|รึยัง|หรือเปล่า|รึเปล่า|บ้าง|ยกมือ(?:ขึ้น)?|เข้าใจนะ|(?:มา|ลอง)(?:ทำ|ดู|อ่าน).*(?:ด้วยกัน|บนกระดาน|พร้อมกัน|กันนะ))\s*$|^(?:\S*ออกสอบ|.*\sออกสอบ|ส่ง\S{0,8}ช้า|\S*หัก\S*คะแนน|เมื่อวาน|เมื่อกี้|เมื่อสักครู่|คาบที่แล้ว|(?:.{0,16}\s)?เปิด(?:หนังสือ|สมุด)|นั่งลง|ใคร(?!ยังไม่)|ดูที่|ดูหน้า|(?:วันนี้)?(?:เรา)?(?:จะ)?(?:มา)?เรียน)/;
const isTalk = s => { const t = unpolite(s).replace(/^วันนี้\s*/, ''); return NOT_TASK.test(t) && !(findDate(t) && /ส่ง|สอบ/.test(t) && !/^เมื่อ/.test(t)); };

/** ข้อความที่ครูพูด → ร่างงานหลายชิ้น { title, subject_id, type, due_date, due_time, raw } */
export function tasksFromSpeech(text, { now = new Date(), subjects = [] } = {}) {
  if (isEn) return tasksFromSpeechEn(text, { now, subjects });
  const out = [];
  for (const raw of splitSpeech(text).flatMap(s => splitRunOn(s, subjects)).flatMap(s => splitByDue(s, subjects))) {
    let seg = raw.replace(FILLER_HEAD, '').trim();
    const hw = seg.search(/การบ้าน/); // "เลิกคาบได้ อ้อ การบ้านอ่านบท 5" = เริ่มที่การบ้าน
    if (hw > 0 && !TASK_WORD.test(seg.slice(0, hw)) && !findDate(seg.slice(0, hw).replace(/วันนี้/g, '')) && !findSubject(seg.slice(0, hw), subjects)) seg = seg.slice(hw);
    if (!seg || !TASK_WORD.test(seg) || isTalk(seg)) continue;
    const nw = nextWeekDay(seg, now);
    const forParse = nw ? seg.replace(NEXT_WEEK, ' ').replace(new RegExp(`(?:วัน)?(?<!ดาว|ดวง|พระ)${nw.word}`), ' ') : seg;
    const p = parseTask(forParse, { now, subjects, spoken: true });
    const title = unhead(tidy(p.title).replace(/\s*(?:(?:พรุ่งนี้)?ครูจะ(?:เรียก)?(?:ถาม|ตรวจ|เช็ก|เช็ค|เก็บ)\S*|เตรียมตัว(?:มา|ให้พร้อม)?(?:ด้วย)?|(?:ใคร|ถ้า)(?:ไม่)?\s?(?:ส่ง|มา|ทำ|ลืม)\S*)\s*$/, ''));
    const d = { title, subject_id: p.subject?.id || null, type: p.type, due_date: nw ? nw.ymd : p.due_date, due_time: p.due_time, raw: seg, flags: p.flags, ...(p.description ? { description: p.description } : {}) };
    // ท่อนที่มีแค่วัน/เวลา เช่น "ส่งวันศุกร์ก่อนแปดโมง" → เป็นวันส่งของงานก่อนหน้า
    const onlyWhen = !/[ก-๙a-z]{2,}/i.test(tidy(title.replace(/^(?:การบ้าน|สอบ|งานกลุ่ม|กิจกรรม)$/, ''))) || title.length < 3;
    const prev = out[out.length - 1];
    if (d.due_date) d.title = d.title.replace(/^ส่ง(?=\S{3})/, '');
    if (onlyWhen && prev && !(p.type === 'exam' && prev.type !== 'exam')) { // "แล้วก็สอบวันศุกร์" หลังการบ้าน = งานใหม่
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
export function joinHeard(parts, best = []) {
  const flat = s => s.replace(/\s+/g, ''), out = [], say = []; // out = ที่ใช้เทียบว่าซ้ำไหม · say = ข้อความที่เลือกแล้ว (0.99.95 pickHeard)
  for (const [i, p] of parts.entries()) {
    const t = String(p || '').trim(), b = String(best[i] || '').trim() || t; if (!t) continue;
    const f = flat(t), all = flat(out.join('')), last = flat(out.at(-1) || '');
    if (all.length > 1 && f.startsWith(all)) { out.splice(0, out.length, t); say.splice(0, say.length, b); }
    else if (last.length > 1 && f.startsWith(last)) { out[out.length - 1] = t; say[say.length - 1] = b; }
    else { out.push(t); say.push(b); }
  }
  return say.join(' ');
}

/** 0.99.95 ตัวถอดเสียงเสนอมาหลายคำ → เลือกอันที่เป็นเรื่องงานของนักเรียนคนนี้ (มีชื่อวิชา คำบอกงาน วันส่ง)
 *  อันแรกคือที่ตัวถอดเสียงมั่นใจสุด → เปลี่ยนเฉพาะเมื่ออันอื่นเข้าใจได้มากกว่าชัด ๆ (เช่น อันแรกไม่มีชื่อวิชาเลย) */
export function pickHeard(alts, subjects = [], now = new Date()) {
  const list = alts.map(a => String(a || '')).filter(a => a.trim());
  if (list.length < 2) return list[0] || '';
  const known = s => (findSubject(s, subjects)?.text ? 3 : 0) + (TASK_WORD.test(s) ? 2 : 0) + (findDate(s, now) ? 2 : 0) + (/\d/.test(s) ? 1 : 0);
  const base = known(list[0]), top = list.map((s, i) => ({ s, i, k: known(s) })).sort((a, b) => b.k - a.k || a.i - b.i)[0];
  return top.k >= base + 2 ? top.s : list[0];
}
