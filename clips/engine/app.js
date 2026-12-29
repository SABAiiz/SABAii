/** ฉากแอปจริง + เวลาของบทพากย์ (ใช้ร่วมกันทุกคลิป)
 *  บท: lines([[ข้อความ, เว้นท้าย, สั้นสุด], …], voice) → { at(i), f(i, สัดส่วน 0–1), w(i, วรรค.เศษ), end(i), END }
 *    ยังไม่มีเสียง = กะเวลาจากความยาวข้อความ · มีเสียงแล้ว = ส่ง voice = [[เริ่มวรรค, …, จบ], …] จาก engine/voice.py (วินาทีในคลิป) แล้วทุกฉากเลื่อนตามเอง */
import { el, show, prog, mix, out, inOut, pop } from '/engine/collage.js';
import { cue } from '/engine/cast.js';
export function lines(rows, voice, { rate = .078, tail = 2 } = {}) {
  let t = 0; const L = voice || rows.map(([s, gap = .45, min = 1.1]) => { const d = Math.max(min, s.replace(/\s/g, '').length * rate), r = [t, t + d]; t += d + gap; return r; });
  const q = x => Math.round(x * 30) / 30; // ลงเฟรมพอดี
  // w(บรรทัด, วรรค.เศษ): w(3, 1.5) = กลางวรรคที่สองของบรรทัด 3 (วรรคนับจาก 0)
  const w = (i, x) => { const r = L[i], k = Math.min(x | 0, r.length - 2); return q(mix(r[k], r[k + 1], x - k)); };
  return { at: i => q(i ? L[i]?.[0] ?? L.at(-1).at(-1) : 0), end: i => q(L[i].at(-1)), f: (i, p) => q(mix(L[i][0], L[i].at(-1), p)), w, END: q(L.at(-1).at(-1) + tail) };
}
const DATA = {};
export async function loadShots(dir = '/build') { const s = await (await fetch(`${dir}/shots.json`)).json(); await Promise.all(s.map(async x => { x.src = `${dir}/app/${x.file}`; const i = new Image(); i.src = x.src; await i.decode(); x.keep = i; })); return DATA[dir] = s; }
export const box = (S, html, css, at = S.a, end = 99) => { const e = el('', S.cam, html); e.style.cssText = 'position:absolute;' + css; S.on(t => show(e, t >= at && t < end)); return e; };
/** แผ่นพิมพ์งานจริง (กล่องนิ่ง) พิมพ์ตั้งแต่ from → แตะบันทึกที่ tap → หล่นลง */
export function typing(S, { from, tap, dir = '/build', top = 480 }) {
  const Z = 2.2, d = tap - .35 - from, c = box(S, '<img alt style="position:absolute;width:858px">', `left:81px;top:${top}px;width:858px;height:1104px;overflow:hidden;background:#fff;border-radius:76px;z-index:5;box-shadow:0 30px 70px rgba(5,10,30,.45)`), im = c.firstChild;
  const r = box(S, '', `left:420px;top:${top + 930}px;width:180px;height:180px;border-radius:50%;background:rgba(10,17,40,.35);border:8px solid #fff;z-index:7`, tap - .12, tap + .2); cue('tap', tap);
  S.on(t => { const ty = DATA[dir].filter(s => s.kind === 'type'), s = ty[Math.round(prog(t, from, d) * (ty.length - 1))]; if (!im.src.endsWith(s.src)) im.src = s.src; im.style.top = -(s.input[1] - 83) * Z + 'px';
    c.style.transform = `translateY(${1500 * (1 - out(prog(t, S.a, .25))) + 1700 * inOut(prog(t, tap + .12, .24))}px)`; r.style.transform = `scale(${mix(1.5, .8, out(prog(t, tap - .12, .3)))})`; });
  for (let i = 0; i < 20; i++) cue('key', from + i * d / 20);
}
/** การ์ดงานที่บันทึกแล้ว ตัดจากหน้าหลักจริง */
export function saved(S, { at = S.a, top = 590, dir = '/build', rot = 0, scale = 1 } = {}) {
  const e = box(S, '<img alt style="position:absolute;width:970px;left:-50px;top:-1298px">', `left:75px;top:${top}px;width:870px;height:172px;overflow:hidden;border-radius:56px;background:#F4F7FD;z-index:9;box-shadow:0 30px 70px rgba(5,10,30,.45)`, at), i = e.firstChild; cue('win', at + .08);
  S.on(t => { const s = DATA[dir].at(-1).src; if (!i.src.endsWith(s)) i.src = s; e.style.transform = `rotate(${rot}deg) scale(${scale * pop(prog(t, at, .4))})`; }); return e;
}
/** ป้ายชื่อแอปตอนจบ */
export function logo(S, at, x = 290, y = 1450) {
  const c = box(S, '<img src="/icon-512.png" style="width:100px;border-radius:24px"><span>sabaii.app</span>', `left:${x}px;top:${y}px;display:flex;gap:24px;align-items:center;white-space:nowrap;background:#fff;color:#0A1128;padding:14px 44px 14px 16px;border-radius:44px;font:700 62px/1 Anuphan;z-index:12;box-shadow:0 20px 50px rgba(5,10,30,.4)`, at); cue('ding2', at); S.on(t => c.style.transform = `scale(${pop(prog(t, at, .4))})`); return c;
}
