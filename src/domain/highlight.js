// 0.99.82 ปากกาไฮไลต์: หาตรงที่นักเรียนต้องรู้ในคำสั่งครู (ข้อไหน หน้าไหน กี่บรรทัด) · คิดในเครื่องล้วน ไม่ใช้ AI
const D = '[\\d๐-๙]', N = `${D}+(?:\\.${D}+)*`, RUN = `${N}(?:\\s?(?:[-–,/]|ถึง|และ|กับ|to|and)\\s?${N})*`;
const NOT = `(?!${D}|\\s?(?:อย่าง|โมง|ทุ่ม|นาฬิกา|คะแนน))`; // หน้าที่ 3 อย่าง · ตอน 5 โมง = คนละความหมาย
const NEXT = `(?!(?:ที่)?\\s?${D}+(?!${D}|\\s?คะแนน))`; // เล่ม 2 หน้า 15 = หน้า 15 ไม่ใช่ 2 หน้า
const RX = new RegExp([
  `(?:แบบฝึกหัด|กิจกรรม|ใบงาน|หน่วย|บท|ตอน|ข้อ|หน้า)(?:ที่)?\\s?${RUN}${NOT}`, // ข้อ 1-8 · หน้า 84–86 · บทที่ ๕
  `${N}\\s?(?:ข้อ(?!ความ|สอบ|มูล|คิด|ดี|เสีย)|หน้า(?!ที่|ต่าง|กาก|จอ)|บรรทัด|แผ่น(?!ดิน)|รูป(?!แบบ|ร่าง|ทรง)|ครั้ง|คำ(?!ถาม|สั่ง|ตอบ|นำ|แนะ)|ย่อหน้า|ประโยค)${NEXT}`, // 5 บรรทัด
  'ครึ่งหน้า(?:กระดาษ)?|ทุกข้อ(?!ความ|สอบ|มูล)', `\\b(?:pages?|questions?|exercises?|chapters?|units?|nos?\\.|p\\.)\\s?${RUN}(?:[a-h]\\b)?`, `\\b${N} (?:pages?|questions?|sentences?|words|lines|paragraphs?)\\b`,
].join('|'), 'gi');
/** ลิงก์ยาว ๆ บนหน้าโน้ตเหลือแค่ชื่อเว็บ (ลิงก์เต็มกดได้ในแผ่นงาน) */
export const tidyLinks = text => String(text).replace(/https?:\/\/(?:www\.)?([^\s/?#<>"']+)[^\s<>"']*/gi, '$1');
/** สีวิชาที่ขาว ดำ หรือเทา ผสมกระดาษแล้วปุ่มกลืนพื้น → ใช้เทาฟ้าแทน */
export function inkOf(hex) {
  const m = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(hex || ''); if (!m) return '#0A6CF1';
  const c = m.slice(1).map(x => parseInt(x, 16)); return Math.max(...c) - Math.min(...c) < 26 ? '#64748B' : hex;
}
/** 'ทำข้อ 1-8 ลงสมุด' → [['ทำ', false], ['ข้อ 1-8', true], [' ลงสมุด', false]] · ขีดมากไปเท่ากับไม่ได้ขีด จึงไม่เกิน max ที่ */
export function highlight(text, max = 3) {
  const out = []; let at = 0, n = 0;
  for (const m of String(text || '').matchAll(RX)) { if (n >= max) break; if (m.index > at) out.push([text.slice(at, m.index), false]); out.push([m[0], true]); at = m.index + m[0].length; n++; }
  if (at < String(text || '').length) out.push([text.slice(at), false]);
  return out;
}
