// 0.93 สลิปงาน → 0.99.37 การ์ดงาน (เจ้าของ: "ส่งงานที่เราโน้ตไปให้เพื่อนที่ไม่ใช้แอป … อยากให้เป็นแบบจดหมาย หรือฟอร์ม หรือบัตรเชิญ … เปลี่ยนรูปพื้นหลังเองได้")
//   งาน → รูปใบเดียว ส่งในไลน์/ไอจีได้เลย · ไฟล์นี้ = หน้าแต่ง · ตัววาดอยู่ที่ slipdraw.js (เห็นอย่างไรได้อย่างนั้น)
//   ไม่ใส่ชื่อ โรงเรียน ห้อง หรือรูปเจ้าของให้เอง · รูปวาดในเครื่อง ไม่อัปโหลดไปไหน (รูปพื้นหลังก็เก็บในเครื่องนี้เท่านั้น)
import { h, ic, toast, openModal, floatLabel, counter, nameOf } from '../ui/kit.js';
import { app, S, subj, task, notesOf, urlOf } from './shared.js';
import { FORMS, FRAMES, SCENES, PHOTOS, FITS, COLORS, PATTERNS, STICKERS, STAMPS, W, MAX_ST, MAX_PIC, MAX_MSG, MAX_NAME, MAX_BG, lookFor, keepLook, frameOf, colorsOf, photoColor, slipDue, dueParts, slipType } from '../domain/slip.js';
import { layoutCard, cardFonts, paintBg, paintSticker, stickerSize } from './slipdraw.js';
import { toneOf } from '../domain/tone.js';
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
  const now = new Date(), day = [`${now.getDate()} ${MONTH_SHORT[now.getMonth()]}`, String(beYear(now.getFullYear())).slice(-2)], made = 'ทำสลิป ' + day.join(' ');
  const notes = notesOf(id), look = lookFor(S().prefs.slip, id), shots = new Map(), bgs = new Map();
  const words = [t.description, ...notes.filter(n => n.kind === 'text').map(n => n.text)].map(v => String(v || '').trim()).filter(Boolean).join('\n\n');
  const pageOf = n => S().pages.find(p => p.id === n.page_id), blank = p => !['strokes', 'texts', 'imgs', 'shapes', 'lines'].some(k => p[k]?.length) || (isInkPage(p) && !p.strokes.length && !p.imgs?.length && !p.shapes?.length);
  const all = notes.filter(n => n.kind === 'image' || (n.kind === 'page' && pageOf(n))), pics = all.filter(n => n.kind === 'image' ? n.blob : !pageOf(n).need_body && !blank(pageOf(n))), waiting = all.some(n => n.kind === 'image' ? !n.blob : pageOf(n).need_body);
  const first = [pics.find(n => n.kind === 'image'), pics.find(n => n.kind === 'page')].filter(Boolean).map(n => n.id);
  const chosen = () => (look.pics || first).filter(x => pics.some(n => n.id === x));
  const shotOf = n => { if (!shots.has(n.id)) shots.set(n.id, (n.kind === 'image' ? loadBitmap(n.blob) : pageShot(pageOf(n))).catch(() => null)); return shots.get(n.id); };

  const view = h('canvas', { role: 'img', 'aria-label': 'ตัวอย่างการ์ดงาน' }), base = document.createElement('canvas'), layer = h('div.slp-layer'), paper = h('div.slp-paper', view, layer), panel = h('div.slp-panel'), tabs = h('div.seg.slp-tabs', { role: 'group', 'aria-label': 'ตกแต่งการ์ด' });
  let tab = 'form', sel = -1, run = 0, pickNo = 0, rev = 0, file = null, painting = null, typing = 0, timer = 0, frame = 0, closed = false, denied = false, spots = [];
  const canSend = (() => { try { return !!navigator.canShare?.({ files: [new File(['x'], 'x.png', { type: 'image/png' })] }); } catch { return false; } })();

  const stamp = () => { const k = view.getContext('2d'); k.drawImage(base, 0, 0); for (const s of look.st) paintSticker(k, s, view.height); };
  /** ตัวอย่างบนจอคือรูปที่จะส่ง → แก้อะไรก็วาดใหม่ แล้วเตรียมไฟล์ไว้ล่วงหน้า (แชร์ต้องเริ่มจากการแตะทันที) */
  const paint = () => painting = draw();
  const model = () => ({ title: t.title, subject: nameOf(subj(t.subject_id)), type: slipType(t), kind: t.type, due: slipDue(t), parts: dueParts(t), look, made, day, text: look.text ? words : '', msg: look.m.trim(), to: look.to.trim(), from: look.n.trim(), pics: [],
    rows: [look.place && t.place && ['สถานที่', (/^\d/.test(t.place) ? 'ห้อง ' : '') + t.place], look.n.trim() && ['จาก', look.n.trim()]].filter(Boolean) });
  /** รูปพื้นหลัง: ที่มากับแอป หรือของผู้ใช้ · หาไม่เจอ (ใส่ไว้จากเครื่องอื่น) = ใช้พื้นสีแทน */
  const mine = () => (Array.isArray(S().prefs.slip_bg) ? S().prefs.slip_bg : []).filter(b => b?.id && b.blob instanceof Blob);
  function bgOf(key) {
    const own = key.startsWith('me:') && mine().find(b => 'me:' + b.id === key); if (!own && !Object.hasOwn(PHOTOS, key)) return null;
    if (!bgs.has(key)) bgs.set(key, (own ? loadBitmap(own.blob) : fetch(new URL(`../../assets/klang/cover-${key}.jpg`, import.meta.url)).then(r => { if (!r.ok) throw 0; return r.blob(); }).then(loadBitmap)).catch(() => { bgs.delete(key); return null; })); return bgs.get(key);
  }
  const toneFrom = bmp => { const c = document.createElement('canvas'); c.width = c.height = 32; const q = c.getContext('2d', { willReadFrequently: true }); q.drawImage(bmp, 0, 0, 32, 32); return photoColor(toneOf(q.getImageData(0, 0, 32, 32).data)); };
  async function draw() {
    const my = ++run; stale(); const m = model(), wantBg = look.bg && !SCENES[look.bg];
    const [pic, back] = await Promise.all([Promise.all(chosen().map(x => shotOf(pics.find(n => n.id === x)))), wantBg ? bgOf(look.bg) : null, cardFonts(m)]); m.pics = pic.filter(Boolean);
    if (my !== run || closed) return;
    m.look = wantBg && !back ? { ...look, bg: '' } : look;
    const k = base.getContext('2d'), l = layoutCard(k, m, back); base.width = view.width = W; base.height = view.height = l.H; spots = l.spots; paper.style.setProperty('--ar', W / l.H); l.draw(k); stamp(); handles(); soon();
  }
  const stale = () => { file = null; rev++; };
  function soon() { stale(); clearTimeout(timer); timer = setTimeout(() => { build(); keep(); }, 260); }
  function build() {
    if (file) return Promise.resolve(file);
    const my = rev, type = chosen().length || (look.bg && !SCENES[look.bg]) ? 'image/jpeg' : 'image/png'; // มีรูปถ่าย = jpg (png หลาย MB ส่งช้า)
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
  const swatches = () => h('div.slp-row', { role: 'group', 'aria-label': 'สีการ์ด' }, [...(look.pc ? ['photo'] : []), ...Object.keys(COLORS)].map(k => { const [n, main] = colorsOf({ ...look, c: k }); return h('button.slp-c' + (k === 'photo' ? '.pc' : ''), { type: 'button', 'aria-label': n, title: n, 'aria-pressed': String(look.c === k), style: { background: main }, onclick: () => { look.c = k; paint(); controls(); }, html: k === 'photo' ? ic('img') : '' }); }));
  /** ตัวอย่างเล็กของแต่ละแบบ: งานจริง สีจริง (ไม่ใส่รูปกับรายละเอียด จะได้เห็นทั้งใบ) */
  async function thumb(c, f) {
    const l0 = { ...look, f, fr: f === look.f ? look.fr : null, st: [] }, m = { ...model(), look: l0, text: '', msg: '', rows: [] }; if ([...m.title].length > 40) m.title = [...m.title].slice(0, 40).join('') + '…';
    const [back] = await Promise.all([look.bg && !SCENES[look.bg] ? bgOf(look.bg) : null, cardFonts(m)]); if (closed || !c.isConnected) return; if (!back && !SCENES[l0.bg]) l0.bg = '';
    const k = c.getContext('2d'), l = layoutCard(k, m, back), z = 240 / W; c.width = 240; c.height = Math.round(l.H * z); k.scale(z, z); l.draw(k);
  }
  /** เปลี่ยนแบบ = การ์ดพลิกใบใหม่ขึ้นมา */
  const turn = async () => { controls(); await paint(); paper.classList.remove('turn'); void paper.offsetWidth; paper.classList.add('turn'); paper.parentElement.scrollTop = 0; };
  const urls = new Map(), ownUrl = b => { if (!urls.has(b.id)) urls.set(b.id, URL.createObjectURL(b.blob)); return urls.get(b.id); };
  /** เลือกพื้นหลัง: รูป = ดึงสีจากรูปมาใช้กับการ์ดให้เลย (เปลี่ยนสีทีหลังได้) */
  async function useBg(key) {
    const my = ++pickNo, bmp = key && !SCENES[key] ? await bgOf(key) : null; if (closed || my !== pickNo) return; if (key && !SCENES[key] && !bmp) return toast('เปิดรูปนี้ไม่ได้ ลองรูปอื่น');
    look.bg = key; if (bmp) { look.pc = toneFrom(bmp); look.c = 'photo'; } else { look.pc = ''; if (look.c === 'photo') look.c = 'blue'; } paint(); controls();
  }
  async function addBg() {
    const f = await pickImage(); if (!f || closed) return; let got; try { got = await prepareImage(f); URL.revokeObjectURL(got.url); } catch (e) { return toast(e.message || 'เปิดรูปนี้ไม่ได้ ลองรูปอื่น'); }
    const one = { id: now.getTime().toString(36) + Math.random().toString(36).slice(2, 7), blob: got.blob };
    try { await app.store.setPref('slip_bg', [one, ...mine()].slice(0, MAX_BG), false); } catch { return toast('เก็บรูปไม่ได้ พื้นที่ในเครื่องอาจเต็ม'); }
    look.fit = 'show'; await useBg('me:' + one.id);
  }
  async function dropBg() { const id = look.bg.slice(3); await app.store.setPref('slip_bg', mine().filter(b => b.id !== id), false).catch(() => {}); await useBg(''); toast('ลบรูปพื้นหลังแล้ว'); }

  const PANELS = {
    form: () => [h('div.slp-forms', { role: 'group', 'aria-label': 'แบบการ์ด' }, Object.entries(FORMS).map(([k, n]) => { const c = h('canvas', { width: 1, height: 1, 'aria-hidden': 'true' }); thumb(c, k); return h('button', { type: 'button', 'aria-pressed': String(look.f === k), onclick: () => { if (look.f === k) return; look.f = k; look.fr = null; turn(); } }, h('i', c), h('span', n)); })),
      swatches(), look.f !== 'slip' && h('div.slp-row.slp-scroll', { role: 'group', 'aria-label': 'กรอบ' }, Object.entries(FRAMES).map(([k, n]) => chip(n, frameOf(look) === k, () => { look.fr = k; paint(); controls(); })))].filter(Boolean),
    bg: () => {
      const own = look.bg.startsWith('me:') && mine().some(b => 'me:' + b.id === look.bg), photo = own || Object.hasOwn(PHOTOS, look.bg);
      const tile = (label, on, fn, inner) => h('button.slp-bg', { type: 'button', 'aria-label': label, title: label, 'aria-pressed': String(on), onclick: fn }, inner);
      const drawn = (bg, p) => { const c = h('canvas', { width: 136, height: 176 }), k = c.getContext('2d'), z = bg ? 136 / W : .3; k.scale(z, z); paintBg(k, 176 / z, { ...look, f: 'letter', bg, p }, null); return c; };
      return [h('div.slp-row.slp-scroll', { role: 'group', 'aria-label': 'พื้นหลัง' }, h('button.slp-bg.add', { id: 'slp-bg-add', type: 'button', onclick: addBg }, h('span', { html: ic('img') }), 'ใส่รูปเอง'),
        mine().map((b, i) => tile(`รูปของเรา ${i + 1}`, look.bg === 'me:' + b.id, () => useBg('me:' + b.id), h('img', { src: ownUrl(b), alt: '' }))),
        Object.entries(PHOTOS).map(([k, n]) => tile(n, look.bg === k, () => useBg(k), h('img', { src: new URL(`../../assets/klang/cover-${k}.jpg`, import.meta.url).href, alt: '' }))),
        Object.entries(SCENES).map(([k, n]) => tile(n, look.bg === k, () => useBg(k), drawn(k, 'plain'))),
        Object.entries(PATTERNS).map(([k, n]) => tile(k === 'plain' ? 'สีเรียบ' : 'ลาย' + n, !look.bg && look.p === k, () => { look.p = k; useBg(''); }, drawn('', k)))),
      photo ? h('div.slp-row', { role: 'group', 'aria-label': 'วางรูปพื้นหลัง' }, Object.entries(FITS).map(([k, n]) => chip(n, look.fit === k, () => { look.fit = k; paint(); controls(); })), own ? h('button.qchip.slp-del', { type: 'button', onclick: dropBg }, 'ลบรูปนี้') : '') : '', swatches()];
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
    tabs.replaceChildren(...[['form', 'แบบ'], ['bg', 'พื้นหลัง'], ['msg', 'ข้อความ'], ['sticker', 'สติกเกอร์'], ['what', 'เนื้อหา']].map(([k, n]) => h('button', { type: 'button', 'data-k': k, 'aria-pressed': String(tab === k), onclick: () => { tab = k; controls(); } }, n)));
    const keepX = panel.querySelector('.slp-scroll')?.scrollLeft || 0, same = panel.dataset.k === tab; panel.dataset.k = tab; panel.replaceChildren(...PANELS[tab]()); if (same && keepX) { const r = panel.querySelector('.slp-scroll'); if (r) r.scrollLeft = keepX; }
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
  openModal({ title: 'การ์ดงาน', body: h('div.slp', h('div.slp-view', { tabindex: '0', role: 'region', 'aria-label': 'ตัวอย่างการ์ด' }, paper), h('div.slp-side', tabs, panel)),
    foot: canSend ? [saveBtn, h('button.btn.primary', { id: 'slp-share', type: 'button', onclick: send }, 'แชร์')] : saveBtn,
    onClose: () => { closed = true; clearTimeout(timer); clearTimeout(typing); cancelAnimationFrame(frame); keep(); urls.forEach(u => URL.revokeObjectURL(u)); for (const p of [...shots.values(), ...bgs.values()]) p.then(b => b?.close?.()); } });
  controls(); paint();
}
