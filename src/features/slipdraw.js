// 0.99.37 วาดการ์ดงาน: จดหมาย · บัตรเชิญ · แบบฟอร์ม · สลิป + พื้นหลัง + กรอบ + สติกเกอร์ (หน้าแต่งอยู่ที่ slip.js · ค่าต่าง ๆ อยู่ที่ domain/slip.js)
//   ทุกแบบรับข้อมูลชุดเดียวกัน (m) แล้วคืน { H, spots, draw } — ยาวเท่าเนื้อหา · ตัวอย่างเล็ก ตัวอย่างใหญ่ และรูปที่ส่ง วาดจากตัวเดียวกัน
import { ic, subjLogo } from '../ui/kit.js';
import { STICKERS, STAMPS, W, SCENES, colorsOf, frameOf, inviteLines, mix, wrapWords } from '../domain/slip.js';

const INK = '#0B1B4D', SOFT = '#56627E', LINE = '#CBD3E2', PALE = '#F1F4F9', RED = '#E45465';
const F = (w, s) => `${w} ${s}px Anuphan, sans-serif`, HAND = (s, w = 600) => `${w} ${s}px Mali, Anuphan, cursive`, SERIF = (w, s) => `${w} ${s}px "Noto Serif Thai", Anuphan, serif`;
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


/* ---------- พื้นหลัง ---------- */
const sheet = (w, hh) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(hh)); return c; };
function cover(q, img, x, y, w, hh, focus = .5) { const k = Math.max(w / img.width, hh / img.height), iw = img.width * k, ih = img.height * k; q.drawImage(img, x + (w - iw) / 2, y + (hh - ih) * focus, iw, ih); }
/** เบลอด้วยการย่อแล้วขยายทีละเท่า (ctx.filter ใช้ไม่ได้ใน Safari รุ่นเก่า) */
function blurred(img, w, hh) {
  let c = sheet(w / 24, hh / 24), q = c.getContext('2d'); q.imageSmoothingQuality = 'high'; cover(q, img, 0, 0, c.width, c.height);
  while (c.width < w / 2) { const n = sheet(c.width * 2, c.height * 2); q = n.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(c, 0, 0, n.width, n.height); c = n; }
  return c;
}
const PUFFS = [[0, 0, 60], [62, -30, 74], [140, -12, 62], [196, 12, 44], [90, 16, 60]];
function cloud(k, x, y, z, a) { k.save(); k.globalAlpha = a; k.fillStyle = '#fff'; k.beginPath(); for (const [u, v, r] of PUFFS) { k.moveTo(x + u * z + r * z, y + v * z); k.arc(x + u * z, y + v * z, r * z, 0, 7); } k.fill(); k.restore(); }
function scene(k, kind, H, main, tint) {
  const wash = (...stops) => { const g = k.createLinearGradient(0, 0, 0, H); stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c)); k.fillStyle = g; k.fillRect(0, 0, W, H); };
  if (kind === 'sky') { wash('#5AA6FF', '#A9D3FF', '#E3F1FF'); cloud(k, 640, 96, 1.25, .95); cloud(k, -60, 176, 1, .8); cloud(k, -80, H * .55, 1.1, .75); cloud(k, 900, H * .42, 1.2, .8); cloud(k, 700, H - 60, 1.5, .95); cloud(k, 40, H - 36, 1.3, .9); }
  else if (kind === 'dusk') { wash('#6F7CF6', '#A07BF2', '#E58FB4', '#F7B58A'); k.fillStyle = 'rgba(255,240,214,.9)'; k.beginPath(); k.arc(868, 150, 92, 0, 7); k.fill(); cloud(k, 690, 214, .9, .5); cloud(k, -50, 130, 1.1, .34); cloud(k, 720, H - 40, 1.4, .5); cloud(k, -60, H - 70, 1.3, .42); }
  else if (kind === 'night') {
    wash('#0A1540', '#1B2C6B', '#3B4E9C'); k.fillStyle = '#fff';
    let n = 7; const rnd = () => (n = n * 16807 % 2147483647) / 2147483647; // ดาวอยู่ที่เดิมทุกครั้งที่วาด
    for (let i = 0; i < H / 16; i++) { const x = rnd() * W, y = rnd() * H, r = 1.6 + rnd() * 3; k.globalAlpha = .35 + rnd() * .6; k.beginPath(); k.arc(x, y, r, 0, 7); k.fill(); }
    k.globalAlpha = 1; const moon = sheet(180, 180), q = moon.getContext('2d'); q.fillStyle = '#FFE9A8'; q.beginPath(); q.arc(90, 90, 74, 0, 7); q.fill(); q.globalCompositeOperation = 'destination-out'; q.beginPath(); q.arc(124, 68, 64, 0, 7); q.fill(); k.drawImage(moon, 830, 14);
  } else { k.fillStyle = mix(tint, '#FFFFFF', .45); k.fillRect(0, 0, W, H); k.fillStyle = main; k.globalAlpha = .2; for (let u = 0; u < W; u += 120) k.fillRect(u, 0, 60, H); for (let v = 0; v < H; v += 120) k.fillRect(0, v, W, 60); k.globalAlpha = 1; }
}
/** รูปโชว์ข้างบน การ์ดเริ่มใต้ส่วนที่เห็น · รูปค่อย ๆ จางเป็นพื้นเบลอของตัวเอง */
const heroH = img => Math.min(1440, Math.max(700, W * img.height / img.width));
export function paintBg(k, H, look, img, soft = null) {
  const [, main, tint] = colorsOf(look);
  if (img) {
    if (look.fit === 'under') return cover(k, img, 0, 0, W, H);
    k.imageSmoothingQuality = 'high'; k.drawImage(soft || blurred(img, W, H), 0, 0, W, H); if (look.fit === 'blur') return;
    const hh = heroH(img), z = Math.min(1, k.getTransform().a || 1), top = sheet(W * z, hh * z), q = top.getContext('2d'); q.scale(z, z); q.imageSmoothingQuality = 'high'; cover(q, img, 0, 0, W, hh, .3);
    const g = q.createLinearGradient(0, hh * .62, 0, hh); g.addColorStop(0, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)'); q.globalCompositeOperation = 'destination-in'; q.fillStyle = g; q.fillRect(0, 0, W, hh); return k.drawImage(top, 0, 0, W, hh);
  }
  if (SCENES[look.bg]) return scene(k, look.bg, H, main, tint);
  k.fillStyle = tint; k.fillRect(0, 0, W, H); if (look.f !== 'slip') paintPattern(k, look.p, 0, 0, W, H, main);
}
/** ระยะขอบ: พื้นเรียบ = ชิด · มีฉากหรือรูป = เว้นให้เห็นพื้นหลัง */
function margins(look, img) {
  if (img && look.fit === 'show') return { E: 72, T: Math.round(Math.min(620, heroH(img) * .66)), B: 110 };
  return img || SCENES[look.bg] ? { E: 84, T: 170, B: 150 } : { E: 60, T: 60, B: 60 };
}

/* ---------- กระดาษกับกรอบ ---------- */
/** วาดกระดาษบนแผ่นแยก (เจาะรู/หยักขอบได้โดยพื้นหลังไม่ขาด) แล้ววางลงพร้อมเงา */
function lay(k, H, fn, shade = .2) {
  const z = k.getTransform().a || 1, c = sheet(W * z, H * z), q = c.getContext('2d'); q.scale(z, z); q.textBaseline = 'alphabetic'; fn(q);
  k.save(); if (shade) { k.shadowColor = `rgba(11,27,77,${shade})`; k.shadowBlur = 44 * z; k.shadowOffsetY = 16 * z; } k.drawImage(c, 0, 0, W, H); k.restore();
}
/** กระดาษพร้อมกรอบ · fill = สีกระดาษ · ink = สีเส้นกรอบ */
function paper(q, kind, x, y, w, hh, fill, ink, colors) {
  const r = kind === 'wave' ? 0 : 30, notch = kind === 'corner' ? 54 : 0;
  const cut = g => { const n = notch, a = x + g, b = y + g, c = x + w - g, d = y + hh - g; q.beginPath(); q.moveTo(a + n, b); q.lineTo(c - n, b); q.arc(c, b, n, Math.PI, Math.PI / 2, true); q.lineTo(c, d - n); q.arc(c, d, n, -Math.PI / 2, Math.PI, true); q.lineTo(a + n, d); q.arc(a, d, n, 0, -Math.PI / 2, true); q.lineTo(a, b + n); q.arc(a, b, n, Math.PI / 2, 0, true); q.closePath(); };
  if (notch) cut(0); else box(q, x, y, w, hh, r); q.fillStyle = fill; q.fill();
  if (kind === 'corner') { q.strokeStyle = ink; q.globalAlpha = .6; q.lineWidth = 3; cut(20); q.stroke(); q.globalAlpha = .35; q.lineWidth = 2; cut(30); q.stroke(); q.globalAlpha = 1; }
  if (kind === 'line') { q.strokeStyle = ink; q.lineWidth = 6; box(q, x + 20, y + 20, w - 40, hh - 40, 16); q.stroke(); q.lineWidth = 2; box(q, x + 31, y + 31, w - 62, hh - 62, 9); q.stroke(); }
  if (kind === 'air') {
    q.save(); q.beginPath(); q.roundRect ? q.roundRect(x, y, w, hh, r) : q.rect(x, y, w, hh); const g = 24; q.roundRect ? q.roundRect(x + g, y + g, w - g * 2, hh - g * 2, 12) : q.rect(x + g, y + g, w - g * 2, hh - g * 2); q.clip('evenodd');
    q.fillStyle = '#fff'; q.fillRect(x, y, w, hh); q.lineWidth = 30; let i = 0; for (let u = x - hh - 40; u < x + w + 40; u += 62) { q.strokeStyle = colors[i++ % 2]; q.beginPath(); q.moveTo(u, y + hh + 20); q.lineTo(u + hh + 40, y - 20); q.stroke(); } q.restore();
  }
  if (kind === 'wave') {
    q.save(); q.globalCompositeOperation = 'destination-out'; q.beginPath(); const nx = Math.round(w / 46), ny = Math.round(hh / 46);
    for (let i = 0; i <= nx; i++) for (const v of [y, y + hh]) { const u = x + w * i / nx; q.moveTo(u + 14, v); q.arc(u, v, 14, 0, 7); } for (let i = 1; i < ny; i++) for (const u of [x, x + w]) { const v = y + hh * i / ny; q.moveTo(u + 14, v); q.arc(u, v, 14, 0, 7); } q.fill(); q.restore();
    q.strokeStyle = ink; q.globalAlpha = .5; q.lineWidth = 3; q.strokeRect(x + 32, y + 32, w - 64, hh - 64); q.globalAlpha = 1;
  }
}
/** สีคู่ของแถบจดหมายอากาศ: สีการ์ด + แดง (การ์ดโทนแดง/ชมพู/ส้ม = กรมท่า) */
const airOf = look => { const [, main] = colorsOf(look), [r, , b] = [1, 3, 5].map(i => parseInt(main.slice(i, i + 2), 16)); return [main, r > b + 40 || look.c === 'pink' ? INK : RED]; };

/** ตัวช่วยจัดหน้าใช้ร่วมกันทุกแบบ: เก็บคำสั่งวาดไว้ก่อน (ต้องรู้ความสูงทั้งใบก่อนวาดกระดาษ) */
function pen(c) {
  const ops = [], width = font => { c.font = font; return s => c.measureText(s).width; };
  const text = (s, x, base, font, color, align = 'left') => ops.push(k => { k.font = font; k.fillStyle = color; k.textAlign = align; k.fillText(s, x, base); });
  const wrap = (s, font, wide, max, even) => { const w = width(font); let got = wrapWords(s, wide, w, max).lines; if (even && got.length > 1) for (let k = .94; k > .6; k -= .06) { const n = wrapWords(s, wide * k, w, max); if (n.cut || n.lines.length > got.length) break; got = n.lines; } return got; }; // even = แบ่งบรรทัดให้ยาวใกล้กัน (จัดกลางแล้วไม่มีคำเดี่ยวตกท้าย)
  /** หลายบรรทัด → คืนความสูงที่ใช้ */
  const lines = (s, x, y, font, color, lh, wide, max, align = 'left', rule = null, even = align === 'center') => { const got = wrap(s, font, wide, max, even); got.forEach((l, i) => { text(l, align === 'right' ? x + wide : align === 'center' ? x + wide / 2 : x, y + lh * (i + .7), font, color, align); if (rule) ops.push(k => { k.strokeStyle = rule; k.lineWidth = 2; k.beginPath(); k.moveTo(x, y + lh * (i + .96)); k.lineTo(x + wide, y + lh * (i + .96)); k.stroke(); }); }); return got.length * lh; };
  const fit = (s, font, from, to, wide) => { let n = from; while (n > to && width(font(n))(s) > wide) n -= 2; return font(n); };
  return { ops, width, text, wrap, lines, fit, run: k => { for (const op of ops) op(k); } };
}
/** ชื่อสั้น: ย่อได้นิดหน่อยให้จบในบรรทัดเดียว · ชื่อยาว: ลดขนาดตามความยาว ไม่ตัดคำทิ้ง */
const titleSize = (p, title, font, wide, a, b, c, d) => { const n = [...title].length; if (n <= 24) { const w = p.width(font(100))(title) / 100; return w * a <= wide ? a : w * a * .72 <= wide ? Math.floor(wide / w) : a; } return n <= 60 ? b : n <= 120 ? c : d; };
/** รูปแบบเห็นทั้งใบเสมอ (ใบงานถูกตัดขอบ = อ่านไม่ครบ): กรอบสูงตามรูป ไม่มีที่ว่างเทา ๆ ข้างใน · คืนความสูง */
function prints(p, pics, x, y, wide, tall, put) {
  if (!pics.length) return 0;
  const size = (g, w, t) => { const k = Math.min(w / g.width, t / g.height); return [g.width * k, g.height * k]; }; let at = y;
  if (pics.length === 1) { const [w, hh] = size(pics[0], wide, tall); put(pics[0], x + (wide - w) / 2, at, w, hh, 0); return hh; }
  const half = (wide - 36) / 2;
  for (let i = 0; i < pics.length; i += 2) { const pair = pics.slice(i, i + 2), one = pair.length === 1, box = pair.map(g => size(g, one ? wide : half, one ? tall * .7 : tall * .62)), hh = Math.max(...box.map(b => b[1])); pair.forEach((g, j) => put(g, one ? x + (wide - box[j][0]) / 2 : x + j * (half + 36) + (half - box[j][0]) / 2, at + (hh - box[j][1]) / 2, ...box[j], i + j)); at += hh + 40; }
  return at - 40 - y;
}
const sealOf = m => m.subject ? subjLogo({ name: m.subject }) : ic('edit');
/** ตราครั่งขอบหยัก */
function seal(k, x, y, r, fill, mark, cut, svg) {
  k.fillStyle = fill; k.beginPath(); for (let i = 0; i <= 96; i++) { const a = i / 96 * Math.PI * 2, d = r * (1 + .055 * Math.cos(a * 16)); k[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * d, y + Math.sin(a) * d); } k.fill();
  k.strokeStyle = mark; k.globalAlpha = .4; k.lineWidth = 2.5; k.beginPath(); k.arc(x, y, r * .8, 0, 7); k.stroke(); k.globalAlpha = 1; paintIcon(k, svg, x - r * .5, y - r * .5, r, mark, cut);
}
const CREDIT = 'จดด้วย SABAii · sabaii.app';

/* ---------- จดหมาย: กระดาษเขียนด้วยลายมือ โผล่จากซอง มีแสตมป์กับตราประทับวันที่ ---------- */
function letter(c, m, g) {
  const [, main, tint, on, ink] = colorsOf(m.look), { E, T, B } = g, p = pen(c), PX = E + 30, PW = W - PX * 2, X = PX + 66, IW = PW - 132, fr = frameOf(m.look);
  let y = T + 74; const sx = X + IW - 148, sy = y;
  p.ops.push(k => { // แสตมป์ + ตราประทับ
    k.save(); k.translate(sx + 74, sy + 88); k.rotate(.045); k.translate(-74, -88); k.fillStyle = main; k.fillRect(0, 0, 148, 176); k.fillStyle = '#fff'; k.beginPath(); for (let i = 0; i <= 8; i++) for (const v of [0, 176]) { k.moveTo(i * 18.5 + 5.5, v); k.arc(i * 18.5, v, 5.5, 0, 7); } for (let i = 1; i < 10; i++) for (const u of [0, 148]) { k.moveTo(u + 5.5, i * 17.6); k.arc(u, i * 17.6, 5.5, 0, 7); } k.fill();
    k.strokeStyle = on; k.globalAlpha = .55; k.lineWidth = 2; k.strokeRect(14, 14, 120, 148); k.globalAlpha = 1; paintIcon(k, sealOf(m), 34, 30, 80, on, main); k.font = F(700, 24); k.fillStyle = on; k.textAlign = 'center'; k.fillText('SABAii', 74, 146); k.restore();
    k.save(); k.translate(sx - 62, sy + 118); k.rotate(-.2); k.strokeStyle = k.fillStyle = INK; k.globalAlpha = .5; k.lineWidth = 4; k.beginPath(); k.arc(0, 0, 62, 0, 7); k.stroke(); k.lineWidth = 2; k.beginPath(); k.arc(0, 0, 53, 0, 7); k.stroke();
    k.textAlign = 'center'; k.font = F(700, 27); k.fillText(m.day[0], 0, -3); k.font = F(700, 25); k.fillText(m.day[1], 0, 27); k.lineWidth = 4; for (let i = -1; i < 2; i++) { k.beginPath(); for (let u = 0; u <= 120; u += 4) k[u ? 'lineTo' : 'moveTo'](68 + u, i * 24 + Math.sin(u / 11) * 5); k.stroke(); } k.restore();
  });
  const left = IW - 300; y += p.lines('ถึง' + (m.to ? ' ' + m.to : 'เพื่อน'), X, y - 6, HAND(52, 700), INK, 70, left, 2);
  y += p.lines([m.type, m.subject && 'วิชา' + m.subject].filter(Boolean).join(''), X, y, HAND(38, 500), SOFT, 54, left, 2); y = Math.max(y, sy + 208) + 12;
  const ts = titleSize(p, m.title, n => HAND(n, 700), IW, 88, 72, 58, 50); y += p.lines(m.title, X, y, HAND(ts, 700), ink, ts * 1.4, IW, 10) + 22;
  { // วันส่ง: ปากกาเน้นข้อความ
    const day = [m.due.day, m.due.time].filter(Boolean).join(' '), one = p.width(HAND(38, 700))(day) <= IW, rows = one ? [day] : [m.due.day, m.due.time].filter(Boolean); p.text(m.due.label, X, y + 34, HAND(34, 500), SOFT); y += 50;
    for (const s of rows) { const font = p.fit(s, n => HAND(n, 700), 48, 36, IW), w = p.width(font)(s), at = y; p.ops.push(k => { k.save(); k.globalAlpha = m.look.c === 'yellow' ? .55 : 1; k.fillStyle = m.look.c === 'yellow' ? main : mix(tint, main, .1); k.beginPath(); k.moveTo(X - 10, at + 30); k.lineTo(X + w + 14, at + 22); k.lineTo(X + w + 8, at + 62); k.lineTo(X - 14, at + 66); k.fill(); k.restore(); }); p.text(s, X, y + 50, font, INK); y += 76; }
  }
  for (const [k, v] of m.rows) if (k !== 'จาก') y += 10 + p.lines(k + ' ' + v, X, y + 10, HAND(40, 500), INK, 62, IW, 2);
  if (m.text) y += 14 + p.lines(m.text, X, y + 14, HAND(40, 500), INK, 66, IW, 18, 'left', mix(tint, LINE, .5));
  if (m.pics.length) { y += 58; y += prints(p, m.pics, X + 26, y, IW - 52, 760, (img, x, v, w, hh, i) => p.ops.push(k => { // รูปอัดติดเทป
    const a = [-.022, .02, .016, -.018][i % 4], z = k.getTransform().a || 1; k.save(); k.translate(x + w / 2, v + hh / 2); k.rotate(a); k.save(); k.shadowColor = 'rgba(11,27,77,.28)'; k.shadowBlur = 26 * z; k.shadowOffsetY = 8 * z; k.fillStyle = '#fff'; k.fillRect(-w / 2 - 16, -hh / 2 - 16, w + 32, hh + 32); k.restore(); k.drawImage(img, -w / 2, -hh / 2, w, hh); k.globalAlpha = .78; k.fillStyle = mix(tint, main, .22); k.rotate(-.03); k.fillRect(-84, -hh / 2 - 42, 168, 46); k.restore(); })) + 50; }
  if (m.msg) y += 26 + p.lines(m.msg, X, y + 26, HAND(46), INK, 66, IW, 5, 'left', null, true);
  const from = m.from; if (from) { y += 24; p.text('จาก ' + from, X + IW, y + 44, p.fit('จาก ' + from, n => HAND(n, 700), 46, 34, IW), ink, 'right'); y += 66; }
  // ซอง: หลังซองอยู่หลังกระดาษ หน้าซองทับชายกระดาษ
  const lip = y + 44, foot = lip + 330, H = Math.round(foot + B), L = E, R = W - E, deep = mix(main, '#000000', .24), side = mix(main, '#000000', .1), back = lip - 6;
  return { H, spots: [[R - 130, foot - 90], [L + 120, foot - 90], [L + 70, T + 30], [X + IW - 90, lip - 70]], draw(k) {
    lay(k, H, q => { q.fillStyle = deep; box(q, L, back, R - L, foot - back, [16, 16, 34, 34]); q.fill(); });
    lay(k, H, q => { paper(q, fr, PX, T, PW, lip + 210 - T, '#fff', ink, airOf(m.look)); }, .16); p.run(k);
    lay(k, H, q => {
      box(q, L, back, R - L, foot - back, [16, 16, 34, 34]); q.clip(); const mid = lip + 176; q.fillStyle = side; q.beginPath(); q.moveTo(L, back); q.lineTo(W / 2 + 10, mid + 14); q.lineTo(L, foot); q.moveTo(R, back); q.lineTo(W / 2 - 10, mid + 14); q.lineTo(R, foot); q.fill();
      q.fillStyle = main; q.beginPath(); q.moveTo(L, foot + 2); q.lineTo(L, foot - 40); q.lineTo(W / 2 - 40, mid - 16); q.quadraticCurveTo(W / 2, mid - 44, W / 2 + 40, mid - 16); q.lineTo(R, foot - 40); q.lineTo(R, foot + 2); q.fill();
      q.font = F(500, 27); q.fillStyle = on; q.textAlign = 'center'; q.fillText(CREDIT, W / 2, foot - 34);
    }, .22);
    lay(k, H, q => seal(q, W / 2, lip + 170, 62, '#fff', ink, '#fff', sealOf(m)), .24);
  } };
}

/* ---------- บัตรเชิญ: จัดกลาง ตัวมีหัว วันที่ตัวใหญ่ บนกระดาษสี ---------- */
function invite(c, m, g) {
  const [, main, , on] = colorsOf(m.look), { E, T, B } = g, p = pen(c), X = E + 96, IW = W - X * 2, cx = W / 2, faint = mix(on, main, .22);
  let y = T + 92; const cy = y + 66; p.ops.push(k => seal(k, cx, cy, 68, on, main, on, sealOf(m))); y += 166;
  const [ask, what] = inviteLines(m.kind, m.subject, m.to); p.text(ask, cx, y + 40, p.fit(ask, n => SERIF(500, n), 42, 30, IW), faint, 'center'); y += 62;
  if (what) y += p.lines(what, X, y, SERIF(500, 42), on, 62, IW, 2, 'center');
  y += 26; const ts = titleSize(p, m.title, n => SERIF(700, n), IW, 92, 74, 58, 48); y += p.lines(m.title, X, y, SERIF(700, ts), on, ts * 1.5, IW, 10, 'center') + 40;
  const rule = (x, v, x2, v2) => p.ops.push(k => { k.strokeStyle = on; k.globalAlpha = .5; k.lineWidth = 2; k.beginPath(); k.moveTo(x, v); k.lineTo(x2, v2); k.stroke(); k.globalAlpha = 1; });
  if (m.parts) { // วันใน | วันที่ | เดือน ปี
    const d = m.parts; p.text(m.due.label, cx, y + 28, SERIF(500, 32), faint, 'center'); y += 52; const mid = 118, sideW = (IW - mid * 2) / 2 - 20;
    p.text(d.d, cx, y + 132, SERIF(700, 150), on, 'center'); p.text(d.dow, cx - mid - 20 - sideW / 2, y + 96, p.fit(d.dow, n => SERIF(700, n), 46, 28, sideW), on, 'center');
    p.text(d.month, cx + mid + 20 + sideW / 2, y + 74, p.fit(d.month, n => SERIF(700, n), 46, 28, sideW), on, 'center'); p.text(d.year, cx + mid + 20 + sideW / 2, y + 126, SERIF(500, 38), on, 'center');
    for (const s of [-1, 1]) rule(cx + s * mid, y + 24, cx + s * mid, y + 142); y += 172; if (m.due.time) { p.text('เวลา ' + m.due.time, cx, y + 40, SERIF(700, 42), on, 'center'); y += 62; }
  } else { p.text(m.due.day, cx, y + 48, SERIF(700, 50), on, 'center'); y += 76; }
  for (const [k, v] of m.rows) if (k !== 'จาก') y += p.lines(k + ' ' + v, X, y, SERIF(500, 38), on, 58, IW, 2, 'center');
  const star = () => { y += 34; const at = y; rule(cx - 170, at, cx - 26, at); rule(cx + 26, at, cx + 170, at); p.ops.push(k => { k.fillStyle = on; k.beginPath(); k.moveTo(cx, at - 11); k.lineTo(cx + 11, at); k.lineTo(cx, at + 11); k.lineTo(cx - 11, at); k.fill(); }); y += 34; };
  if (m.text) { star(); const font = SERIF(500, 36), n = p.wrap(m.text, font, IW, 18).length; y += p.lines(m.text, X, y, font, on, 60, IW, 18, n > 4 ? 'left' : 'center') + 6; }
  if (m.pics.length) { y += 34; y += prints(p, m.pics, X + 14, y, IW - 28, 820, (img, x, v, w, hh) => p.ops.push(k => { k.fillStyle = '#fff'; box(k, x - 14, v - 14, w + 28, hh + 28, 14); k.fill(); k.drawImage(img, x, v, w, hh); })) + 24; }
  if (m.msg) y += 34 + p.lines(m.msg, X, y + 34, HAND(48), on, 70, IW, 5, 'center');
  if (m.from) { y += 14; p.text('จาก ' + m.from, cx, y + 46, p.fit('จาก ' + m.from, n => HAND(n, 700), 44, 32, IW), on, 'center'); y += 66; }
  y += 40; p.text(CREDIT, cx, y + 26, F(500, 26), faint, 'center'); y += 92; const foot = y, H = Math.round(foot + B);
  return { H, spots: [[W - E - 110, T + 150], [E + 120, T + 150], [E + 120, foot - 120], [W - E - 120, foot - 120]], draw(k) { lay(k, H, q => paper(q, frameOf(m.look), E, T, W - E * 2, foot - T, main, on, airOf(m.look).map((v, i) => i ? v : mix(main, '#000000', .2)))); p.run(k); } };
}

/* ---------- แบบฟอร์ม: ช่องพิมพ์ กรอกด้วยลายมือ ---------- */
const BOXES = [['homework', 'การบ้าน'], ['exam', 'สอบ'], ['project', 'งานกลุ่ม'], ['activity', 'กิจกรรม'], ['reminder', 'เตือน']];
function sheetForm(c, m, g) {
  const [, main, tint, on, ink] = colorsOf(m.look), { E, T, B } = g, p = pen(c), X = E + (frameOf(m.look) === 'corner' ? 84 : 60), IW = W - X * 2, P = 24, wash = mix(tint, '#FFFFFF', .35), grid = mix(ink, '#FFFFFF', .45);
  let y = T + 62;
  p.ops.push(k => paintIcon(k, sealOf(m), X, T + 70, 72, ink, '#fff')); p.text('แบบแจ้งงาน', X + 96, y + 46, F(700, 58), ink); p.text('วันที่เขียน ' + m.day.join(' '), X + 96, y + 90, F(500, 30), SOFT); p.text('SABAii', X + IW, y + 40, F(700, 34), ink, 'right'); y += 134;
  y += p.lines('เรียน  ' + (m.to || 'เพื่อน ๆ'), X, y, HAND(46), INK, 66, IW, 2) + 16; const top = y;
  const hline = v => p.ops.push(k => { k.fillStyle = grid; k.fillRect(X, v - 1.5, IW, 3); }), vline = (x, a, b) => p.ops.push(k => { k.fillStyle = grid; k.fillRect(x - 1.5, a, 3, b - a); });
  const label = (s, x, v) => p.text(s, x + P, v + 40, F(500, 27), SOFT);
  { // ประเภท: ติ๊กช่อง
    const at = y, font = F(500, 30); let x = X + P, v = y + 22; for (const [k, n] of BOXES) { const w = 48 + p.width(F(700, 30))(n), mark = k === m.kind; if (x + w > X + IW - P) { x = X + P; v += 56; } const bx = x, by = v;
      p.ops.push(q => { q.strokeStyle = ink; q.lineWidth = 3; box(q, bx, by, 36, 36, 6); q.fillStyle = '#fff'; q.fill(); q.stroke(); if (mark) { q.lineWidth = 7; q.lineCap = q.lineJoin = 'round'; q.beginPath(); q.moveTo(bx + 6, by + 18); q.lineTo(bx + 16, by + 30); q.lineTo(bx + 42, by - 8); q.stroke(); } }); p.text(n, bx + 48, by + 30, mark ? F(700, 30) : font, mark ? INK : SOFT); x += w + 12; }
    y = v + 58; const end = y; p.ops.unshift(k => { k.fillStyle = wash; k.fillRect(X, at, IW, end - at); }); hline(y);
  }
  const place = m.rows.find(r => r[0] === 'สถานที่')?.[1];
  if (m.subject || place) { const both = m.subject && place, w = both ? IW / 2 : IW, a = y; let used = 0; [['วิชา', m.subject], ['สถานที่', place]].filter(r => r[1]).forEach(([n, v], i) => { const x = X + i * w; label(n, x, a); used = Math.max(used, p.lines(v, x + P, a + 50, HAND(44), INK, 62, w - P * 2, 2)); }); y += 50 + used + 14; if (both) vline(X + w, a, y); hline(y); }
  label('ชื่องาน', X, y); const ts = titleSize(p, m.title, n => HAND(n, 700), IW - P * 2, 76, 64, 54, 46); y += 52; y += p.lines(m.title, X + P, y, HAND(ts, 700), ink, ts * 1.4, IW - P * 2, 10) + 18; hline(y);
  if (m.parts) { // วันส่งแยกช่อง
    const d = m.parts, a = y, cells = [[m.due.label, d.dow, .29], ['วันที่', d.d, .15], ['เดือน', d.month, .28], ['พ.ศ.', d.year, .28 - (d.time ? .12 : 0)]]; if (d.time) { cells[0][2] = .27; cells[1][2] = .13; cells[2][2] = .26; cells[3][2] = .16; cells.push(['เวลา', d.time, .18]); }
    let x = X; cells.forEach(([n, v, r], i) => { const w = IW * r; p.text(n, x + w / 2, a + 40, F(500, 27), SOFT, 'center'); p.text(v, x + w / 2, a + 100, p.fit(v, s => HAND(s, 700), 48, 26, w - 32), INK, 'center'); if (i) vline(x, a, a + 124); x += w; }); y += 124; p.ops.unshift(k => { k.fillStyle = wash; k.fillRect(X, a, IW, 124); });
  } else { label(m.due.label, X, y); p.text(m.due.day, X + P, y + 96, HAND(46, 700), INK); y += 124; }
  if (m.text) { hline(y); label('รายละเอียด', X, y); y += 50; y += p.lines(m.text, X + P, y, HAND(38, 500), INK, 62, IW - P * 2, 18, 'left', mix(tint, LINE, .6)) + 24; }
  if (m.pics.length) { hline(y); label('รูปประกอบ', X, y); y += 62; y += prints(p, m.pics, X + P, y, IW - P * 2, 820, (img, x, v, w, hh) => p.ops.push(k => { k.drawImage(img, x, v, w, hh); k.strokeStyle = grid; k.lineWidth = 3; k.strokeRect(x, v, w, hh); })) + P; }
  if (m.msg) { hline(y); label('ฝากถึง' + (m.to || 'เพื่อน'), X, y); y += 48; y += p.lines(m.msg, X + P, y, HAND(46), INK, 66, IW - P * 2, 5, 'left', null, true) + 18; }
  const end = y; p.ops.push(k => { k.strokeStyle = ink; k.lineWidth = 5; k.strokeRect(X, top, IW, end - top); });
  y += 34; if (m.from) { const font = p.fit(m.from, n => HAND(n, 700), 46, 30, 330), r = X + IW, a = y; p.text('ผู้แจ้ง', r, a + 52, F(500, 30), SOFT, 'right'); p.text(m.from, r - 270, a + 46, font, ink, 'center'); p.text('ลงชื่อ', r - 460, a + 52, F(500, 30), SOFT, 'right'); p.ops.push(k => { k.strokeStyle = SOFT; k.lineWidth = 3; k.lineCap = 'round'; k.setLineDash([1, 9]); k.beginPath(); k.moveTo(r - 446, a + 60); k.lineTo(r - 98, a + 60); k.stroke(); k.setLineDash([]); }); y += 92; }
  p.text(CREDIT, W / 2, y + 30, F(500, 27), SOFT, 'center'); y += 92; const foot = y, H = Math.round(foot + B);
  return { H, spots: [[W - E - 150, foot - 110], [W - E - 150, top - 40], [E + 480, foot - 90], [W / 2, T + 130]], draw(k) { lay(k, H, q => paper(q, frameOf(m.look), E, T, W - E * 2, foot - T, '#fff', ink, airOf(m.look))); p.run(k); } };
}

/* ---------- สลิป (แบบแรกตั้งแต่ 0.93) ---------- */
function slip(c, m, { E: EDGE, T, B }) {
  const [, main, tint, on, ink] = colorsOf(m.look), X = EDGE + 56, IW = W - X * 2, ops = [], holes = []; let y = T;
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
  const spots = [[W - EDGE - 76, head + 8]]; // ที่ว่างบนสลิปที่ติดสติกเกอร์ได้โดยไม่ทับตัวหนังสือ
  if (m.due.time) { spots.push([876, y + 30]); text(m.due.time, X, y + 46, F(700, 48), ink); y += 62; }
  for (const [k, v] of m.rows) { y += 18; text(k, X, y + 38, F(500, 32), SOFT); lines(v, X + 220, F(700, 34), INK, 50, IW - 220, 2, 'right'); }
  // รอยฉีก
  y += 44; const tear = y; spots.push([540, tear + 6]); holes.push([EDGE, tear, 28], [W - EDGE, tear, 28]); ops.push(k => {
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
  const foot = y, H = Math.round(foot + B); spots.push([610, foot - 62]);
  const n = 20, step = (W - EDGE * 2) / n; for (let i = 0; i < n; i++) holes.push([EDGE + step * (i + .5), foot, 15]); // ขอบล่างหยัก
  return { H, spots, draw(k) {
    lay(k, H, q => {
      box(q, EDGE, T, W - EDGE * 2, foot - T, [48, 48, 0, 0]); q.fillStyle = '#fff'; q.fill();
      q.save(); box(q, EDGE, T, W - EDGE * 2, head - T, [48, 48, 0, 0]); q.clip(); q.fillStyle = main; q.fillRect(EDGE, T, W, head - T); paintPattern(q, m.look.p, EDGE, T, W - EDGE * 2, head - T, on); q.restore();
      q.save(); q.globalCompositeOperation = 'destination-out'; q.beginPath(); for (const [u, v, r] of holes) { q.moveTo(u + r, v); q.arc(u, v, r, 0, 7); } q.fill(); q.restore();
    }, T > 60 ? .24 : 0);
    for (const op of ops) op(k);
  } };
}

/* ---------- รวม ---------- */
/** m = { title, subject, type, kind, due, parts, rows, to, from, msg, text, pics, day, made, look } · img = รูปพื้นหลัง (ถ้าใช้) → { H, spots, draw(k) } */
export function layoutCard(c, m, img = null) {
  const got = ({ letter, invite, form: sheetForm, slip }[m.look.f] || letter)(c, m, margins(m.look, img)); let soft = null;
  return { ...got, draw(k) { if (img && m.look.fit !== 'under' && (k.getTransform().a || 1) === 1) soft ??= blurred(img, W, got.H); paintBg(k, got.H, m.look, img, soft); k.textBaseline = 'alphabetic'; got.draw(k); } };
}
/** โหลดฟอนต์ที่แบบนี้ใช้ก่อนวาด (ผืนผ้าใบไม่รอฟอนต์เอง) */
export function cardFonts(m) {
  const all = [m.title, m.subject, m.type, m.due.day, m.text, m.msg, m.to, m.from, m.rows.flat().join('')].join(' ') + ' กขA1ถึงเชิญวิชา', f = m.look.f, need = [[500, 'Anuphan'], [700, 'Anuphan']];
  if (f === 'letter' || f === 'form') need.push([500, 'Mali'], [600, 'Mali'], [700, 'Mali']); else if (m.msg || m.from) need.push([600, 'Mali'], [700, 'Mali']);
  if (f === 'invite') need.push([500, 'Noto Serif Thai'], [700, 'Noto Serif Thai']);
  return Promise.all(need.map(([w, n]) => document.fonts?.load(`${w} 40px "${n}"`, all))).catch(() => {});
}
