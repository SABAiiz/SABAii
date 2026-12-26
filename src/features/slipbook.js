// 0.99.54 การ์ดงานแบบ "สมุด" (เพื่อนเจ้าของ: "ไม่ค่อยมีอันไหนน่าสนใจ ลองเป็นเปิดสมุดดู")
//   ของจริงที่นักเรียนไทยถือทุกวัน: เส้นฟ้า เส้นกั้นแดง ไฮไลต์เหลือง ปากกาแดงขีดวันสำคัญ รูปแปะเทป · สีการ์ด = สีปก
//   ตัวหนังสือทุกบรรทัดนั่งบนเส้นพอดี (ไม่นั่งบนเส้น = ดูปลอมทันที) · รูปเห็นทั้งใบ ไม่ตัด ไม่มีสีทับ
import { ic, subjLogo } from '../ui/kit.js';
import { W, mix, glue, wordsOf } from '../domain/slip.js';
import { box, balance, paintIcon, crispShadow, who, sign, attachOn } from './slipdraw.js';

const PAPER = '#FDFDFB', RULE = '#C4D9F4', MARGIN = '#F0929B', PEN = '#1B2A66', RED = '#D42F3D', MARK = '#FFE14D';
const M = (w, s) => `${w} ${s}px Mali, Anuphan, cursive`;
/** เส้นมือ: โค้งนิด ๆ ไม่ตรงเป๊ะ แต่เหมือนเดิมทุกครั้งที่วาด (ไม่สุ่ม ไม่งั้นรูปบนจอกับรูปที่ส่งไม่ตรงกัน) */
function stroke(k, x0, x1, y, color, w, bow = 6) { k.strokeStyle = color; k.lineWidth = w; k.lineCap = 'round'; k.beginPath(); k.moveTo(x0, y + bow * .6); k.bezierCurveTo(x0 + (x1 - x0) * .3, y - bow, x0 + (x1 - x0) * .7, y + bow, x1, y - bow * .5); k.stroke(); }
/** ปากกาไฮไลต์: ปลายเฉียง สองขีดเหลื่อมกัน */
function marker(k, x, y, w, h) { k.fillStyle = MARK; for (const [a, b, c, d] of [[-14, 0, 18, .62], [-4, .42, 8, .58]]) { const t = y + h * b, e = t + h * d; k.beginPath(); k.moveTo(x + a + 8, t + 3); k.lineTo(x + w + c, t - 3); k.lineTo(x + w + c - 9, e - 2); k.lineTo(x + a, e + 3); k.closePath(); k.fill(); } }
function tape(k, x, y, r, tint) { k.save(); k.translate(x, y); k.rotate(r); k.globalAlpha = .82; k.fillStyle = tint; k.beginPath(); k.moveTo(-82, -25); for (let i = 0; i <= 6; i++) k.lineTo(82 + (i % 2 ? -7 : 0), -25 + i * 50 / 6); for (let i = 6; i >= 0; i--) k.lineTo(-82 + (i % 2 ? 7 : 0), -25 + i * 50 / 6); k.closePath(); k.fill(); k.restore(); }
/** รูปอัดแปะสมุด */
function print(k, img, cx, cy, w, h, r, tint) {
  k.save(); k.translate(cx, cy); k.rotate(r); const b = 20; crispShadow(k, 34, 12, .3); k.fillStyle = '#fff'; k.fillRect(-w / 2 - b, -h / 2 - b, w + b * 2, h + b * 2); k.restore();
  k.save(); k.translate(cx, cy); k.rotate(r); k.drawImage(img, -w / 2, -h / 2, w, h); tape(k, -w / 2 + 34, -h / 2 - 8, -.55, tint); tape(k, w / 2 - 34, -h / 2 - 8, .5, tint); k.restore();
}
/** หน้ากระดาษ: ขอบปึก + เส้นบรรทัด + เส้นกั้น · to = เลิกตีเส้นตรงนี้ (ท้ายหน้าเว้นว่างเหมือนสมุดจริง) */
function page(k, x, y, w, h, radii, { from, to, gap, margin, edge }) {
  for (let i = 3; i > 0; i--) { k.fillStyle = i % 2 ? '#D5DBE6' : '#F3F5F9'; box(k, x + edge[0] * i * 5, y + edge[1] * i * 5, w, h, radii); k.fill(); }
  k.save(); box(k, x, y, w, h, radii); k.fillStyle = PAPER; k.fill(); k.clip(); k.fillStyle = RULE; for (let v = from; v < (to || y + h - 20); v += gap) k.fillRect(x, v, w, 3); if (margin) { k.fillStyle = MARGIN; k.fillRect(margin, y, 3, h); } k.restore();
}
/** เขียนลงบรรทัด: ฐานตัวหนังสืออยู่เหนือเส้นนิดเดียว · ตัวใหญ่กินสองบรรทัดเหมือนเขียนจริง */
function writer(c, x, wide, y0, gap) {
  const ops = [], s = { n: 0, ops, y: () => y0 + s.n * gap }, size = (t, w, z) => { c.font = M(w, z); return c.measureText(t).width; };
  s.write = (t, w, z, { color = PEN, rows = 1, max = 10, before } = {}) => {
    const font = M(w, z), got = balance(glue(t), wide, v => size(v, w, z), max);
    got.forEach((l, i) => { const lw = size(l, w, z); s.n += rows; const y = s.y() - gap * .13; ops.push(k => { before?.(k, x, y, lw, z, i === got.length - 1); k.font = font; k.fillStyle = color; k.textAlign = 'left'; k.fillText(l, x, y); }); });
  };
  s.fit = (t, w, from, to) => { let z = from; while (z > to && size(glue(t), w, z) > wide) z -= 2; return z; };
  /** หัวข้อ: บรรทัดเดียวถ้าไหว → สองบรรทัดตัวใหญ่ → ยาวกว่านั้นเขียนบรรทัดละเส้น · ไม่มีคำไหนขาดกลาง */
  s.head = (t, [big, one, two, small, most]) => {
    const lines = z => balance(glue(t), wide, q => size(q, 700, z), 10), whole = z => wordsOf(t).every(q => size(q, 700, z) <= wide);
    let z = s.fit(t, 700, big, one), rows = 2;
    if (size(glue(t), 700, z) > wide) { z = two; while (z > small && !(whole(z) && lines(z).length <= most)) z -= 2; if (!whole(z) || lines(z).length > most) { rows = 1; z = Math.round(gap * .8); while (z > 40 && !whole(z)) z -= 2; } }
    s.write(t, 700, z, { rows, before: (k, u, y, w, f) => marker(k, u, y - f * .68, w, f * .74) });
  };
  s.draw = k => ops.forEach(op => op(k)); return s;
}
/** วันแบบวงปากกาแดง */
function dateRing(k, m, cx, cy, z) {
  const d = m.parts; k.textAlign = 'center'; k.fillStyle = PEN; k.font = M(600, z * .3); k.fillText(d.top, cx, cy - z * .74); k.fillText(d.month, cx, cy + z * .98); k.font = M(700, z); k.fillText(d.d, cx, cy + z * .33);
  k.strokeStyle = RED; k.lineWidth = z * .042; k.lineCap = 'round'; k.beginPath(); k.ellipse(cx, cy, z * .82, z * .57, -.07, .5, 6.6); k.stroke(); k.beginPath(); k.ellipse(cx + 3, cy + 2, z * .86, z * .6, -.1, 5.6, 6.95); k.stroke();
}
const doodle = (k, m, cx, cy, z) => paintIcon(k, m.subject ? subjLogo({ name: m.subject }) : ic('edit'), cx - z / 2, cy - z / 2, z, PEN, PAPER);
/** ส่วนที่เขียน · day = เขียนวันเป็นบรรทัด (หน้าอื่นมีวงวันที่แล้ว = ไม่เขียนซ้ำ) */
function body(s, m, day, z) {
  s.head(m.head, z.head);
  if (day) { const t = m.when || m.due.day; s.write(t, 700, s.fit(t, 700, z.day, z.day - 12), { color: m.when ? RED : PEN, max: 2, before: m.when ? (k, u, y, w, f, last) => { if (last) { stroke(k, u, u + w, y + f * .27, RED, 6); stroke(k, u + 16, u + w - 22, y + f * .27 + 13, RED, 5, 5); } } : null }); }
  if (m.at) s.write(m.at, 600, s.fit(m.at, 600, z.day - 4, z.text), { max: 3 });
  if (m.detail) s.write(m.detail, 500, s.fit(m.detail, 500, z.text + 6, z.text));
  if (m.text) s.write(m.text, 500, z.text, { max: 18 });
  // ถึงใคร + ข้อความ = เขียนต่อกันเหมือนโน้ตให้เพื่อน (ท้ายการ์ดเหลือชื่อคนส่ง ชื่อยาวทั้งคู่ก็ไม่เบียดกัน)
  const note = { color: '#1F6B4A', max: 12 }; if (m.to || m.msg) s.n += 1; if (m.to) s.write('ถึง ' + m.to, 600, z.text + 2, note); if (m.msg) s.write(m.msg, 600, z.text + 2, note);
}
const FOOT = '#5A6684';

/** สมุดกางสองหน้า: ซ้าย = รูปกับวันที่ที่วงแดงไว้ · ขวา = จดว่าคืออะไร */
function spread(c, m, img, tint, cover) {
  const PAD = 40, gap = 78, mid = W / 2, x = mid + 58, y0 = PAD + 62, lx = (PAD + mid) / 2, s = writer(c, x, W - PAD - 26 - x, y0, gap), by = who({ ...m, to: '' });
  body(s, m, !m.parts, { head: [124, 108, 118, 68, 3], day: 58, text: 48 });
  const z = img ? Math.min(396 / img.width, 520 / img.height) : 0, w = img ? img.width * z : 0, h = img ? img.height * z : 0, top = PAD + 78, dz = img ? 190 : 250, left = (img ? top + h + 60 : 200) + (m.parts ? dz * 2.1 : 0);
  const base = Math.max(s.y() + 210, left + 40, 900), more = attachOn(m, base + PAD + 36), H = Math.round(m.pics.length ? more.y + 20 : base + PAD + 16), foot = base - 58;
  return { H, spots: [[190, base - 90], [880, base - 210], [440, 130], [930, 130]], draw(k) {
    k.fillStyle = cover; k.fillRect(0, 0, W, H); const ln = { from: y0 + gap, to: foot - 96, gap }, ph = base - PAD;
    page(k, PAD, PAD, mid - PAD, ph, [28, 4, 4, 28], { ...ln, to: base - 40, edge: [-1, 1] }); page(k, mid, PAD, mid - PAD, ph, [4, 28, 28, 4], { ...ln, margin: mid + 38, edge: [1, 1] });
    for (const d of [-1, 1]) { const g = k.createLinearGradient(mid, 0, mid + d * 84, 0); g.addColorStop(0, 'rgba(20,30,70,.24)'); g.addColorStop(.3, 'rgba(20,30,70,.08)'); g.addColorStop(1, 'rgba(20,30,70,0)'); k.fillStyle = g; k.fillRect(d < 0 ? mid - 84 : mid, PAD, 84, ph); }
    if (img) print(k, img, lx, top + h / 2, w, h, -.035, tint);
    if (m.parts) dateRing(k, m, lx, img ? top + h + 60 + dz : PAD + ph / 2, dz); else if (!img) doodle(k, m, lx, PAD + ph / 2, 230);
    s.draw(k); more.draw(k); sign(k, foot, FOOT, PEN, true, by, x, 'SABAii  sabaii.app', W - PAD - 24);
  } };
}
const rings = (k, y, x0, x1) => { const n = 12, step = (x1 - x0) / n; for (let i = 0; i < n; i++) { const x = x0 + step * (i + .5); for (const d of [-36, 36]) { k.fillStyle = '#2A2F3A'; k.beginPath(); k.arc(x, y + d, 13, 0, 7); k.fill(); } for (const o of [-6, 6]) { const g = k.createLinearGradient(x + o - 5, 0, x + o + 5, 0); g.addColorStop(0, '#7C8493'); g.addColorStop(.4, '#FFFFFF'); g.addColorStop(1, '#8D95A5'); k.fillStyle = g; box(k, x + o - 4.5, y - 42, 9, 84, 4.5); k.fill(); } } };
/** สมุดห่วงเปิดขึ้น: รูปเต็มความกว้าง อ่านลายมือบนกระดานได้ · ไม่มีรูป = วงวันที่แทน */
function flip(c, m, img, tint, cover) {
  const PAD = 40, gap = 100, x = 190, z = img ? Math.min(870 / img.width, 860 / img.height) : 0, w = img ? img.width * z : 0, h = img ? img.height * z : 0, ring = !img && m.parts, up = Math.round(img ? h + 168 : 620), gy = PAD + up + 20, y0 = gy + 66, s = writer(c, x, W - PAD - 48 - x, y0, gap), by = who({ ...m, to: '' });
  body(s, m, !ring, { head: [156, 116, 132, 94, 2], day: 68, text: 54 });
  const more = attachOn(m, s.y() + 60), end = m.pics.length ? more.y - 20 : s.y(), H = Math.round(end + (by ? 262 : 200)), foot = H - PAD - 74;
  return { H, spots: [[900, gy - 130], [180, gy - 130], [900, H - 250], [180, 120]], draw(k) {
    k.fillStyle = cover; k.fillRect(0, 0, W, H);
    page(k, PAD, PAD, W - PAD * 2, up, [30, 30, 8, 8], { from: PAD + 96, gap, edge: [0, -1] }); page(k, PAD, gy + 20, W - PAD * 2, H - gy - 20 - PAD - 16, [8, 8, 30, 30], { from: y0 + gap, to: foot - 100, gap, margin: 160, edge: [0, 1] });
    if (img) print(k, img, W / 2, PAD + 88 + h / 2, w, h, -.016, tint); else if (ring) dateRing(k, m, W / 2, PAD + up / 2 - 26, 260); else doodle(k, m, W / 2, PAD + up / 2 - 20, 260);
    rings(k, gy, PAD + 20, W - PAD - 20); s.draw(k); more.draw(k); sign(k, foot, FOOT, PEN, true, by, x, undefined, W - PAD - 24);
  } };
}
/** at: mid = สมุดห่วง · อื่น ๆ = กางสองหน้า */
export function book(c, m, img) {
  const [, main, pale] = m.colors, photo = m.look.c === 'photo', cover = m.look.c === 'white' ? '#D3DAE6' : main, tint = photo ? '#BFD6F5' : m.look.c === 'white' ? '#C9D3E4' : mix(pale, main, .25);
  return (m.look.at === 'mid' ? flip : spread)(c, m, img, tint, cover);
}
