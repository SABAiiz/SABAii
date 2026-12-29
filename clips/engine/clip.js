/** รวมของที่คลิปฟุตเทจทุกตัวใช้ + ปิดท้ายคลิป: finish(W, [[เพลง, เริ่ม, จบ], …]) */
import * as C from '/engine/collage.js';
import { loadShots } from '/engine/app.js';
export * from '/engine/collage.js';
export { small, big, bubble, cue, INK, PAPER, BLUE, YEL, RED, DARK } from '/engine/cast.js';
export { lines, typing, saved, logo, box } from '/engine/app.js';
export * from '/engine/props.js';
export const GRID = 'rgba(255,255,255,.28)';
/** กล้องสั่นตอน at */
export const quake = (S, at, amp = 26, d = .35) => S.on(t => { const [x, y] = C.shake(t, at, amp, d); S.cam.style.translate = `${x}px ${y}px`; });
export function finish(W, music) { music.forEach(([m, a, b]) => C.CUES.push([a, m, b])); window.CUES = C.CUES; window.END = W.END; window.ready = (async () => { await loadShots(); await C.ready(); })(); window.seek = async t => { C.seek(t); await C.settle(); }; }
