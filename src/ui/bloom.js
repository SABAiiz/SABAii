// 0.57.38 ปฏิทินบาน + ป้ายงอกจากขอบ (เจ้าของส่งภาพ daterange.js: "เอาอันนี้ไปใช้กับปฏิทิน")
//   รูปทรง = กล่องมุมโค้ง รวมแบบนุ่ม (smin) กับแคปซูลของป้าย → เนื้อเดียวกัน รอยต่อเว้าโค้ง
//   ไม่วาดทีละพิกเซล: เดินตามเส้นขอบ (ระยะ = 0) แล้วใช้เส้นนั้นตัดชั้นพื้นหลัง (clip-path) → สีและโหมดมืดมาจาก CSS ตามปกติ
const calmMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
/** รวมสองระยะแบบนุ่ม · k = ความกว้างของรอยต่อ */
export const smin = (a, b, k) => { if (k <= 0) return Math.min(a, b); const m = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - m * m * k / 4; };
export function sdRoundBox(px, py, cx, cy, hw, hh, r) {
  const x = Math.abs(px - cx) - hw + r, y = Math.abs(py - cy) - hh + r;
  return Math.min(Math.max(x, y), 0) + Math.hypot(Math.max(x, 0), Math.max(y, 0)) - r;
}
export const sdCapsuleH = (px, py, cx, cy, half, r) => Math.hypot(Math.max(Math.abs(px - cx) - half, 0), py - cy) - r;

const TAG_R = 14, TAG_UP = 16; // ป้ายสูง 28 · ลอยเหนือขอบ 16 (เท่าภาพ: CY - 74 เมื่อกล่องสูงครึ่งละ 58)
export const TAG_ROOM = TAG_R + TAG_UP;
export const tagY = (top, t) => lerp(top + 12, top - TAG_UP, t);

/** ระยะถึงขอบของรูปทรงทั้งก้อน · s = { cx, cy, hw, hh, r, tag 0..1, tw กว้างป้าย } */
export function shapeSdf(s) {
  const r = Math.min(s.r, s.hw, s.hh), t = s.tag * Math.min(1, s.hw / 60, s.hh / 30); // กล่องยังเล็ก = ป้ายเล็กตาม
  if (!(t > .02)) return (x, y) => sdRoundBox(x, y, s.cx, s.cy, s.hw, s.hh, r);
  const e = smoothstep(t), k = lerp(26, 20, e) * Math.min(1, t / .2);
  const by = tagY(s.cy - s.hh, t), rad = lerp(4, TAG_R, e), half = Math.max(0, s.tw / 2 - TAG_R) * e;
  return (x, y) => smin(sdRoundBox(x, y, s.cx, s.cy, s.hw, s.hh, r), sdCapsuleH(x, y, s.cx, by, half, rad), k);
}
/** ขอบครึ่งซ้ายบน: จากกลางขอบซ้าย ขึ้นไปจนถึงกลางบน (อีกครึ่งกลับด้านเอา) */
export function traceEdge(s, step = 3) {
  const d = shapeSdf(s), E = .05, pts = [];
  const grad = (x, y) => [(d(x + E, y) - d(x - E, y)) / (2 * E), (d(x, y + E) - d(x, y - E)) / (2 * E)];
  const snap = p => { for (let i = 0; i < 3; i++) { const v = d(p[0], p[1]); if (Math.abs(v) < .01) break; const g = grad(p[0], p[1]), n = g[0] * g[0] + g[1] * g[1] || 1; p[0] -= v * g[0] / n; p[1] -= v * g[1] / n; } return p; };
  let p = snap([s.cx - s.hw, s.cy]);
  for (let i = 0; i < 900 && p[0] < s.cx; i++) {
    pts.push(p);
    const g = grad(p[0], p[1]), n = Math.hypot(g[0], g[1]) || 1;
    p = snap([p[0] - g[1] / n * step, p[1] + g[0] / n * step]);
  }
  const last = pts[pts.length - 1]; pts.push([s.cx, last ? last[1] : s.cy - s.hh]);
  return pts;
}
export function shapePath(s, dx = 0, dy = 0) {
  const { cx, cy, hw, hh } = s, r = Math.min(s.r, hw, hh), f = (x, y) => (x + dx).toFixed(1) + ' ' + (y + dy).toFixed(1);
  if (hw < 1 || hh < 1) return 'M0 0';
  const left = traceEdge(s), right = left.slice(0, -1).reverse().map(([x, y]) => [2 * cx - x, y]), R = r.toFixed(1);
  return 'M' + [...left, ...right].map(p => f(p[0], p[1])).join('L')
    + `L${f(cx + hw, cy + hh - r)}A${R} ${R} 0 0 1 ${f(cx + hw - r, cy + hh)}L${f(cx - hw + r, cy + hh)}A${R} ${R} 0 0 1 ${f(cx - hw, cy + hh - r)}Z`;
}

/** สปริง: x วิ่งหา to · ซอยก้าวเล็ก ไม่ระเบิดเมื่อเฟรมหาย */
export class Spring {
  constructor(x = 0, k = 420, c = 30) { this.x = this.to = x; this.v = 0; this.k = k; this.c = c; }
  step(dt) { for (let left = Math.min(dt, 1 / 30); left > 1e-6;) { const s = Math.min(left, 1 / 240); left -= s; this.v += ((this.to - this.x) * this.k - this.v * this.c) * s; this.x += this.v * s; } return this.x; }
  rest(eps) { if (Math.abs(this.to - this.x) > eps || Math.abs(this.v) > eps * 20) return false; this.snap(); return true; }
  snap() { this.x = this.to; this.v = 0; }
}

/** ชิ้นส่วนของกล่องบาน: host > ชั้นพื้น · เส้นขอบ · เนื้อหา · ป้าย */
export function bloomParts(host, body, bgClass) {
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path'), svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'blm-line'); svg.setAttribute('aria-hidden', 'true'); svg.append(path);
  const div = cls => { const e = document.createElement('div'); e.className = cls; e.setAttribute('aria-hidden', 'true'); return e; }, bg = div('blm-bg ' + bgClass), tag = div('blm-tag');
  host.classList.add('blm'); body.classList.add('blm-body'); host.replaceChildren(bg, svg, body, tag);
  return { host, body, bg, svg, path, tag };
}

/** ตัวคุมหนึ่งตัวต่อปฏิทินหนึ่งที่ · หน้าวาดใหม่ได้ตลอด (bind ซ้ำ) ค่าสปริงอยู่ที่นี่จึงไม่เริ่มใหม่
 *  flow = อยู่ในหน้า: ความสูงของ host และที่ว่างให้ป้ายเดินตามสปริง · ไม่ flow = กล่องลอย ป้ายยื่นออกนอก host */
export function createBloom({ flow = false, radius = 26, pad = 16, below = () => 0, gap = 0 } = {}) {
  const sp = { cx: new Spring(), cy: new Spring(), hw: new Spring(), hh: new Spring(), tag: new Spring(0, 380, 24), tw: new Spring(60) };
  const top = flow ? 6 : TAG_ROOM + 10, bottom = flow ? 12 : 48; // ระยะที่ชั้นพื้นเผื่อไว้นอก host
  let el = null, size = null, home = null, text = '', raf = 0, last = 0, closing = null, live = false, ro = null;
  const natural = () => { const b = el.body, p = b.style.paddingTop; if (flow) b.style.paddingTop = ''; const s = { w: el.host.offsetWidth, h: b.offsetHeight }; if (flow) b.style.paddingTop = p; return s; };
  function aim() {
    const t = closing ? home : { cx: size.w / 2, cy: (size.h + below()) / 2, hw: size.w / 2, hh: (size.h + below()) / 2 };
    sp.cx.to = t.cx; sp.cy.to = t.cy; sp.hw.to = t.hw; sp.hh.to = t.hh; sp.tag.to = !closing && text ? 1 : 0;
    const [k, c] = closing ? [620, 50] : [420, 31]; for (const n of ['cx', 'cy', 'hw', 'hh']) { sp[n].k = k; sp[n].c = c; }
  }
  function paint(moving) {
    const t = Math.max(0, sp.tag.x), room = flow ? TAG_ROOM * t : 0, hh = Math.max(0, sp.hh.x), hw = Math.max(0, sp.hw.x);
    const s = { cx: sp.cx.x, cy: sp.cy.x + room, hw, hh, r: radius, tag: t, tw: sp.tw.x }, d = shapePath(s, pad, top);
    el.bg.style.clipPath = `path("${d}")`; el.path.setAttribute('d', d);
    const seen = flow ? smoothstep(hh / 16) : 1; el.bg.style.opacity = el.svg.style.opacity = seen;
    el.tag.style.transform = `translate(${s.cx.toFixed(1)}px,${tagY(s.cy - hh, t).toFixed(1)}px) translate(-50%,-50%) scale(${lerp(.5, 1, smoothstep(t)).toFixed(3)})`;
    el.tag.style.opacity = smoothstep((t - .35) / .5);
    if (flow) {
      el.body.style.paddingTop = `calc(var(--blm-pt, 14px) + ${room.toFixed(1)}px)`;
      el.host.style.height = moving ? Math.max(0, s.cy + hh).toFixed(1) + 'px' : '';
      el.host.style.marginTop = moving ? (gap * smoothstep(hh / 30)).toFixed(1) + 'px' : '';
    }
    // เนื้อหาอยู่ตำแหน่งจริงตั้งแต่แรก แล้วรูปทรงเผยให้เห็น (ไม่ย่อตัวหนังสือ)
    const full = size ? Math.min(hw / (size.w / 2 || 1), hh / ((size.h + below()) / 2 || 1)) : 1;
    el.body.style.clipPath = moving ? `path("${shapePath({ ...s, tag: 0 })}")` : ''; el.body.style.opacity = moving ? smoothstep((full - .35) / .5) : '';
  }
  function finish() { cancelAnimationFrame(raf); raf = 0; if (!closing && el.host.isConnected) { size = natural(); aim(); } /* หมุนจอระหว่างบาน */ for (const s of Object.values(sp)) s.snap(); const end = closing; if (end) { closing = null; live = false; paint(true); end(); } else paint(false); }
  function tick(now) {
    const dt = last ? (now - last) / 1000 : 1 / 60; last = now;
    if (!el?.host.isConnected) { raf = 0; if (closing) { const end = closing; closing = null; live = false; end(); } return; }
    for (const s of Object.values(sp)) s.step(dt);
    const still = ['cx', 'cy', 'hw', 'hh', 'tw'].map(n => sp[n].rest(.3)).every(Boolean) & sp.tag.rest(.004);
    if (still || (closing && sp.hh.x - sp.hh.to < 1 && sp.hw.x - sp.hw.to < 2)) return finish();
    paint(true); raf = requestAnimationFrame(tick);
  }
  function run() { aim(); if (calmMotion() || document.hidden || !size.w) return finish(); paint(true); if (!raf) { last = 0; raf = requestAnimationFrame(tick); } }
  return {
    get live() { return live; },
    /** ผูกกับชิ้นที่เพิ่งวาด (ต้องอยู่ในหน้าแล้ว) · from = จุดเริ่มบาน เทียบกับ host · label = ข้อความบนป้าย ('' = เก็บป้าย) */
    bind(parts, { from, label = '' }) {
      el = parts; size = natural();
      el.svg.style.inset = el.bg.style.inset = `${-top}px ${-pad}px ${-bottom}px`;
      if (from) home = from;
      const had = live && sp.tag.x > .05;
      if (!live) { live = true; for (const n of ['cx', 'cy', 'hw', 'hh']) { sp[n].x = home[n]; sp[n].v = 0; } sp.tag.x = sp.tag.v = 0; }
      this.label(label, !had);
      ro?.disconnect(); ro = new ResizeObserver(() => {
        if (!el.host.isConnected) return ro.disconnect();
        if (raf) return; const n = natural(); if (Math.abs(n.w - size.w) < 1 && Math.abs(n.h - size.h) < 1) return;
        size = n; aim(); finish();
      }); ro.observe(el.body);
    },
    label(t, jump = false) {
      text = t; if (t) this.shown = t; el.tag.textContent = this.shown || '';
      sp.tw.to = Math.max(TAG_R * 2, el.tag.offsetWidth); if (jump) sp.tw.snap();
      run();
    },
    reopen() { closing = null; },
    close(done) { if (!live || !el?.host.isConnected) { live = false; return done(); } closing = done; run(); },
  };
}
