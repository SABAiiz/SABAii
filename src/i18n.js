// 0.99.62 ภาษาของแอป: ไทย (ค่าเริ่มต้น) · อังกฤษ — เลือกที่หน้าเข้าสู่ระบบ / ตั้งค่า / ลิงก์ ?lang=en · จำแยกเครื่อง ('sabaii.lang')
//   ข้อความในโค้ดเขียนไทยเหมือนเดิม แล้วครอบด้วย tr`…` · โหมดไทย = ได้ข้อความเดิมทุกตัว
//   โหมดอังกฤษ: arrive.js โหลด src/en.js (พจนานุกรม) ก่อนโมดูลแอปทำงาน · คำที่ยังไม่แปล = โชว์ไทย ไม่พัง
//   เพิ่มข้อความใหม่: tr`เหลือ ${n} งาน` แล้วใส่ใน en.js: 'เหลือ {0} งาน': '{0} {0|task|tasks} left' (tests/i18n.test.mjs ฟ้องถ้าลืม)
const EN = globalThis.SABAII_EN || null;
export const LANG = EN ? 'en' : 'th';
export const isEn = !!EN;
/** สำหรับ toLocaleDateString ฯลฯ (อังกฤษแบบวันขึ้นก่อนเดือน ปี ค.ศ.) */
export const LOCALE = EN ? 'en-GB' : 'th-TH';

/** ช่องว่างระหว่างคำที่ไทยเขียนติดกันแต่อังกฤษต้องเว้น: 'เลือก' + sp + ชื่อ */
export const sp = EN ? ' ' : '';

const plain = (s, v) => { let out = s[0]; for (let i = 0; i < v.length; i++) out += v[i] + s[i + 1]; return out; };
const DAY = /^(I|I'm|(Mon|Tues?|Wed(nes)?|Thu(rs)?|Fri|Sat(ur)?|Sun)(day)?|Jan(uary)?|Feb(ruary)?|Mar(ch)?|Apr(il)?|May|June?|July?|Aug(ust)?|Sep(tember)?|Oct(ober)?|Nov(ember)?|Dec(ember)?)\b/;
/** คำอังกฤษที่ไปอยู่กลางประโยค: "Tomorrow" → "tomorrow" (ชื่อวัน เดือน ตัวย่อ คงเดิม) · โหมดไทย = ตัวเดิม */
export const low = s => EN && /^[A-Z]([a-z']|\b)/.test(s) && !DAY.test(s) ? s[0].toLowerCase() + s.slice(1) : s;
/** {0} = ค่าตัวแรก · {0|task|tasks} = เลือกคำตามจำนวน (1 = คำแรก) · {0:l} = แทรกกลางประโยค ขึ้นต้นตัวเล็ก */
const fill = (text, v) => text.replace(/\{(\d+)(?:(:l)|\|([^|}]*)\|([^}]*))?\}/g, (m, i, l, one, many) => l ? low(String(v[i])) : many == null ? String(v[i]) : Number(String(v[i]).replace(/,/g, '')) === 1 ? one : many);
const keys = new WeakMap(); // ข้อความในโค้ดตำแหน่งเดียวกันได้ strings ตัวเดิมเสมอ → คิดกุญแจครั้งเดียว
const find = s => {
  const key = s.trim(), hit = EN[key];
  return hit == null ? null : s.slice(0, s.indexOf(key)) + hit + s.slice(s.indexOf(key) + key.length); // ช่องว่างหัวท้ายคงไว้ตามเดิม
};
/** tr`ข้อความไทย ${ค่า}` → ข้อความตามภาษาที่เลือก */
export function tr(strings, ...v) {
  if (!EN) return plain(strings, v);
  if (!keys.has(strings)) keys.set(strings, find(strings.reduce((a, s, i) => a + '{' + (i - 1) + '}' + s)));
  const hit = keys.get(strings);
  return hit == null ? plain(strings, v) : fill(hit, v);
}
/** คำไทยคำเดียวที่อังกฤษใช้คนละคำตามที่: trc('due', 'ส่ง') → กุญแจ 'ส่ง#due' */
export const trc = (ctx, s) => (EN && EN[s + '#' + ctx]) ?? s;
/** ข้อความที่มาจากเซิร์ฟเวอร์ (ไทยล้วน) · มีค่าแทรก = เทียบแบบใน EN_PATTERNS */
export function trText(s) {
  if (!EN || !s) return s;
  const hit = find(String(s)); if (hit != null) return hit;
  for (const [re, to] of globalThis.SABAII_EN_PATTERNS || []) if (re.test(s)) return String(s).replace(re, to);
  return s;
}
/** สลับภาษา = จำไว้แล้วเปิดแอปใหม่ (ข้อความหลายชิ้นถูกสร้างตอนโหลดไฟล์) */
export function setLang(lang) {
  if (lang === LANG) return;
  globalThis.sabaiiLang?.set(lang);
  location.reload();
}
/** ข้อความที่เขียนไว้ใน index.html */
export function trPage(root = document.body) {
  if (!EN) return;
  document.documentElement.lang = 'en';
  for (const el of [root, ...root.querySelectorAll('[aria-label]')]) { const v = el.getAttribute?.('aria-label'); if (v) el.setAttribute('aria-label', trText(v)); }
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) if (/[\u0e00-\u0e7f]/.test(n.data)) n.data = trText(n.data);
}
