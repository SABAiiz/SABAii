// 0.99.82 ปากกาไฮไลต์: หาตรงที่นักเรียนต้องรู้ในคำสั่งครู (ข้อไหน หน้าไหน กี่บรรทัด) · คิดในเครื่องล้วน ไม่ใช้ AI
const N = '\\d+(?:\\.\\d+)*', RUN = `${N}(?:\\s?(?:[-–,/]|ถึง|และ|กับ|to|and)\\s?${N})*`;
const RX = new RegExp([
  `(?:แบบฝึกหัด|กิจกรรม|ใบงาน|หน่วย|บท|ตอน|ข้อ|หน้า)(?:ที่)?\\s?${RUN}`, // ข้อ 1-8 · หน้า 84–86 · บทที่ 5
  `${N}\\s?(?:ข้อ|หน้า|บรรทัด|แผ่น|รูป|ครั้ง|คำ(?!ถาม|สั่ง|ตอบ)|ย่อหน้า|ประโยค)`, // 5 บรรทัด
  'ครึ่งหน้า(?:กระดาษ)?|ทุกข้อ', `\\b(?:pages?|questions?|exercises?|chapters?|units?|nos?\\.|p\\.)\\s?${RUN}`, `\\b${N} (?:pages?|questions?|sentences?|words|lines|paragraphs?)\\b`,
].join('|'), 'gi');
/** 'ทำข้อ 1-8 ลงสมุด' → [['ทำ', false], ['ข้อ 1-8', true], [' ลงสมุด', false]] · ขีดมากไปเท่ากับไม่ได้ขีด จึงไม่เกิน max ที่ */
export function highlight(text, max = 3) {
  const out = []; let at = 0, n = 0;
  for (const m of String(text || '').matchAll(RX)) { if (n >= max) break; if (m.index > at) out.push([text.slice(at, m.index), false]); out.push([m[0], true]); at = m.index + m[0].length; n++; }
  if (at < String(text || '').length) out.push([text.slice(at), false]);
  return out;
}
