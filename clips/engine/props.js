/** ของประกอบฉากของคลิปฟุตเทจ: ป้าย ตราปั๊ม มือถือ และ "ของมีแขนขา" (สมุด นาฬิกา ปีใหม่) วางทับฟุตเทจจริง */
import { scene, el, show, prog, mix, out, pop, txt } from '/engine/collage.js';
import { cue, INK, RED, BLUE, YEL } from '/engine/cast.js';
import { box } from '/engine/app.js';
/** หนึ่งบรรทัดบท = หนึ่งฉาก · W มาจาก lines() */
export const liner = W => (i, bg, build, o = {}) => scene(W.at(i), o.end ?? (i === W.LAST ? W.END : W.at(i + 1)), bg, S => build(S, S.a, S.b), { grid: 0, ...o });
export const tag = (S, s, x, y, at, bg = RED, rot = -3, size = 76, end = 99) => { const e = box(S, s, `left:${x}px;top:${y}px;background:${bg};color:${bg === YEL || bg === '#fff' ? INK : '#fff'};font:900 ${size}px/1.3 Kanit;padding:4px 44px 12px;border:9px solid ${bg === '#fff' ? INK : '#fff'};border-radius:22px;white-space:nowrap;z-index:9;box-shadow:0 18px 40px rgba(5,10,30,.35)`, at, end); S.on(t => e.style.transform = `rotate(${rot}deg) scale(${mix(1.8, 1, out(prog(t, at, .16)))})`); return e; };
export const stamp = (S, s, x, y, t0, { rot = -10, size = 100, z = 9, snd = 'slam', c = RED } = {}) => { const e = el('', S.cam, s); e.style.cssText = `position:absolute;left:${x}px;top:${y}px;color:${c};border:${size * .12}px solid ${c};border-radius:18px;font:900 ${size}px/1 Kanit;padding:.12em .3em .22em;white-space:nowrap;background:rgba(255,255,255,.86);z-index:${z}`; if (snd) cue(snd, t0); S.on(t => { if (show(e, t >= t0)) e.style.transform = `rotate(${rot}deg) scale(${mix(2.2, 1, out(prog(t, t0, .16)))})`; }); return e; };
export const phone = (S, x, y, w, inner, at = S.a, { rot = 0, z = 6, from = 1300 } = {}) => { const e = box(S, `<div style="position:absolute;inset:${w * .035}px;border-radius:${w * .1}px;overflow:hidden;background:#fff">${inner}</div>`, `left:${x}px;top:${y}px;width:${w}px;height:${w * 1.9}px;border-radius:${w * .13}px;background:${INK};border:${w * .016}px solid #fff;z-index:${z};box-shadow:0 30px 70px rgba(5,10,30,.5)`, at); S.on(t => e.style.transform = `translateY(${from * (1 - out(prog(t, at, .3)))}px) rotate(${rot}deg)`); return e; };

const K = '#14161C', ln = `stroke="${K}" stroke-linecap="round" stroke-linejoin="round" fill="none"`;
const FACE = {
  chill: `<path d="M-128 -34 H128" ${ln} stroke-width="14"/><path d="M-122 -34 h104 q6 74 -50 74 q-60 0 -54 -74z M18 -34 h104 q6 74 -54 74 q-56 0 -50 -74z" fill="${K}"/><path d="M-100 -20 l26 0 l-22 34z M40 -20 l26 0 l-22 34z" fill="#fff" opacity=".5"/><path d="M-30 84 q44 26 78 -14" ${ln} stroke-width="12"/>`,
  happy: `<path d="M-96 6 q32 -44 64 0 M32 6 q32 -44 64 0" ${ln} stroke-width="14"/><path d="M-60 44 q60 104 120 0z" fill="${K}"/><path d="M-30 78 q30 -22 60 0 q-28 24 -60 0z" fill="#F0707A"/>`,
  blank: `<circle cx="-62" r="17" fill="${K}"/><circle cx="62" r="17" fill="${K}"/><path d="M-34 74 h68" ${ln} stroke-width="13"/>`,
  sad: `<path d="M-104 -44 l64 -20 M104 -44 l-64 -20" ${ln} stroke-width="14"/><circle cx="-62" r="18" fill="${K}"/><circle cx="62" r="18" fill="${K}"/><path d="M-42 92 q42 -44 84 0" ${ln} stroke-width="13"/><path d="M86 18 q30 42 0 60 q-30 -18 0 -60z" fill="#5BB8FF" stroke="${K}" stroke-width="6"/>`,
  angry: `<path d="M-116 -62 L-26 -26 M116 -62 L26 -26" ${ln} stroke-width="20"/><circle cx="-62" cy="8" r="19" fill="${K}"/><circle cx="62" cy="8" r="19" fill="${K}"/><path d="M-54 98 q54 -56 108 0z" fill="#fff" stroke="${K}" stroke-width="12"/><path d="M-20 78 v18 M20 78 v18" ${ln} stroke-width="7"/>`,
  shock: `<circle cx="-66" r="48" fill="#fff" stroke="${K}" stroke-width="10"/><circle cx="66" r="48" fill="#fff" stroke="${K}" stroke-width="10"/><circle cx="-66" r="12" fill="${K}"/><circle cx="66" r="12" fill="${K}"/><ellipse cy="98" rx="28" ry="36" fill="${K}"/>`,
  sleepy: `<path d="M-100 0 q36 30 72 0 M28 0 q36 30 72 0" ${ln} stroke-width="14"/><ellipse cy="74" rx="20" ry="24" fill="${K}"/>` };
/** ของมีแขนขา กล่อง 600×880 (ตัว 0–640 · ขา 640–880) · html = ตัว · face = [x, y, ขนาด]
 *  mood = 'chill' หรือ [['chill'], ['shock', เวลา]] · arms: down up hips wave hold sleep · walk = จังหวะก้าว (0 = ยืน) · move(t) → [dx, dy, หมุน, ขยาย] */
export function buddy(S, html, x, y, w, { at = S.a, end = 99, from = [0, 700], z = 5, rot = 0, mood = 'blank', arms = 'down', walk = 0, face = [300, 380, 1], move, legs = true, flip } = {}) {
  const k = w / 600, e = el('', S.cam), L = (d, a, b) => `<path class="lm" d="${d}" stroke="#fff" stroke-width="${a}" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path class="lm" d="${d}" stroke="${K}" stroke-width="${b}" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;
  e.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${880 * k}px;z-index:${z};transform-origin:50% 100%`;
  e.innerHTML = `<div style="position:absolute;left:0;top:0;width:600px;height:880px;transform:scale(${k})${flip ? ' translateX(600px) scaleX(-1)' : ''};transform-origin:0 0"><svg class="bk" width="600" height="880" style="position:absolute;overflow:visible"></svg><div style="position:absolute;inset:0">${html}</div><svg class="fr" width="600" height="880" style="position:absolute;overflow:visible"><g class="fc"></g><g class="ah"></g></svg></div>`;
  const bk = e.querySelector('.bk'), fc = e.querySelector('.fc'), ah = e.querySelector('.ah'), M = typeof mood === 'string' ? [[mood, at]] : mood.map(([m, t]) => [m, t ?? at]), A = typeof arms === 'string' ? [[arms, at]] : arms.map(([m, t]) => [m, t ?? at]);
  const cur = (Q, t) => { let r = Q[0]; Q.forEach(q => { if (t >= q[1]) r = q; }); return r; };
  S.on(t => { if (!show(e, t >= at && t < end)) return; const m = cur(M, t), a = cur(A, t)[0], s = walk ? Math.sin(t * walk) : 0; let b = '', f = '';
    const j = Math.sin(t * 9) * 6; const hand = (d, on) => { const h = L(d, 42, 18); if (on) f += h; else b += h; };
    if (a === 'down') { hand(`M90 380 Q10 ${450} ${20 + s * 40} 560`); hand(`M510 380 Q590 450 ${580 + s * 40} 560`); }
    if (a === 'up') { hand(`M90 360 Q-30 300 ${-10 + j} 150`); hand(`M510 360 Q630 300 ${610 - j} 150`); }
    if (a === 'wave') { hand(`M90 380 Q0 470 30 570`); hand(`M510 360 Q640 300 ${610 + Math.sin(t * 16) * 60} 150`); }
    if (a === 'hips') { hand('M90 370 L-30 460 L90 540', 0); hand('M510 370 L630 460 L510 540', 0); }
    if (a === 'hold') { hand('M80 400 Q10 560 190 580', 1); hand('M520 400 Q590 560 410 580', 1); }
    if (a === 'sleep') { hand('M90 330 Q-60 250 60 90'); hand('M510 330 Q660 250 540 90'); }
    if (a === 'point') { hand('M90 380 Q0 470 30 570'); hand(`M510 380 L${690 + j} 330`); }
    if (legs) [[225, 1], [375, -1]].forEach(([hx, q]) => { const fx = hx + s * q * 90, fy = 838 - Math.max(0, s * q) * 40 * (walk ? 1 : 0); b += L(`M${hx} 600 Q${hx + s * q * 20} 720 ${fx} ${fy}`, 46, 20) + `<ellipse cx="${fx + 16}" cy="${fy + 14}" rx="52" ry="27" fill="${K}" stroke="#fff" stroke-width="11"/>`; });
    if (bk._ !== b) { bk.innerHTML = b; bk._ = b; } if (ah._ !== f) { ah.innerHTML = f; ah._ = f; } if (fc._ !== m[0]) { fc.innerHTML = `<g transform="translate(${face[0]} ${face[1]}) scale(${face[2]})">${FACE[m[0]]}</g>`; fc._ = m[0]; }
    const p = 1 - pop(prog(t, at, .5)), h = m[1] > at ? Math.max(0, 1 - (t - m[1]) / .2) : 0, [dx, dy, dr = 0, ds = 1] = move ? move(t) : [0, 0];
    e.style.transform = `translate(${from[0] * p + dx}px,${from[1] * p + dy - (walk ? Math.abs(s) * 16 * k : Math.round(t * 5) % 2 * 3)}px) rotate(${rot + dr + (walk ? s * 3 : Math.sin(t * 2.4) * 1.2)}deg) scale(${ds * (1 + .08 * h)})`; });
  return e;
}
/** สมุดการบ้าน (สันห่วง ป้ายชื่อ) · ปี 2570 (การ์ดทองใส่หมวกปาร์ตี้) · นาฬิกา (รูปไดคัท) */
export const notebook = (sub = 'วิชา เลข') => `<svg width="600" height="660" style="position:absolute;overflow:visible"><rect x="78" y="22" width="444" height="610" rx="34" fill="#fff"/><rect x="96" y="40" width="408" height="574" rx="22" fill="#FFC93C"/><rect x="96" y="40" width="62" height="574" rx="22" fill="#E5261F"/>${[0, 1, 2, 3, 4, 5, 6, 7].map(i => `<circle cx="127" cy="${86 + i * 69}" r="13" fill="#fff"/><path d="M127 ${86 + i * 69} H72" stroke="#fff" stroke-width="22" stroke-linecap="round"/><path d="M127 ${86 + i * 69} H72" stroke="#5B6478" stroke-width="11" stroke-linecap="round"/>`).join('')}<rect x="188" y="78" width="286" height="150" rx="14" fill="#fff" stroke="${K}" stroke-width="7"/><text x="331" y="146" text-anchor="middle" font-family="Kanit" font-weight="900" font-size="54" fill="${K}">การบ้าน</text><text x="331" y="204" text-anchor="middle" font-family="Anuphan" font-weight="700" font-size="38" fill="${K}">${sub}</text></svg>`;
export const NOTE = [331, 370, .92];
export const year = (n = '2570', c = '#FFD23F') => `<svg width="600" height="660" style="position:absolute;overflow:visible"><path d="M300 -150 L212 66 H388Z" fill="${RED}" stroke="#fff" stroke-width="16" stroke-linejoin="round"/><path d="M262 -56 L352 -22 M236 8 L374 46" stroke="#fff" stroke-width="18"/><circle cx="300" cy="-152" r="32" fill="${BLUE}" stroke="#fff" stroke-width="12"/><rect x="42" y="50" width="516" height="580" rx="74" fill="#fff"/><rect x="60" y="68" width="480" height="544" rx="60" fill="${c}"/><text x="300" y="300" text-anchor="middle" font-family="Anton" font-size="236" fill="${INK}">${n}</text></svg>`;
export const YEAR = [300, 420, .95];
export const clockBody = '<img src="img/clock.webp" style="position:absolute;left:48px;top:-20px;width:504px">';
export const CLOCK = [294, 372, 1.05];
