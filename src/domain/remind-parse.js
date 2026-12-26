// คำพูด/ข้อความ → เวลาเตือน (0.22 ปุ่มนาฬิกาแบบพูดบอก — เจ้าของเลือกแบบ 1 "เหมือน Grok") · ไม่ใช้ AI: กฎภาษาไทยล้วน ทำในเครื่อง
//   "สองทุ่ม" · "อีก 30 นาที" · "อีกครึ่งชั่วโมง" · "พรุ่งนี้เช้า" · "ก่อนนอน" · "บ่าย 3 โมงครึ่ง" · "ศุกร์ 6 โมงเย็น" · "20:00"
//   ไม่บอกวัน + เวลาผ่านไปแล้ววันนี้ = พรุ่งนี้ · บอกวันแล้วแต่ผ่านไปแล้ว (ยกเว้น คืนนี้/เย็นนี้ = อีก 30 นาที) = { error: 'past' } · ฟังไม่ออก = { error: 'unknown' }
import { findTime, findDate } from './thai-parse.js';
import { enWhen } from './en-parse.js';
import { isEn } from '../i18n.js';

const THAI_DIGITS = '๐๑๒๓๔๕๖๗๘๙';
const ONES = { 'หนึ่ง': 1, 'สอง': 2, 'สาม': 3, 'สี่': 4, 'ห้า': 5, 'หก': 6, 'เจ็ด': 7, 'แปด': 8, 'เก้า': 9 };
const WORD = { ...ONES, 'นึง': 1 }; // 1–59 เป็นคำ (0.99.27 เดิมไม่รู้จัก "สิบสอง" "สามสิบห้า" ฯลฯ)
for (const [t, tens] of Object.entries({ 'สิบ': 10, 'ยี่สิบ': 20, 'สามสิบ': 30, 'สี่สิบ': 40, 'ห้าสิบ': 50 })) {
  WORD[t] = tens; WORD[t + 'เอ็ด'] = tens + 1;
  for (const [w, k] of Object.entries(ONES)) if (k > 1) WORD[t + w] = tens + k;
}
const WORDS = Object.keys(WORD).sort((a, b) => b.length - a.length).join('|');
// ช่วงเวลาที่พูดกันบ่อย (ไม่มีตัวเลข) → ชั่วโมง:นาที
const PARTS = [
  [/ก่อนนอน/, [21, 0]], [/หลังเลิกเรียน|เลิกเรียน/, [16, 0]], [/หัวค่ำ|คืนนี้|ตอนค่ำ|ค่ำ/, [20, 0]],
  [/ตอนเย็น|เย็นนี้|เย็น/, [18, 0]], [/ตอนบ่าย|บ่ายนี้|บ่าย/, [13, 0]], [/ตอนเช้า|เช้านี้|เช้า/, [7, 0]],
];

const clean = s => String(s || '')
  .replace(/[๐-๙]/g, d => THAI_DIGITS.indexOf(d))
  .replace(/เตือน(?:ฉัน|หนู|ผม|เรา)?|ด้วย(?:นะ|ครับ|ค่ะ)?|หน่อย|นะ(?:คะ|ครับ)?|ครับ|ค่ะ|คะ|จ้า|ตอนที่/g, ' ')
  .replace(/\s+/g, ' ').trim();
const n = s => /^\d+$/.test(s) ? +s : WORD[s];

/** text → { at: Date } | { error: 'past' | 'unknown' } */
export function parseRemind(text, now = new Date(), en = isEn) {
  const t = clean(en ? enWhen(text, true) : text);
  if (!t) return { error: 'unknown' };

  // อีก … (นับจากตอนนี้)
  const rel = t.match(new RegExp(`อีก\\s?(\\d{1,3}|${WORDS})?\\s?(นาที|ชั่วโมง|ชม\\.?)(\\s?ครึ่ง)?`)) || t.match(/อีก\s?(ครึ่ง)\s?(ชั่วโมง|ชม\.?)/);
  if (rel) {
    const hour = /ชั่วโมง|ชม/.test(rel[2]);
    let mins = rel[1] === 'ครึ่ง' ? 30 : (n(rel[1]) ?? 1) * (hour ? 60 : 1);
    if (hour && rel[3]) mins += 30;
    // 0.99.27 "อีก 2 ชั่วโมง 30 นาที" (เดิมอ่านแค่ชั่วโมง เตือนก่อนเวลาครึ่งชั่วโมง)
    const more = hour && t.slice(rel.index + rel[0].length).match(new RegExp(`^\\s?(?:กับ|และ)?\\s?(\\d{1,2}|${WORDS})\\s?นาที`));
    if (more) mins += n(more[1]);
    if (mins > 0 && mins <= 7 * 24 * 60) return { at: new Date(+now + mins * 60000) };
  }

  const time = findTime(t), date = findDate(t, now);
  let hm = time ? [time.hh, time.mm] : null;
  // 0.99.27 "สามทุ่มสิบห้า" "2 ทุ่ม 45" = มีนาทีต่อท้าย (เดิมได้แค่ชั่วโมงเต็ม)
  if (hm && !hm[1] && /(?:ทุ่ม|โมง|เช้า|เย็น)$/.test(time.text)) {
    const min = t.slice(t.indexOf(time.text) + time.text.length).match(new RegExp(`^\\s?(\\d{2}|${WORDS})(?=\\s?(?:นาที|$))`));
    if (min && n(min[1]) < 60) hm[1] = n(min[1]);
  }
  if (!hm) for (const [re, v] of PARTS) if (re.test(t)) { hm = v; break; }
  if (!hm && !date) return { error: 'unknown' };
  if (!hm) hm = [7, 0]; // บอกแค่วัน ("พรุ่งนี้") = เช้าวันนั้น

  const at = date ? new Date(date.date) : new Date(now.getFullYear(), now.getMonth(), now.getDate());
  // 0.53.68 "ศุกร์ 6 โมงเย็น" พูดวันศุกร์ก่อน 6 โมง = วันนี้ (ไม่ใช่ศุกร์หน้า) · "พรุ่งนี้เช้า" ตอนตีหนึ่ง = เช้าวันนี้ (ยังไม่นอน)
  if (date?.same || (/พรุ่งนี้|พรุ้งนี้|พน/.test(date?.text || '') && now.getHours() < 5 && hm[0] < 12)) {
    const td = new Date(now); td.setHours(hm[0], hm[1], 0, 0);
    if (td > now) return { at: td };
  }
  at.setHours(hm[0], hm[1], 0, 0);
  if (at <= now) {
    // 0.53.68 "คืนนี้"/"เย็นนี้" พูดหลังช่วงนั้นแล้ว (ไม่ได้บอกเวลา) = อีกสักครู่ (+30 นาที ปัดขึ้นทีละ 5 นาที) ไม่ใช่ error
    if (date && !time && /คืนนี้|เย็นนี้/.test(date.text)) return { at: new Date(Math.ceil((+now + 30 * 60000) / 300000) * 300000) };
    if (date) return { error: 'past' };
    at.setDate(at.getDate() + 1);
  }
  return { at };
}
