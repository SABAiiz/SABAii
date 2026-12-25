// 0.93 สลิปงาน → 0.99.37 การ์ดงาน (เจ้าของ: "ส่งงานที่เราโน้ตไปให้เพื่อนที่ไม่ใช้แอป … เป็นรูปที่เราใส่ แล้วเนื้อหาอยู่ในรูป ไม่ก็อยู่ตรงกลาง รูปอยู่บน")
//   งาน → รูปใบเดียว ส่งในไลน์/ไอจีได้เลย · ไฟล์นี้ = หน้าแต่ง · ตัววาดอยู่ที่ slipdraw.js (เห็นอย่างไรได้อย่างนั้น)
//   ไม่ใส่ชื่อ โรงเรียน ห้อง หรือรูปเจ้าของให้เอง · รูปวาดในเครื่อง ไม่อัปโหลดไปไหน (รูปที่ใส่เองก็เก็บในเครื่องนี้เท่านั้น)
import { h, ic, toast, openModal, floatLabel, counter, nameOf } from '../ui/kit.js';
import { app, S, subj, task, notesOf, urlOf } from './shared.js';
import { FORMS, SPOTS, COLORS, PATTERNS, STICKERS, STAMPS, W, MAX_ST, MAX_PIC, MAX_MSG, MAX_NAME, MAX_BG, lookFor, keepLook, colorsOf, fadeColor, subjectTint, slipDue, dueParts, slipType } from '../domain/slip.js';
import { layoutCard, textPage, inkPage, cardFonts, paintSticker, stickerSize } from './slipdraw.js';
import { beYear, MONTH_SHORT } from '../domain/dates.js';
import { drawStroke } from '../ui/ink.js';
import { strokeBox } from '../domain/pages.js';
import { loadBitmap, pickImage, prepareImage } from './images.js';
import { isInkPage } from './noteink.js';
import { isNative } from '../native.js';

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
  const notes = notesOf(id), look = lookFor(S().prefs.slip, id), shots = new Map(), bgs = new Map(), fades = new Map();
  const words = [t.description, ...notes.filter(n => n.kind === 'text').map(n => n.text)].map(v => String(v || '').trim()).filter(Boolean).join('\n\n');
  const pageOf = n => S().pages.find(p => p.id === n.page_id), blank = p => !['strokes', 'texts', 'imgs', 'shapes', 'lines'].some(k => p[k]?.length) || (isInkPage(p) && !p.strokes.length && !p.imgs?.length && !p.shapes?.length);
  const all = notes.filter(n => n.kind === 'image' || (n.kind === 'page' && pageOf(n))), pics = all.filter(n => n.kind === 'image' ? n.blob : !pageOf(n).need_body && !blank(pageOf(n))), waiting = all.some(n => n.kind === 'image' ? !n.blob : pageOf(n).need_body);
  const first = [pics.find(n => n.kind === 'image'), pics.find(n => n.kind === 'page')].filter(Boolean).map(n => n.id);
  const chosen = (f = look.f) => (look.pics || first.filter(x => f === 'slip' || 'n:' + x !== bgKey())).filter(x => pics.some(n => n.id === x));
  const shotOf = n => { if (!shots.has(n.id)) shots.set(n.id, (n.kind === 'image' ? loadBitmap(n.blob) : pageShot(pageOf(n))).catch(() => null)); return shots.get(n.id); };

  const view = h('canvas', { role: 'img', 'aria-label': 'ตัวอย่างการ์ดงาน' }), base = document.createElement('canvas'), layer = h('div.slp-layer'), paper = h('div.slp-paper', view, layer), panel = h('div.slp-panel'), tabs = h('div.seg.slp-tabs', { role: 'group', 'aria-label': 'ตกแต่งการ์ด' });
  let tab = 'form', sel = -1, run = 0, pickNo = 0, rev = 0, file = null, painting = null, typing = 0, timer = 0, frame = 0, slide = 0, closed = false, hasPhoto = false, crop = false, denied = false, spots = [];
  const canSend = (() => { try { return !!navigator.canShare?.({ files: [new File(['x'], 'x.png', { type: 'image/png' })] }); } catch { return false; } })();

  const stamp = () => { const k = view.getContext('2d'); k.drawImage(base, 0, 0); for (const s of look.st) paintSticker(k, s, view.height); };
  /** ตัวอย่างบนจอคือรูปที่จะส่ง → แก้อะไรก็วาดใหม่ แล้วเตรียมไฟล์ไว้ล่วงหน้า (แชร์ต้องเริ่มจากการแตะทันที) */
  const paint = () => painting = draw();
  /** ภาพของการ์ด = งานที่แชร์เสมอ: รูป → ลายมือ/หน้าสมุด → ข้อความที่จด · รูปที่ใส่เองใช้เมื่อกดเลือกเท่านั้น (เจ้าของ: "พื้นหลังต้องเป็นงานที่แชร์") */
  const mine = () => (Array.isArray(S().prefs.slip_bg) ? S().prefs.slip_bg : []).filter(b => b?.id && b.blob instanceof Blob);
  const work = [...pics.filter(n => n.kind === 'image'), ...pics.filter(n => n.kind !== 'image')];
  const own = () => [...work.map(n => 'n:' + n.id), ...(words && look.text ? ['t:words'] : [])], photos = () => [...own(), ...mine().map(b => 'me:' + b.id)];
  /** งานที่ไม่มีรูปใช้สีของวิชา: สว่างพอให้เห็นเป็นสีนั้น เข้มพอให้ตัวหนังสือขาวอ่านออก */
  const tint = subjectTint(subj(t.subject_id)?.color);
  const bgKey = () => look.bg === 'none' ? '' : photos().includes(look.bg) ? look.bg : own()[0] || '';
  /** → ภาพ (null = ไม่มี/เปิดไม่ได้) · จำสีที่รูปจางลงไปหาไว้ใน fades */
  function bgOf(key) {
    if (!key) return null;
    if (!bgs.has(key)) { const id = key.slice(key.indexOf(':') + 1), got = key === 't:words' ? document.fonts.load('600 60px Anuphan', words).catch(() => {}).then(() => textPage(words)) : key.startsWith('n:') ? (n => shotOf(n).then(c => c && n.kind === 'page' && isInkPage(pageOf(n)) ? inkPage(c) : c))(pics.find(n => n.id === id)) : loadBitmap(mine().find(b => b.id === id).blob);
      bgs.set(key, got.then(bmp => { if (bmp?.sheet) fades.set(key, tint.deep); else if (bmp) { const n = 24, c = document.createElement('canvas'); c.width = c.height = n; const q = c.getContext('2d', { willReadFrequently: true }); q.fillStyle = '#fff'; q.fillRect(0, 0, n, n); q.drawImage(bmp, 0, 0, n, n); fades.set(key, fadeColor(q.getImageData(0, 0, n, n).data, n)); } return bmp; }).catch(() => null)); }
    return bgs.get(key);
  }
  /** "ทั้งใบ" ต้องมีงานให้โชว์ · งานที่ไม่มีอะไรเลยใช้รูปอยู่บนแทน (ไม่งั้นสองใบหน้าตาเหมือนกัน) */
  const usable = f => f !== 'whole' || !!bgKey(); if (!usable(look.f)) look.f = 'top';
  const model = (l, key) => ({ title: t.title, subject: nameOf(subj(t.subject_id)), type: slipType(t), due: slipDue(t), parts: dueParts(t), look: l, colors: colorsOf(l, fades.get(key)), own: key.startsWith('me:'), hue: tint.lit, made, text: l.text ? words : '', msg: l.m.trim(), to: l.to.trim(), from: l.n.trim(), pics: [],
    place: l.place && t.place ? (/^\d/.test(t.place) ? 'ห้อง ' : '') + t.place : '', get rows() { return [this.place && ['สถานที่', this.place], this.from && ['จาก', this.from]].filter(Boolean); } });
  /** การ์ดหนึ่งใบตามค่าที่แต่งไว้ แต่เป็นแบบ f */
  async function compose(f) {
    const l = { ...look, f }, key = f === 'slip' ? '' : bgKey(), [pic, back] = await Promise.all([Promise.all(chosen(f).map(x => shotOf(pics.find(n => n.id === x)))), bgOf(key), cardFonts(model(l, key))]);
    const m = model(l, key); m.pics = pic.filter(Boolean); return { m, back, photo: !!pic.length || !!back };
  }
  async function draw() {
    const my = ++run, f = look.f, key = sign(); stale(); const { m, back, photo } = await compose(f);
    if (my !== run || closed) return;
    const k = base.getContext('2d'), l = layoutCard(k, m, back); hasPhoto = photo; base.width = view.width = W; base.height = view.height = l.H; spots = l.spots; l.draw(k); stamp(); drawn = key; seat(f, l.H); handles(); soon();
    crop = !!l.crop; const mv = panel.querySelector('.slp-move'); if (mv) mv.hidden = !crop;
    panel.querySelectorAll('.slp-c.pc').forEach(e => { const k = colorsOf({ ...look, c: 'photo' }, fades.get(bgKey())); e.style.background = k[1]; e.style.color = k[3]; });
    clearTimeout(siblings); siblings = setTimeout(() => others(my), 160);
  }
  /* แบบ = การ์ดใบจริงเรียงกัน ปัดเพื่อเปลี่ยน · ใบตรงกลางคือใบที่แต่งและส่ง (paper) ใบอื่นเป็นภาพย่อของงานเดียวกัน (mini) */
  const slides = Object.fromEntries(Object.keys(FORMS).map(f => { const mini = h('canvas.slp-mini', { width: 1, height: 1, 'aria-hidden': 'true' }); return [f, h('div.slp-slide', { 'data-f': f, onclick: () => { if (look.f !== f) use(f); } }, mini)]; }));
  const track = h('div.slp-view', { tabindex: '0', role: 'region', 'aria-label': 'ตัวอย่างการ์ด ปัดซ้ายขวาเพื่อเปลี่ยนแบบ' }, Object.values(slides)), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mid = f => { const e = slides[f]; return e.offsetLeft + e.offsetWidth / 2 - track.clientWidth / 2; };
  let siblings = 0, settle = 0, tilt = 0, moving = false, aim = '', drawn = ''; const fresh = {}, sign = () => JSON.stringify({ ...look, f: '' }); // fresh[แบบ] = ค่าที่ใช้วาดภาพย่อครั้งล่าสุด (ปัดเฉย ๆ ไม่ต้องวาดใบอื่นใหม่)
  const go = (f, soft) => { track.scrollTo({ left: mid(f), behavior: soft && !calm ? 'smooth' : 'instant' }); lean(); };
  /** ใบที่ห่างจากกลางจอเล็กลงตามระยะที่ปัด */
  const lean = () => { const c = track.scrollLeft + track.clientWidth / 2; for (const e of Object.values(slides)) if (!e.hidden) e.style.setProperty('--far', Math.min(1, Math.abs(e.offsetLeft + e.offsetWidth / 2 - c) / (e.offsetWidth || 1)).toFixed(3)); };
  /** วางใบที่แต่งลงช่องของแบบนั้น · ช่องเดิมได้ภาพล่าสุดไปแทน จึงไม่กะพริบตอนสลับ */
  function seat(f, H) {
    const e = slides[f], was = paper.parentElement; e.style.setProperty('--ar', W / H);
    if (was !== e) { e.append(paper); e.scrollTop = 0; for (const [k, v] of Object.entries(slides)) v.classList.toggle('on', k === f); }
    if (!moving) go(f);
  }
  async function others(my) {
    const names = Object.keys(FORMS), at = names.indexOf(look.f); for (const f of names) slides[f].hidden = !usable(f);
    for (const f of names.filter(f => f !== look.f && usable(f)).sort((a, b) => Math.abs(names.indexOf(a) - at) - Math.abs(names.indexOf(b) - at))) {
      const key = sign(); if (fresh[f] === key) continue;
      const { m, back } = await compose(f); do await new Promise(r => setTimeout(r, moving ? 80 : 0)); while (moving && !closed); if (my !== run || closed) return;
      const c = slides[f].firstChild, k = c.getContext('2d'), l = layoutCard(k, m, back), z = .5; c.width = W * z; c.height = Math.round(l.H * z); k.scale(z, z); l.draw(k); for (const s of look.st) paintSticker(k, s, l.H); fresh[f] = key;
      slides[f].style.setProperty('--ar', W / l.H); if (!moving) go(look.f);
    }
    lean();
  }
  const copyBack = () => { const c = slides[look.f].firstChild, k = c.getContext('2d'); if (!view.height || paper.parentElement !== slides[look.f]) return; c.width = W / 2; c.height = Math.round(view.height / 2); k.imageSmoothingQuality = 'high'; k.drawImage(view, 0, 0, c.width, c.height); fresh[look.f] = drawn; };
  /** เปลี่ยนแบบ · slid = ปัดมาถึงแล้ว ไม่ต้องเลื่อนให้อีก */
  function use(f, slid) { if (look.f === f || !usable(f)) return; copyBack(); look.f = f; if (!slid) { moving = true; aim = f; late = 0; go(f, true); arrive(); } sel = -1; controls(); return paint(); }
  let late = 0; // แตะชื่อแบบ = ไปให้ถึงใบนั้นเสมอ (เครื่องช้าเริ่มเลื่อนไม่ทัน อย่านึกว่าหยุดแล้ว) · ปัดเอง = ใบที่ใกล้กลางจอที่สุด
  const arrive = () => { clearTimeout(settle); settle = setTimeout(() => {
    if (closed || held) return;
    if (aim) { if (Math.abs(track.scrollLeft - mid(aim)) > 2) { if (++late < 5) return arrive(); go(aim); } aim = ''; moving = false; return; }
    moving = false; const near = Object.keys(slides).filter(usable).sort((a, b) => Math.abs(mid(a) - track.scrollLeft) - Math.abs(mid(b) - track.scrollLeft))[0]; if (near !== look.f) use(near, true);
  }, 130); };
  let held = false; track.addEventListener('scroll', () => { moving = true; cancelAnimationFrame(tilt); tilt = requestAnimationFrame(lean); arrive(); }, { passive: true });
  track.addEventListener('touchstart', () => { held = moving = true; aim = ''; }, { passive: true }); for (const n of ['touchend', 'touchcancel']) track.addEventListener(n, () => { held = false; arrive(); }, { passive: true });
  const stale = () => { file = null; rev++; };
  function soon() { stale(); clearTimeout(timer); timer = setTimeout(() => { build(); keep(); }, 260); }
  function build() {
    if (file) return Promise.resolve(file);
    const my = rev, type = hasPhoto ? 'image/jpeg' : 'image/png'; // มีรูปถ่าย = jpg (png หลาย MB ส่งช้า)
    return new Promise(done => view.toBlob(b => { const f = b && new File([b], `sabaii-card-${now.getTime().toString(36)}.${type === 'image/png' ? 'png' : 'jpg'}`, { type }); if (my === rev) file = f; done(f); }, type, .93));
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
    if (look.st.length >= MAX_ST) return toast(`ติดได้ ${MAX_ST} ชิ้นต่อใบ`);
    // ลงที่ว่างก่อน (ตรายางชอบบรรทัดเวลา) · เต็มแล้ว = ตรงที่กำลังมองอยู่ เยื้องกันไม่ทับชิ้นก่อน
    const n = look.st.length, scr = paper.parentElement, mid = (scr.scrollTop + scr.clientHeight * .4) * W / paper.clientWidth, order = kind === 't' && spots.length > 3 ? [spots[1], spots[0], ...spots.slice(2)] : spots;
    const [x, y] = order.find(([a, b]) => look.st.every(s => Math.hypot(s.x - a, s.y - b) > 130)) || [[860, 640, 420, 220][n % 4], Math.round(Math.min(view.height - 120, Math.max(130, mid + (n % 3) * 90)))];
    look.st.push({ [kind]: v, x, y: Math.round(y), s: kind === 't' ? .8 : 1, r: n % 2 ? 8 : -8 }); sel = n; redo(); controls(); layer.children[n]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  const drop = () => { if (sel < 0) return; look.st.splice(sel, 1); sel = -1; redo(); controls(); };
  const tweak = fn => { const s = look.st[sel]; if (!s) return; fn(s); redo(); };

  const chip = (label, on, fn) => h('button.qchip', { type: 'button', 'aria-pressed': String(on), onclick: fn }, label);
  const swatches = () => h('div.slp-row.slp-scroll', { role: 'group', 'aria-label': 'สีการ์ด' }, [...(look.f === 'slip' ? [] : ['photo']), ...Object.keys(COLORS)].map(k => { const auto = k === 'photo', [n, main, , ink] = colorsOf({ ...look, c: k }, fades.get(bgKey())), on = look.c === k || (look.f === 'slip' && look.c === 'photo' && k === 'blue');
    return h('button.slp-c' + (auto ? '.pc' : k === 'white' ? '.wh' : ''), { type: 'button', 'aria-label': auto ? 'สีตามรูป' : n, title: auto ? 'สีตามรูป' : n, 'aria-pressed': String(on), style: { background: main, color: ink }, onclick: () => { look.c = k; paint(); controls(); }, html: auto ? ic('img') : '' }); }));
  const urls = new Map(), ownUrl = b => { if (!urls.has(b.id)) urls.set(b.id, URL.createObjectURL(b.blob)); return urls.get(b.id); };
  const useBg = key => { look.bg = key; if (!usable(look.f)) { look.f = 'top'; } paint(); controls(); };
  async function addBg() {
    const f = await pickImage(); if (!f || closed) return; let got; try { got = await prepareImage(f); URL.revokeObjectURL(got.url); } catch (e) { return toast(e.message || 'เปิดรูปนี้ไม่ได้ ลองรูปอื่น'); }
    const one = { id: now.getTime().toString(36) + Math.random().toString(36).slice(2, 7), blob: got.blob };
    try { await app.store.setPref('slip_bg', [one, ...mine()].slice(0, MAX_BG), false); } catch { return toast('เก็บรูปไม่ได้ พื้นที่ในเครื่องอาจเต็ม'); }
    if (!closed) useBg('me:' + one.id);
  }
  async function dropBg() { const id = bgKey().slice(3); await app.store.setPref('slip_bg', mine().filter(b => b.id !== id), false).catch(() => {}); useBg(''); toast('ลบรูปแล้ว'); }

  const PANELS = {
    form: () => [h('div.slp-row.slp-scroll.slp-forms', { role: 'group', 'aria-label': 'แบบการ์ด' }, Object.entries(FORMS).filter(([k]) => usable(k)).map(([k, n]) => chip(n, look.f === k, () => use(k)))),
      swatches(),
      look.f === 'slip' ? h('div.slp-row.slp-scroll', { role: 'group', 'aria-label': 'ลายหัวสลิป' }, Object.entries(PATTERNS).map(([k, n]) => chip(n, look.p === k, () => { look.p = k; paint(); controls(); })))
        : look.f === 'full' ? h('div.slp-row', { role: 'group', 'aria-label': 'ตำแหน่งข้อความ' }, Object.entries(SPOTS).map(([k, n]) => chip(n, look.at === k, () => { look.at = k; paint(); controls(); }))) : ''],
    bg: () => {
      if (look.f === 'slip') return [h('p.slp-hint', 'สลิปไม่มีรูปพื้นหลัง ปัดการ์ดไปแบบอื่นก่อน')];
      const now = bgKey(), tile = (label, key, inner) => h('button.slp-bg', { type: 'button', 'aria-label': label, title: label, 'aria-pressed': String(now === key), onclick: () => useBg(key || 'none') }, inner), y = h('input', { type: 'range', id: 'slp-fy', min: 0, max: 100, step: 1, value: look.fy, 'aria-label': 'เลื่อนรูป' });
      y.oninput = () => { look.fy = +y.value; stale(); cancelAnimationFrame(slide); slide = requestAnimationFrame(paint); };
      return [h('div.slp-row.slp-scroll', { role: 'group', 'aria-label': 'รูปของการ์ด' }, h('button.slp-bg.add', { id: 'slp-bg-add', type: 'button', onclick: addBg }, h('span', { html: ic('img') }), 'ใส่รูป'),
        own().map((key, i) => { const n = key[0] === 'n' && work[i]; if (n?.kind === 'image') return tile(`รูปของงาน ${i + 1}`, key, h('img', { src: urlOf(n, true), alt: '' }));
          const c = h('canvas', { width: 180, height: 234, 'aria-hidden': 'true' }); bgOf(key).then(b => { if (!b) return; const q = c.getContext('2d'), z = 180 / b.width; q.fillStyle = b.sheet ? tint.lit : '#fff'; q.fillRect(0, 0, 180, 234); if (b.sheet) { q.scale(z, z); b.paint(q, '#fff'); } else q.drawImage(b, 0, 0, 180, b.height * z); }); return tile(n ? `ลายมือของงาน ${i + 1}` : 'ข้อความของงาน', key, c); }), mine().map((b, i) => tile(`รูปที่ใส่เอง ${i + 1}`, 'me:' + b.id, h('img', { src: ownUrl(b), alt: '' }))), tile('ไม่ใส่รูป', '', h('span.slp-no', 'ไม่ใส่รูป'))),
      now ? h('label.slp-move', { hidden: !crop }, h('span', 'เลื่อนรูป'), y) : '', now.startsWith('me:') ? h('button.qchip.slp-del', { type: 'button', onclick: dropBg }, 'ลบรูปนี้') : ''];
    },
    sticker: () => [look.st[sel] ? h('div.slp-row.slp-edit', chip('เล็กลง', false, () => tweak(s => { s.s = Math.max(.6, s.s - .2); })), chip('ใหญ่ขึ้น', false, () => tweak(s => { s.s = Math.min(2.4, s.s + .2); })), chip('หมุน', false, () => tweak(s => { s.r = s.r >= 40 ? -40 : s.r + 16; })), chip('เอาออก', false, drop)) : h('p.slp-hint', look.st.length ? 'แตะชิ้นบนการ์ดเพื่อปรับขนาดหรือเอาออก' : 'แตะเพื่อติด แล้วลากบนการ์ดได้เลย'),
      h('div.slp-row.slp-scroll', Object.entries(STAMPS).map(([n, c]) => h('button.slp-stamp', { type: 'button', 'aria-label': 'ตรา ' + n, onclick: () => add('t', n) }, h('span', { style: { color: c, borderColor: c, background: '#fff' } }, n))), Object.entries(STICKERS).map(([k, [n, c]]) => h('button.slp-pick', { type: 'button', 'aria-label': 'สติกเกอร์' + n, title: n, style: { background: c }, onclick: () => add('i', k), html: ic(k) })))],
    msg: () => {
      const m = h('textarea.field.short', { id: 'slp-msg', maxlength: MAX_MSG, rows: 2 }), n = h('input.field', { id: 'slp-name', maxlength: MAX_NAME, autocomplete: 'off' }), to = h('input.field', { id: 'slp-to', maxlength: MAX_NAME, autocomplete: 'off' }); m.value = look.m; n.value = look.n; to.value = look.to;
      const typed = (el, k) => el.addEventListener('input', () => { look[k] = el.value; stale(); clearTimeout(typing); typing = setTimeout(() => { typing = 0; paint(); }, 220); }); typed(m, 'm'); typed(n, 'n'); typed(to, 'to');
      const name = String(S().prefs.display_name || '').trim().slice(0, MAX_NAME), use = name && h('button.qchip', { type: 'button', hidden: !!look.n, onclick: () => { n.value = look.n = name; n.dispatchEvent(new Event('input')); use.hidden = true; } }, `ใส่ชื่อ ${name}`);
      if (use) n.addEventListener('input', () => { use.hidden = !!n.value; });
      return [h('div.slp-who', look.f !== 'slip' && floatLabel(to, 'ถึง'), floatLabel(n, 'จาก')), use || '', floatLabel(m, 'ข้อความถึงเพื่อน'), counter(m)];
    },
    what: () => {
      const ids = chosen(), toggle = x => { const i = ids.indexOf(x); if (i < 0 && ids.length >= MAX_PIC) return toast(`ใส่ได้ ${MAX_PIC} รูปต่อใบ`); look.pics = i < 0 ? [...ids, x] : ids.filter(v => v !== x); paint(); controls(); };
      const flags = [words && chip('รายละเอียด', look.text, () => { look.text = !look.text; paint(); controls(); }), t.place && chip('สถานที่', look.place, () => { look.place = !look.place; paint(); controls(); })].filter(Boolean);
      return [flags.length ? h('div.slp-row', { role: 'group', 'aria-label': 'ข้อมูลบนการ์ด' }, flags) : '',
        pics.length ? h('div.slp-row.slp-scroll', pics.map((n, i) => { const el = h('button.slp-ph', { type: 'button', 'aria-label': n.kind === 'image' ? `รูปที่ ${i + 1}` : `ลายมือหรือหน้าในสมุด ชิ้นที่ ${i + 1}`, 'aria-pressed': String(ids.includes(n.id)), onclick: () => toggle(n.id) }, h('i', { html: ic('check') }));
          if (n.kind === 'image') el.prepend(h('img', { src: urlOf(n, true), alt: '' })); else shotOf(n).then(c => { if (c) { const v = h('canvas', { width: 128, height: 128 }), k = Math.min(128 / c.width, 128 / c.height), q = v.getContext('2d'); q.fillStyle = '#fff'; q.fillRect(0, 0, 128, 128); q.drawImage(c, (128 - c.width * k) / 2, (128 - c.height * k) / 2, c.width * k, c.height * k); el.prepend(v); } }); return el; })) : '',
        !flags.length && !pics.length ? h('p.slp-hint', 'งานนี้ยังไม่มีรายละเอียดหรือรูปให้เลือก') : '', waiting ? h('p.slp-hint', 'บางรูปยังโหลดไม่เสร็จ เปิดการ์ดใหม่อีกครั้งเมื่อโหลดครบ') : ''];
    },
  };
  function controls() {
    // 0.99.7 วาดแผงใหม่แล้วโฟกัสกลับมาที่ปุ่มเดิม (เดิมกดเลือกสีด้วยแป้นพิมพ์แล้วหลุดไปต้นหน้า)
    const was = document.activeElement, box = [tabs, panel].find(x => x.contains(was) && was.matches('button')), nameOf = b => b.getAttribute('aria-label') || b.textContent, key = box && nameOf(was);
    tabs.replaceChildren(...[['form', 'แบบ'], ['bg', 'รูป'], ['msg', 'ข้อความ'], ['sticker', 'สติกเกอร์'], ['what', 'เนื้อหา']].map(([k, n]) => h('button', { type: 'button', 'data-k': k, 'aria-pressed': String(tab === k), onclick: () => { tab = k; controls(); } }, n)));
    const keepX = panel.querySelector('.slp-scroll:not(.slp-forms)')?.scrollLeft || 0, same = panel.dataset.k === tab; panel.dataset.k = tab; panel.replaceChildren(...PANELS[tab]()); if (same && keepX) { const r = panel.querySelector('.slp-scroll:not(.slp-forms)'); if (r) r.scrollLeft = keepX; }
    if (tab === 'form') { const r = panel.querySelector('.slp-forms'), e = r?.querySelector('[aria-pressed="true"]'); if (e) r.scrollLeft = e.offsetLeft - r.offsetLeft - (r.clientWidth - e.offsetWidth) / 2; }
    if (box) [...box.querySelectorAll('button')].find(b => nameOf(b) === key)?.focus({ preventScroll: true });
  }

  async function save(f) {
    const url = URL.createObjectURL(f); setTimeout(() => URL.revokeObjectURL(url), 300_000);
    if (isNative) { (await import('./add.js')).viewPhoto(url, 'การ์ดงาน'); return toast('แคปหน้าจอนี้แล้วส่งให้เพื่อนได้เลย'); } // ตัวแอปแอนดรอยด์รุ่นนี้ยังบันทึก/ส่งไฟล์ออกเองไม่ได้
    const a = h('a', { href: url, download: f.name }); document.body.append(a); a.click(); a.remove(); toast('บันทึกรูปแล้ว');
  }
  const ready = async () => { if (typing) { clearTimeout(typing); typing = 0; paint(); } if (!file) await painting; const f = file || await build(); if (!f) toast('ทำรูปไม่สำเร็จ ลองใหม่อีกครั้ง'); return f; };
  async function send() {
    const f = await ready(); if (!f) return;
    try { await navigator.share({ files: [f] }); } // ส่งเฉพาะรูป: บางแอปพอมีข้อความแนบมาด้วยจะทิ้งรูป
    catch (e) { if (e?.name === 'AbortError') return; if (e?.name === 'NotAllowedError' && !denied) { denied = true; return toast('รูปพร้อมแล้ว แตะแชร์อีกครั้ง'); } save(f); }
  }
  const saveBtn = h('button.btn' + (canSend ? '.ghost' : '.primary'), { id: 'slp-save', type: 'button', onclick: async () => { const f = await ready(); if (f) save(f); } }, 'บันทึกรูป');
  openModal({ title: 'การ์ดงาน', body: h('div.slp', track, h('div.slp-side', tabs, panel)),
    foot: canSend ? [saveBtn, h('button.btn.primary', { id: 'slp-share', type: 'button', onclick: send }, 'แชร์')] : saveBtn,
    onClose: () => { closed = true; clearTimeout(timer); clearTimeout(typing); clearTimeout(siblings); clearTimeout(settle); cancelAnimationFrame(tilt); cancelAnimationFrame(frame); cancelAnimationFrame(slide); keep(); urls.forEach(u => URL.revokeObjectURL(u)); for (const p of new Set([...shots.values(), ...bgs.values()])) p.then(b => b?.close?.()); } });
  slides[look.f].append(paper); slides[look.f].classList.add('on'); controls(); go(look.f); paint();
}
