// 0.99.58 การ์ดงานแบบ "สมุด" (เพื่อนเจ้าของ: "ลองเป็นเปิดสมุดดู" · เจ้าของ: "มันดูเป็น AI เกิน")
//   ฐาน = รูปถ่ายสมุดจริง (assets/card/CREDITS.txt) แล้วเขียนหมึกลงบนกระดาษด้วย multiply → เห็นเนื้อกระดาษกับเงาจริงผ่านหมึก
//   ไม่มีเทป ไฮไลต์ หรือเส้นตกแต่งที่วาดเอง · ปากกาแท่งเดียว + แดงเฉพาะวัน · ตัวหนังสือเอียงและขยับทีละคำเหมือนมือเขียน (ค่าคงที่ ไม่สุ่ม: บนจอกับรูปที่ส่งต้องตรงกัน)
import { tr } from '../i18n.js';
import { W, glue, wordsOf, wrapWords, penOf } from '../domain/slip.js';
import { box, balance, crispShadow, attachOn, appIcon } from './slipdraw.js';

/** ปากกาอีกแท่งใช้กับวันอย่างเดียว: แดง (เลือกปากกาแดง/ชมพู/ส้มไว้ = น้ำเงินเข้ม จะได้ยังเด่น) */
const second = c => ['red', 'pink', 'orange'].includes(c) ? '#16204A' : '#C4232F';
const PEN = z => `${z}px "Playpen Thai", Mali, Anuphan, cursive`;
const SCENES = { low: { src: 'assets/card/book-open.jpg', h: 896, desk: '#A5C6D3' }, mid: { src: 'assets/card/book-hand.jpg', h: 1482, desk: '#15120F' } };
const pics = {};
export const loadBook = at => { const s = SCENES[at] || SCENES.low; return pics[s.src] || new Promise(done => { const g = new Image(); g.onload = () => { pics[s.src] = g; done(); }; g.onerror = () => done(); g.src = s.src; }); };
export const bookFonts = text => document.fonts?.load(PEN(40), text);

/** ค่าขยับเล็ก ๆ ที่เหมือนเดิมทุกครั้งสำหรับคำเดิมที่เดิม */
const wob = (s, i) => { let v = 7 + i * 131; for (const c of s) v = Math.imul(v ^ c.codePointAt(0), 16777619) >>> 0; return v % 1000 / 500 - 1; };
function ink(k, line, x, y, z, color, slope) {
  k.font = PEN(z); k.fillStyle = color; k.textAlign = 'left'; let at = x;
  line.split(/( +)/).forEach((w, i) => { if (!w) return; const ww = k.measureText(w).width; if (w.trim()) { const a = wob(w, i); k.save(); k.translate(at, y + (at - x) * slope + a * z * .022); k.rotate(slope + wob(w, i + 9) * .009); k.globalAlpha = .9 + a * .05; k.fillText(w, 0, 0); k.restore(); } at += ww; });
  return at - x;
}
/** เส้นใต้ลากมือ: หัวหนักท้ายเบา */
function under(k, x, y, w, z, color, slope) { const t = z * .05, e = z * .06; k.save(); k.translate(x, y); k.rotate(slope - .006); k.globalAlpha = .88; k.fillStyle = color; k.beginPath(); k.moveTo(-e, 0); k.bezierCurveTo(w * .3, -t * 1.6, w * .7, t * .6, w + e, -t * .9); k.bezierCurveTo(w * .7, t * 1.5, w * .3, -t * .3, -e, t * 1.1); k.closePath(); k.fill(); k.restore(); }

/** จัดข้อความลงกรอบ: เริ่มจากตัวใหญ่ ถ้าล้นค่อยลดทั้งชุดเท่า ๆ กัน (สัดส่วนหัวข้อ : วัน : เนื้อหาไม่เปลี่ยน) */
function note(c, items, wide, high) {
  const size = (s, z) => { c.font = PEN(z); return c.measureText(s).width; };
  const lay = q => { let y = 0; const out = []; items.forEach(it => {
    let z = it.z * q; if (it.head) { const broken = () => wordsOf(it.t).some(w => size(w, z) > wide), many = () => wrapWords(glue(it.t), wide, s => size(s, z), 9).lines.length > it.head; while (z > it.z * q * .62 && (broken() || many())) z -= 2; while (z > it.z * q * .42 && broken()) z -= 2; }
    const rows = balance(glue(it.t), wide, s => size(s, z), it.max || 30); if (y) y += (it.gap || 0) * q; rows.forEach((l, i) => { y += z * (i ? 1.34 : y ? 1.4 : 1.02); out.push({ ...it, l, z, y, last: i === rows.length - 1 }); }); if (it.line) y += z * .22; }); return { out, h: y + 20 }; };
  let q = 1, got = lay(q); while (got.h > high && q > .5) got = lay(q -= .04);
  if (got.h > high) { got.out = got.out.filter(r => r.y + 20 <= high); const e = got.out.at(-1); if (e) e.l = e.l.replace(/.{2}$/u, '') + '…'; }
  return { h: Math.min(got.h, high), draw(k, x, y, slope) { for (const r of got.out) { const w = ink(k, r.l, x, y + r.y, r.z, r.color, slope); if (r.line && r.last) under(k, x, y + r.y + r.z * .24, w, r.z, r.color, slope); } } };
}
/** รูปอัดวางบนกระดาษ: เงาตกบนกระดาษ → ตัวรูปสีจริง → แสงเงาของกระดาษตรงนั้น (เงานิ้ว) ทับอีกบาง ๆ */
function photo(k, img, cx, cy, w, h, r, base, high) {
  const b = Math.max(10, w * .026), frame = () => { k.translate(cx, cy); k.rotate(r); k.beginPath(); k.rect(-w / 2 - b, -h / 2 - b, w + b * 2, h + b * 2); };
  k.save(); frame(); crispShadow(k, 7, 2, .3); k.fillStyle = '#FBFAF7'; k.fill(); crispShadow(k, 30, 12, .26); k.fill(); k.restore();
  k.save(); k.translate(cx, cy); k.rotate(r); k.drawImage(img, -w / 2, -h / 2, w, h); k.restore();
  if (base) { k.save(); const t = k.getTransform(); frame(); k.clip(); k.setTransform(t); k.globalCompositeOperation = 'multiply'; k.drawImage(base, 0, 0, W, high); k.restore(); }
}
/** ชื่อแอปพิมพ์บนกระดาษ/บนโต๊ะ: อยู่ตรงที่สมุดจริงพิมพ์ยี่ห้อ */
function brand(k, right, y, z, color, text) { k.font = `500 ${z}px Anuphan, sans-serif`; k.textAlign = 'right'; k.fillStyle = color; k.fillText(text, right, y); const g = appIcon(), s = z * 1.5, x = right - k.measureText(text).width - s - z * .45; if (g) { k.fillStyle = '#fff'; box(k, x, y - s * .76, s, s, s * .26); k.fill(); k.drawImage(g, x + s * .08, y - s * .68, s * .84, s * .84); } }
/** นิ้วโป้งในรูปสมุดมือถือ (พิกัดบนการ์ด) → วาดทับรูปอีกที รูปของงานเลยอยู่ใต้นิ้วจริง ๆ */
const THUMB = [[92, 1462], [148, 1454], [171, 1417], [201, 1368], [232, 1331], [259, 1295], [289, 1264], [315, 1242], [333, 1228], [351, 1219], [368, 1219], [385, 1228], [396, 1244], [403, 1263], [406, 1289], [402, 1313], [387, 1351], [368, 1382], [347, 1412], [322, 1446], [300, 1482], [92, 1482]];

const body = (m, pen, z, day) => [{ t: m.head, z: z.head, color: pen, head: z.rows, max: 6, line: true }, day && { t: m.when || m.due.day, z: z.day, color: m.when ? second(m.look.c) : pen, max: 2, gap: z.gap }, m.at && { t: m.at, z: z.text, color: pen }, m.detail && { t: m.detail, z: z.text, color: pen }, m.text && { t: m.text, z: z.text, color: pen }].filter(Boolean);
const words = (m, pen, z) => [m.to && { t: tr`ถึง ` + m.to, z, color: pen }, m.msg && { t: m.msg, z, color: pen }, m.from && { t: tr`จาก ` + m.from, z, color: pen }].filter(Boolean);

export function book(c, m, img) {
  const at = m.look.at === 'mid' ? 'mid' : 'low', sc = SCENES[at], base = pics[sc.src], pen = penOf(m.look.c)[1], more = attachOn(m, sc.h + 40), H = Math.round(m.pics.length ? more.y + 20 : sc.h);
  const scene = k => { k.fillStyle = sc.desk; k.fillRect(0, 0, W, H); if (base) k.drawImage(base, 0, 0, W, sc.h); else { k.fillStyle = '#F6F5F1'; k.fillRect(56, 80, W - 112, sc.h - 150); } }, wet = (k, fn) => { k.save(); k.globalCompositeOperation = 'multiply'; fn(); k.restore(); };
  if (at === 'mid') { // มือถือสมุด: เขียนบน รูปล่าง นิ้วหนีบรูปไว้
    const x = 150, wide = 780, top = 212, low = 1380, fitH = h => { const z = Math.min(770 / img.width, h / img.height); return [img.width * z, img.height * z]; };
    const all = [...body(m, pen, { head: 138, day: 74, text: 60, rows: 2, gap: 6 }, true), ...words(m, pen, 60).map((v, i) => i ? v : { ...v, gap: 26 })]; let w = 0, h = 0, t;
    if (img) for (let q = 620; ; q -= 40) { [w, h] = fitH(q); t = note(c, all, wide, low - h - 70 - top); if (q <= 380 || t.h < low - h - 71 - top) break; } else t = note(c, all, wide, 960);
    return { H, desk: sc.desk, spots: [[870, 300], [860, 760], [240, 1080], [880, 1240]], draw(k) {
      scene(k); wet(k, () => t.draw(k, x, top, -.006));
      if (img) { photo(k, img, 150 + w / 2, low - h / 2, w, h, .014, base, sc.h); if (base) { k.save(); k.beginPath(); THUMB.forEach(([a, b], i) => i ? k.lineTo(a, b) : k.moveTo(a, b)); k.closePath(); k.clip(); k.drawImage(base, 0, 0, W, sc.h); k.restore(); } }
      wet(k, () => brand(k, 952, 1442, 27, '#4B5570', 'SABAii  sabaii.app')); more.draw(k);
    } };
  }
  // สมุดกาง: ซ้าย = รูปกับโน้ตถึงเพื่อน (ไม่มีรูป = วันตัวใหญ่) · ขวา = คืออะไร เมื่อไหร่
  const z = img ? Math.min(376 / img.width, 420 / img.height) : 0, w = img ? img.width * z : 0, h = img ? img.height * z : 0, big = !img && m.parts, red = second(m.look.c);
  const r = note(c, body(m, pen, { head: 104, day: 52, text: 45, rows: 2, gap: 2 }, !big), 380, 560), said = words(m, pen, 45);
  const l = note(c, big ? [{ t: m.parts.top, z: 56, color: red }, { t: m.parts.d, z: 190, color: red }, { t: m.parts.month, z: 56, color: red }, ...said.map((v, i) => i ? v : { ...v, gap: 34 })] : said, 372, img ? 548 - h : 550);
  const top = 146 + Math.max(0, Math.min(70, (560 - (img ? h + 30 : 0) - l.h) / 2)), py = top + 14 + h / 2, ly = img ? top + h + 44 : 146;
  return { H, desk: sc.desk, spots: [[420, 640], [890, 640], [120, 640], [600, 640]], draw(k) {
    scene(k); wet(k, () => { r.draw(k, 556, 146, -.004); l.draw(k, 96, ly, .006); }); if (img) photo(k, img, 284, py, w, h, -.022);
    brand(k, W - 44, 848, 32, '#173547', tr`SABAii แอปจดการบ้าน  sabaii.app`); more.draw(k);
  } };
}
