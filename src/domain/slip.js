// 0.93 สลิปงาน — ส่วนที่คิดล้วน (ไม่แตะหน้าเว็บ) ทดสอบใน node ได้ · ส่วนวาดกับหน้าแต่งอยู่ที่ features/slip.js
import { fullThaiDate } from './dates.js';
import { TYPES } from './tasks.js';

/** สีสลิป: [ชื่อ, หัวสลิป, พื้นรอบสลิป, ตัวหนังสือบนหัว, ตัวหนังสือสีนี้บนกระดาษขาว] */
export const COLORS = {
  blue: ['ฟ้า', '#0A6CF1', '#D9E8FF', '#FFFFFF', '#0A5FD6'], navy: ['กรมท่า', '#0B1B4D', '#DDE2EF', '#FFFFFF', '#0B1B4D'],
  green: ['เขียว', '#0B7A4B', '#D6F0E1', '#FFFFFF', '#0B7A4B'], red: ['แดง', '#C93A4C', '#FBDFE3', '#FFFFFF', '#B92F41'],
  orange: ['ส้ม', '#B9500A', '#FFE5D1', '#FFFFFF', '#A84708'], yellow: ['เหลือง', '#FFCB45', '#FFF1C9', '#0B1B4D', '#835700'],
  pink: ['ชมพู', '#F8B0CA', '#FDE4ED', '#0B1B4D', '#A92F62'],
};
export const PATTERNS = { plain: 'เรียบ', dots: 'จุด', grid: 'ตาราง', lines: 'เส้นสมุด', stripes: 'ลายทาง' };
/** สติกเกอร์ = ไอคอนของแอปบนวงกลมสี (ไม่ใช้อีโมจิ) */
export const STICKERS = {
  star: ['ดาว', '#F5A300'], heart: ['หัวใจ', '#E45465'], fire: ['ไฟ', '#F0641E'], bolt: ['สายฟ้า', '#0A6CF1'], rocket: ['จรวด', '#0B1B4D'], crown: ['มงกุฎ', '#D98E00'],
  cat: ['แมว', '#C8703A'], leaf: ['ใบไม้', '#12915A'], music: ['โน้ตดนตรี', '#D1437F'], ball: ['ลูกบอล', '#0B7A4B'], game: ['จอยเกม', '#2B4C9B'], rainbow: ['รุ้ง', '#0E8FA8'],
  party: ['ฉลอง', '#C93A4C'], sleep: ['ง่วง', '#51607F'], flask: ['ขวดทดลอง', '#0E8FA8'], palette: ['จานสี', '#B9500A'], globe: ['โลก', '#0A6CF1'], bell: ['กระดิ่ง', '#F5A300'],
};
/** ตรายาง */
export const STAMPS = { ด่วน: '#C93A4C', อย่าลืม: '#0A5FD6', ออกสอบ: '#B9500A', 'สู้ ๆ': '#0B7A4B' };
export const W = 1080, MAX_ST = 12, MAX_PIC = 4, MAX_MSG = 120, MAX_NAME = 30;

const num = (v, lo, hi, d) => Number.isFinite(+v) ? Math.min(hi, Math.max(lo, Math.round(+v * 100) / 100)) : d;
const has = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);
const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
/** ค่าที่เก็บไว้มาจากเครื่องอื่นหรือรุ่นอื่นได้ → รับเฉพาะที่รู้จัก · pics null = ยังไม่ได้เลือกเอง */
export function cleanLook(v = {}) {
  const st = (Array.isArray(v?.st) ? v.st : []).filter(s => s && (has(STICKERS, s.i) || has(STAMPS, s.t))).slice(0, MAX_ST)
    .map(s => ({ ...(has(STICKERS, s.i) ? { i: s.i } : { t: s.t }), x: num(s.x, 0, W, W / 2), y: num(s.y, 0, 9000, 300), s: num(s.s, .6, 2.4, 1), r: num(s.r, -180, 180, 0) }));
  return { c: has(COLORS, v?.c) ? v.c : 'blue', p: has(PATTERNS, v?.p) ? v.p : 'plain', n: str(v?.n, MAX_NAME), m: str(v?.m, MAX_MSG), text: v?.text !== false, place: v?.place !== false,
    pics: Array.isArray(v?.pics) ? v.pics.filter(x => typeof x === 'string').slice(0, MAX_PIC) : null, st };
}
/** สี ลาย ชื่อ = ใช้ต่อกับสลิปถัดไป · ข้อความ รูป สติกเกอร์ = ของงานนั้น · จำไว้ 24 งานล่าสุด (แถวตั้งค่าต้องไม่โต) */
export const lookFor = (saved, id) => cleanLook({ c: saved?.c, p: saved?.p, n: saved?.n, ...(saved?.by?.[id] || {}) });
export function keepLook(saved, id, look, max = 24) {
  const { c, p, n } = look, by = Object.entries(saved?.by || {}).filter(([k]) => k !== id).slice(-(max - 1));
  return { c, p, n, by: Object.fromEntries([...by, [id, look]]) };
}

/** วันบนสลิปเป็นวันที่เต็มเสมอ: รูปอยู่ในแชตเพื่อนข้ามวัน คำว่า "พรุ่งนี้" จะผิดทันที */
export function slipDue(t) {
  const label = t.type === 'exam' ? 'วันสอบ' : t.type === 'activity' ? 'วันจัดกิจกรรม' : t.type === 'reminder' ? 'วันที่' : 'กำหนดส่ง';
  return { label, day: t.due_date ? 'วัน' + fullThaiDate(t.due_date) : 'ยังไม่กำหนดวัน', time: t.due_date && t.due_time ? t.due_time + ' น.' : '' };
}
export const slipType = t => TYPES[t.type] || TYPES.homework;

let seg; const words = s => { seg ??= typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('th', { granularity: 'word' }) : null; return seg ? [...seg.segment(s)].map(x => x.segment) : s.match(/\s+|[^\s]/g) || []; };
let gra; const letters = s => { gra ??= typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('th', { granularity: 'grapheme' }) : null; return gra ? [...gra.segment(s)].map(x => x.segment) : [...s]; };
/** ตัดบรรทัดตามคำไทย · คำเดียวยาวเกิน (ลิงก์) ตัดทีละตัว · เกิน max บรรทัด = ลงท้าย … */
export function wrapWords(text, width, measure, max = Infinity) {
  const out = [], paras = String(text || '').replace(/\r/g, '').trim().replace(/\n{3,}/g, '\n\n').split('\n');
  for (const para of paras) {
    let line = '';
    for (let w of words(para)) {
      if (measure(line + w) <= width) { line += w; continue; }
      if (line.trim()) { out.push(line.trimEnd()); line = ''; }
      w = w.trimStart();
      if (measure(w) > width) for (const ch of letters(w)) { if (line && measure(line + ch) > width) { out.push(line); line = ''; } line += ch; }
      else line = w;
    }
    out.push(line.trimEnd());
    if (out.length > max) break;
  }
  if (out.length <= max) return { lines: out, cut: false };
  const lines = out.slice(0, max); let last = letters(lines[max - 1]);
  while (last.length && measure(last.join('') + '…') > width) last = last.slice(0, -1);
  lines[max - 1] = last.join('').trimEnd() + '…';
  return { lines, cut: true };
}
