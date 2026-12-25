// 0.99.37 วาดการ์ดงาน (หน้าแต่งอยู่ที่ slip.js · ค่าต่าง ๆ อยู่ที่ domain/slip.js)
//   รูปอยู่บน = รูปจางลงเป็นสีพื้น ใบปฏิทินคร่อมรอยต่อ (เจ้าของส่งตัวอย่างหน้าโปรไฟล์มา) · ทั้งใบ = เห็นงานครบทุกมุมบนสีของตัวเอง · ชื่อเด่น = ชื่องานเต็มความกว้าง รูปโผล่จากข้างล่าง · อยู่ในรูป = รูปเต็มใบ ตัวหนังสือวางบนรูป · สลิป = ของเดิม
//   รูปคือพระเอก: ไม่มีกรอบ ไม่มีลาย ไม่มีของตกแต่งที่ไม่ได้บอกอะไร · ตัวอย่างบนจอกับรูปที่ส่งวาดจากตัวเดียวกัน
import { ic, subjLogo } from '../ui/kit.js';
import { COLORS, STICKERS, STAMPS, W, mix, wrapWords } from '../domain/slip.js';

const EDGE = 60, X = 116, IW = W - X * 2, INK = '#0B1B4D', SOFT = '#56627E', LINE = '#CBD3E2', PALE = '#F1F4F9';
const F = (w, s) => `${w} ${s}px Anuphan, sans-serif`, HAND = s => `600 ${s}px Mali, Anuphan, cursive`;
const box = (c, x, y, w, hh, r) => { c.beginPath(); c.roundRect ? c.roundRect(x, y, w, hh, r) : c.rect(x, y, w, hh); };

/** วาดไอคอนของแอป (svg เส้น) ลงผืนผ้าใบตรง ๆ → คมทุกขนาด และตัวอักษรในโลโก้วิชาใช้ฟอนต์ของแอป */
function paintIcon(c, svg, x, y, size, color, cut) {
  const holder = document.createElement('div'); holder.innerHTML = svg;
  const pick = v => v === 'currentColor' ? color : v?.startsWith('var(') ? cut : v;
  const walk = (el, st) => {
    const at = k => el.getAttribute(k), n = k => +at(k) || 0, tag = el.tagName.toLowerCase();
    const s = { fill: at('fill') ?? st.fill, stroke: at('stroke') ?? st.stroke, w: +(at('stroke-width') ?? st.w) };
    c.save();
    const r = /rotate\(\s*([-\d.]+)[ ,]+([-\d.]+)[ ,]+([-\d.]+)/.exec(at('transform') || ''); if (r) { c.translate(+r[2], +r[3]); c.rotate(r[1] * Math.PI / 180); c.translate(-r[2], -r[3]); }
    c.fillStyle = pick(s.fill) || color; c.strokeStyle = pick(s.stroke) || color; c.lineWidth = s.w; c.lineCap = c.lineJoin = 'round';
    if (tag === 'text') { c.font = `700 ${n('font-size') || 12}px Anuphan, sans-serif`; c.textAlign = 'center'; c.fillText(el.textContent, n('x'), n('y')); }
    else if (['path', 'circle', 'ellipse', 'rect'].includes(tag)) {
      const p = tag === 'path' ? new Path2D(at('d')) : new Path2D();
      if (tag === 'circle') p.arc(n('cx'), n('cy'), n('r'), 0, 7); if (tag === 'ellipse') p.ellipse(n('cx'), n('cy'), n('rx'), n('ry'), 0, 0, 7);
      if (tag === 'rect') p.roundRect ? p.roundRect(n('x'), n('y'), n('width'), n('height'), n('rx')) : p.rect(n('x'), n('y'), n('width'), n('height'));
      if (s.fill !== 'none') c.fill(p); if (s.stroke !== 'none') c.stroke(p);
    }
    for (const k of el.children) walk(k, s);
    c.restore();
  };
  c.save(); c.translate(x, y); c.scale(size / 24, size / 24); walk(holder.firstElementChild, { fill: 'none', stroke: 'currentColor', w: 2 }); c.restore();
}
function paintPattern(c, kind, x, y, w, hh, color) {
  if (kind === 'plain') return;
  c.save(); c.globalAlpha = .15; c.fillStyle = c.strokeStyle = color; c.lineWidth = 3; c.beginPath();
  if (kind === 'dots') { for (let j = 0, v = y + 24; v < y + hh; v += 44, j++) for (let u = x + (j % 2 ? 46 : 24); u < x + w; u += 44) { c.moveTo(u + 5, v); c.arc(u, v, 5, 0, 7); } c.fill(); }
  else if (kind === 'stripes') { c.lineWidth = 16; for (let u = x - hh; u < x + w; u += 60) { c.moveTo(u, y + hh); c.lineTo(u + hh, y); } c.stroke(); }
  else { for (let v = y + 48; v < y + hh; v += 48) { c.moveTo(x, v); c.lineTo(x + w, v); } if (kind === 'grid') for (let u = x + 48; u < x + w; u += 48) { c.moveTo(u, y); c.lineTo(u, y + hh); } c.stroke(); }
  c.restore();
}
/** ขนาดของสติกเกอร์บนการ์ด (หน่วยเดียวกับผืนผ้าใบ) */
export function stickerSize(c, s) {
  if (s.i) return [144 * s.s, 144 * s.s];
  c.font = F(700, 64 * s.s); return [c.measureText(s.t).width + 60 * s.s, 108 * s.s];
}
export function paintSticker(c, s, H) {
  const [w, hh] = stickerSize(c, s); c.save(); c.translate(s.x, Math.min(s.y, H - 50)); c.rotate(s.r * Math.PI / 180);
  if (s.i) {
    const r = w / 2; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 2; c.strokeStyle = 'rgba(11,27,77,.2)'; c.stroke();
    c.beginPath(); c.arc(0, 0, r - 9 * s.s, 0, 7); c.fillStyle = STICKERS[s.i][1]; c.fill(); paintIcon(c, ic(s.i), -r * .58, -r * .58, r * 1.16, '#fff', STICKERS[s.i][1]);
  } else {
    const col = STAMPS[s.t]; box(c, -w / 2, -hh / 2, w, hh, 18 * s.s); c.fillStyle = 'rgba(255,255,255,.94)'; c.fill(); c.lineWidth = 8 * s.s; c.strokeStyle = col; c.stroke();
    c.font = F(700, 64 * s.s); c.fillStyle = col; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillText(s.t, 0, 21 * s.s);
  }
  c.restore();
}


/* ---------- สลิป (แบบแรกตั้งแต่ 0.93) ---------- */
function slip(c, m) {
  const [, main, tint, on, ink] = m.colors, ops = []; let y = EDGE;
  const width = font => { c.font = font; return s => c.measureText(s).width; };
  const text = (s, x, base, font, color, align = 'left') => ops.push(k => { k.font = font; k.fillStyle = color; k.textAlign = align; k.fillText(s, x, base); });
  const lines = (s, x, font, color, lh, wide, max, align) => { const got = wrapWords(s, wide, width(font), max).lines; got.forEach((l, i) => text(l, align === 'right' ? x + wide : x, y + lh * (i + .74), font, color, align)); y += got.length * lh; };
  // หัวสลิป: วิชา + ชื่องาน
  y += 52; const top = y; ops.push(k => { box(k, X, top, 92, 92, 26); k.fillStyle = on; k.fill(); paintIcon(k, m.subject ? subjLogo({ name: m.subject }) : ic('edit'), X + 17, top + 17, 58, main, on); });
  const brand = width(F(700, 34))('SABAii'); text('SABAii', X + IW, y + 58, F(700, 34), on, 'right');
  if (m.subject) { text(wrapWords(m.subject, IW - 160 - brand, width(F(700, 40)), 1).lines[0], X + 116, y + 42, F(700, 40), on); text(m.type, X + 116, y + 82, F(500, 30), on); } else text(m.type, X + 116, y + 60, F(700, 40), on);
  y += 92 + 36;
  const len = [...m.title].length, size = len <= 24 ? 88 : len <= 60 ? 72 : len <= 120 ? 58 : 50; lines(m.title, X, F(700, size), on, size * 1.36, IW, 10); // ชื่องานไม่ถูกตัด (ยาวสุด 200 ตัว)
  y += 44; const head = y;
  // กำหนดส่ง
  y += 44; text(m.due.label, X, y + 26, F(500, 30), SOFT); y += 42;
  let ds = 56; while (ds > 40 && width(F(700, ds))(m.due.day) > IW) ds -= 2; text(m.due.day, X, y + 54, F(700, ds), INK); y += 72;
  const spots = [[944, head + 8]]; // ที่ว่างบนสลิปที่ติดสติกเกอร์ได้โดยไม่ทับตัวหนังสือ
  if (m.due.time) { spots.push([876, y + 30]); text(m.due.time, X, y + 46, F(700, 48), ink); y += 62; }
  for (const [k, v] of m.rows) { y += 18; text(k, X, y + 38, F(500, 32), SOFT); lines(v, X + 220, F(700, 34), INK, 50, IW - 220, 2, 'right'); }
  // รอยฉีก
  y += 44; const tear = y; spots.push([540, tear + 6]); ops.push(k => {
    k.fillStyle = tint; for (const u of [EDGE, W - EDGE]) { k.beginPath(); k.arc(u, tear, 28, 0, 7); k.fill(); }
    k.strokeStyle = LINE; k.lineWidth = 6; k.lineCap = 'round'; k.setLineDash([1, 20]); k.beginPath(); k.moveTo(EDGE + 56, tear); k.lineTo(W - EDGE - 50, tear); k.stroke(); k.setLineDash([]); });
  y += 28;
  if (m.text) { y += 14; text('รายละเอียด', X, y + 28, F(500, 30), SOFT); y += 48; lines(m.text, X, F(500, 36), INK, 58, IW, 18); y += 14; }
  // รูป: ใบเดียว = เต็มความกว้าง · หลายใบ = สองคอลัมน์ · เห็นทั้งใบเสมอ (ใบงานถูกตัดขอบ = อ่านไม่ครบ) · มีเส้นขอบ เพราะใบงานขาวบนกระดาษขาว
  const put = (img, x, w, hh) => { const k = Math.min(w / img.width, hh / img.height), iw = img.width * k, ih = img.height * k, y0 = y; ops.push(q => { q.save(); box(q, x, y0, w, hh, 28); q.fillStyle = PALE; q.fill(); q.clip(); q.drawImage(img, x + (w - iw) / 2, y0 + (hh - ih) / 2, iw, ih); q.restore(); box(q, x + 1.5, y0 + 1.5, w - 3, hh - 3, 27); q.lineWidth = 3; q.strokeStyle = '#DDE3EE'; q.stroke(); }); };
  if (m.pics.length === 1) { const g = m.pics[0], hh = Math.min(1180, IW * g.height / g.width); y += 16; put(g, X, IW, hh); y += hh + 16; }
  else if (m.pics.length) { y += 16; const w = (IW - 20) / 2; for (let i = 0; i < m.pics.length; i += 2) { const pair = m.pics.slice(i, i + 2), one = pair.length === 1, hh = Math.min(620, Math.max(...pair.map(g => (one ? IW : w) * g.height / g.width))); pair.forEach((g, j) => put(g, X + j * (w + 20), one ? IW : w, hh)); y += hh + 20; } }
  if (m.msg) { // ข้อความจากเจ้าของ: ลายมือ บนแถบสีเดียวกับสลิป
    y += 16; const at = y, wide = IW - 72; y += 26; const rows = wrapWords(m.msg, wide, width(HAND(46)), 5).lines, hh = rows.length * 68 + 52;
    ops.push(k => { box(k, X, at, IW, hh, 28); k.fillStyle = tint; k.fill(); }); rows.forEach((l, i) => text(l, X + 36, y + 68 * (i + .72), HAND(46), INK)); y = at + hh + 16;
  }
  y += 26; text('จดด้วย SABAii · sabaii.app', X, y + 28, F(500, 28), SOFT); text(m.made, X + IW, y + 28, F(500, 28), SOFT, 'right'); y += 74;
  const foot = y, H = Math.round(foot + EDGE); spots.push([610, foot - 62]);
  return { H, spots, draw(k) {
    k.textBaseline = 'alphabetic'; k.fillStyle = tint; k.fillRect(0, 0, W, H);
    box(k, EDGE, EDGE, W - EDGE * 2, foot - EDGE, [48, 48, 0, 0]); k.fillStyle = '#fff'; k.fill();
    k.save(); box(k, EDGE, EDGE, W - EDGE * 2, head - EDGE, [48, 48, 0, 0]); k.clip(); k.fillStyle = main; k.fillRect(EDGE, EDGE, W, head); paintPattern(k, m.look.p, EDGE, EDGE, W - EDGE * 2, head - EDGE, on); k.restore();
    k.fillStyle = tint; const n = 20, step = (W - EDGE * 2) / n; k.beginPath(); for (let i = 0; i < n; i++) { const u = EDGE + step * (i + .5); k.moveTo(u + 15, foot); k.arc(u, foot, 15, 0, 7); } k.fill(); // ขอบล่างหยัก
    for (const op of ops) op(k);
  } };
}


/* ---------- การ์ดรูป ---------- */
const P = 84, WIDE = W - P * 2; // ขอบซ้ายขวาของตัวหนังสือ
/** รูปเต็มกรอบ · fy 0–100 = เลื่อนตามด้านที่เกินกรอบ (แนวตั้ง 40 = เห็นหน้าคนพอดี · แนวนอน 40 = ตรงกลาง) */
const cover = (k, img, hh, fy) => { const z = Math.max(W / img.width, hh / img.height), w = img.width * z, t = img.height * z; k.drawImage(img, (W - w) * (fy < 40 ? fy / 80 : .5 + (fy - 40) / 120), (hh - t) * fy / 100, w, t); };
const crops = (img, hh) => !!img && Math.abs(hh / (W * img.height / img.width) - 1) > .02;
const alpha = (hex, a) => `rgba(${[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(',')},${a})`;
/** จางเป็นสีพื้นแบบนุ่ม (โค้ง S) ไม่เห็นขอบว่าเริ่มตรงไหน */
function fade(k, color, y0, y1, H, top = 1) { const g = k.createLinearGradient(0, y0, 0, y1); for (let i = 0; i <= 10; i++) { const t = i / 10; g.addColorStop(t, alpha(color, top * t * t * (3 - 2 * t))); } k.fillStyle = g; k.fillRect(0, y0, W, H - y0); }
/** เรียงข้อความลงมาทีละชิ้น จำคำสั่งวาดไว้ก่อน (ต้องรู้ความสูงทั้งใบ) · off = เลื่อนทั้งชุดตอนวาด */
function stack(c, align, color) {
  const ops = [], x = align === 'center' ? W / 2 : P, s = { y: 0, ops, wide: WIDE };
  const width = font => { c.font = font; return t => c.measureText(t).width; };
  s.put = (t, font, lh, { max = Infinity, tone = color, al = align, even = true } = {}) => {
    const w = width(font); let got = wrapWords(t, s.wide, w, max).lines; // แบ่งบรรทัดให้ยาวใกล้กัน ไม่มีคำเดี่ยวตกท้าย
    if (even && got.length > 1) for (let k = .94; k > .55; k -= .05) { const n = wrapWords(t, s.wide * k, w, max); if (n.cut || n.lines.length > got.length) break; got = n.lines; }
    got.forEach((l, i) => { const at = s.y + lh * (i + .74); ops.push((k, off) => { k.font = font; k.fillStyle = tone; k.textAlign = al; k.fillText(l, al === 'center' ? W / 2 : P, at + off); }); }); s.y += got.length * lh; return got.length;
  };
  s.fit = (t, f, from, to, wide) => { let n = from; while (n > to && width(f(n))(t) > wide) n -= 2; return f(n); };
  s.width = width; s.x = x; s.add = fn => ops.push(fn); s.draw = (k, off) => { for (const op of ops) op(k, off); };
  return s;
}
/** ชื่องาน: ตัวใหญ่ไว้ก่อน ยาวขึ้นค่อยเล็กลง ไม่ตัดทิ้ง */
function title(s, t, big) { const n = [...t].length, z = n <= 14 ? big : n <= 28 ? big * .8 : n <= 60 ? big * .64 : big * .5; const size = n <= 28 ? parseInt(s.fit(t, v => F(700, v), Math.round(z), Math.round(z * .8), s.wide).split(' ')[1], 10) : Math.round(z); s.put(t, F(700, size), size * 1.3, { max: 10 }); }
/** ข้อความล่างที่ทั้งสองแบบมีเหมือนกัน: รายละเอียด · ฝากถึงเพื่อน · จาก/ถึง */
function tail(s, m, soft, dots) {
  if (m.text || m.msg || m.from || m.to) perf(s, dots);
  if (m.text) { s.y += 34; const font = F(500, 42), long = wrapWords(m.text, WIDE, s.width(font)).lines.length > 4; s.put(m.text, font, 60, { max: 18, al: long ? 'left' : undefined, even: !long }); }
  if (m.msg) { s.y += 34; s.put(m.msg, F(600, 44), 64, { max: 5 }); }
  const who = [m.from && 'จาก ' + m.from, m.to && 'ถึง ' + m.to].filter(Boolean).join('  '); if (who) { s.y += m.msg ? 6 : 30; s.put(who, F(500, 38), 58, { max: 2, tone: soft }); }
}
/** รูปที่แนบเพิ่ม: เต็มความกว้าง เห็นทั้งใบ ไม่ตัดขอบ */
function attach(m, y) {
  const ops = []; for (const g of m.pics) { const z = Math.min(WIDE / g.width, 1500 / g.height), w = g.width * z, hh = g.height * z, at = y; ops.push(k => { k.save(); box(k, (W - w) / 2, at, w, hh, 28); k.clip(); k.drawImage(g, (W - w) / 2, at, w, hh); k.restore(); }); y += hh + 28; }
  return { y, draw: k => ops.forEach(op => op(k)) };
}
const sign = (k, y, color, on) => { k.font = F(700, 38); k.fillStyle = on; k.textAlign = 'left'; k.fillText('SABAii', P, y); k.font = F(500, 34); k.fillStyle = color; k.textAlign = 'right'; k.fillText('sabaii.app', W - P, y); };

const INK_TOP = 88, GAP = 16;
/** ขยายทุกบรรทัดให้เต็มความกว้าง ซ้อนเป็นก้อนเดียวแบบปกอัลบั้ม · เลือกวิธีตัดบรรทัดที่สูงใกล้ aim ที่สุด · ยาวเกินจะอ่านยาก = null */
function block(t, aim, limit, cap) {
  const k = document.createElement('canvas').getContext('2d'), base = 100, measure = v => { k.font = F(700, base); return k.measureText(v).width; }; let best = null;
  for (let w = 240; w <= 2300; w += 40) {
    const ls = wrapWords(t, w, measure).lines.filter(l => l.trim()); if (!ls.length || ls.length > 8) continue;
    const zs = ls.map(l => base * WIDE / Math.max(1, measure(l))), lo = Math.min(...zs), rows = []; if (lo < 66) continue; let y = 0;
    ls.forEach((l, i) => { const z = Math.min(zs[i], lo * 2.1, cap); k.font = F(700, z); const m = k.measureText(l), up = Math.max(m.actualBoundingBoxAscent, z * .72), dn = ls.length > 1 ? Math.max(m.actualBoundingBoxDescent, z * .21) : m.actualBoundingBoxDescent; rows.push({ l, z, x: P - Math.max(-m.actualBoundingBoxLeft, 0), y: y + up }); y += up + dn + GAP; });
    const hh = y - GAP, ragged = rows.filter((o, i) => o.z < zs[i] - 1).length, score = Math.abs(hh - aim) + ragged * 160 + (Math.max(...rows.map(o => o.z)) / lo - 1) * 120; if (hh <= limit && (!best || score < best.score)) best = { hh, score, paint(q, color, y0) { q.fillStyle = color; q.textAlign = 'left'; for (const o of rows) { q.font = F(700, o.z); q.fillText(o.l, o.x, y0 + o.y); } } };
  }
  return best;
}
/** งานที่ไม่มีรูป = ข้อความเองเป็นภาพ · ข้อความยาว = ขนาดเดียวอ่านต่อเนื่อง → { sheet: ก้นของเนื้อหา, whole: ลงครบ, paint(k, สี) } */
export function textPage(t) {
  const k = document.createElement('canvas').getContext('2d'), best = block(t, 700, 860, 900);
  if (best) return { width: W, height: 1200, sheet: INK_TOP + best.hh, whole: true, paint(q, color) { best.paint(q, color, INK_TOP); } };
  let z = 78, lh, got; do { z -= 2; lh = Math.round(z * 1.46); k.font = F(600, z); got = wrapWords(t, WIDE, v => k.measureText(v).width).lines; } while (z > 48 && got.length * lh > 860);
  const max = Math.floor(860 / lh), show = got.slice(0, max);
  return { width: W, height: 1200, sheet: INK_TOP + show.length * lh, whole: got.length <= max, paint(q, color) { q.font = F(600, z); q.fillStyle = color; q.textAlign = 'left'; show.forEach((l, i) => q.fillText(l, P, INK_TOP + lh * (i + .74))); } };
}
export function inkPage(g) {
  const z = Math.min(WIDE / g.width, 900 / g.height, 2), w = Math.max(1, Math.round(g.width * z)), hh = Math.max(1, Math.round(g.height * z)), c = document.createElement('canvas'), k = c.getContext('2d'); c.width = w; c.height = hh; k.imageSmoothingQuality = 'high'; k.drawImage(g, 0, 0, w, hh);
  const d = k.getImageData(0, 0, w, hh); for (let i = 0; i < d.data.length; i += 4) d.data[i + 3] = Math.min(255, (255 - Math.min(d.data[i], d.data[i + 1], d.data[i + 2])) * 1.5); k.putImageData(d, 0, 0); // กระดาษหายไป เหลือแต่หมึก
  return { width: W, height: 1200, sheet: 100 + hh, whole: false, paint(q, color) { k.globalCompositeOperation = 'source-in'; k.fillStyle = color; k.fillRect(0, 0, w, hh); q.drawImage(c, (W - w) / 2, 90); } };
}
const lights = new WeakMap();
/** ใบงาน/สมุดขาว: หรี่ก่อนให้เป็นโทนเดียวกับการ์ดเข้ม (ไล่ขาวลงดำตรง ๆ = คราบเทา) */
const bright = img => { if (!lights.has(img)) { const c = document.createElement('canvas'), q = c.getContext('2d'); c.width = c.height = 12; q.fillStyle = '#fff'; q.fillRect(0, 0, 12, 12); q.drawImage(img, 0, 0, 12, 12); const d = q.getImageData(0, 0, 12, 12).data; let n = 0; for (let i = 0; i < d.length; i += 4) n += d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11; lights.set(img, n / 144 > 128); } return lights.get(img); };
let dust = null;
/** เม็ดละเอียดบาง ๆ: สีไล่ไม่เป็นริ้วตอนไลน์/ไอจีบีบรูป */
function grain() { if (dust) return dust; dust = document.createElement('canvas'); dust.width = dust.height = 192; const q = dust.getContext('2d'), d = q.createImageData(192, 192); let n = 7; for (let i = 0; i < d.data.length; i += 4) { n = n * 16807 % 2147483647; d.data[i] = d.data[i + 1] = d.data[i + 2] = n % 2 ? 255 : 0; d.data[i + 3] = (n >> 8) % 13; } q.putImageData(d, 0, 0); return dust; }
function place(k, img, hh, m) {
  const [, main, , on] = m.colors;
  if (img.sheet) { // แสงของสีวิชาส่องจากมุมบน แล้วมืดลงเหมือนรูปจริง
    k.fillStyle = main; k.fillRect(0, 0, W, hh); if (on !== '#FFFFFF') return; const lit = m.look.c === 'photo' ? m.hue : mix(main, '#FFFFFF', .12), g = k.createRadialGradient(W * .2, -hh * .1, 0, W * .2, -hh * .1, Math.hypot(W, hh) * 1.02);
    for (let i = 0; i <= 10; i++) { const t = i / 10; g.addColorStop(t, alpha(lit, 1 - t * t * (3 - 2 * t))); } k.fillStyle = g; k.fillRect(0, 0, W, hh); k.fillStyle = k.createPattern(grain(), 'repeat'); k.fillRect(0, 0, W, hh); return;
  }
  cover(k, img, hh, m.look.fy); if (!bright(img)) return;
  const g = k.createLinearGradient(0, 0, 0, hh); g.addColorStop(0, '#E9E8E6'); g.addColorStop(.5, '#D6D5D4'); g.addColorStop(1, '#6E6E72'); k.save(); k.globalCompositeOperation = 'multiply'; k.fillStyle = g; k.fillRect(0, 0, W, hh); k.restore();
}
/** วิชากับประเภทงานแบบหัวสลิป: โลโก้วิชาในกล่องขาว ชื่อวิชา แล้วประเภท */
function subject(s, m, on, main, center, time = '', left = P, wide = WIDE) {
  const name = m.subject || m.type, sub = [m.subject && m.type, time].filter(Boolean).join('  '), w = Math.max(s.width(F(700, 46))(name), s.width(F(500, 34))(sub)), full = 92 + 24 + w, x = center ? (W - Math.min(full, wide)) / 2 : left, at = s.y, line = s.fit(name, v => F(700, v), 46, 30, wide - 116), under = s.fit(sub, v => F(500, v), 34, 24, wide - 116);
  s.add((k, o) => { box(k, x, at + o, 92, 92, 26); k.fillStyle = on; k.fill(); paintIcon(k, m.subject ? subjLogo({ name: m.subject }) : ic('edit'), x + 17, at + 17 + o, 58, main, on); k.textAlign = 'left'; k.fillStyle = on; k.font = line; k.fillText(name, x + 116, at + (sub ? 42 : 62) + o); if (sub) { k.font = under; k.fillText(sub, x + 116, at + 84 + o); } }); s.y += 92;
}
/** รอยปรุจากสลิป คั่นหัวเรื่องกับรายละเอียด */
function perf(s, color) { s.y += 44; const at = s.y; s.add((k, o) => { k.save(); k.strokeStyle = color; k.lineWidth = 6; k.lineCap = 'round'; k.setLineDash([1, 20]); k.beginPath(); k.moveTo(P + 4, at + o); k.lineTo(W - P, at + o); k.stroke(); k.restore(); }); s.y += 4; }
/** เบลอด้วยการย่อแล้วขยาย (Safari รุ่นเก่าไม่มี ctx.filter) */
function soften(src, w, hh, steps = [4, 12, 30]) {
  let a = src, x = w, y = hh; for (const d of steps) { const n = document.createElement('canvas'); n.width = Math.max(2, Math.round(w / d)); n.height = Math.max(2, Math.round(hh / d)); const q = n.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(a, 0, 0, x, y, 0, 0, n.width, n.height); a = n; x = n.width; y = n.height; } return a;
}

/** ใบปฏิทินขาว (พื้นสว่าง = ใบกรมท่า) · T = ด้านละกี่พิกเซล */
function leaf(k, m, s, x, y, T, on) {
  const white = on === '#FFFFFF', face = white ? '#FFFFFF' : INK, ink = white ? '#15171C' : '#FFFFFF', dim = mix(ink, face, .34), u = T / 316, z = k.getTransform().a || 1, mid = x + T / 2;
  k.save(); k.shadowColor = 'rgba(0,0,0,.28)'; k.shadowBlur = 60 * z * u; k.shadowOffsetY = 18 * z * u; k.fillStyle = face; box(k, x, y, T, T, 72 * u); k.fill(); k.restore();
  if (m.parts) { k.textAlign = 'center'; k.fillStyle = dim; k.font = s.fit(m.parts.top, v => F(600, v), Math.round(38 * u), 20, T - 48 * u); k.fillText(m.parts.top, mid, y + 74 * u); k.fillStyle = ink; k.font = F(700, 158 * u); k.fillText(m.parts.d, mid, y + 212 * u); k.fillStyle = dim; k.font = F(600, 38 * u); k.fillText(m.parts.short, mid, y + 270 * u); }
  else paintIcon(k, ic('cal'), mid - 84 * u, y + 74 * u, 168 * u, ink, face);
}
/** พื้นของการ์ด = รูปงานเองที่เบลอจนเหลือแต่สี แล้วทาสีเข้มทับ */
function haze(k, img, H, m, deep) {
  const [, main] = m.colors, z = Math.max(W / img.width, H / img.height) / 8, a = document.createElement('canvas'), q = a.getContext('2d'); a.width = W / 8; a.height = Math.ceil(H / 8); q.fillStyle = main; q.fillRect(0, 0, a.width, a.height); q.drawImage(img, (a.width - img.width * z) / 2, (a.height - img.height * z) / 2, img.width * z, img.height * z);
  k.imageSmoothingQuality = 'high'; k.drawImage(soften(a, a.width, a.height, [2, 5]), 0, 0, W, H); k.fillStyle = alpha(main, deep); k.fillRect(0, 0, W, H);
}
/** ทั้งใบ: งานครบทุกมุม คมและสว่างเท่ารูปจริง ลอยบนสีของตัวเอง · ใต้รูป = ชื่องานซ้าย ใบปฏิทินขวา */
function whole(c, m, img) {
  const [, main, , on] = m.colors, light = on !== '#FFFFFF', auto = m.look.c === 'photo', ground = !img.sheet || auto || light ? main : mix(main, '#000000', .42), soft = mix(on, ground, .22), dots = mix(on, ground, .66), M = 56, T = 268, s = stack(c, 'left', on);
  const span = W - M * 2, z = img.sheet ? span / W : Math.min(span / img.width, 1360 / img.height), w = img.sheet ? span : img.width * z, hh = Math.round(img.sheet ? Math.max(560, (img.sheet + 84) * z) : img.height * z), x = (W - w) / 2;
  s.y = M + hh + 56; const at = s.y; s.wide = WIDE - T - 44; title(s, m.title, 118); s.y += 24; subject(s, m, on, ground, false, m.parts?.time, P, s.wide);
  const meta = [m.parts ? '' : m.due.day, m.place].filter(Boolean).join('  '); if (meta) { s.y += 20; s.put(meta, F(600, 44), 62, { max: 2 }); }
  s.y = Math.max(s.y, at + T); s.wide = WIDE; tail(s, img.sheet && img.whole ? { ...m, text: '' } : m, soft, dots); const pics = attach(m, s.y + 50), H = Math.round(pics.y + 40 + 74);
  return { H, crop: false, spots: [[W - 150, M + hh - 90], [150, M + hh - 90], [W - 150, H - 150], [150, 170]], draw(k) {
    if (img.sheet) { k.fillStyle = ground; k.fillRect(0, 0, W, H); } else haze(k, img, H, m, light ? .8 : bright(img) ? .84 : auto ? .7 : .78);
    const u = k.getTransform().a || 1; k.save(); k.shadowColor = 'rgba(0,0,0,.42)'; k.shadowBlur = 80 * u; k.shadowOffsetY = 26 * u; k.fillStyle = img.sheet ? auto ? m.hue : light ? mix(main, '#FFFFFF', .42) : main : ground; box(k, x, M, w, hh, 44); k.fill(); k.restore();
    k.save(); box(k, x, M, w, hh, 44); k.clip();
    if (img.sheet) { k.translate(x, M + (hh - (img.sheet + 84) * z) / 2); k.scale(z, z); img.paint(k, on); } else k.drawImage(img, x, M, w, hh);
    k.restore(); leaf(k, m, s, W - P - T, at + 8, T, on); s.draw(k, 0); pics.draw(k); sign(k, H - 60, soft, on);
  } };
}
/** ชื่อเด่น: ชื่องานขยายเต็มความกว้าง → ใบปฏิทินกับวิชา → รูปงานโผล่ขึ้นมาจากสีเข้ม ชิดขอบล่าง */
function headline(c, m, img) {
  const [, main, , on] = m.colors, soft = mix(on, main, .22), dots = mix(on, main, .66), T = 268, s = stack(c, 'left', on), big = block(m.title, 430, 640, 420);
  s.y = 104; if (big) { const y0 = s.y; s.add((k, o) => big.paint(k, on, y0 + o)); s.y += big.hh; } else title(s, m.title, 128);
  s.y += 56; const at = s.y, meta = [m.parts ? '' : m.due.day, m.place].filter(Boolean).join('  '); s.y += meta ? 26 : 72; subject(s, m, on, main, false, m.parts?.time, P + T + 40, WIDE - T - 40);
  if (meta) { const y1 = s.y + 62, font = s.fit(meta, v => F(600, v), 44, 26, WIDE - T - 40); s.add((k, o) => { k.textAlign = 'left'; k.fillStyle = on; k.font = font; k.fillText(meta, P + T + 40, y1 + o); }); }
  s.y = at + T; tail(s, img?.sheet && img.whole ? { ...m, text: '' } : m, soft, dots);
  const sheet = img?.sheet, z = .74, y0 = Math.round(s.y + (sheet ? 0 : 16)), hero = !img ? 0 : sheet ? Math.round(sheet * z + 60) : Math.round(Math.min(1180, Math.max(720, W * img.height / img.width))), foot = y0 + hero + (img && !sheet ? 0 : 150), pics = attach(m, foot + (m.pics.length ? 20 : 0)), H = Math.round(m.pics.length ? pics.y + 114 : foot);
  return { H, crop: !!img && !sheet && crops(img, hero), spots: [[W - 150, at + T / 2], [W - 150, y0 + hero * .6], [150, y0 + hero * .6], [W / 2, y0 + hero * .6]], draw(k) {
    k.fillStyle = main; k.fillRect(0, 0, W, H);
    if (sheet) { place(k, img, H, m); k.save(); k.translate(P * (1 - z), y0 - 10); k.scale(z, z); img.paint(k, soft); k.restore(); }
    else if (img) {
      haze(k, img, H, m, m.look.c === 'photo' ? .7 : .86); const a = document.createElement('canvas'), q = a.getContext('2d'); a.width = W; a.height = hero; q.imageSmoothingQuality = 'high'; cover(q, img, hero, m.look.fy);
      const g = q.createLinearGradient(0, 0, 0, 300); for (let i = 0; i <= 10; i++) { const t = i / 10; g.addColorStop(t, `rgba(0,0,0,${t * t * (3 - 2 * t)})`); } q.globalCompositeOperation = 'destination-in'; q.fillStyle = g; q.fillRect(0, 0, W, hero); k.drawImage(a, 0, y0); fade(k, main, foot - 330, foot - 95, foot, .95);
    }
    leaf(k, m, s, P, at, T, on); s.draw(k, 0); pics.draw(k); sign(k, H - 60, soft, on);
  } };
}

/** รูปอยู่บน: งาน → จางลงเป็นสีเข้ม → ใบปฏิทินขาวคร่อมรอยต่อ → ชื่องาน → วิชา */
function top(c, m, img) {
  const [, main, , on] = m.colors, soft = mix(on, main, .22), dots = mix(on, main, .66), T = 316;
  const hero = !img ? 0 : img.sheet ? Math.max(700, img.sheet + 350) : Math.round(Math.min(m.own ? 1000 : 1220, Math.max(680, W * img.height / img.width))), ty = img ? hero - T + 80 : 130, s = stack(c, 'center', on); s.y = ty + T + 54;
  title(s, m.title, 128); s.y += 26; subject(s, m, on, main, true, m.parts?.time);
  const meta = [m.parts ? '' : m.due.day, m.place].filter(Boolean).join('  '); if (meta) { s.y += 24; s.put(meta, F(600, 46), 66, { max: 2 }); }
  tail(s, img?.sheet && img.whole ? { ...m, text: '' } : m, soft, dots); let y = s.y + 50; const pics = attach(m, y); y = pics.y + 40; const H = Math.round(y + 74);
  return { H, crop: !img?.sheet && crops(img, hero), spots: [[W / 2 + 270, ty + 60], [W / 2 - 270, ty + 60], [W - 150, H - 150], [150, H - 150]], draw(k) {
    k.fillStyle = main; k.fillRect(0, 0, W, H);
    if (img?.sheet) { place(k, img, H, m); img.paint(k, on); }
    else if (img) { // รูปคมด้านบน จางลงไปหาตัวมันเองที่เบลอแล้วทาสีเข้ม (ครึ่งล่างมีสีของรูป ไม่ใช่สีทึบแบน ๆ)
      const a = document.createElement('canvas'), q = a.getContext('2d'); a.width = W; a.height = hero; q.imageSmoothingQuality = 'high'; q.fillStyle = main; q.fillRect(0, 0, W, hero); place(q, img, hero, m); k.imageSmoothingQuality = 'high';
      k.drawImage(soften(a, W, hero), 0, 0, W, H); k.fillStyle = alpha(main, m.look.c === 'photo' ? .74 : .86); k.fillRect(0, 0, W, H);
      const from = hero * (m.own ? .42 : .52), g = q.createLinearGradient(0, from, 0, hero - 4); for (let i = 0; i <= 10; i++) { const t = i / 10; g.addColorStop(t, `rgba(0,0,0,${1 - t * t * (3 - 2 * t)})`); } q.globalCompositeOperation = 'destination-in'; q.fillStyle = g; q.fillRect(0, 0, W, hero); k.drawImage(a, 0, 0);
    }
    leaf(k, m, s, (W - T) / 2, ty, T, on);
    s.draw(k, 0); pics.draw(k); sign(k, H - 60, soft, on);
  } };
}
/** อยู่ในรูป: งานเต็มใบ · ใต้ตัวหนังสือเบลอรูปแล้วทาสีทับ (โจทย์ในใบงานไม่ซ้อนกับชื่องาน) */
function full(c, m, img) {
  const [, main, , on] = m.colors, base = on === '#FFFFFF' && m.look.c !== 'photo' && img && !img.sheet ? mix(main, '#000000', .4) : main, soft = mix(on, base, .2), dots = mix(on, base, .62), mid = m.look.at === 'mid', s = stack(c, mid ? 'center' : 'left', on);
  subject(s, m, on, base, mid); s.y += 22; title(s, m.title, 140); s.y += 26;
  if (m.parts) { // เลขวันตัวใหญ่ วันกับเดือนอยู่ข้าง ๆ
    const d = m.parts, big = F(700, 190), a = s.width(big)(d.d), l1 = d.top, l2 = [`${d.month} ${d.year}`, d.time].filter(Boolean).join('  '), side = Math.max(s.width(F(600, 48))(l1), s.width(F(500, 44))(l2)), x0 = mid ? (W - a - 36 - side) / 2 : P - 6, at = s.y;
    s.add((k, o) => { k.textAlign = 'left'; k.fillStyle = on; k.font = big; k.fillText(d.d, x0, at + 146 + o); k.font = F(600, 48); k.fillText(l1, x0 + a + 36, at + 72 + o); k.font = F(500, 44); k.fillText(l2, x0 + a + 36, at + 136 + o); }); s.y += 172;
    if (m.place) { s.y += 6; s.put(m.place, F(600, 46), 66, { max: 2 }); }
  } else s.put([m.due.day, m.place].filter(Boolean).join('  '), F(600, 48), 70, { max: 2 });
  tail(s, img?.sheet && img.whole ? { ...m, text: '' } : m, soft, dots);
  const natural = !img || img.sheet ? 0 : W * img.height / img.width, need = img?.sheet ? img.sheet + s.y + 250 : s.y + (mid ? 520 : img ? 860 : 420), body = Math.round(img?.sheet ? Math.max(1350, need) : Math.max(Math.min(1920, Math.max(natural < 900 ? 1350 : 1620, natural)), need)), low = body - s.y - 150, off = mid && !img?.sheet ? (body - s.y) / 2 - 30 : low, pics = attach(m, body - 10), H = m.pics.length ? Math.round(pics.y + 110) : body;
  return { H, crop: !img?.sheet && crops(img, body), spots: [[W - 150, 150], [150, 150], [W - 150, Math.max(300, off - 90)], [150, 340]], draw(k) {
    k.fillStyle = base; k.fillRect(0, 0, W, H);
    if (img?.sheet) { place(k, img, H, m); img.paint(k, on); }
    else if (img) {
      const a = document.createElement('canvas'), q = a.getContext('2d'); a.width = W; a.height = body; q.imageSmoothingQuality = 'high'; q.fillStyle = base; q.fillRect(0, 0, W, body); place(q, img, body, m); k.drawImage(a, 0, 0);
      const veil = document.createElement('canvas'), v = veil.getContext('2d'); veil.width = W; veil.height = body; v.imageSmoothingQuality = 'high'; v.drawImage(soften(a, W, body), 0, 0, W, body);
      const g = v.createLinearGradient(0, 0, 0, body), stop = (y, o) => g.addColorStop(Math.min(1, Math.max(0, y / body)), `rgba(0,0,0,${o})`); stop(off - 90, 0); stop(off - 10, 1); if (mid) { stop(off + s.y + 40, 1); stop(off + s.y + 170, 0); }
      v.globalCompositeOperation = 'destination-in'; v.fillStyle = g; v.fillRect(0, 0, W, body); k.drawImage(veil, 0, 0);
      if (mid) { k.fillStyle = alpha(base, .66); k.fillRect(0, 0, W, body); } else fade(k, base, Math.max(0, off - 330), off + 110, body, .92);
      if (m.pics.length) fade(k, base, body - 260, body, body);
    }
    s.draw(k, off); pics.draw(k); sign(k, H - 60, soft, on);
  } };
}

/** m = ข้อมูลงาน + look + colors · img = รูปของการ์ด (null = ไม่มี) → { H, spots, draw(k) } */
export function layoutCard(c, m, img = null) { const got = m.look.f === 'slip' ? slip(c, m) : m.look.f === 'full' ? full(c, m, img) : m.look.f === 'title' ? headline(c, m, img) : m.look.f === 'whole' && img ? whole(c, m, img) : top(c, m, img); return { ...got, draw(k) { k.textBaseline = 'alphabetic'; k.imageSmoothingQuality = 'high'; got.draw(k); } }; }
/** โหลดฟอนต์ก่อนวาด (ผืนผ้าใบไม่รอฟอนต์เอง) */
export function cardFonts(m) {
  const all = [m.title, m.subject, m.type, m.due.day, m.text, m.msg, m.to, m.from, m.place].join(' ') + ' กA1ส่งวันวิชาจากถึง';
  return Promise.all([400, 500, 600, 700].map(w => document.fonts?.load(`${w} 40px Anuphan`, all)).concat(m.look.f === 'slip' && m.msg ? document.fonts?.load('600 46px Mali', m.msg) : [])).catch(() => {});
}
