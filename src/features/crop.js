// 0.53.71 ปรับรูปก่อนใช้ (โลโก้ห้อง · รูปกลุ่ม) แบบตั้งรูปโปรไฟล์ของแอปทั่วไป
//   เจ้าของ: "ให้ภาพตอนใส่รูปมันมีการปรับได้เหมือนตั้งรูปโปรไฟล์แอปต่างๆ"
//   ลากเลื่อน · ถ่างนิ้ว/แถบ/ล้อเมาส์ซูม · หมุนทีละ 90° · กรอบมุมมนเท่าโลโก้จริง → { blob 512px, small 192px, url } · ยกเลิก = null
//   ซูมออกได้จนเห็นทั้งรูป (ตราโรงเรียนยาว ๆ) ที่ว่างเติมด้วยสีขอบรูปเอง แบบเดียวกับ squareImage เดิม
import { tr } from '../i18n.js';
import { h, toast, pushBack, dropBack, onBack } from '../ui/kit.js';
import { checkFile, loadBitmap, edgeColor } from './images.js';

const svg = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I = {
  minus: svg('<path d="M5 12h14"/>'), plus: svg('<path d="M12 5v14M5 12h14"/>'),
  rot: svg('<path d="M4 12a8 8 0 1 0 2.4-5.7L4 8.5"/><path d="M4 3.5v5h5"/>'),
};
let openNow = null;
onBack(() => { if (!openNow) return false; openNow(null, true); return true; });

/** เปิดหน้าปรับรูป · คืน Promise<{ blob, small, url } | null> */
export async function cropSquare(file, { title = tr`ปรับรูป`, round = false } = {}) { // round = กรอบวงกลม (รูปโปรไฟล์คน)
  const err = checkFile(file);
  if (err) throw new Error(err);
  let bmp;
  try { bmp = await loadBitmap(file); } catch { throw new Error(tr`เปิดรูปนี้ไม่ได้ ลองรูปอื่น`); }
  const fill = edgeColor(bmp) || '#fff';
  return new Promise(resolve => build(bmp, fill, title, round, resolve));
}

function build(bmp, fill, title, round, resolve) {
  const W = bmp.width, H = bmp.height;
  let rot = 0, s = 1, cx = 0, cy = 0, V = 300, done = false; // s = พิกเซลจอต่อพิกเซลรูป · cx/cy = จุดกลางรูปห่างจากกลางกรอบ (px จอ)
  const dims = () => (rot % 180 ? [H, W] : [W, H]);
  const lim = () => { const [iw, ih] = dims(); return { min: V / Math.max(iw, ih) * 0.8, max: V / Math.min(iw, ih) * 4, cover: V / Math.min(iw, ih), whole: V / Math.max(iw, ih) * 0.88 }; };
  const clamp = () => {
    const L = lim(); s = Math.min(L.max, Math.max(L.min, s));
    const [iw, ih] = dims(), mx = Math.abs(iw * s - V) / 2, my = Math.abs(ih * s - V) / 2;
    cx = Math.min(mx, Math.max(-mx, cx)); cy = Math.min(my, Math.max(-my, cy));
  };
  // ตั้งต้นเต็มกรอบแบบแอปทั่วไป (รูปคนแนวตั้งไม่มีแถบสีข้าง ๆ) · ตราโรงเรียนยาว ๆ ซูมออกเองได้จนเห็นทั้งรูป
  const start = () => { s = lim().cover; cx = cy = 0; clamp(); };

  const cv = h('canvas.cp-cv', { 'aria-hidden': 'true' });
  const ctx = cv.getContext('2d');
  const zoom = h('input.cp-zoom', { type: 'range', min: 0, max: 1000, step: 1, 'aria-label': tr`ซูม` });
  const toSlider = () => { const L = lim(); zoom.value = Math.round(Math.log(s / L.min) / Math.log(L.max / L.min) * 1000); };
  const fromSlider = () => { const L = lim(); s = L.min * Math.pow(L.max / L.min, zoom.value / 1000); };
  const stage = h('div.cp-stage', { role: 'img', tabindex: 0, 'aria-label': tr`ตัวอย่างรูป ลากเพื่อเลื่อน ใช้ลูกศรเลื่อน กดบวกลบเพื่อซูม` }, cv);

  function paint() {
    const r = stage.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 3);
    if (!r.width) return;
    if (cv.width !== Math.round(r.width * dpr) || cv.height !== Math.round(r.height * dpr)) { cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); }
    const w = r.width, hh = r.height, ox = w / 2, oy = hh / 2, rad = round ? V / 2 : V * 0.3;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, hh);
    const win = () => { ctx.beginPath(); ctx.roundRect(ox - V / 2, oy - V / 2, V, V, rad); };
    win(); ctx.fillStyle = fill; ctx.fill(); // ที่ว่างในกรอบ = สีขอบรูป (ตรงกับรูปที่ได้จริง)
    ctx.save(); ctx.translate(ox + cx, oy + cy); ctx.rotate(rot * Math.PI / 180);
    ctx.drawImage(bmp, -W * s / 2, -H * s / 2, W * s, H * s); ctx.restore();
    // นอกกรอบมืดลง · เส้นกรอบขาว
    ctx.beginPath(); ctx.rect(0, 0, w, hh); ctx.roundRect(ox - V / 2, oy - V / 2, V, V, rad);
    ctx.fillStyle = 'rgba(8,14,34,.62)'; ctx.fill('evenodd');
    win(); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.stroke();
  }
  const layout = () => {
    const r = stage.getBoundingClientRect(), old = V; V = Math.max(160, Math.min(r.width - 48, r.height - 48, 420));
    const k = V / old; s *= k; cx *= k; cy *= k; // หมุนจอ/ปรับขนาด = กรอบเดิม ภาพเดิม แค่ย่อขยายตาม
    clamp(); toSlider(); paint();
  };

  // ---- ลาก / ถ่างนิ้ว ----
  const pts = new Map(); let last = null;
  const gesture = () => { const p = [...pts.values()]; return p.length > 1 ? { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2, d: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) } : { ...p[0], d: 0 }; };
  stage.onpointerdown = e => { stage.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); last = gesture(); };
  stage.onpointermove = e => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture();
    if (last && pts.size > 1 && last.d && g.d) { const k = g.d / last.d; s *= k; cx *= k; cy *= k; }
    if (last) { cx += g.x - last.x; cy += g.y - last.y; }
    last = g; clamp(); toSlider(); paint();
  };
  const up = e => { pts.delete(e.pointerId); last = pts.size ? gesture() : null; };
  stage.onpointerup = up; stage.onpointercancel = up;
  stage.onwheel = e => { e.preventDefault(); const k = Math.exp(-e.deltaY / 400); s *= k; cx *= k; cy *= k; clamp(); toSlider(); paint(); };
  const nudge = (k, dx = 0, dy = 0) => { s *= k; cx = cx * k + dx; cy = cy * k + dy; clamp(); toSlider(); paint(); };
  stage.onkeydown = e => {
    const m = { ArrowLeft: [1, -12, 0], ArrowRight: [1, 12, 0], ArrowUp: [1, 0, -12], ArrowDown: [1, 0, 12], '+': [1.1], '=': [1.1], '-': [1 / 1.1] }[e.key];
    if (m) { e.preventDefault(); nudge(...m); }
  };
  zoom.oninput = () => { const was = s; fromSlider(); const k = s / was; cx *= k; cy *= k; clamp(); paint(); };

  // ---- ผลลัพธ์ ----
  const render = (N, q) => {
    const c = document.createElement('canvas'); c.width = c.height = N;
    const x = c.getContext('2d'), k = N / V;
    x.fillStyle = fill; x.fillRect(0, 0, N, N);
    x.imageSmoothingQuality = 'high';
    x.translate(N / 2 + cx * k, N / 2 + cy * k); x.rotate(rot * Math.PI / 180);
    x.drawImage(bmp, -W * s * k / 2, -H * s * k / 2, W * s * k, H * s * k);
    return new Promise((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error(tr`ย่อรูปไม่สำเร็จ`))), 'image/jpeg', q));
  };
  const ok = h('button.btn.primary.cp-ok', { type: 'button', onclick: async () => {
    ok.disabled = true;
    try {
      const blob = await render(512, 0.88), small = await render(192, 0.82).catch(() => null);
      close({ blob, small, url: URL.createObjectURL(blob) });
    } catch (e) { ok.disabled = false; toast(e.message || tr`ทำรูปไม่สำเร็จ`); }
  } }, tr`ใช้รูปนี้`);
  const tool = (label, icon, fn) => h('button.cp-tool', { type: 'button', 'aria-label': label, onclick: fn, html: icon });

  const root = h('div.cp', { role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    h('div.cp-top', h('button.cp-x', { type: 'button', onclick: () => close(null) }, tr`ยกเลิก`), h('b', title), h('span.cp-sp')),
    stage,
    h('p.cp-hint', tr`ลากเพื่อเลื่อน · ถ่างนิ้วหรือเลื่อนแถบเพื่อซูม`),
    h('div.cp-bar',
      tool(tr`ซูมออก`, I.minus, () => nudge(1 / 1.15)), zoom, tool(tr`ซูมเข้า`, I.plus, () => nudge(1.15)),
      h('span.cp-div', { 'aria-hidden': 'true' }),
      tool(tr`หมุน 90 องศา`, I.rot, () => { rot = (rot + 90) % 360; [cx, cy] = [-cy, cx]; clamp(); toSlider(); paint(); })),
    h('div.cp-foot', h('button.btn.ghost.cp-reset', { type: 'button', onclick: () => { rot = 0; start(); toSlider(); paint(); } }, tr`เริ่มใหม่`), ok));

  const ro = new ResizeObserver(layout);
  const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); close(null); } }; // จับก่อน: Esc ปิดแค่หน้าปรับรูป ไม่ปิดกล่องข้างหลัง
  function close(v, fromPop = false) {
    if (done) return; done = true; openNow = null;
    if (!fromPop) dropBack('crop');
    ro.disconnect(); removeEventListener('keydown', onKey, true);
    root.classList.remove('show'); setTimeout(() => { root.remove(); bmp.close?.(); }, 220);
    resolve(v);
  }
  openNow = close;
  pushBack({ crop: 1 });
  addEventListener('keydown', onKey, true);
  document.body.append(root);
  layout(); start(); toSlider(); paint(); ro.observe(stage);
  requestAnimationFrame(() => { root.classList.add('show'); ok.focus({ preventScroll: true }); });
}
