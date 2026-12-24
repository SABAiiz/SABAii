// 0.93 สลิปงาน (เจ้าของ: "แชร์ให้กับคนที่ไม่เคยใช้แอปได้ ไม่ต้องเข้าแอป เป็นเหมือนสลิปโอน เจ้าของตกแต่งงานเองได้")
//   งาน → รูปใบเดียว ส่งในไลน์/ไอจีได้เลย · ตัวอย่างบนจอกับรูปที่ส่งวาดจากตัวเดียวกัน (เห็นอย่างไรได้อย่างนั้น)
//   ไม่ใส่ชื่อ โรงเรียน ห้อง หรือรูปเจ้าของให้เอง · รูปวาดในเครื่อง ไม่อัปโหลดไปไหน
import { h, ic, toast, openModal, floatLabel, counter, nameOf, subjLogo } from '../ui/kit.js';
import { app, S, subj, task, notesOf, urlOf } from './shared.js';
import { COLORS, PATTERNS, STICKERS, STAMPS, W, MAX_ST, MAX_PIC, MAX_MSG, MAX_NAME, lookFor, keepLook, slipDue, slipType, wrapWords } from '../domain/slip.js';
import { beYear, MONTH_SHORT } from '../domain/dates.js';
import { drawStroke } from '../ui/ink.js';
import { strokeBox } from '../domain/pages.js';
import { loadBitmap } from './images.js';
import { isInkPage } from './noteink.js';
import { isNative } from '../native.js';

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
/** ขนาดของสติกเกอร์บนสลิป (หน่วยเดียวกับผืนผ้าใบ) */
function stickerSize(c, s) {
  if (s.i) return [144 * s.s, 144 * s.s];
  c.font = F(700, 64 * s.s); return [c.measureText(s.t).width + 60 * s.s, 108 * s.s];
}
function paintSticker(c, s, H) {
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

/** จัดวางทุกอย่างแล้วคืน { H, draw } — สลิปยาวเท่าเนื้อหา */
function layout(c, m) {
  const [, main, tint, on, ink] = COLORS[m.look.c], ops = []; let y = EDGE;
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
  if (m.look.m.trim()) { // ข้อความจากเจ้าของ: ลายมือ บนแถบสีเดียวกับสลิป
    y += 16; const at = y, wide = IW - 72; y += 26; const rows = wrapWords(m.look.m, wide, width(HAND(46)), 5).lines, hh = rows.length * 68 + 52;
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

/** หน้าลายมือ/หน้าในสมุด → ภาพ · ลายมือจากหน้าโน้ต = ตัดเหลือเฉพาะที่เขียน (ชื่องานอยู่บนสลิปแล้ว) */
async function pageShot(p) {
  const c = document.createElement('canvas'), k = c.getContext('2d');
  if (isInkPage(p) && p.strokes.length && !p.imgs?.length && !p.shapes?.length && !p.lines?.length) {
    const b = p.strokes.map(strokeBox), x0 = Math.min(...b.map(v => v.x0)) - 24, y0 = Math.min(...b.map(v => v.y0)) - 24, x1 = Math.max(...b.map(v => v.x1)) + 24, y1 = Math.max(...b.map(v => v.y1)) + 24, z = Math.min(1.4, 1600 / (x1 - x0), 2200 / (y1 - y0));
    c.width = Math.max(1, Math.ceil((x1 - x0) * z)); c.height = Math.max(1, Math.ceil((y1 - y0) * z)); k.fillStyle = '#fff'; k.fillRect(0, 0, c.width, c.height); k.setTransform(z, 0, 0, z, -x0 * z, -y0 * z); for (const s of p.strokes) drawStroke(k, s); return c;
  }
  const { drawPage, pageH } = await import('./sketch.js'), H = Math.min(1900, pageH(p)); c.width = 1000; c.height = H;
  return new Promise(done => { let t = 0; const go = () => { k.setTransform(1, 0, 0, 1, 0, 0); drawPage(k, p, 2, { onImg: go, H }); clearTimeout(t); t = setTimeout(done, p.imgs?.length ? 500 : 0, c); }; go(); });
}

export function openSlip(id) {
  const t = task(id); if (!t) return;
  const now = new Date(), made = `ทำสลิป ${now.getDate()} ${MONTH_SHORT[now.getMonth()]} ${String(beYear(now.getFullYear())).slice(-2)}`;
  const notes = notesOf(id), look = lookFor(S().prefs.slip, id), shots = new Map();
  const words = [t.description, ...notes.filter(n => n.kind === 'text').map(n => n.text)].map(v => String(v || '').trim()).filter(Boolean).join('\n\n');
  const pageOf = n => S().pages.find(p => p.id === n.page_id), blank = p => !['strokes', 'texts', 'imgs', 'shapes', 'lines'].some(k => p[k]?.length) || (isInkPage(p) && !p.strokes.length && !p.imgs?.length && !p.shapes?.length);
  const all = notes.filter(n => n.kind === 'image' || (n.kind === 'page' && pageOf(n))), pics = all.filter(n => n.kind === 'image' ? n.blob : !pageOf(n).need_body && !blank(pageOf(n))), waiting = all.some(n => n.kind === 'image' ? !n.blob : pageOf(n).need_body);
  const first = [pics.find(n => n.kind === 'image'), pics.find(n => n.kind === 'page')].filter(Boolean).map(n => n.id);
  const chosen = () => (look.pics || first).filter(x => pics.some(n => n.id === x));
  const shotOf = n => { if (!shots.has(n.id)) shots.set(n.id, (n.kind === 'image' ? loadBitmap(n.blob) : pageShot(pageOf(n))).catch(() => null)); return shots.get(n.id); };

  const view = h('canvas', { role: 'img', 'aria-label': 'ตัวอย่างสลิปงาน' }), base = document.createElement('canvas'), layer = h('div.slp-layer'), paper = h('div.slp-paper', view, layer), panel = h('div.slp-panel'), tabs = h('div.seg.slp-tabs', { role: 'group', 'aria-label': 'ตกแต่งสลิป' });
  let tab = 'color', sel = -1, run = 0, rev = 0, file = null, painting = null, typing = 0, timer = 0, frame = 0, closed = false, denied = false, spots = [];
  const canSend = (() => { try { return !!navigator.canShare?.({ files: [new File(['x'], 'x.png', { type: 'image/png' })] }); } catch { return false; } })();

  const stamp = () => { const k = view.getContext('2d'); k.drawImage(base, 0, 0); for (const s of look.st) paintSticker(k, s, view.height); };
  /** ตัวอย่างบนจอคือรูปที่จะส่ง → แก้อะไรก็วาดใหม่ แล้วเตรียมไฟล์ไว้ล่วงหน้า (แชร์ต้องเริ่มจากการแตะทันที) */
  const paint = () => painting = draw();
  async function draw() {
    const my = ++run; stale();
    const m = { title: t.title, subject: nameOf(subj(t.subject_id)), type: slipType(t), due: slipDue(t), look, made, text: look.text ? words : '',
      rows: [look.place && t.place && ['สถานที่', (/^\d/.test(t.place) ? 'ห้อง ' : '') + t.place], look.n.trim() && ['จาก', look.n.trim()]].filter(Boolean) };
    m.pics = (await Promise.all(chosen().map(x => shotOf(pics.find(n => n.id === x))))).filter(Boolean);
    await Promise.all([[500, m.text + m.type], [700, m.title + m.subject + m.due.day + m.rows.flat().join('')]].map(([w, s]) => document.fonts?.load(`${w} 40px Anuphan`, s + ' กA1')).concat(look.m.trim() ? document.fonts?.load('600 46px Mali', look.m) : [])).catch(() => {});
    if (my !== run || closed) return;
    const k = base.getContext('2d'), l = layout(k, m); base.width = view.width = W; base.height = view.height = l.H; spots = l.spots; l.draw(k); stamp(); handles(); soon();
  }
  const stale = () => { file = null; rev++; };
  function soon() { stale(); clearTimeout(timer); timer = setTimeout(() => { build(); keep(); }, 260); }
  function build() {
    if (file) return Promise.resolve(file);
    const my = rev, type = chosen().length ? 'image/jpeg' : 'image/png'; // มีรูปถ่าย = jpg (png หลาย MB ส่งช้า)
    return new Promise(done => view.toBlob(b => { const f = b && new File([b], `sabaii-slip-${now.getTime().toString(36)}.${type === 'image/png' ? 'png' : 'jpg'}`, { type }); if (my === rev) file = f; done(f); }, type, .93));
  }
  let kept = JSON.stringify(look);
  function keep() { const s = JSON.stringify(look); if (s === kept) return; kept = s; app.store.setPref('slip', keepLook(S().prefs.slip, id, JSON.parse(s)), false).catch(() => {}); }

  /* สติกเกอร์: ลากบนสลิปได้เลย · ปุ่มลูกศรย้ายได้ (คนที่ลากไม่ได้) */
  function handles() {
    const k = view.getContext('2d'), H = view.height;
    layer.replaceChildren(...look.st.map((s, i) => {
      const [w, hh] = stickerSize(k, s), at = () => ({ left: s.x / W * 100 + '%', top: Math.min(s.y, H - 50) / H * 100 + '%' });
      const el = h('button.slp-st', { type: 'button', 'aria-label': `${s.i ? 'สติกเกอร์' + STICKERS[s.i][0] : 'ตรา ' + s.t} ลากเพื่อย้าย`, 'aria-pressed': String(i === sel), style: { ...at(), width: w / W * 100 + '%', height: hh / H * 100 + '%', rotate: s.r + 'deg' } });
      const move = (x, y) => { s.x = Math.round(Math.min(W - 40, Math.max(40, x))); s.y = Math.round(Math.min(H - 50, Math.max(50, y))); Object.assign(el.style, at()); cancelAnimationFrame(frame); frame = requestAnimationFrame(stamp); };
      const pickMe = () => { if (sel === i && tab === 'sticker') return; sel = i; tab = 'sticker'; [...layer.children].forEach((b, j) => b.setAttribute('aria-pressed', String(j === i))); controls(); };
      let from = null;
      el.onpointerdown = e => { if (e.button) return; el.setPointerCapture(e.pointerId); from = [e.clientX, e.clientY, s.x, Math.min(s.y, H - 50), W / paper.clientWidth]; pickMe(); };
      el.onpointermove = e => { if (from) move(from[2] + (e.clientX - from[0]) * from[4], from[3] + (e.clientY - from[1]) * from[4]); };
      el.onpointerup = el.onpointercancel = () => { if (from) { from = null; soon(); } };
      el.onclick = pickMe;
      el.onkeydown = e => { const d = { ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] }[e.key]; if (d) { e.preventDefault(); move(s.x + d[0], s.y + d[1]); soon(); } if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); drop(); } };
      return el;
    }));
  }
  const redo = () => { stamp(); handles(); soon(); };
  function add(kind, v) {
    if (look.st.length >= MAX_ST) return toast(`ติดได้ ${MAX_ST} ชิ้นต่อสลิป`);
    // ลงที่ว่างก่อน (ตรายางชอบบรรทัดเวลา) · เต็มแล้ว = ตรงที่กำลังมองอยู่ เยื้องกันไม่ทับชิ้นก่อน
    const n = look.st.length, scr = paper.parentElement, mid = (scr.scrollTop + scr.clientHeight * .4) * W / paper.clientWidth, order = kind === 't' && spots.length > 3 ? [spots[1], spots[0], ...spots.slice(2)] : spots;
    const [x, y] = order.find(([a, b]) => look.st.every(s => Math.hypot(s.x - a, s.y - b) > 130)) || [[860, 640, 420, 220][n % 4], Math.round(Math.min(view.height - 120, Math.max(130, mid + (n % 3) * 90)))];
    look.st.push({ [kind]: v, x, y: Math.round(y), s: kind === 't' ? .8 : 1, r: n % 2 ? 8 : -8 }); sel = n; redo(); controls(); layer.children[n]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  const drop = () => { if (sel < 0) return; look.st.splice(sel, 1); sel = -1; redo(); controls(); };
  const tweak = fn => { const s = look.st[sel]; if (!s) return; fn(s); redo(); };

  const chip = (label, on, fn) => h('button.qchip', { type: 'button', 'aria-pressed': String(on), onclick: fn }, label);
  const PANELS = {
    color: () => [h('div.slp-row', { role: 'group', 'aria-label': 'สีสลิป' }, Object.entries(COLORS).map(([k, [n, main]]) => h('button.slp-c', { type: 'button', 'aria-label': n, title: n, 'aria-pressed': String(look.c === k), style: { background: main }, onclick: () => { look.c = k; paint(); controls(); } }))),
      h('div.slp-row', { role: 'group', 'aria-label': 'ลายหัวสลิป' }, Object.entries(PATTERNS).map(([k, n]) => chip(n, look.p === k, () => { look.p = k; paint(); controls(); })))],
    sticker: () => [look.st[sel] ? h('div.slp-row.slp-edit', chip('เล็กลง', false, () => tweak(s => { s.s = Math.max(.6, s.s - .2); })), chip('ใหญ่ขึ้น', false, () => tweak(s => { s.s = Math.min(2.4, s.s + .2); })), chip('หมุน', false, () => tweak(s => { s.r = s.r >= 40 ? -40 : s.r + 16; })), chip('เอาออก', false, drop)) : h('p.slp-hint', look.st.length ? 'แตะชิ้นบนสลิปเพื่อปรับขนาดหรือเอาออก' : 'แตะเพื่อติด แล้วลากบนสลิปได้เลย'),
      h('div.slp-row.slp-scroll', Object.entries(STAMPS).map(([n, c]) => h('button.slp-stamp', { type: 'button', 'aria-label': 'ตรา ' + n, onclick: () => add('t', n) }, h('span', { style: { color: c, borderColor: c, background: '#fff' } }, n))), Object.entries(STICKERS).map(([k, [n, c]]) => h('button.slp-pick', { type: 'button', 'aria-label': 'สติกเกอร์' + n, title: n, style: { background: c }, onclick: () => add('i', k), html: ic(k) })))],
    msg: () => {
      const m = h('textarea.field.short', { id: 'slp-msg', maxlength: MAX_MSG, rows: 2 }), n = h('input.field', { id: 'slp-name', maxlength: MAX_NAME, autocomplete: 'off' }); m.value = look.m; n.value = look.n;
      const typed = (el, k) => el.addEventListener('input', () => { look[k] = el.value; stale(); clearTimeout(typing); typing = setTimeout(() => { typing = 0; paint(); }, 220); }); typed(m, 'm'); typed(n, 'n');
      const mine = String(S().prefs.display_name || '').trim().slice(0, MAX_NAME), use = mine && h('button.qchip', { type: 'button', hidden: !!look.n, onclick: () => { n.value = look.n = mine; n.dispatchEvent(new Event('input')); use.hidden = true; } }, `ใส่ชื่อ ${mine}`);
      if (use) n.addEventListener('input', () => { use.hidden = !!n.value; });
      return [floatLabel(m, 'ข้อความถึงเพื่อน'), counter(m), h('div.slp-from', floatLabel(n, 'จาก (ไม่ใส่ก็ได้)'), use || '')];
    },
    what: () => {
      const ids = chosen(), toggle = x => { const i = ids.indexOf(x); if (i < 0 && ids.length >= MAX_PIC) return toast(`ใส่ได้ ${MAX_PIC} รูปต่อสลิป`); look.pics = i < 0 ? [...ids, x] : ids.filter(v => v !== x); paint(); controls(); };
      const flags = [words && chip('รายละเอียด', look.text, () => { look.text = !look.text; paint(); controls(); }), t.place && chip('สถานที่', look.place, () => { look.place = !look.place; paint(); controls(); })].filter(Boolean);
      return [flags.length ? h('div.slp-row', { role: 'group', 'aria-label': 'ข้อมูลบนสลิป' }, flags) : '',
        pics.length ? h('div.slp-row.slp-scroll', pics.map((n, i) => { const el = h('button.slp-ph', { type: 'button', 'aria-label': n.kind === 'image' ? `รูปที่ ${i + 1}` : `ลายมือหรือหน้าในสมุด ชิ้นที่ ${i + 1}`, 'aria-pressed': String(ids.includes(n.id)), onclick: () => toggle(n.id) }, h('i', { html: ic('check') }));
          if (n.kind === 'image') el.prepend(h('img', { src: urlOf(n, true), alt: '' })); else shotOf(n).then(c => { if (c) { const v = h('canvas', { width: 128, height: 128 }), k = Math.min(128 / c.width, 128 / c.height), q = v.getContext('2d'); q.fillStyle = '#fff'; q.fillRect(0, 0, 128, 128); q.drawImage(c, (128 - c.width * k) / 2, (128 - c.height * k) / 2, c.width * k, c.height * k); el.prepend(v); } }); return el; })) : '',
        !flags.length && !pics.length ? h('p.slp-hint', 'งานนี้ยังไม่มีรายละเอียดหรือรูปให้เลือก') : '', waiting ? h('p.slp-hint', 'บางรูปยังโหลดไม่เสร็จ เปิดสลิปใหม่อีกครั้งเมื่อโหลดครบ') : ''];
    },
  };
  function controls() {
    // 0.99.7 วาดแผงใหม่แล้วโฟกัสกลับมาที่ปุ่มเดิม (เดิมกดเลือกสีด้วยแป้นพิมพ์แล้วหลุดไปต้นหน้า)
    const was = document.activeElement, box = [tabs, panel].find(x => x.contains(was) && was.matches('button')), nameOf = b => b.getAttribute('aria-label') || b.textContent, key = box && nameOf(was);
    tabs.replaceChildren(...[['color', 'สี'], ['sticker', 'สติกเกอร์'], ['msg', 'ข้อความ'], ['what', 'เนื้อหา']].map(([k, n]) => h('button', { type: 'button', 'data-k': k, 'aria-pressed': String(tab === k), onclick: () => { tab = k; controls(); } }, n)));
    const keepX = panel.querySelector('.slp-scroll')?.scrollLeft || 0, same = panel.dataset.k === tab; panel.dataset.k = tab; panel.replaceChildren(...PANELS[tab]()); if (same && keepX) { const r = panel.querySelector('.slp-scroll'); if (r) r.scrollLeft = keepX; }
    if (box) [...box.querySelectorAll('button')].find(b => nameOf(b) === key)?.focus({ preventScroll: true });
  }

  async function save(f) {
    const url = URL.createObjectURL(f); setTimeout(() => URL.revokeObjectURL(url), 300_000);
    if (isNative) { (await import('./add.js')).viewPhoto(url, 'สลิปงาน'); return toast('แคปหน้าจอนี้แล้วส่งให้เพื่อนได้เลย'); } // ตัวแอปแอนดรอยด์รุ่นนี้ยังบันทึก/ส่งไฟล์ออกเองไม่ได้
    const a = h('a', { href: url, download: f.name }); document.body.append(a); a.click(); a.remove(); toast('บันทึกรูปสลิปแล้ว');
  }
  const ready = async () => { if (typing) { clearTimeout(typing); typing = 0; paint(); } if (!file) await painting; const f = file || await build(); if (!f) toast('ทำรูปสลิปไม่สำเร็จ ลองใหม่อีกครั้ง'); return f; };
  async function send() {
    const f = await ready(); if (!f) return;
    try { await navigator.share({ files: [f] }); } // ส่งเฉพาะรูป: บางแอปพอมีข้อความแนบมาด้วยจะทิ้งรูป
    catch (e) { if (e?.name === 'AbortError') return; if (e?.name === 'NotAllowedError' && !denied) { denied = true; return toast('รูปพร้อมแล้ว แตะแชร์อีกครั้ง'); } save(f); }
  }
  const saveBtn = h('button.btn' + (canSend ? '.ghost' : '.primary'), { id: 'slp-save', type: 'button', onclick: async () => { const f = await ready(); if (f) save(f); } }, 'บันทึกรูป');
  openModal({ title: 'สลิปงาน', body: h('div.slp', h('div.slp-view', { tabindex: '0', role: 'region', 'aria-label': 'ตัวอย่างสลิป' }, paper), h('div.slp-side', tabs, panel)),
    foot: canSend ? [saveBtn, h('button.btn.primary', { id: 'slp-share', type: 'button', onclick: send }, 'แชร์')] : saveBtn,
    onClose: () => { closed = true; clearTimeout(timer); clearTimeout(typing); cancelAnimationFrame(frame); keep(); for (const p of shots.values()) p.then(b => b?.close?.()); } });
  controls(); paint();
}
