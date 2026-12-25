// 0.99.37 วาดการ์ดงาน (หน้าแต่งอยู่ที่ slip.js · ค่าต่าง ๆ อยู่ที่ domain/slip.js)
//   รูปอยู่บน = รูปจางลงเป็นสีพื้น ใบปฏิทินคร่อมรอยต่อ (เจ้าของส่งตัวอย่างหน้าโปรไฟล์มา) · อยู่ในรูป = รูปเต็มใบ ตัวหนังสือวางบนรูป · สลิป = ของเดิม
//   รูปคือพระเอก: ไม่มีกรอบ ไม่มีลาย ไม่มีของตกแต่งที่ไม่ได้บอกอะไร · ตัวอย่างบนจอกับรูปที่ส่งวาดจากตัวเดียวกัน
import { ic, subjLogo } from '../ui/kit.js';
import { STICKERS, STAMPS, W, mix, wrapWords } from '../domain/slip.js';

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
  const ops = [], x = align === 'center' ? W / 2 : P, s = { y: 0, ops };
  const width = font => { c.font = font; return t => c.measureText(t).width; };
  s.put = (t, font, lh, { max = Infinity, tone = color, al = align, even = true } = {}) => {
    const w = width(font); let got = wrapWords(t, WIDE, w, max).lines; // แบ่งบรรทัดให้ยาวใกล้กัน ไม่มีคำเดี่ยวตกท้าย
    if (even && got.length > 1) for (let k = .94; k > .55; k -= .05) { const n = wrapWords(t, WIDE * k, w, max); if (n.cut || n.lines.length > got.length) break; got = n.lines; }
    got.forEach((l, i) => { const at = s.y + lh * (i + .74); ops.push((k, off) => { k.font = font; k.fillStyle = tone; k.textAlign = al; k.fillText(l, al === 'center' ? W / 2 : P, at + off); }); }); s.y += got.length * lh; return got.length;
  };
  s.fit = (t, f, from, to, wide) => { let n = from; while (n > to && width(f(n))(t) > wide) n -= 2; return f(n); };
  s.width = width; s.x = x; s.add = fn => ops.push(fn); s.draw = (k, off) => { for (const op of ops) op(k, off); };
  return s;
}
/** ชื่องาน: ตัวใหญ่ไว้ก่อน ยาวขึ้นค่อยเล็กลง ไม่ตัดทิ้ง */
function title(s, t, big) { const n = [...t].length, z = n <= 14 ? big : n <= 28 ? big * .8 : n <= 60 ? big * .64 : big * .5; const size = n <= 28 ? parseInt(s.fit(t, v => F(700, v), Math.round(z), Math.round(z * .8), WIDE).split(' ')[1], 10) : Math.round(z); s.put(t, F(700, size), size * 1.3, { max: 10 }); }
const what = m => [m.type, m.subject && 'วิชา' + m.subject].filter(Boolean).join('');
/** ข้อความล่างที่ทั้งสองแบบมีเหมือนกัน: รายละเอียด · ฝากถึงเพื่อน · จาก/ถึง */
function tail(s, m, soft) {
  if (m.text) { s.y += 34; const font = F(400, 40), long = wrapWords(m.text, WIDE, s.width(font)).lines.length > 4; s.put(m.text, font, 60, { max: 18, al: long ? 'left' : undefined, even: !long }); }
  if (m.msg) { s.y += 34; s.put(m.msg, F(600, 44), 64, { max: 5 }); }
  const who = [m.from && 'จาก ' + m.from, m.to && 'ถึง ' + m.to].filter(Boolean).join('  '); if (who) { s.y += m.msg ? 6 : 30; s.put(who, F(500, 38), 58, { max: 2, tone: soft }); }
}
/** รูปที่แนบเพิ่ม: เต็มความกว้าง เห็นทั้งใบ ไม่ตัดขอบ */
function attach(m, y) {
  const ops = []; for (const g of m.pics) { const z = Math.min(WIDE / g.width, 1500 / g.height), w = g.width * z, hh = g.height * z, at = y; ops.push(k => { k.save(); box(k, (W - w) / 2, at, w, hh, 28); k.clip(); k.drawImage(g, (W - w) / 2, at, w, hh); k.restore(); }); y += hh + 28; }
  return { y, draw: k => ops.forEach(op => op(k)) };
}
const sign = (k, y, color, left) => { k.font = F(600, 32); k.fillStyle = color; k.textAlign = left ? 'left' : 'center'; k.fillText('sabaii.app', left ? P : W / 2, y); };

/** รูปอยู่บน: รูป → จางเป็นสีพื้น → ใบปฏิทินคร่อมรอยต่อ → ชื่องาน */
function top(c, m, img) {
  const [, main, , on] = m.colors, soft = mix(on, main, .3), T = 316, white = on === '#FFFFFF', face = white ? '#FFFFFF' : INK, ink = white ? '#15171C' : '#FFFFFF', dim = mix(ink, face, .38);
  const hero = img ? Math.round(Math.min(m.own ? 1000 : 1240, Math.max(640, W * img.height / img.width))) : 0, ty = img ? hero - T + 96 : 130, s = stack(c, 'center', on); s.y = ty + T + 62;
  title(s, m.title, 120); s.y += 10; s.put(what(m), F(400, 46), 66, { max: 2, tone: soft });
  const meta = [m.parts ? m.parts.time : m.due.day, m.place].filter(Boolean).join('  '); if (meta) { s.y += 6; s.put(meta, F(600, 46), 66, { max: 2 }); }
  tail(s, m, soft); let y = s.y + 50; const pics = attach(m, y); y = pics.y + 34; const H = Math.round(y + 74);
  return { H, crop: crops(img, hero), spots: [[W / 2 + 270, ty + 60], [W / 2 - 270, ty + 60], [W - 150, H - 120], [150, H - 120]], draw(k) {
    k.fillStyle = main; k.fillRect(0, 0, W, H);
    if (img) { k.save(); k.beginPath(); k.rect(0, 0, W, hero); k.clip(); cover(k, img, hero, m.look.fy); fade(k, main, hero * (m.own ? .42 : .55), hero - 4, hero); k.restore(); }
    const z = k.getTransform().a || 1, x = (W - T) / 2; k.save(); k.shadowColor = 'rgba(0,0,0,.28)'; k.shadowBlur = 60 * z; k.shadowOffsetY = 18 * z; k.fillStyle = face; box(k, x, ty, T, T, 72); k.fill(); k.restore();
    if (m.parts) { k.textAlign = 'center'; k.fillStyle = dim; k.font = s.fit(m.parts.top, v => F(600, v), 38, 26, T - 48); k.fillText(m.parts.top, W / 2, ty + 74); k.fillStyle = ink; k.font = F(700, 158); k.fillText(m.parts.d, W / 2, ty + 212); k.fillStyle = dim; k.font = F(600, 38); k.fillText(m.parts.short, W / 2, ty + 270); }
    else paintIcon(k, m.subject ? subjLogo({ name: m.subject }) : ic('edit'), W / 2 - 84, ty + 74, 168, ink, face);
    s.draw(k, 0); pics.draw(k); sign(k, H - 60, soft);
  } };
}
/** อยู่ในรูป: รูปเต็มใบตามสัดส่วนจริง · ข้อความล่างซ้าย หรือกลางรูป */
function full(c, m, img) {
  const [, main, , on] = m.colors, base = on === '#FFFFFF' && m.look.c !== 'photo' && img ? mix(main, '#000000', .4) : main, soft = mix(on, base, .22), mid = m.look.at === 'mid', s = stack(c, mid ? 'center' : 'left', on);
  s.put(what(m), F(500, 44), 66, { max: 2 }); s.y += 4; title(s, m.title, 140); s.y += 30;
  if (m.parts) { // เลขวันตัวใหญ่ วันกับเดือนอยู่ข้าง ๆ
    const d = m.parts, big = F(700, 190), a = s.width(big)(d.d), l1 = d.top, l2 = `${d.month} ${d.year}`, side = Math.max(s.width(F(600, 48))(l1), s.width(F(400, 44))(l2)), x0 = mid ? (W - a - 36 - side) / 2 : P - 6, at = s.y;
    s.add((k, o) => { k.textAlign = 'left'; k.fillStyle = on; k.font = big; k.fillText(d.d, x0, at + 146 + o); k.font = F(600, 48); k.fillText(l1, x0 + a + 36, at + 72 + o); k.font = F(400, 44); k.fillText(l2, x0 + a + 36, at + 136 + o); }); s.y += 176;
    const meta = [d.time, m.place].filter(Boolean).join('  '); if (meta) s.put(meta, F(600, 46), 66, { max: 2 });
  } else s.put([m.due.day, m.place].filter(Boolean).join('  '), F(600, 48), 70, { max: 2 });
  tail(s, m, soft);
  const natural = img ? W * img.height / img.width : 0, body = Math.round(Math.max(Math.min(1920, Math.max(natural < 900 ? 1350 : 1620, natural)), s.y + (mid ? 420 : img ? 860 : 420))), off = mid ? (body - s.y) / 2 - 10 : body - s.y - 128, pics = attach(m, body + 10), H = m.pics.length ? Math.round(pics.y + 100) : body;
  return { H, crop: crops(img, body), spots: [[W - 150, 150], [150, 150], [W - 150, Math.max(300, off - 90)], [150, 340]], draw(k) {
    k.fillStyle = base; k.fillRect(0, 0, W, H);
    if (img) { k.save(); k.beginPath(); k.rect(0, 0, W, body); k.clip(); cover(k, img, body, m.look.fy); if (mid) { k.fillStyle = alpha(base, .66); k.fillRect(0, 0, W, body); } else { fade(k, base, Math.max(0, off - 360), off + 110, body, .92); } if (m.pics.length) fade(k, base, body - 260, body, body); k.restore(); }
    s.draw(k, off); pics.draw(k); sign(k, H - 58, soft, !mid);
  } };
}

/** m = ข้อมูลงาน + look + colors · img = รูปของการ์ด (null = ไม่มี) → { H, spots, draw(k) } */
export function layoutCard(c, m, img = null) { const got = m.look.f === 'slip' ? slip(c, m) : m.look.f === 'full' ? full(c, m, img) : top(c, m, img); return { ...got, draw(k) { k.textBaseline = 'alphabetic'; k.imageSmoothingQuality = 'high'; got.draw(k); } }; }
/** โหลดฟอนต์ก่อนวาด (ผืนผ้าใบไม่รอฟอนต์เอง) */
export function cardFonts(m) {
  const all = [m.title, m.subject, m.type, m.due.day, m.text, m.msg, m.to, m.from, m.place].join(' ') + ' กA1ส่งวันวิชาจากถึง';
  return Promise.all([400, 500, 600, 700].map(w => document.fonts?.load(`${w} 40px Anuphan`, all)).concat(m.look.f === 'slip' && m.msg ? document.fonts?.load('600 46px Mali', m.msg) : [])).catch(() => {});
}
