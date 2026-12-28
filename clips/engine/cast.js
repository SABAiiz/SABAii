/** ตัวละครประจำเรื่อง "เก่งกับบาส" (วาดเอง): guy(S, 'keng'|'bas'|'x'|'hood', อารมณ์, x, y, w, {…})
 *  อารมณ์: smile blank dizzy stare shock lie sweat happy · ใส่ 'dark:' ข้างหน้า = เงาดำ · ต้อง await bakeAll() ใน window.ready */
import { txt, vid, el, show, prog, pop, addCue } from '/engine/collage.js';
export const INK = '#0A1128', PAPER = '#EDF1F8', BLUE = '#0A6CF1', YEL = '#FFD23F', RED = '#E5261F', DARK = 'rgba(10,17,40,.2)';
export const cue = (s, ...t) => t.forEach(t => addCue(t, s));
export const band = (e, b) => { e.classList.add('band'); e.style.setProperty('--b', b); return e; };

/* ---------- ตัวละคร (วาดเอง) ---------- */
export const K = '#14161C', ln = `stroke="${K}" stroke-width="12" stroke-linecap="round" stroke-linejoin="round" fill="none"`;
export function face(m) {
  const eye = (x, r = 17) => `<circle cx="${x}" cy="330" r="${r}" fill="${K}"/><circle cx="${x + 5}" cy="324" r="${r / 3}" fill="#fff"/>`;
  const big = x => `<circle cx="${x}" cy="325" r="54" fill="#fff" stroke="${K}" stroke-width="10"/><circle cx="${x}" cy="325" r="13" fill="${K}"/>`;
  const spin = x => `<path d="M${x} 330 m-6 0 a8 8 0 1 1 8 8 a18 18 0 1 1 -18 -18 a28 28 0 1 1 28 28 a40 40 0 0 1 -44 -10" ${ln} stroke-width="8"/>`;
  const arc = x => `<path d="M${x - 30} 338 q30 -34 60 0" ${ln}/>`;
  const brow = (dy1, dy2) => `<path d="M190 ${262 + dy1} L260 ${262 + dy2} M340 ${262 + dy2} L410 ${262 + dy1}" ${ln} stroke-width="16"/>`;
  return {
    smile: brow(0, -4) + eye(230) + eye(370) + `<path d="M245 420 q55 48 110 0" ${ln}/>`,
    blank: brow(0, 0) + eye(230, 11) + eye(370, 11) + `<path d="M260 430 h80" ${ln}/>`,
    dizzy: brow(-6, -22) + spin(230) + spin(370) + `<path d="M240 436 q20 -20 40 0 t40 0 t40 0" ${ln}/>`,
    stare: brow(-48, -40) + big(230) + big(370) + `<path d="M190 420 q110 110 220 0 z" fill="#fff" stroke="${K}" stroke-width="11" stroke-linejoin="round"/><path d="M245 440 v36 M300 446 v40 M355 440 v36" ${ln} stroke-width="7"/>`,
    shock: brow(-42, -52) + big(230) + big(370) + `<ellipse cx="300" cy="455" rx="42" ry="54" fill="${K}"/>`,
    lie: brow(14, -18) + `<path d="M200 330 h60" ${ln}/>` + eye(370) + `<path d="M255 430 q55 26 100 -18" ${ln}/><path d="M462 270 q34 46 0 66 q-34 -20 0 -66z" fill="#7CC8FF" stroke="${K}" stroke-width="7"/>`,
    sweat: brow(16, -20) + eye(230, 13) + eye(370, 13) + `<path d="M250 446 q50 -34 100 0" ${ln}/><path d="M132 240 q34 46 0 66 q-34 -20 0 -66z M468 290 q34 46 0 66 q-34 -20 0 -66z" fill="#7CC8FF" stroke="${K}" stroke-width="7"/>`,
    happy: brow(-14, -20) + arc(230) + arc(370) + `<path d="M230 410 q70 110 140 0 z" fill="${K}"/><path d="M262 458 q38 -24 76 0 q-38 30 -76 0z" fill="#F0707A"/>`,
  }[m];
}
export function person(who, mood) {
  const k = who === 'keng', skin = k ? '#F6C7A0' : '#E3A87C';
  const hairB = k ? `<path d="M128 300 L96 200 L162 218 L150 108 L232 156 L262 56 L322 142 L396 70 L408 166 L500 130 L462 224 L520 250 L470 330 Z" fill="${K}"/>` : `<path d="M104 390 Q70 90 300 84 Q530 90 496 390 Z" fill="${K}"/>`;
  const hairF = k
    ? `<path d="M136 268 Q190 130 300 138 Q420 132 464 268 L414 222 L388 250 L352 196 L300 244 L268 194 L228 248 L196 218 Z" fill="${K}"/><path d="M140 232 Q300 170 462 232" stroke="#fff" stroke-width="46" fill="none"/><g transform="rotate(14 396 214)"><rect x="352" y="196" width="88" height="34" rx="12" fill="#F2B98C" stroke="${K}" stroke-width="6"/><circle cx="385" cy="213" r="4"/><circle cx="408" cy="213" r="4"/></g>`
    : `<path d="M128 290 Q128 108 300 108 Q472 108 472 290 L472 262 Q300 236 128 262 Z" fill="${K}"/><path d="M300 108 q10 -70 66 -62" ${ln} stroke-width="16"/>`;
  return `<svg viewBox="0 0 600 800" width="100%">
  <path d="M60 800 Q64 560 230 530 L370 530 Q536 560 540 800 Z" fill="#fff" stroke="${K}" stroke-width="12"/>
  <path d="M230 532 L300 610 L370 532 L340 510 L260 510 Z" fill="${skin}" stroke="${K}" stroke-width="10" stroke-linejoin="round"/>
  <path d="M230 532 L206 590 L296 612 M370 532 L394 590 L304 612 M300 612 V800" ${ln}/>
  ${k ? '' : `<path d="M300 616 l-26 36 l26 118 l26 -118 z" fill="${BLUE}" stroke="${K}" stroke-width="8"/>`}
  ${hairB}
  <circle cx="140" cy="350" r="40" fill="${skin}" stroke="${K}" stroke-width="10"/><circle cx="460" cy="350" r="40" fill="${skin}" stroke="${K}" stroke-width="10"/>
  <path d="M140 300 Q140 140 300 140 Q460 140 460 300 Q470 530 300 530 Q130 530 140 300 Z" fill="${skin}" stroke="${K}" stroke-width="12"/>
  ${hairF}${face(mood)}
  <circle cx="190" cy="392" r="30" fill="#F0707A" opacity=".35"/><circle cx="410" cy="392" r="30" fill="#F0707A" opacity=".35"/></svg>`;
}
// เก่งในเสื้อฮู้ดของคนแปลกหน้า (ถอดฮู้ดแล้ว)
export const hoodie = m => person('keng', m).replace('fill="#fff"', 'fill="#2B3350"').replace('<path d="M230 532 L300 610', `<path d="M120 580 Q110 450 300 450 Q490 450 480 580 Q300 680 120 580 Z" fill="#1B2238" stroke="${K}" stroke-width="12"/><path d="M230 532 L300 610`);
export const stranger = () => `<svg viewBox="0 0 600 800" width="100%"><path d="M50 800 Q60 560 180 500 Q100 90 300 90 Q500 90 420 500 Q540 560 550 800 Z" fill="#2B3350" stroke="${K}" stroke-width="12"/><ellipse cx="300" cy="320" rx="128" ry="158" fill="#0B0F1E"/><rect x="186" y="270" width="100" height="56" rx="24" fill="#fff"/><rect x="314" y="270" width="100" height="56" rx="24" fill="#fff"/><path d="M286 292 h28" stroke="#fff" stroke-width="10"/><path d="M240 400 q60 40 120 -6" stroke="#fff" stroke-width="12" fill="none" stroke-linecap="round"/></svg>`;
// อบเป็นรูปครั้งเดียวตอนโหลด (ขอบขาว + เงาอยู่ในรูป) จะได้ไม่ต้องคิดฟิลเตอร์ทุกเฟรม · รูปใหญ่กว่าตัวละครข้างละ 40/600
export const BAKE = {}, bakeName = (who, m, dark) => { const k = [who, m, dark ? 1 : 0].join('-'); BAKE[k] ??= { svg: who === 'x' ? stranger() : who === 'hood' ? hoodie(m) : person(who, m), dark, imgs: [] }; return BAKE[k]; };
export const bakeAll = () => Promise.all(Object.values(BAKE).map(async b => {
  const i = new Image(); i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(b.svg.replace(/stroke-width="12"( stroke-linecap="round" stroke-linejoin="round" fill="none" stroke-width)/g, '$1').replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" height="1200" ').replace('width="100%"', 'width="900"')); await i.decode();
  const c = document.createElement('canvas'); c.width = 1020; c.height = 1320; const x = c.getContext('2d');
  x.filter = (b.dark ? 'brightness(0) ' : '') + [[10, 0], [-10, 0], [0, 10], [0, -10]].map(([x, y]) => `drop-shadow(${x}px ${y}px 0 #fff)`).join(' ') + ' drop-shadow(0 20px 24px rgba(5,10,30,.35))'; x.drawImage(i, 60, 60);
  const u = c.toDataURL('image/png'); await Promise.all(b.imgs.map(e => { e.src = u; return e.decode(); })); }));
export const baked = (parent, who, m, dark) => { const f = el('', parent), i = document.createElement('img'); i.style.cssText = 'display:block;width:113.333%;margin:-6.667%'; f.append(i); bakeName(who, m, dark).imgs.push(i); return f; };
/** วางตัวละคร: moods = 'smile' หรือ [['smile'], ['shock', เวลา]] */
export function guy(S, who, moods, x, y, w, { at = S.a, from = [0, 600], rot = 0, z = 4, tag, flip } = {}) {
  const M = typeof moods === 'string' ? [[moods, at]] : moods.map(([m, t]) => [m, t ?? at]);
  const e = el('sv', S.cam); e.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:${w}px;z-index:${z};transform-origin:50% 100%`;
  const F = M.map(([m]) => baked(e, who, m.replace('dark:', ''), m.startsWith('dark:')));
  let n; if (tag) { n = el('', S.cam, tag); n.style.cssText = `position:absolute;left:${x + w / 2}px;top:${Math.min(y + w * 1.2, 1500)}px;z-index:${z + 4};font:900 76px/1.3 Kanit;color:#fff;background:${who === 'keng' ? BLUE : who === 'bas' ? RED : INK};padding:0 44px 8px;border-radius:999px;border:8px solid #fff;white-space:nowrap`; }
  S.on(t => { if (n) show(n, t >= at + .15); if (!show(e, t >= at)) return; const p = 1 - pop(prog(t, at, .5)); let k = 0; M.forEach(([, a], i) => { if (t >= a) k = i; }); F.forEach((f, i) => show(f, i === k));
    const hit = k ? Math.max(0, 1 - (t - M[k][1]) / .25) : 0;
    e.style.transform = `translate(${from[0] * p}px,${from[1] * p + Math.round(t * 5) % 2 * 4}px) rotate(${rot + Math.sin(t * 2.2) * 1.2}deg) scale(${1 + .08 * hit})${flip ? ' scaleX(-1)' : ''}`;
    if (n) n.style.transform = `translateX(-50%) rotate(${flip ? 3 : -3}deg)`; });
  return e;
}
export function bubble(S, text, x, y, { at = S.a, bg = '#fff', c = INK, size = 92, snd = 'msg', rot = -2, z = 9 } = {}) {
  const e = el('bub', S.cam, text); e.style.cssText = `left:${x}px;top:${y}px;background:${bg};color:${c};font-size:${size}px;z-index:${z};transform-origin:0 100%`; if (snd) cue(snd, at);
  S.on(t => { if (show(e, t >= at)) e.style.transform = `scale(${pop(prog(t, at, .35))}) rotate(${rot}deg)`; }); return e;
}
export const small = (S, s, y, at, o = {}) => band(txt(S, 's', s, 60, y, { size: 74, at, how: 'cut', snd: 0, z: 8, ...o }), o.b || INK);
export const big = (S, s, y, at, o = {}) => band(txt(S, 'k', s, 60, y, { w: 860, c: INK, at, z: 8, rot: -2, ...o }), o.b || YEL);
export const blur = (S, name, n, br = .55) => vid(S, name, n, { br, zoom: [1.08, 1.18] });

