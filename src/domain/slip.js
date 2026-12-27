// 0.93 สลิปงาน — ส่วนที่คิดล้วน (ไม่แตะหน้าเว็บ) ทดสอบใน node ได้ · ส่วนวาดกับหน้าแต่งอยู่ที่ features/slip.js
import { tr, trc, low, isEn } from '../i18n.js';
import { fullThaiDate, fromYMD, beYear, DOW_LONG, MONTH_LONG, MONTH_SHORT } from './dates.js';
import { TYPES, dueVerb, isDated } from './tasks.js';

/** 0.99.37 แบบของการ์ด: สมุด (0.99.58 แบบแรกที่เห็น) · รูปอยู่บนแล้วจางเป็นสีพื้น · เนื้อหาอยู่ในรูป · สลิปเดิม */
export const FORMS = { pop: tr`ป๊อปอัป`, book: tr`สมุด`, top: tr`รูปอยู่บน`, full: tr`อยู่ในรูป`, slip: tr`สลิป` };
export const SPOTS = { low: tr`ข้อความด้านล่าง`, mid: tr`ข้อความตรงกลาง` };
/** 0.99.51 แบบที่ให้เลือกในหน้าแชร์: ตำแหน่งข้อความรวมเป็นแบบหนึ่งไปเลย (เดิมเป็นปุ่มอีกแถว) */
export const LOOKS = [['pop', '', tr`ป๊อปอัป`], ['book', 'mid', tr`สมุดในมือ`], ['book', 'low', tr`สมุดกาง`], ['top', '', tr`รูปอยู่บน`], ['full', 'low', tr`อยู่ในรูป`], ['full', 'mid', tr`กลางรูป`], ['slip', '', tr`สลิป`]];
export const MAX_BG = 4;
/** สีสลิป: [ชื่อ, หัวสลิป, พื้นรอบสลิป, ตัวหนังสือบนหัว, ตัวหนังสือสีนี้บนกระดาษขาว] */
export const COLORS = {
  blue: [tr`ฟ้า`, '#0A6CF1', '#D9E8FF', '#FFFFFF', '#0A5FD6'], navy: [tr`กรมท่า`, '#0B1B4D', '#DDE2EF', '#FFFFFF', '#0B1B4D'],
  green: [tr`เขียว`, '#0B7A4B', '#D6F0E1', '#FFFFFF', '#0B7A4B'], red: [tr`แดง`, '#C93A4C', '#FBDFE3', '#FFFFFF', '#B92F41'],
  orange: [tr`ส้ม`, '#B9500A', '#FFE5D1', '#FFFFFF', '#A84708'], yellow: [tr`เหลือง`, '#FFCB45', '#FFF1C9', '#0B1B4D', '#835700'],
  pink: [tr`ชมพู`, '#F8B0CA', '#FDE4ED', '#0B1B4D', '#A92F62'],
  black: [tr`ดำ`, '#1D1E21', '#E4E5E8', '#FFFFFF', '#1D1E21'], white: [tr`ขาว`, '#FFFFFF', '#EBEFF6', '#0B1B4D', '#0B1B4D'],
};
/** 0.99.59 แบบป๊อปอัป: [สีพื้น, สีปกสมุด] คู่สีเลือกเองทีละคู่ ปกต้องเด่นจากพื้น */
const COVERS = { blue: ['#0A6CF1', '#0B2F8A'], navy: ['#12245E', '#3F82FF'], green: ['#0B7A4B', '#04452B'], red: ['#C93A4C', '#7A1224'], orange: ['#BC520C', '#6E2C05'], yellow: ['#FFCB45', '#E4572E'], pink: ['#F8B0CA', '#D13E6D'], black: ['#25272C', '#F2B92A'], white: ['#EDF1F8', '#0A6CF1'] };
export const coverOf = c => Object.hasOwn(COVERS, c) ? COVERS[c] : COVERS.blue;
/** 0.99.58 แบบสมุด: เลือกสีปากกาแทนสีการ์ด (สีที่เขียนบนกระดาษแล้วอ่านไม่ออก = น้ำเงิน) */
export const PENS = { navy: [tr`น้ำเงิน`, '#22357F'], blue: [tr`ฟ้า`, '#1D45B8'], black: [tr`ดำ`, '#24262B'], red: [tr`แดง`, '#B92F41'], green: [tr`เขียว`, '#0B6B45'], orange: [tr`ส้ม`, '#A84708'], pink: [tr`ชมพู`, '#A92F62'] };
export const penOf = c => Object.hasOwn(PENS, c) ? PENS[c] : PENS.navy;
export const PATTERNS = { plain: tr`เรียบ`, dots: tr`จุด`, grid: tr`ตาราง`, lines: tr`เส้นสมุด`, stripes: tr`ลายทาง` };
/** สติกเกอร์ = ไอคอนของแอปบนวงกลมสี (ไม่ใช้อีโมจิ) */
export const STICKERS = {
  star: [tr`ดาว`, '#F5A300'], heart: [tr`หัวใจ`, '#E45465'], fire: [tr`ไฟ`, '#F0641E'], bolt: [tr`สายฟ้า`, '#0A6CF1'], rocket: [tr`จรวด`, '#0B1B4D'], crown: [tr`มงกุฎ`, '#D98E00'],
  cat: [tr`แมว`, '#C8703A'], leaf: [tr`ใบไม้`, '#12915A'], music: [tr`โน้ตดนตรี`, '#D1437F'], ball: [tr`ลูกบอล`, '#0B7A4B'], game: [tr`จอยเกม`, '#2B4C9B'], rainbow: [tr`รุ้ง`, '#0E8FA8'],
  party: [tr`ฉลอง`, '#C93A4C'], sleep: [tr`ง่วง`, '#51607F'], flask: [tr`ขวดทดลอง`, '#0E8FA8'], palette: [tr`จานสี`, '#B9500A'], globe: [tr`โลก`, '#0A6CF1'], bell: [tr`กระดิ่ง`, '#F5A300'],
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
  const f = has(FORMS, v?.f) ? v.f : 'pop', bg = str(v?.bg, 60);
  return { f, at: has(SPOTS, v?.at) ? v.at : f === 'book' ? 'mid' : 'low', bg: bg === 'none' || /^(me|n):[\w-]+$/.test(bg) ? bg : '', fy: num(v?.fy ?? 40, 0, 100, 40), to: str(v?.to, MAX_NAME),
    c: has(COLORS, v?.c) ? v.c : 'photo', p: has(PATTERNS, v?.p) ? v.p : 'plain', n: str(v?.n, MAX_NAME), m: str(v?.m, MAX_MSG), text: v?.text !== false, place: v?.place !== false,
    pics: Array.isArray(v?.pics) ? v.pics.filter(x => typeof x === 'string').slice(0, MAX_PIC) : null, st };
}
/** แบบ สี ลาย ชื่อเรา = ใช้ต่อกับใบถัดไป · รูป ถึงใคร ข้อความ สติกเกอร์ = ของงานนั้น · จำไว้ 24 งานล่าสุด (แถวตั้งค่าต้องไม่โต)
 *  งานที่แต่งไว้ตั้งแต่มีแต่สลิป (ไม่มี f) = ยังเป็นสลิปหน้าตาเดิม */
const shared = ({ f, at, c, p, n } = {}) => ({ f, at, c, p, n });
export function lookFor(saved, id) {
  const own = saved?.by?.[id]; if (own) return cleanLook(own.f ? own : { ...own, f: 'slip' });
  return cleanLook(saved?.f ? shared(saved) : { p: saved?.p, n: saved?.n });
}
export function keepLook(saved, id, look, max = 24) {
  const by = Object.entries(saved?.by || {}).filter(([k]) => k !== id).slice(-(max - 1));
  return { ...shared(look), by: Object.fromEntries([...by, [id, look]]) };
}

const rgbOf = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)), hexOf = a => '#' + a.map(v => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('').toUpperCase();
export const mix = (a, b, k) => { const x = rgbOf(a), y = rgbOf(b); return hexOf(x.map((v, i) => v * (1 - k) + y[i] * k)); };
export const contrast = (a, b) => { const [x, y] = [a, b].map(h => { const c = rgbOf(h).map(v => v / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; }).sort((p, q) => q - p); return (x + .05) / (y + .05); };
/** พิกเซลของรูป (n×n) → สีพื้นที่รูปจางลงไปหา: สีเฉลี่ยของครึ่งล่างของรูปเอง ลดความสดลงครึ่ง (ไม่ออกน้ำตาลขุ่น) แล้วกดให้เข้มจนตัวหนังสือขาวอ่านชัด */
export function fadeColor(px, n) {
  const sum = [0, 0, 0]; let k = 0; for (let i = Math.floor(n / 2) * n * 4; i < px.length; i += 4) { for (let j = 0; j < 3; j++) sum[j] += px[i + j]; k++; }
  const avg = sum.map(v => v / (k || 1)), grey = (avg[0] + avg[1] + avg[2]) / 3; let hex = hexOf(avg.map(v => grey + (v - grey) * .45)); while (contrast(hex, '#FFFFFF') < 14) hex = mix(hex, '#000000', .06); return hex;
}
/** 0.99.81 สีวิชา → [พื้น, ตัวหนังสือ] ของหน้าโน้ตที่ยังไม่มีโน้ต · เหลือง/ส้มอ่อนกดเข้มแล้วเป็นน้ำตาลขุ่น จึงคงสีสดไว้แล้วใช้ตัวหนังสือเข้ม */
export function toneFrom(hex) {
  if (!/^#[0-9a-f]{6}$/i.test(hex || '')) return [COVERS.blue[0], '#FFFFFF'];
  const [r, g, b] = rgbOf(hex), hi = Math.max(r, g, b), lo = Math.min(r, g, b), d = hi - lo, hue = !d ? 0 : hi === r ? ((g - b) / d * 60 + 360) % 360 : hi === g ? (b - r) / d * 60 + 120 : (r - g) / d * 60 + 240;
  if (d > 60 && hue > 24 && hue < 70 && contrast(hex, '#0B1B4D') > 5) return [mix(hex, '#FFFFFF', .12), '#0B1B4D'];
  let bg = hex; while (contrast(bg, '#FFFFFF') < 4.6) bg = mix(bg, '#000000', .05);
  return [bg, '#FFFFFF'];
}
/** สีของการ์ด · 'photo' = ตามรูป (ไม่มีรูป = ดำ · สลิป = ฟ้าแบบเดิม) */
export const colorsOf = (look, fade) => COLORS[look.c] || (look.f === 'slip' || look.f === 'pop' ? COLORS.blue : fade ? [tr`สีจากรูป`, fade, '#FFFFFF', '#FFFFFF', fade] : COLORS.black);

/** ฉากหลังการ์ดในหน้าแชร์ [ธีมสว่าง, ธีมมืด]: สีเดียวกับการ์ดแต่จางหรือเข้มกว่าเสมอ การ์ดจะได้ลอยออกมา */
export const stageOf = ([, main]) => [contrast(main, '#FFFFFF') < 1.2 ? '#DDE4F0' : mix(main, '#EEF3FC', .84), mix(main, '#0B0D11', .74)];

/** วันบนสลิปเป็นวันที่เต็มเสมอ: รูปอยู่ในแชตเพื่อนข้ามวัน คำว่า "พรุ่งนี้" จะผิดทันที */
export function slipDue(t) {
  const label = t.type === 'exam' ? tr`วันสอบ` : t.type === 'activity' ? tr`วันจัดกิจกรรม` : t.type === 'reminder' ? tr`วันที่` : tr`กำหนดส่ง`;
  return { label, day: t.due_date ? (isEn ? '' : 'วัน') + fullThaiDate(t.due_date) : tr`ยังไม่กำหนดวัน`, time: t.due_date && t.due_time ? t.due_time + tr` น.` : '' };
}
/** บรรทัดใหญ่พูดคำว่า "สอบ" ไปแล้วหรือยัง (ไทยขึ้นต้น · อังกฤษลงท้าย "Physics exam") */
const said = (verb, head) => !!verb && (isEn ? head.toLowerCase().endsWith(verb.toLowerCase()) : head.startsWith(verb));
/** วันแบบใบปฏิทิน: { top: 'ส่งวันอังคาร', d: '1', month, short: 'ธ.ค. 69', year, time } · ยังไม่กำหนดวัน = null */
export function dueParts(t, head = '') {
  if (!t.due_date) return null; const d = fromYMD(t.due_date), year = String(beYear(d.getFullYear()));
  const verb = dueVerb(t.type);
  return { top: isEn ? [said(verb, head) ? '' : verb, DOW_LONG[d.getDay()]].filter(Boolean).join(' ') : (said(verb, head) ? '' : verb) + 'วัน' + DOW_LONG[d.getDay()], d: String(d.getDate()), month: MONTH_LONG[d.getMonth()], short: `${MONTH_SHORT[d.getMonth()]} ${year.slice(-2)}`, year, time: t.due_time ? t.due_time + tr` น.` : '' };
}
export const slipType = t => TYPES[t.type] || TYPES.homework;
/** 0.99.49 คนรับไม่ได้ใช้แอป เห็นรูปเล็ก ๆ ในแชต (เพื่อนเจ้าของ: "คืออะไร") → บรรทัดใหญ่สุดต้องตอบว่านี่คืออะไร แบบที่เพื่อนพูดกัน
 *  { head: 'สอบอังกฤษ', detail: 'Unit 6' } · ไม่มีวิชาหรือเป็นเตือนความจำ = ชื่องานเป็นบรรทัดใหญ่ · ชื่องานที่ซ้ำกับบรรทัดใหญ่ไม่พูดซ้ำ */
export function cardHead(t, subject = '') {
  const kind = t.type === 'project' ? tr`งานกลุ่ม` : slipType(t), title = String(t.title || '').trim();
  if (t.type === 'reminder') return { head: title || kind, detail: subject };
  if (!subject) return { head: title || kind, detail: title && !t.due_date && t.type !== 'activity' && !title.includes(kind) ? kind : '' }; // มีวันแล้ว คำว่า ส่ง/สอบ อยู่ในบรรทัดวัน
  if (isEn) { const head = `${subject} ${low(kind)}`; return { head, detail: [head, kind, subject].includes(title) ? '' : title }; }
  const head = kind + (/^[\u0E00-\u0E7F]/.test(subject) ? '' : ' ') + subject, rest = title.startsWith(head + ' ') ? title.slice(head.length).trim() : title;
  return { head, detail: [head, kind, subject].includes(rest) ? '' : rest };
}
/** วันเป็นประโยค: 'ส่งวันอังคารที่ 5 มกราคม' · บรรทัดใหญ่ขึ้นต้นด้วย "สอบ" แล้วไม่พูดซ้ำ · ยังไม่กำหนดวัน = '' */
export function dueLine(t, head = '') {
  if (!t.due_date) return ''; const d = fromYMD(t.due_date), verb = dueVerb(t.type);
  return tr`${said(verb, head) ? '' : verb}วัน${DOW_LONG[d.getDay()]}ที่ ${d.getDate()} ${MONTH_LONG[d.getMonth()]}`.trim();
}
/** เวลากับสถานที่ = บรรทัดเดียวติดกับวัน: 'ก่อน 16:00 น.  ห้อง 512' */
export const timePlace = (t, place = '') => [t.due_date && t.due_time ? tr`${!isDated(t.type) ? tr`ก่อน` : trc('at', 'เวลา')} ${t.due_time} น.` : '', place].filter(Boolean).join('  ');
/** เลขไม่หลุดไปขึ้นบรรทัดใหม่คนเดียว: "Unit 6" "หน้า 20" "74, 75" ติดกัน */
export const glue = s => String(s || '').replace(/([\p{L}\p{M}.]|\d,) (?=\d)/gu, '$1\u00A0');

let seg; const words = s => { seg ??= typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('th', { granularity: 'word' }) : null; const got = seg ? [...seg.segment(s)].map(x => x.segment) : s.match(/\s+|[^\s]/g) || [];
  // ติดกันเสมอ: ช่องว่างแบบไม่ตัดบรรทัด · ช่วงเลข 1-10 · วงเล็บกับคำข้างใน · เครื่องหมายปิดท้ายไม่ขึ้นต้นบรรทัด
  return got.reduce((a, w) => { const p = a.at(-1) || ''; if (p && !/^\s*$/.test(p) && (w === '\u00A0' || /[\u00A0([]$/.test(p) || /^[)\].,!?:;]+$/.test(w) || (/\d$/.test(p) && /^[-–]$/.test(w)) || (/\d[-–]$/.test(p) && /^\d/.test(w)))) a[a.length - 1] += w; else a.push(w); return a; }, []); };
/** คำทีละคำ (ไม่เอาช่องว่าง) · ใช้เลือกขนาดตัวหนังสือที่ไม่มีคำไหนขาดกลาง */
export const wordsOf = s => words(glue(s)).filter(w => w.trim());
let gra; const letters = s => { gra ??= typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('th', { granularity: 'grapheme' }) : null; return gra ? [...gra.segment(s)].map(x => x.segment) : [...s]; };
/** ตัดบรรทัดตามคำไทย · คำเดียวยาวเกิน (ลิงก์) ตัดทีละตัว · เกิน max บรรทัด = ลงท้าย … */
/** 0.99.61 รายละเอียดเป็นบรรทัดบนกระดาษ: เลขข้อหรือขีดแยกไปอยู่ในช่องขอบ · "4.3" "10.30 น." "ม.3" ไม่ใช่เลขข้อ */
export function noteLines(text) {
  return String(text || '').replace(/\r/g, '').trim().replace(/\n\s*\n+/g, '\n\n').split('\n').map(s => {
    const v = s.trim(), n = /^(?:(\d{1,2})[.)](?!\d)\s*|([ก-ง])[.)]\s+)(\S.*)$/.exec(v), b = n ? null : /^[-–•*·](?!\d)\s*([^\s\-*].*)$/.exec(v);
    return n ? { mark: n[1] || n[2], text: n[3] } : b ? { mark: '•', text: b[1] } : { mark: '', text: v };
  });
}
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
