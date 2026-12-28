// เครื่องทำคลิปเป็นชุด: อ่านบทจาก scripts/*.mjs แล้วประกอบฉากเอง · ทุกอย่างคิดจาก t เหมือน engine ตัวเดิม
import * as C from '/engine/collage.js';
import { guy, bakeAll } from '/engine/cast.js';
import { ALL } from '/scripts/index.mjs';
import { DRAW } from '/draw.js';
import { endKey } from './who.mjs';
const { scene, vid, el, show, prog, out, pop, mix, clamp, addCue, inOut } = C;
export const INK = '#0A1128', PAPER = '#EDF1F8', BLUE = '#0A6CF1', YEL = '#FFD23F', RED = '#E5261F';
const BG = { ink: INK, paper: PAPER, blue: BLUE, yel: YEL, red: RED, lav: '#CDBBFF', mint: '#BFF0D2', peach: '#FFC9A8', sky: '#A9DBFF', pink: '#FFB9D2' };
const dark = c => [INK, BLUE, RED].includes(c);
const id = new URLSearchParams(location.search).get('id'), clip = ALL.find(c => c.id === id), FIT = [], LINT = [];
const HOLD = /^\+(\d*\.?\d+) /;
const chars = s => s.replace(HOLD, '').replace(/^.:/, '').replace(/[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E\s\[\]]/g, '').length;
const snap = d => Math.ceil(d * 4) / 4;
const J = u => fetch(u).then(r => r.ok ? r.json() : {}), Q0 = new URLSearchParams(location.search);
/** เสียงพากย์: VO['010.1'] = ความยาวเป็นวิ (จาก voice.py) · ไม่มีไฟล์ = คลิปเงียบเหมือนเดิม · ฉากยืดให้พอดีเสียง คำขึ้นตามจังหวะพูด */
const [types, frames, VO] = await Promise.all([J('/build/types.json'), J('/build/frames.json'), Q0.has('voice') ? J('/build/voice.json') : {}]);
const LEAD = .12, TAIL = .38; let NOW = 0;
const dur = d => snap(Math.max(d, NOW ? LEAD + NOW + TAIL : 0)), say = (key, a) => { if (VO[key]) addCue(a + LEAD, 'v:' + key); return VO[key] || 0; };

/* ---------- บรรทัดตัวหนังสือ ---------- */
const PRE = { y: [YEL, INK, BLUE], b: [BLUE, '#fff', YEL], r: [RED, '#fff', YEL], w: ['#fff', INK, BLUE], k: [INK, '#fff', YEL], s: [INK, '#fff', YEL], S: ['none', 0, 0], n: ['none', 0, 0] };
/** วางหลายบรรทัดเรียงลงมา กึ่งกลางที่ cy · คืนเวลาที่บรรทัดสุดท้ายขึ้น */
function lines(S, L, { cy = 800, a = S.a, first, on = true, step = .42, max = 132, W = 880, plain } = {}) {
  const c = el('col', S.cam); let last = a, k = 0;
  L.forEach((s, i) => {
    let hold = 0; const m = s.match(HOLD); if (m) { hold = +m[1]; s = s.slice(m[0].length); }
    const p = s[1] === ':' ? s[0] : '', body = p ? s.slice(2) : s;
    const [b, col, hi] = p && b2(p, plain) || (plain ? ['none', plain, plain === INK ? BLUE : YEL] : PRE.k), sm = p === 's' || p === 'S';
    const t0 = last + (i ? step : 0) + hold, spoke = L.slice(0, i).reduce((n, x) => n + chars(x), 0) / Math.max(1, L.reduce((n, x) => n + chars(x), 0));
    const at = first && i < 2 && !hold ? a : NOW && step ? Math.max(last, S.a + LEAD + NOW * spoke - .05) : t0; last = at;
    const e = el('l' + (sm ? ' sm' : ''), c, body.replace(/\[(.+?)\]/g, `<em style="color:${hi}">$1</em>`)); e.style.cssText = `background:${b};color:${col}`;
    FIT.push(() => { const px = sm ? 62 : 100; e.style.fontSize = px + 'px'; const w = e.offsetWidth, z = Math.min(sm ? 62 : max, px * W / w); e.style.fontSize = z + 'px'; if (z < (sm ? 46 : 68)) LINT.push(`ตัวเล็ก ${Math.round(z)}px: ${body}`); });
    if (!(first && at === a)) addCue(at, p === 'y' || p === 'r' ? 'hit' : 'pop');
    const rot = p === 'y' || p === 'r' ? (k++ % 2 ? 1.4 : -1.6) : 0;
    S.on(t => { const on = t >= at; e.style.visibility = on ? '' : 'hidden'; if (!on) return; const q = first && at === a ? 1 : prog(t, at, .22), o = out(q); e.style.transform = p === 'y' || p === 'r' ? `rotate(${rot}deg) scale(${mix(1.4, 1, o)})` : `translateY(${(1 - o) * 46}px)`; e.style.opacity = Math.min(1, q * 3); });
  });
  FIT.push(() => { const h = c.offsetHeight; c.style.top = cy - h / 2 + 'px'; if (cy - h / 2 < 104 || cy + h / 2 > 1606) LINT.push(`เลยโซนปลอดภัย ${Math.round(cy - h / 2)}–${Math.round(cy + h / 2)}`); });
  return last;
}
const b2 = (p, plain) => p === 'S' || p === 'n' ? ['none', plain || '#fff', plain === INK ? BLUE : YEL] : PRE[p];
const need = (L, first) => { let last = 0; L.forEach((s, i) => { const m = s.match(HOLD), h = m ? +m[1] : 0; last = first && i < 2 && !h ? 0 : last + (i ? .42 : 0) + h; }); return Math.max(1.75, last + 1.1 + Math.max(0, L.reduce((n, s) => n + chars(s), 0) * .042 - last * .4)); };
function src(S, s, bg) { if (!s) return; const e = el('src', S.cam, `<span>${s[0] === '!' ? s.slice(1) : 'ที่มา: ' + s}</span>`), d = bg === undefined || dark(bg); e.firstChild.style.cssText = `background:${bg === undefined ? 'rgba(10,17,40,.72)' : 'none'};color:${d ? '#fff' : '#33405E'}`; FIT.push(() => { if (e.firstChild.offsetWidth > 900) LINT.push('ที่มายาวไป: ' + s); }); }
const foot = (S, f, o = {}) => { const L = [].concat(f), d = (S.b - S.a) / L.length; L.forEach((n, i) => vid(S, n, frames[n] || (LINT.push('ไม่มีฟุตเทจ ' + n), 1), { at: S.a + i * d, end: S.a + (i + 1) * d, br: o.br ?? .6, c: o.c, rate: o.rate ?? Math.min(1, 3.9 / d), zoom: i % 2 ? [1.14, 1.03] : [1.03, 1.14], filter: o.filter || '' })); };

/* ---------- ฉากแต่ละแบบ: รับ (a, first) คืนความยาว ---------- */
const KIND = {
  /** ฟุตเทจเต็มจอ + คำ */
  hook: (s, a, first) => { const d = dur(s.d || need(s.L, first)); scene(a, a + d, INK, S => { foot(S, s.f, s); lines(S, s.L, { first, cy: s.cy || 780, max: s.max }); src(S, s.src); }, { grid: s.grid ? undefined : '' }); return d; },
  /** พื้นสีเรียบ คำล้วน (ช่วงเงียบ) · box = ฟุตเทจในกรอบข้างล่าง */
  say: (s, a, first) => { const d = dur(s.d || need(s.L, first)), bg = BG[s.bg || 'paper']; scene(a, a + d, bg, S => { lines(S, s.L, { first, cy: s.cy || (s.box ? 480 : 800), plain: dark(bg) ? '#fff' : INK, max: s.max || 128 }); if (s.box) { vid(S, s.box, frames[s.box] || 1, { box: { x: 130, y: 850, w: 760, h: 620, rot: a * 7 % 2 < 1 ? -2 : 2 }, br: 1, rate: Math.min(1, 3.9 / d) }); addCue(a, 'whoosh'); } src(S, s.src, bg); }, { grid: dark(bg) ? 'rgba(255,255,255,.2)' : 'rgba(10,17,40,.13)' }); return d; },
  /** ตัวเลขวิ่ง */
  num: (s, a, first) => { const d = dur(s.d || Math.max(2.5, need(s.L, first) + .5)), bg = BG[s.bg || 'ink'], col = dark(bg) ? '#fff' : INK; scene(a, a + d, bg, S => {
    if (s.f) foot(S, s.f, { br: .38, ...s }); const e = el('num', S.cam), f0 = s.from ?? 0, dec = s.dec || 0; e.style.cssText = `color:${bg === YEL ? INK : YEL};top:${s.y || 420}px`; const fmt = v => v.toLocaleString('en', { minimumFractionDigits: dec, maximumFractionDigits: dec }); const put = v => e.innerHTML = `${s.pre || ''}${s.raw ? Math.round(v) : fmt(v)}${s.u ? `<small>${s.u}</small>` : ''}`;
    FIT.push(() => { put(Math.max(f0, s.to)); e.style.width = 'max-content'; e.style.fontSize = '100px'; e.style.fontSize = Math.min(430, 100 * 860 / e.offsetWidth) + 'px'; e.style.width = '900px'; });
    S.on(t => { put(mix(f0, s.to, out(prog(t, a, s.roll || .9)))); e.style.transform = `scale(${1 + .06 * Math.max(0, 1 - Math.abs(t - a - (s.roll || .9)) * 6)})`; }); for (let i = 0; i < 6; i++) addCue(a + i * .11, 'tick'); addCue(a + (s.roll || .9), 'hit');
    lines(S, s.L, { a: a + (first ? 0 : .3), first, cy: s.cy || 1080, plain: s.f ? undefined : col }); src(S, s.src, s.f ? undefined : bg); }, { grid: 'rgba(255,255,255,.18)' }); return d; },
  /** สองแท่งเทียบกัน (เริ่มที่ศูนย์ ป้ายเลขบนแท่ง) */
  vs: (s, a, first) => { const d = dur(s.d || 4.25), bg = BG[s.bg || 'paper'], col = dark(bg) ? '#fff' : INK; scene(a, a + d, bg, S => {
    lines(S, s.L, { first, cy: 330, plain: col, max: 104 }); const M = Math.max(s.A[1], s.B[1]), base = 1330;
    [[s.A, 150, a + .5, '#9AA6C6'], [s.B, 600, a + 1.3, BLUE]].forEach(([[lb, v, u], x, at, c]) => { const b = el('bar', S.cam), n = el('bl', S.cam), l = el('bl', S.cam, lb), H = 640 * v / M; b.style.background = c; n.style.cssText = `left:${x - 85}px;font:400 140px/1 Anton;color:${c === BLUE ? BLUE : '#5B6786'}`; l.style.cssText = `left:${x - 85}px;top:${base + 16}px;font:900 64px/1.25 Kanit;color:${col}`; addCue(at, 'whoosh'); addCue(at + .7, 'hit');
      FIT.push(() => { l.style.width = 'max-content'; const w = l.offsetWidth; l.style.width = '440px'; if (w > 440) l.style.fontSize = 64 * 430 / w + 'px'; if (w > 560) LINT.push('ป้ายแท่งยาว: ' + lb); });
      S.on(t => { const p = out(prog(t, at, .8)), h = H * p; show(l, 1); b.style.cssText = `position:absolute;left:${x}px;width:270px;top:${base - h}px;height:${h}px;background:${c};border-radius:26px 26px 0 0;z-index:5`; n.style.top = base - h - 160 + 'px'; n.innerHTML = show(n, t >= at) ? `${(v * p).toFixed(v % 1 ? 1 : 0)}<span style="font:900 .4em Kanit;margin-left:.1em">${u || ''}</span>` : ''; }); }); src(S, s.src, bg); }, { grid: 'rgba(10,17,40,.1)' }); return d; },
  /** มีม: ฟุตเทจสีจริง + กล่องข้อความขาว */
  meme: (s, a) => { const T = [].concat(s.T), d = dur(s.d || T.reduce((n, x) => n + Math.max(2, 1 + chars(x) * .06), 0) + .6); scene(a, a + d, INK, S => { foot(S, s.f, { br: 1, ...s }); let at = a; const tot = T.reduce((n, x) => n + chars(x), 0); T.forEach((x, i) => { const b = at, e = i === T.length - 1 ? 99 : at + (d - .6) * chars(x) / tot; at = e; const m = el('mb', S.cam, `<div>${x.replace(/\n/g, '<br>')}</div>`); m.style.top = (s.y || 210) + 'px'; if (i) addCue(b, 'boom'); FIT.push(() => { const g = m.firstChild; if (g.offsetWidth > 900) { const z = 74 * 900 / g.offsetWidth; g.style.fontSize = z + 'px'; if (z < 58) LINT.push('มีมตัวเล็ก ' + Math.round(z)); } }); S.on(t => show(m, t >= b && t < e)); }); }, { grid: '', push: .02 }); return d; },
  /** หน้าจอแอปจริง: กรอบอยู่นิ่ง ข้างในเปลี่ยนตามที่ถ่ายมา */
  app: (s, a, first) => {
    const Q = [], add = (f, d, o = {}) => Q.push({ f, d, ...o });
    let sc = s.s || 2.05; const H = 1316;
    for (const k of [].concat(s.take)) {
      if (typeof k === 'object') { const n = k.n || 1; if (n > 1) for (let i = 0; i < n; i++) add(`app/${k.f}${String(i + (k.i || 0)).padStart(2, '0')}`, (k.d || 1.5) / n, { y: k.y || 0, tap: i ? 0 : k.tap }); else add(`app/${k.f}`, k.d || 1.6, { y: k.y || 0, tap: k.tap, snd: k.snd }); continue; }
      const [key, m] = k.split('+'), F = types[key], n = F.find(x => x.kind === 'typed').n; if (!s.s) sc = n > 2 ? 1.8 : n > 1 ? 1.92 : 2.05; const w = H / sc, low = 844 - w, ty = F.filter(x => x.kind === 'type'), td = Math.min(2.6, Math.max(1.1, ty.length * .1));
      for (const x of F) { const f = `type/${key}/${x.f}`; if (x.kind === 'home0') add(f, .7, { y: Math.min(low, 170), tap: x.tap }); if (x.kind === 'open') add(f, .3, { y: low }); if (x.kind === 'type') add(f, td / ty.length, { y: low, snd: 'key' }); if (x.kind === 'typed') add(f, 1.05 + n * .2, { y: low, tap: x.tap, late: 1 }); if (x.kind === 'saving') add(f, .05, { y: low }); if (x.kind === 'home1') add(f, m ? 1 : 1.7, { y: 0, snd: 'win', tap: m ? [340, 556] : 0, late: 1 }); if (m && x.kind === 'done') add(f, .05, { y: 0 }); if (m && x.kind === 'done1') add(f, 1.5, { y: 0, snd: 'win' }); }
    }
    const tot = Q.reduce((n, q) => n + q.d, 0), d = dur(tot + (s.hold || 0)), bg = BG[s.bg || 'blue'], W = Math.round(390 * sc), X = 510 - W / 2, Y = s.L.length > 1 ? 346 : 270, HH = 1600 - Y;
    scene(a, a + d, bg, S => { if (s.f) foot(S, s.f, { br: .45, filter: 'blur(14px)', ...s }); lines(S, s.L, { first: 1, cy: s.L.length > 1 ? 218 : 186, plain: s.f ? undefined : dark(bg) ? '#fff' : INK, max: s.L.length > 1 ? 74 : 104 });
      const b = el('box', S.cam); b.style.cssText = `left:${X - 12}px;top:${Y}px;width:${W + 24}px;height:${HH}px${bg === INK && !s.f ? ';border-color:#fff' : ''}`; let at = a; const im = document.createElement('img'); b.append(im); const pre = new Set();
      for (const q of Q) { q.at = at; at += q.d; q.y2 = q.y + (H - HH) / sc * (q.y > 60 ? 1 : 0); pre.add(`/build/${q.f}.jpg`); if (q.snd && !(q.snd === 'key' && Math.round(q.at * 30) % 2)) addCue(q.at, q.snd); if (q.tap) { q.ta = q.late ? q.at + q.d - .4 : q.at + Math.max(0, q.d - .4); addCue(q.ta + .1, 'tap'); const c = el('dot', b); S.on(t => { if (!show(c, t >= q.ta && t < q.ta + .36)) return; const p = prog(t, q.ta, .36); c.style.left = q.tap[0] * sc + 'px'; c.style.top = (q.tap[1] - q.y2) * sc + 'px'; c.style.transform = `scale(${mix(1.5, .8, out(p * 1.6 > 1 ? 1 : p * 1.6))})`; c.style.opacity = p > .8 ? (1 - p) * 5 : 1; }); } }
      S.on(t => { let q = Q[0]; for (const x of Q) if (t >= x.at - 1e-6) q = x; const u = `/build/${q.f}.jpg`; if (!im.src.endsWith(u)) im.src = u; im.style.top = -q.y2 * sc + 'px'; }); pre.forEach(u => C.imgs.push(u)); addCue(a, 'whoosh');
    }, { grid: 'rgba(255,255,255,.22)', push: 0 }); return d; },
  /** การ์ตูน: cast {L:'keng',R:'bas'} · B = [[ใครพูด 'L'|'R'|'C', 'ข้อความ', {L:'อารมณ์',R:'อารมณ์', d, th}]] */
  toon: (s, a, first) => {
    const bg = BG[s.bg || 'sky']; let at = a; const B = s.B.map(([w, x, o = {}], j) => { const v = say(`${s.key}.${j}`, at), d = snap(Math.max(o.d || Math.max(1.5, .85 + chars(x) * .062), v ? LEAD + v + .3 : 0)); const b = { w, x, o, at, d }; at += d; return b; }), d = at - a, M = {};
    for (const k of Object.keys(s.cast)) { M[k] = []; let cur; B.forEach(b => { const m = b.o[k] || cur || 'smile'; if (m !== cur) M[k].push([m, b.at]); cur = m; }); }
    scene(a, at, bg, S => {
      for (const [k, who] of Object.entries(s.cast)) guy(S, who, M[k], ...(k === 'L' ? [-10, 880, 560] : k === 'R' ? [490, 880, 560] : [150, 760, 720]), { from: first || s.keep ? [0, 0] : k === 'L' ? [-700, 0] : k === 'R' ? [700, 0] : [0, 700], flip: k === 'R', tag: s.tag?.[k] });
      if (s.cap) lines(S, ['s:' + s.cap], { first: 1, cy: 190 });
      B.forEach((b, i) => { if (!b.x) return; const e = el(`bb ${b.w}${b.o.th ? ' th' : ''}`, S.cam, b.x.replace(/\n/g, '<br>').replace(/\[(.+?)\]/g, `<em style="font-style:normal;color:${BLUE}">$1</em>`)), c = b.o.c === 'r' ? RED : b.o.c === 'k' ? INK : b.o.c === 'y' ? YEL : '#fff'; e.style.setProperty('--b', c); e.style.background = c; e.style.color = c === RED || c === INK ? '#fff' : INK; e.style.transformOrigin = b.w === 'L' ? '15% 110%' : b.w === 'R' ? '85% 110%' : '50% 110%';
        FIT.push(() => { let w = e.offsetWidth; if (w > 880) { const z = 90 * 880 / w; e.style.fontSize = z + 'px'; if (z < 66) LINT.push(`บอลลูนตัวเล็ก ${Math.round(z)}: ${b.x}`); w = e.offsetWidth; } const h = e.offsetHeight, bot = b.w === 'C' ? 760 : 850; e.style.top = bot - h + 'px'; e.style.left = (b.w === 'L' ? 60 : b.w === 'R' ? 960 - w : 510 - w / 2) + 'px'; });
        if (!(first && !i)) addCue(b.at, b.o.snd || 'pop'); S.on(t => { if (!show(e, t >= b.at && t < b.at + b.d)) return; e.style.transform = `scale(${first && !i ? 1 : pop(prog(t, b.at, .35))})`; }); });
    }, { grid: 'rgba(255,255,255,.4)', push: .03 }); return d; },
  /** ภาพวาดประกอบ */
  draw: (s, a, first) => { const d = dur(s.d || Math.max(DRAW[s.g].d || 3, need(s.L, first) + .5)), bg = BG[s.bg || 'paper']; scene(a, a + d, bg, S => {
    lines(S, s.L, { first, cy: s.cy || 330, plain: dark(bg) ? '#fff' : INK, max: 112 }); const e = el('dr', S.cam, `<svg viewBox="0 0 900 900">${DRAW[s.g].svg(s)}</svg>`); e.style.top = (s.y || 540) + 'px'; const P = [...e.querySelectorAll('[k]')].map(x => ({ x, k: x.getAttribute('k'), at: a + +(x.getAttribute('a') || 0) - (first && DRAW[s.g].pre && +(x.getAttribute('a') || 0) < 1.5 ? 3 : 0), d: +(x.getAttribute('u') || .4), end: x.getAttribute('z') ? a + +x.getAttribute('z') : 1e9 }));
    P.forEach(p => { if (p.k !== 'hold' && p.at > a) addCue(p.at, p.k === 'draw' ? 'tick' : 'pop'); });
    S.on(t => { P.forEach(p => { const q = prog(t, p.at, p.d), on = t >= p.at && t < p.end; p.x.style.visibility = on ? 'visible' : 'hidden'; if (!on) return; if (p.k === 'draw') { p.x.setAttribute('pathLength', 1); p.x.style.strokeDasharray = '1 1'; p.x.style.strokeDashoffset = 1 - inOut(q); } if (p.k === 'pop') p.x.style.transform = `scale(${pop(q)})`; if (p.k === 'up') { p.x.style.transform = `translateY(${(1 - out(q)) * 120}px)`; p.x.style.opacity = q; } if (p.k === 'wob') p.x.style.transform = `rotate(${Math.sin(t * 7) * 3}deg)`; }); DRAW[s.g].on?.(e, t - a, { prog, out, mix, inOut, clamp, pop }, s); }); src(S, s.src, bg); }, { grid: dark(bg) ? 'rgba(255,255,255,.18)' : 'rgba(10,17,40,.1)' }); return d; },
  /** ปิดท้าย ≤ 2 วิ */
  end: (s, a) => { const d = Math.max(s.d || 2, NOW ? LEAD + NOW + .5 : 0), bg = BG[s.bg || 'blue'], col = dark(bg) ? '#fff' : INK; scene(a, a + d, bg, S => { const i = document.createElement('img'); i.src = '/build/app/icon.png'; i.className = 'ic'; S.cam.append(i); i.style.top = '500px'; S.on(t => i.style.transform = `scale(${mix(.7, 1, pop(prog(t, a, .4)))})`); lines(S, [...[].concat(s.L || []), 'n:SABAii', 'S:sabaii.app · ใช้ฟรีบนเว็บ'], { first: 1, cy: s.L ? 1040 : 990, plain: col, step: 0, max: 120 }); addCue(a, 'win'); }); return d; },
};
// สีพื้นฉากแอปกับฉากจบหมุนตามเลขคลิป จะได้ไม่น้ำเงินเหมือนกันทั้งร้อยคลิป
const pickBg = (L, prev, n) => { for (let i = 0; i < L.length; i++) { const c = L[(n + i) % L.length]; if (c !== prev) return c; } };
clip.S.forEach((s, i) => { if (s.k === 'app') s.bg ??= pickBg(['blue', 'lav', 'yel', 'mint', 'peach'], clip.S[i - 1]?.bg, +clip.id); if (s.k === 'end') s.bg = s.bg === 'ink' ? 'ink' : pickBg(['blue', 'yel', 'sky', 'ink', 'lav'], clip.S[i - 1]?.bg, +clip.id); });
let t = 0; clip.S.forEach((s, i) => { s.at = t; s.key = `${id}.${i}`; NOW = s.k === 'toon' ? 0 : say(s.k === 'end' && !s.L ? endKey(id) : s.key, t); t += KIND[s.k](s, t, i === 0); });
const D = t, mus = clip.m || 'm-app'; C.CUES.push([0, mus, clip.quiet ? D - clip.quiet : D]);
window.CUES = C.CUES; window.D = D; window.STARTS = clip.S.map(s => s.at); window.seek = async t => { C.seek(t); await C.settle(); };
window.ready = (async () => { await bakeAll(); await C.ready(); FIT.forEach(f => f()); for (const s of clip.S) if (s.k === 'end' && s.d > 2) LINT.push('ท้ายยาว'); window.LINT = LINT; })();
