// 0.93 สลิปงาน — ส่วนที่คิดล้วน (ไม่แตะหน้าเว็บ) ทดสอบใน node ได้ · ส่วนวาดกับหน้าแต่งอยู่ที่ features/slip.js
import { fullThaiDate, fromYMD, beYear, DOW_LONG, MONTH_LONG } from './dates.js';
import { TYPES } from './tasks.js';

/** 0.99.37 แบบของการ์ด (เจ้าของ: "อยากให้มันเป็นแบบจดหมาย หรือฟอร์ม หรือบัตรเชิญ") · สลิปเดิมยังอยู่ */
export const FORMS = { letter: 'จดหมาย', invite: 'บัตรเชิญ', form: 'แบบฟอร์ม', slip: 'สลิป' };
/** กรอบ · ไม่ได้เลือกเอง = กรอบประจำแบบนั้น · สลิปไม่มีกรอบ (มีรอยฉีกของตัวเอง) */
export const FRAMES = { none: 'ไม่มีกรอบ', line: 'เส้นคู่', corner: 'มุมเว้า', air: 'แถบจดหมาย', wave: 'ขอบแสตมป์' };
export const BASE_FRAME = { letter: 'air', invite: 'corner', form: 'line', slip: 'none' };
/** พื้นหลัง: ฉากที่วาดเอง · รูปที่มากับแอป · 'me:<id>' = รูปของผู้ใช้ (อยู่ในเครื่องเท่านั้น) · '' = สีเรียบ/ลาย */
export const SCENES = { sky: 'ท้องฟ้า', dusk: 'ตอนเย็น', night: 'กลางคืน', check: 'ผ้าตาราง' };
export const PHOTOS = { notes: 'หนังสือ', chalk: 'กระดาน', desk: 'โต๊ะเขียนหนังสือ' };
export const FITS = { show: 'โชว์รูป', under: 'เต็มพื้น', blur: 'เบลอ' };
export const MAX_BG = 4;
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
  const pc = /^#[0-9a-f]{6}$/i.test(v?.pc) ? v.pc : '', bg = str(v?.bg, 40);
  return { f: has(FORMS, v?.f) ? v.f : 'letter', fr: has(FRAMES, v?.fr) ? v.fr : null, bg: has(SCENES, bg) || has(PHOTOS, bg) || /^me:[\w-]+$/.test(bg) ? bg : '', fit: has(FITS, v?.fit) ? v.fit : 'show', pc, to: str(v?.to, MAX_NAME),
    c: has(COLORS, v?.c) || (v?.c === 'photo' && pc) ? v.c : 'blue', p: has(PATTERNS, v?.p) ? v.p : 'plain', n: str(v?.n, MAX_NAME), m: str(v?.m, MAX_MSG), text: v?.text !== false, place: v?.place !== false,
    pics: Array.isArray(v?.pics) ? v.pics.filter(x => typeof x === 'string').slice(0, MAX_PIC) : null, st };
}
/** แบบ กรอบ พื้นหลัง สี ลาย ชื่อเรา = ใช้ต่อกับใบถัดไป · ถึงใคร ข้อความ รูป สติกเกอร์ = ของงานนั้น · จำไว้ 24 งานล่าสุด (แถวตั้งค่าต้องไม่โต)
 *  งานที่แต่งไว้ตั้งแต่รุ่นที่มีแต่สลิป (ไม่มี f) = ยังเป็นสลิปหน้าตาเดิม */
const SHARED = ['f', 'fr', 'bg', 'fit', 'pc', 'c', 'p', 'n'], shared = v => Object.fromEntries(SHARED.map(k => [k, v?.[k]]));
export function lookFor(saved, id) {
  const own = saved?.by?.[id]; if (own && !own.f) return cleanLook({ ...own, f: 'slip' });
  return cleanLook({ ...shared(saved), ...own });
}
export function keepLook(saved, id, look, max = 24) {
  const by = Object.entries(saved?.by || {}).filter(([k]) => k !== id).slice(-(max - 1));
  return { ...shared(look), by: Object.fromEntries([...by, [id, look]]) };
}

const rgbOf = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)), hexOf = a => '#' + a.map(v => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('').toUpperCase();
export const mix = (a, b, k) => { const x = rgbOf(a), y = rgbOf(b); return hexOf(x.map((v, i) => v * (1 - k) + y[i] * k)); };
const lum = hex => { const c = rgbOf(hex).map(v => v / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
/** สีหลักของรูป (tone.js คืน "rgb(…)" หรือ null) → สีการ์ดที่ตัวหนังสือขาวอ่านออกแน่ ๆ */
export function photoColor(tone) {
  const n = String(tone || '').match(/\d+/g); let hex = n?.length >= 3 ? hexOf(n.slice(0, 3).map(Number)) : '#33415F';
  while (1.05 / (lum(hex) + .05) < 5) hex = mix(hex, '#000000', .06);
  return hex;
}
export const colorsOf = look => look.c === 'photo' && look.pc ? ['สีจากรูป', look.pc, mix(look.pc, '#FFFFFF', .86), '#FFFFFF', look.pc] : COLORS[look.c] || COLORS.blue;
export const frameOf = look => look.f === 'slip' ? 'none' : look.fr || BASE_FRAME[look.f];

/** วันบนสลิปเป็นวันที่เต็มเสมอ: รูปอยู่ในแชตเพื่อนข้ามวัน คำว่า "พรุ่งนี้" จะผิดทันที */
export function slipDue(t) {
  const label = t.type === 'exam' ? 'วันสอบ' : t.type === 'activity' ? 'วันจัดกิจกรรม' : t.type === 'reminder' ? 'วันที่' : 'กำหนดส่ง';
  return { label, day: t.due_date ? 'วัน' + fullThaiDate(t.due_date) : 'ยังไม่กำหนดวัน', time: t.due_date && t.due_time ? t.due_time + ' น.' : '' };
}
/** วันแยกชิ้นสำหรับบัตรเชิญกับแบบฟอร์ม · ยังไม่กำหนดวัน = null */
export function dueParts(t) {
  if (!t.due_date) return null; const d = fromYMD(t.due_date);
  return { dow: 'วัน' + DOW_LONG[d.getDay()], d: String(d.getDate()), month: MONTH_LONG[d.getMonth()], year: String(beYear(d.getFullYear())), time: t.due_time || '' };
}
/** หัวบัตรเชิญ → [บรรทัดเชิญ, เชิญมาทำอะไร] */
export function inviteLines(type, subject, to) {
  if (type === 'reminder') return ['ฝากเตือน' + (to ? ' ' + to : ''), subject ? 'วิชา' + subject : ''];
  const what = { exam: 'ร่วมชะตาสอบ', project: 'ร่วมทำงานกลุ่ม', activity: 'ร่วมกิจกรรม' }[type] || 'ร่วมทำการบ้าน';
  return [to ? 'เรียนเชิญ ' + to : 'ขอเชิญ', what + (subject ? 'วิชา' + subject : '')];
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
