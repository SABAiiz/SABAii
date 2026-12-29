// วิดีโอจริงเป็นเฟรม build/v/<ชื่อ>/001.jpg… (30 เฟรม/วิ) · กล้องแพน/ซูม · ใช้คู่กับ clip.js
import { box, txt, clamp, inOut, prog, mix } from "/engine/clip.js";
/** film(S, {name, w, h, n}, src(t) = วินาทีในชุดเฟรม, จาก [x, y, ซูม], ไป [x, y, ซูม], {Y, H, br, cap, rot(t)}) · ซูม 1 = เต็มกรอบพอดี · คืน pos(x,y,t) */
export const film = (S, f, src, A, B, { t0 = S.a, t1 = S.b, end, Y = 420, H = 1040, br = 1, cap = '', rot } = {}) => {
  const full = H >= 1900, e = box(S, `<img style="position:absolute;left:0;top:0;width:${f.w}px;height:${f.h}px;transform-origin:0 0;filter:brightness(${br})">`, `left:0;top:${Y}px;width:1080px;height:${H}px;overflow:hidden;z-index:2;${full ? '' : 'box-shadow:0 0 0 8px #fff,0 30px 70px #000'}`, t0, end), i = e.firstChild, fit = Math.max(1080 / f.w, H / f.h);
  const cam = t => { const p = inOut(prog(t, t0, t1 - t0)), z = fit * mix(A[2], B[2], p), c = (v, s, L) => Math.min(0, Math.max(s - L * z, s / 2 - v * z)); return [c(mix(A[0], B[0], p), 1080, f.w), c(mix(A[1], B[1], p), H, f.h), z]; };
  S.on(t => { const u = `/build/v/${f.name}/${String(clamp(1 + Math.floor(src(t) * 30 + 1e-6), 1, f.n)).padStart(3, '0')}.jpg`; if (!i.src.endsWith(u)) i.src = u; const [x, y, z] = cam(t), r = rot ? rot(t) : 0; i.style.transform = `translate(${x}px,${y}px) scale(${z})`; e.style.rotate = r + 'deg'; });
  if (cap) txt(S, 's', cap, 60, full ? 1500 : Y + H + 40, { size: 42, c: '#C9D6F2', at: t0, end, how: 'cut', snd: 0, z: 3 });
  return (x, y, t) => { const [a, b, z] = cam(t); return [a + x * z, Y + b + y * z, z]; }; };
/** หน้าให้ทาย พื้นเหลือง นับ 3-2-1 จบก่อนเปลี่ยนฉาก */
export const guess = (S, W, i, at2, h1, h2, opt, { INK, RED }) => { const a = S.a, D0 = W.end(i) + .15, st = (S.b - .05 - D0) / 3; txt(S, 'k', h1, 60, 170, { w: 480, c: INK, at: a, snd: 'hit' }); txt(S, 'k', h2, 60, 400, { w: 880, c: RED, at: at2, snd: 'hit' });
  [3, 2, 1].forEach((v, k) => txt(S, 'n', v, 370, 640, { size: 560, c: INK, at: D0 + k * st, end: D0 + (k + 1) * st, snd: 'tuut' })); txt(S, 's', opt, 60, 1440, { size: 58, c: INK, at: D0, how: 'cut', snd: 0 }); };
