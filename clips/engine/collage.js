import { clamp, prog, mix, out, inOut, pop, shake, el, show } from '/engine/lib.js';
export const V = document.getElementById('v'), SC = [], CUES = [];
/** แทรกเวลา d วิ ณ จุดนี้: ฉาก เสียง แฟลช ที่ประกาศหลังจากนี้เลื่อนตามเองทั้งหมด (เลขเวลาในโค้ดไม่ต้องแก้) · ใช้แทรกมุกหรือยืดให้ตรงเสียงพากย์ */
let O = 0; export const later = d => { O += d; };
export const addCue = (t, s, end) => CUES.push(end === undefined ? [t + O, s] : [t + O, s, end + O]);
export const rnd = i => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); }; // สุ่มแบบได้ผลเดิมทุกเฟรม
/** ฉาก: ตั้งแต่ a ถึง b · ในฉากใช้เวลา t ของทั้งคลิป */
export function scene(a, b, bg, build, { grid = 'rgba(255,255,255,.28)', push = .05 } = {}) {
  const o = O, sc = el('scene', V), cam = el('stage scene', sc); sc.style.setProperty('--bg', bg); cam.style.background = 'none'; const ups = []; const S = { sc, cam, a, b, on: f => ups.push(f) };
  if (grid) { const g = el('grid', cam); g.style.setProperty('--gc', grid); for (const [x, y, w, h, d] of [[60, 0, 3, 1920, '180deg'], [960, 0, 3, 1920, '180deg'], [0, 250, 1080, 3, '90deg'], [0, 1500, 1080, 3, '90deg']]) { const i = document.createElement('i'); i.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px;--a:${d}`; g.append(i); } }
  build(S); SC.push(t => { t -= o; if (!show(sc, t >= a && t < b)) return; const p = prog(t, a, b - a); cam.style.transform = `scale(${1 + push * p})`; cam.style.filter = ''; ups.forEach(f => f(t, p)); }); return S;
}
/** ตัวหนังสือ: w = ขยายให้กว้างพอดี px · how: slam (กระแทก) · up (โผล่จากใต้เส้น) · cut (มาเลย) */
export function txt(S, cls, s, x, y, { w, size = 100, c = '#fff', at = S.a, end = 99, how = 'slam', rot = 0, z = 5, snd } = {}) {
  const e = el(cls, S.cam, `<span style="display:inline-block">${s}</span>`), i = e.firstChild; Object.assign(e.style, { left: x + 'px', top: y + 'px', color: c, zIndex: z, fontSize: size + 'px' });
  if (w) { fits.push(() => { e.style.fontSize = '100px'; const r = i.offsetWidth; e.style.fontSize = 100 * w / r + 'px'; }); }
  if (snd !== 0) addCue(at, snd || (how === 'slam' ? 'hit' : 'tick'));
  S.on(t => { if (!show(e, t >= at && t < end)) return; const p = prog(t, at, .2), o = out(p);
    if (how === 'slam') { e.style.transform = `rotate(${rot}deg) scale(${mix(1.45, 1, o)})`; e.style.filter = p < .7 ? `blur(${(1 - o) * 14}px)` : ''; }
    else if (how === 'up') { e.style.clipPath = 'inset(-10% -5% 0 -5%)'; i.style.transform = `translateY(${(1 - out(prog(t, at, .28))) * 110}%)`; e.style.transform = `rotate(${rot}deg)`; } else e.style.transform = `rotate(${rot}deg)`; });
  return e;
}
export const fits = [];
/** สติกเกอร์ไดคัท: เด้งขึ้นจากล่าง แล้วโยกนิด ๆ ตลอด */
export function sticker(S, src, x, y, w, { at = S.a, from = [0, 500], rot = 0, flip, z = 4 } = {}) {
  const e = el('st', S.cam, `<img src="${src}" style="width:${w}px;display:block">`); Object.assign(e.style, { left: x + 'px', top: y + 'px', zIndex: z });
  S.on(t => { if (!show(e, t >= at)) return; const p = 1 - pop(prog(t, at, .5)); e.style.transform = `translate(${from[0] * p}px,${from[1] * p}px) rotate(${rot + Math.round(t * 6) % 2 * .7}deg)${flip ? ' scaleX(-1)' : ''}`; }); return e;
}
/** รูปถ่ายเต็มจอย้อมสองสี · ซูมช้า ๆ */
export function duo(S, src, c, { br = .9, pos = 'center', hard, zoom = [1.05, 1.18] } = {}) { const e = el('duo' + (hard ? ' sc' : ''), S.cam, '<i></i>'), i = e.firstChild; e.style.setProperty('--c', c); i.style.cssText = `background-image:url(${src});background-position:${pos};--br:${br}`; S.on((t, p) => i.style.transform = `scale(${mix(...zoom, p)})`); imgs.push(src); return e; }
export const imgs = [];
/** วิดีโอจริง: เฟรมอยู่ใน build/v/<ชื่อ>/001.jpg… (30fps · ดู scripts ใน fetch.sh ของคลิป) · box = กรอบเล็ก {x,y,w,h,rot} ไม่ใส่ = เต็มจอ */
export function vid(S, name, n, { box, c, br = 1, filter = '', at = S.a, end = S.b, rate = 1, zoom = [1.02, 1.12], z = 1 } = {}) {
  const e = el('vid', S.cam, `<img style="width:100%;height:100%;object-fit:cover;display:block;filter:${c ? 'grayscale(1) contrast(1.3)' : 'contrast(1.08) saturate(1.1)'} brightness(${br}) ${filter}">${c ? `<b style="position:absolute;inset:0;background:${c};mix-blend-mode:multiply"></b>` : ''}`), i = e.querySelector('img');
  e.style.cssText = box ? `position:absolute;left:${box.x}px;top:${box.y}px;width:${box.w}px;height:${box.h}px;overflow:hidden;border:14px solid #fff;box-shadow:0 26px 60px rgba(5,10,30,.35);z-index:${z}` : `position:absolute;inset:0;overflow:hidden;z-index:${z}`;
  S.on(t => { if (!show(e, t >= at && t < end)) return; const f = `/build/v/${name}/${String(clamp(1 + Math.floor((t - at) * 30 * rate + 1e-6), 1, n)).padStart(3, '0')}.jpg`; if (!i.src.endsWith(f)) i.src = f; i.style.transform = `scale(${mix(...zoom, prog(t, at, end - at))})`; if (box) { const p = 1 - out(prog(t, at, .3)); e.style.transform = `translateY(${500 * p}px) rotate(${box.rot || 0}deg)`; } }); return e;
}
/** รอให้ทุกรูปที่เห็นอยู่พร้อมก่อนถ่ายเฟรม */
export const settle = () => Promise.all([...document.images].filter(i => i.getAttribute('src') && i.offsetParent).map(i => i.decode()));
/** ขอบกระดาษฉีก (clip-path) */
export const torn = (seed, amp = 2.4) => { const P = []; for (let i = 0; i <= 28; i++) P.push(`${i / 28 * 100}% ${rnd(seed + i) * amp}%`); for (let i = 28; i >= 0; i--) P.push(`${i / 28 * 100}% ${100 - rnd(seed + 50 + i) * amp}%`); return `polygon(${P.join(',')})`; };
export function strip(S, src, x, y, w, h, { at = S.a, from = [-1100, 0], rot = 0, seed = 1, pos = 'center', filter = 'grayscale(1) contrast(1.25)', z = 3 } = {}) {
  const e = el('ph', S.cam, `<div class="ph" style="inset:12px 0;clip-path:${torn(seed + 9)};background-image:url(${src});background-position:${pos};filter:${filter}"></div>`); Object.assign(e.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px', background: '#fff', clipPath: torn(seed), zIndex: z }); imgs.push(src);
  S.on(t => { if (!show(e, t >= at)) return; const p = 1 - out(prog(t, at, .3)); e.style.transform = `translate(${from[0] * p}px,${from[1] * p}px) rotate(${rot}deg)`; }); return e;
}
/** เปลี่ยนฉากด้วยบล็อกพิกเซล รอบเวลา at */
export function pixels(at, colors, seed = 3) { at += O; const E = []; for (let y = 0; y < 10; y++) for (let x = 0; x < 6; x++) { const e = el('px', V); e.style.cssText = `left:${x * 180}px;top:${y * 192}px;background:${colors[Math.floor(rnd(seed + x * 7 + y * 31) * colors.length)]}`; E.push([e, rnd(seed + x + y * 13)]); } CUES.push([at - .12, 'glitch']); SC.push(t => E.forEach(([e, r]) => show(e, t > at - .16 + r * .13 && t < at + .03 + r * .16))); }
/** แฟลชขาว/สี ตอนตัดฉาก */
export const flash = (at, c = '#fff', d = .14) => { at += O; const e = el('scene', V); e.style.background = c; e.style.zIndex = 60; SC.push(t => { if (show(e, t >= at && t < at + d)) e.style.opacity = .9 * (1 - (t - at) / d); }); };
export async function ready() {
  await Promise.all(['900 20px Kanit', '20px Anton', '600 20px Anuphan', '700 20px Anuphan'].map(f => document.fonts.load(f, 'กA1'))); await document.fonts.ready;
  await Promise.all([...[...document.images].map(i => i.getAttribute('src')).filter(Boolean), ...imgs].map(s => { const i = new Image(); i.src = s; return i.decode(); }));
  fits.forEach(f => f()); el('grain', V);
}
export const seek = t => { SC.forEach(f => f(t)); };
export { clamp, prog, mix, out, inOut, pop, shake, el, show };
