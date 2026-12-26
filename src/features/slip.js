// 0.93 สลิปงาน → 0.99.37 การ์ดงาน (เจ้าของ: "ส่งงานที่เราโน้ตไปให้เพื่อนที่ไม่ใช้แอป … เป็นรูปที่เราใส่ แล้วเนื้อหาอยู่ในรูป ไม่ก็อยู่ตรงกลาง รูปอยู่บน")
//   งาน → รูปใบเดียว ส่งในไลน์/ไอจีได้เลย · ไฟล์นี้ = หน้าแต่ง · ตัววาดอยู่ที่ slipdraw.js (เห็นอย่างไรได้อย่างนั้น)
//   ไม่ใส่ชื่อ โรงเรียน ห้อง หรือรูปเจ้าของให้เอง · รูปวาดในเครื่อง ไม่อัปโหลดไปไหน (รูปที่ใส่เองก็เก็บในเครื่องนี้เท่านั้น)
import { tr, trText, sp } from '../i18n.js';
import { h, ic, toast, openModal, floatLabel, counter, nameOf } from '../ui/kit.js';
import { app, S, subj, task, notesOf, urlOf } from './shared.js';
import { LOOKS, COLORS, PATTERNS, STICKERS, STAMPS, PENS, penOf, W, MAX_ST, MAX_PIC, MAX_MSG, MAX_NAME, MAX_BG, lookFor, keepLook, colorsOf, fadeColor, stageOf, slipDue, dueParts, slipType, cardHead, dueLine, timePlace } from '../domain/slip.js';
import { layoutCard, cardFonts, paintSticker, stickerSize } from './slipdraw.js';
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
  const now = new Date(), made = tr`ทำสลิป ${now.getDate()} ${MONTH_SHORT[now.getMonth()]} ${String(beYear(now.getFullYear())).slice(-2)}`;
  const notes = notesOf(id), look = lookFor(S().prefs.slip, id), shots = new Map(), bgs = new Map(), fades = new Map();
  const words = [t.description, ...notes.filter(n => n.kind === 'text').map(n => n.text)].map(v => String(v || '').trim()).filter(Boolean).join('\n\n');
  const pageOf = n => S().pages.find(p => p.id === n.page_id), blank = p => !['strokes', 'texts', 'imgs', 'shapes', 'lines'].some(k => p[k]?.length) || (isInkPage(p) && !p.strokes.length && !p.imgs?.length && !p.shapes?.length);
  const all = notes.filter(n => n.kind === 'image' || (n.kind === 'page' && pageOf(n))), pics = all.filter(n => n.kind === 'image' ? n.blob : !pageOf(n).need_body && !blank(pageOf(n))), waiting = all.some(n => n.kind === 'image' ? !n.blob : pageOf(n).need_body);
  const first = [pics.find(n => n.kind === 'image'), pics.find(n => n.kind === 'page')].filter(Boolean).map(n => n.id);
  const chosen = () => (look.pics || first.filter(x => look.f === 'slip' || 'n:' + x !== bgKey())).filter(x => pics.some(n => n.id === x));
  const shotOf = n => { if (!shots.has(n.id)) shots.set(n.id, (n.kind === 'image' ? loadBitmap(n.blob) : pageShot(pageOf(n))).catch(() => null)); return shots.get(n.id); };

  const view = h('canvas', { role: 'img', 'aria-label': tr`ตัวอย่างการ์ดงาน` }), base = document.createElement('canvas'), layer = h('div.slp-layer'), paper = h('div.slp-paper', view, layer), panel = h('div.slp-panel'), tabs = h('div.slp-tabs', { role: 'group', 'aria-label': tr`ตกแต่งการ์ด` });
  let tab = 'form', sel = -1, run = 0, pickNo = 0, rev = 0, file = null, painting = null, typing = 0, timer = 0, frame = 0, slide = 0, closed = false, hasPhoto = false, crop = false, denied = false, spots = [];
  const canSend = (() => { try { return !!navigator.canShare?.({ files: [new File(['x'], 'x.png', { type: 'image/png' })] }); } catch { return false; } })();

  const stamp = () => { const k = view.getContext('2d'); k.drawImage(base, 0, 0); for (const s of look.st) paintSticker(k, s, view.height); };
  /** ตัวอย่างบนจอคือรูปที่จะส่ง → แก้อะไรก็วาดใหม่ แล้วเตรียมไฟล์ไว้ล่วงหน้า (แชร์ต้องเริ่มจากการแตะทันที) */
  const paint = () => painting = draw();
  /** รูปของการ์ด: ที่เลือกเอง → รูปของงานนี้ → ไม่มีรูป (ไม่หยิบรูปที่เคยใส่ในงานอื่นมาให้) */
  const mine = () => (Array.isArray(S().prefs.slip_bg) ? S().prefs.slip_bg : []).filter(b => b?.id && b.blob instanceof Blob);
  const photos = () => [...pics.filter(n => n.kind === 'image').map(n => 'n:' + n.id), ...mine().map(b => 'me:' + b.id)];
  const bgKey = () => look.bg === 'none' ? '' : photos().includes(look.bg) ? look.bg : photos().find(k => k.startsWith('n:')) || '';
  /** → ภาพ (null = ไม่มี/เปิดไม่ได้) · จำสีที่รูปจางลงไปหาไว้ใน fades */
  function bgOf(key) {
    if (!key) return null;
    if (!bgs.has(key)) { const id = key.slice(key.indexOf(':') + 1), got = key.startsWith('n:') ? shotOf(pics.find(n => n.id === id)) : loadBitmap(mine().find(b => b.id === id).blob);
      bgs.set(key, got.then(bmp => { if (bmp) { const n = 24, c = document.createElement('canvas'); c.width = c.height = n; const q = c.getContext('2d', { willReadFrequently: true }); q.fillStyle = '#fff'; q.fillRect(0, 0, n, n); q.drawImage(bmp, 0, 0, n, n); fades.set(key, fadeColor(q.getImageData(0, 0, n, n).data, n)); } return bmp; }).catch(() => null)); }
    return bgs.get(key);
  }
  const top = cardHead(t, nameOf(subj(t.subject_id)));
  const model = (l, key) => ({ head: top.head, detail: top.detail, when: dueLine(t, top.head), title: t.title, subject: nameOf(subj(t.subject_id)), type: slipType(t), due: slipDue(t), parts: dueParts(t, top.head), look: l, colors: colorsOf(l, fades.get(key)), own: key.startsWith('me:'), made, text: l.text ? words : '', msg: l.m.trim(), to: l.to.trim(), from: l.n.trim(), pics: [],
    place: l.place && t.place ? (/^\d/.test(t.place) ? tr`ห้อง ` : '') + t.place : '', get at() { return timePlace(t, this.place); }, get rows() { return [this.place && [tr`สถานที่`, this.place], this.from && [tr`จาก`, this.from]].filter(Boolean); } });
  async function draw() {
    const my = ++run; stale(); const key = look.f === 'slip' ? '' : bgKey();
    const [pic, back] = await Promise.all([Promise.all(chosen().map(x => shotOf(pics.find(n => n.id === x)))), bgOf(key), cardFonts(model(look, key))]);
    if (my !== run || closed) return;
    const m = model(look, key), k = base.getContext('2d'); m.pics = pic.filter(Boolean); hasPhoto = !!pic.length || !!back;
    const l = layoutCard(k, m, back); base.width = view.width = W; base.height = view.height = l.H; spots = l.spots; paper.style.setProperty('--ar', W / l.H); l.draw(k); stamp(); handles(); soon(); follow();
    const [lt, dk] = stageOf(l.desk ? ['', l.desk] : m.colors), sheet = paper.closest('.modal'); sheet?.style.setProperty('--st-l', lt); sheet?.style.setProperty('--st-d', dk); // ฉากหลังตามสีการ์ด
    crop = !!l.crop; const mv = panel.querySelector('.slp-move'); if (mv) mv.hidden = !crop;
    panel.querySelectorAll('.slp-c.pc').forEach(e => { e.style.background = fades.get(key) || COLORS.black[1]; });
  }
  /** กำลังพิมพ์ = เลื่อนการ์ดไปตรงที่ข้อความอยู่ (แป้นพิมพ์ขึ้นแล้วเห็นการ์ดไม่ทั้งใบ) */
  const follow = () => { const v = paper.parentElement; if (v && tab === 'msg' && panel.contains(document.activeElement)) v.scrollTop = (v.scrollHeight - v.clientHeight) * (look.f === 'full' && look.at === 'mid' ? .55 : 1); };
  panel.addEventListener('focusin', () => setTimeout(follow, 380));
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
      const el = h('button.slp-st', { type: 'button', 'aria-label': tr`${s.i ? tr`สติกเกอร์` + sp + STICKERS[s.i][0] : tr`ตรา ` + trText(s.t)} ลากเพื่อย้าย`, 'aria-pressed': String(i === sel), style: { ...at(), width: w / W * 100 + '%', height: hh / H * 100 + '%', rotate: s.r + 'deg' } });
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
    if (look.st.length >= MAX_ST) return toast(tr`ติดได้ ${MAX_ST} ชิ้นต่อใบ`);
    // ลงที่ว่างก่อน (ตรายางชอบบรรทัดเวลา) · เต็มแล้ว = ตรงที่กำลังมองอยู่ เยื้องกันไม่ทับชิ้นก่อน
    const n = look.st.length, scr = paper.parentElement, mid = (scr.scrollTop + scr.clientHeight * .4) * W / paper.clientWidth, order = kind === 't' && spots.length > 3 ? [spots[1], spots[0], ...spots.slice(2)] : spots;
    const [x, y] = order.find(([a, b]) => look.st.every(s => Math.hypot(s.x - a, s.y - b) > 130)) || [[860, 640, 420, 220][n % 4], Math.round(Math.min(view.height - 120, Math.max(130, mid + (n % 3) * 90)))];
    look.st.push({ [kind]: v, x, y: Math.round(y), s: kind === 't' ? .8 : 1, r: n % 2 ? 8 : -8 }); sel = n; redo(); controls(); layer.children[n]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  const drop = () => { if (sel < 0) return; look.st.splice(sel, 1); sel = -1; redo(); controls(); };
  const tweak = fn => { const s = look.st[sel]; if (!s) return; fn(s); redo(); };

  const chip = (label, on, fn) => h('button.qchip', { type: 'button', 'aria-pressed': String(on), onclick: fn }, label);
  const pens = () => h('div.slp-row.slp-scroll', { role: 'group', 'aria-label': tr`สีปากกา` }, Object.entries(PENS).map(([k, [n, c]]) => h('button.slp-c', { type: 'button', 'aria-label': n, title: n, 'aria-pressed': String(penOf(look.c) === PENS[k]), style: { background: c }, onclick: () => { look.c = k; paint(); controls(); } })));
  const swatches = () => h('div.slp-row.slp-scroll', { role: 'group', 'aria-label': tr`สีการ์ด` }, [...(['slip', 'pop'].includes(look.f) ? [] : ['photo']), ...Object.keys(COLORS)].map(k => { const auto = k === 'photo', [n, main] = colorsOf({ ...look, c: k }, fades.get(bgKey())), on = look.c === k || (['slip', 'pop'].includes(look.f) && look.c === 'photo' && k === 'blue');
    return h('button.slp-c' + (auto ? '.pc' : k === 'white' ? '.wh' : ''), { type: 'button', 'aria-label': auto ? tr`สีตามรูป` : n, title: auto ? tr`สีตามรูป` : n, 'aria-pressed': String(on), style: { background: main }, onclick: () => { look.c = k; paint(); controls(); }, html: auto ? ic('img') : '' }); }));
  /** ตัวอย่างเล็กของแต่ละแบบ: งานจริง รูปจริง (ตัดรายละเอียดออก จะได้เห็นทั้งใบ) */
  async function thumb(c, f, at) {
    const l0 = { ...look, f, at: at || look.at, st: [], text: false, m: '', n: '', to: '', place: false }, key = f === 'slip' ? '' : bgKey(); const [back] = await Promise.all([bgOf(key), cardFonts(model(l0, key))]); if (closed || !c.isConnected) return;
    const k = c.getContext('2d'), l = layoutCard(k, model(l0, key), back), z = 280 / W; c.width = 280; c.height = Math.round(l.H * z); k.scale(z, z); l.draw(k);
  }
  const turn = async () => { controls(); await paint(); paper.parentElement.scrollTop = 0; };
  const urls = new Map(), ownUrl = b => { if (!urls.has(b.id)) urls.set(b.id, URL.createObjectURL(b.blob)); return urls.get(b.id); };
  const useBg = key => { look.bg = key; paint(); controls(); };
  async function addBg() {
    const f = await pickImage(); if (!f || closed) return; let got; try { got = await prepareImage(f); URL.revokeObjectURL(got.url); } catch (e) { return toast(e.message || tr`เปิดรูปนี้ไม่ได้ ลองรูปอื่น`); }
    const one = { id: now.getTime().toString(36) + Math.random().toString(36).slice(2, 7), blob: got.blob };
    try { await app.store.setPref('slip_bg', [one, ...mine()].slice(0, MAX_BG), false); } catch { return toast(tr`เก็บรูปไม่ได้ พื้นที่ในเครื่องอาจเต็ม`); }
    if (!closed) useBg('me:' + one.id);
  }
  async function dropBg() { const id = bgKey().slice(3); await app.store.setPref('slip_bg', mine().filter(b => b.id !== id), false).catch(() => {}); useBg(''); toast(tr`ลบรูปแล้ว`); }

  const PANELS = {
    form: () => [h('div.slp-forms.slp-scroll', { role: 'group', 'aria-label': tr`แบบการ์ด` }, LOOKS.map(([f, at, n]) => { const c = h('canvas', { width: 1, height: 1, 'aria-hidden': 'true' }), on = look.f === f && (!at || look.at === at); thumb(c, f, at); return h('button', { type: 'button', 'aria-pressed': String(on), onclick: () => { if (on) return; look.f = f; if (at) look.at = at; turn(); } }, h('i', c), h('span', n)); }))],
    color: () => [look.f === 'book' ? pens() : swatches(), look.f === 'slip' ? h('div.slp-row.slp-scroll', { role: 'group', 'aria-label': tr`ลายหัวสลิป` }, Object.entries(PATTERNS).map(([k, n]) => chip(n, look.p === k, () => { look.p = k; paint(); controls(); }))) : ''],
    bg: () => {
      if (look.f === 'slip') return [h('p.slp-hint', tr`สลิปไม่มีรูปพื้นหลัง เลือกแบบอื่นก่อน แล้วใส่รูปได้เลย`)];
      const now = bgKey(), tile = (label, key, inner) => h('button.slp-bg', { type: 'button', 'aria-label': label, title: label, 'aria-pressed': String(now === key), onclick: () => useBg(key || 'none') }, inner), y = h('input', { type: 'range', id: 'slp-fy', min: 0, max: 100, step: 1, value: look.fy, 'aria-label': tr`เลื่อนรูป` });
      y.oninput = () => { look.fy = +y.value; stale(); cancelAnimationFrame(slide); slide = requestAnimationFrame(paint); };
      return [h('div.slp-row.slp-scroll', { role: 'group', 'aria-label': tr`รูปของการ์ด` }, h('button.slp-bg.add', { id: 'slp-bg-add', type: 'button', onclick: addBg }, h('span', { html: ic('img') }), tr`ใส่รูป`),
        pics.filter(n => n.kind === 'image').map((n, i) => tile(tr`รูปของงาน ${i + 1}`, 'n:' + n.id, h('img', { src: urlOf(n, true), alt: '' }))), mine().map((b, i) => tile(tr`รูปที่ใส่เอง ${i + 1}`, 'me:' + b.id, h('img', { src: ownUrl(b), alt: '' }))), tile(tr`ไม่ใส่รูป`, '', h('span.slp-no', tr`ไม่ใส่รูป`))),
      now ? h('label.slp-move', { hidden: !crop }, h('span', tr`เลื่อนรูป`), y) : '', now.startsWith('me:') ? h('button.qchip.slp-del', { type: 'button', onclick: dropBg }, tr`ลบรูปนี้`) : ''];
    },
    sticker: () => [look.st[sel] ? h('div.slp-row.slp-edit', chip(tr`เล็กลง`, false, () => tweak(s => { s.s = Math.max(.6, s.s - .2); })), chip(tr`ใหญ่ขึ้น`, false, () => tweak(s => { s.s = Math.min(2.4, s.s + .2); })), chip(tr`หมุน`, false, () => tweak(s => { s.r = s.r >= 40 ? -40 : s.r + 16; })), chip(tr`เอาออก`, false, drop)) : h('p.slp-hint', look.st.length ? tr`แตะชิ้นบนการ์ดเพื่อปรับขนาดหรือเอาออก` : tr`แตะเพื่อติด แล้วลากบนการ์ดได้เลย`),
      h('div.slp-row.slp-scroll', Object.entries(STAMPS).map(([n, c]) => h('button.slp-stamp', { type: 'button', 'aria-label': tr`ตรา ` + trText(n), onclick: () => add('t', n) }, h('span', { style: { color: c, borderColor: c, background: '#fff' } }, trText(n)))), Object.entries(STICKERS).map(([k, [n, c]]) => h('button.slp-pick', { type: 'button', 'aria-label': tr`สติกเกอร์` + sp + n, title: n, style: { background: c }, onclick: () => add('i', k), html: ic(k) })))],
    msg: () => {
      const m = h('textarea.field.short', { id: 'slp-msg', maxlength: MAX_MSG, rows: 2 }), n = h('input.field', { id: 'slp-name', maxlength: MAX_NAME, autocomplete: 'off' }), to = h('input.field', { id: 'slp-to', maxlength: MAX_NAME, autocomplete: 'off' }); m.value = look.m; n.value = look.n; to.value = look.to;
      const typed = (el, k) => el.addEventListener('input', () => { look[k] = el.value; stale(); clearTimeout(typing); typing = setTimeout(() => { typing = 0; paint(); }, 220); }); typed(m, 'm'); typed(n, 'n'); typed(to, 'to');
      const name = String(S().prefs.display_name || '').trim().slice(0, MAX_NAME), use = name && h('button.qchip', { type: 'button', hidden: !!look.n, onclick: () => { n.value = look.n = name; n.dispatchEvent(new Event('input')); use.hidden = true; } }, tr`ใส่ชื่อ ${name}`);
      if (use) n.addEventListener('input', () => { use.hidden = !!n.value; });
      return [h('div.slp-who', look.f !== 'slip' && floatLabel(to, tr`ถึง`), floatLabel(n, tr`จาก`)), use || '', floatLabel(m, tr`ข้อความถึงเพื่อน`), counter(m)];
    },
    what: () => {
      const ids = chosen(), toggle = x => { const i = ids.indexOf(x); if (i < 0 && ids.length >= MAX_PIC) return toast(tr`ใส่ได้ ${MAX_PIC} รูปต่อใบ`); look.pics = i < 0 ? [...ids, x] : ids.filter(v => v !== x); paint(); controls(); };
      const flags = [words && chip(tr`รายละเอียด`, look.text, () => { look.text = !look.text; paint(); controls(); }), t.place && chip(tr`สถานที่`, look.place, () => { look.place = !look.place; paint(); controls(); })].filter(Boolean);
      return [flags.length ? h('div.slp-row', { role: 'group', 'aria-label': tr`ข้อมูลบนการ์ด` }, flags) : '',
        pics.length ? h('div.slp-row.slp-scroll', pics.map((n, i) => { const el = h('button.slp-ph', { type: 'button', 'aria-label': n.kind === 'image' ? tr`รูปที่ ${i + 1}` : tr`ลายมือหรือหน้าในสมุด ชิ้นที่ ${i + 1}`, 'aria-pressed': String(ids.includes(n.id)), onclick: () => toggle(n.id) }, h('i', { html: ic('check') }));
          if (n.kind === 'image') el.prepend(h('img', { src: urlOf(n, true), alt: '' })); else shotOf(n).then(c => { if (c) { const v = h('canvas', { width: 128, height: 128 }), k = Math.min(128 / c.width, 128 / c.height), q = v.getContext('2d'); q.fillStyle = '#fff'; q.fillRect(0, 0, 128, 128); q.drawImage(c, (128 - c.width * k) / 2, (128 - c.height * k) / 2, c.width * k, c.height * k); el.prepend(v); } }); return el; })) : '',
        !flags.length && !pics.length ? h('p.slp-hint', tr`งานนี้ยังไม่มีรายละเอียดหรือรูปให้เลือก`) : '', waiting ? h('p.slp-hint', tr`บางรูปยังโหลดไม่เสร็จ เปิดการ์ดใหม่อีกครั้งเมื่อโหลดครบ`) : ''];
    },
  };
  // ไม่มีอะไรให้เลือก = ไม่ต้องมีปุ่มเนื้อหา
  const TOOLS = [['form', 'layout', tr`แบบ`], ['color', 'palette', tr`สี`], ['bg', 'img', tr`รูป`], ['msg', 'chat', tr`ข้อความ`], ['sticker', 'star', tr`สติกเกอร์`], (words || t.place || pics.length || waiting) && ['what', 'notebook', tr`เนื้อหา`]].filter(Boolean);
  function controls() {
    // 0.99.7 วาดแผงใหม่แล้วโฟกัสกลับมาที่ปุ่มเดิม (เดิมกดเลือกสีด้วยแป้นพิมพ์แล้วหลุดไปต้นหน้า)
    const was = document.activeElement, box = [tabs, panel].find(x => x.contains(was) && was.matches('button')), nameOf = b => b.getAttribute('aria-label') || b.textContent, key = box && nameOf(was);
    tabs.replaceChildren(...TOOLS.map(([k, icon, n]) => h('button', { type: 'button', 'data-k': k, 'aria-pressed': String(tab === k), onclick: () => { tab = k; controls(); } }, h('i', { html: ic(icon) }), n)));
    const keepX = panel.querySelector('.slp-scroll')?.scrollLeft || 0, same = panel.dataset.k === tab; panel.dataset.k = tab; panel.replaceChildren(...PANELS[tab]()); if (same && keepX) { const r = panel.querySelector('.slp-scroll'); if (r) r.scrollLeft = keepX; }
    const row = panel.querySelector('.slp-forms'), pick = row?.querySelector('[aria-pressed="true"]'); // แบบที่เลือกอยู่ต้องเห็นเต็มใบ
    if (pick) { const a = row.getBoundingClientRect(), b = pick.getBoundingClientRect(); if (b.right > a.right - 16) row.scrollLeft += b.right - a.right + 40; else if (b.left < a.left + 16) row.scrollLeft += b.left - a.left - 40; }
    if (box) [...box.querySelectorAll('button')].find(b => nameOf(b) === key)?.focus({ preventScroll: true });
  }

  async function save(f) {
    const url = URL.createObjectURL(f); setTimeout(() => URL.revokeObjectURL(url), 300_000);
    if (isNative) { (await import('./add.js')).viewPhoto(url, tr`การ์ดงาน`); return toast(tr`แคปหน้าจอนี้แล้วส่งให้เพื่อนได้เลย`); } // ตัวแอปแอนดรอยด์รุ่นนี้ยังบันทึก/ส่งไฟล์ออกเองไม่ได้
    const a = h('a', { href: url, download: f.name }); document.body.append(a); a.click(); a.remove(); toast(tr`บันทึกรูปแล้ว`);
  }
  const ready = async () => { if (typing) { clearTimeout(typing); typing = 0; paint(); } if (!file) await painting; const f = file || await build(); if (!f) toast(tr`ทำรูปไม่สำเร็จ ลองใหม่อีกครั้ง`); return f; };
  async function send() {
    const f = await ready(); if (!f) return;
    try { await navigator.share({ files: [f] }); } // ส่งเฉพาะรูป: บางแอปพอมีข้อความแนบมาด้วยจะทิ้งรูป
    catch (e) { if (e?.name === 'AbortError') return; if (e?.name === 'NotAllowedError' && !denied) { denied = true; return toast(tr`รูปพร้อมแล้ว แตะแชร์อีกครั้ง`); } save(f); }
  }
  const saveBtn = h('button.btn' + (canSend ? '.ghost' : '.primary'), { id: 'slp-save', type: 'button', onclick: async () => { const f = await ready(); if (f) save(f); } }, tr`บันทึกรูป`);
  openModal({ title: tr`แชร์งาน`, body: h('div.slp', h('div.slp-view', { tabindex: '0', role: 'region', 'aria-label': tr`ตัวอย่างการ์ด` }, paper), h('div.slp-side', panel, tabs)),
    foot: canSend ? [saveBtn, h('button.btn.primary', { id: 'slp-share', type: 'button', onclick: send }, tr`แชร์`)] : saveBtn,
    onClose: () => { closed = true; clearTimeout(timer); clearTimeout(typing); cancelAnimationFrame(frame); cancelAnimationFrame(slide); keep(); urls.forEach(u => URL.revokeObjectURL(u)); for (const p of new Set([...shots.values(), ...bgs.values()])) p.then(b => b?.close?.()); } });
  controls(); paint();
}
