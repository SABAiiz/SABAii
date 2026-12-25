// 0.99.30 แถบเวลาของไอโฟน = สีเดียวกับส่วนของหน้าที่ติดขอบบน (เจ้าของ: "ขอแบบตรงกับพื้นที่ใกล้ ๆ กันกับของขอบจอ")
//   iOS 26 ไม่ใช้ theme-color: ดูดสีจากกล่องที่ตรึงชิดขอบบน (กว้างเต็มจอ · สูงเกิน 10px · background-color ทึบ)
//   และดูดใหม่เฉพาะตอนกล่องนั้นโผล่/หายไป → เปลี่ยนสี = ใส่ชิ้นใหม่ ไม่ใช่แก้สีของชิ้นเดิม
//   theme-color ยังตั้งให้ตรงกันไว้ด้วย (iOS เก่า)
const COLOR = /(?:rgba?|hsla?|color|oklab|oklch|lab|lch)\([^()]*\)/g;
const cv = document.createElement('canvas'); cv.width = cv.height = 1;
const cx = cv.getContext('2d', { willReadFrequently: true });
const px = () => [...cx.getImageData(0, 0, 1, 1).data];
const alphaOf = new Map();
function alpha(c) {
  if (!alphaOf.has(c)) { if (alphaOf.size > 300) alphaOf.clear(); cx.clearRect(0, 0, 1, 1); cx.globalAlpha = 1; cx.fillStyle = 'rgba(0,0,0,0)'; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); alphaOf.set(c, px()[3] / 255); }
  return alphaOf.get(c);
}
/** แยกชั้นของ background-image ที่คั่นด้วย , นอกวงเล็บ */
function split(s) { const out = []; let d = 0, a = 0; for (let i = 0; i < s.length; i++) { if (s[i] === '(') d++; else if (s[i] === ')') d--; else if (s[i] === ',' && !d) { out.push(s.slice(a, i).trim()); a = i + 1; } } out.push(s.slice(a).trim()); return out; }
/** สีที่ขอบบนของชั้นสี/ไล่สี (บนสุดก่อน) · ไล่สีแนวนอนกับวงกลมบอกสีขอบบนไม่ได้ = ข้าม */
export function paints(cs) {
  const list = [];
  if (cs.backgroundImage !== 'none') for (const g of split(cs.backgroundImage)) {
    if (!/^linear-gradient/.test(g) || /^linear-gradient\((?:-?90deg|270deg|to (?:left|right))\b/.test(g)) continue;
    const c = g.match(COLOR); if (c) list.push(/^linear-gradient\((?:0deg|360deg|to top)/.test(g) ? c.at(-1) : c[0]);
  }
  list.push(cs.backgroundColor); return list;
}
/** สีของหน้าที่ติดขอบบนกลางจอ: ไล่จากชั้นบนลงล่างจนเจอสีทึบ แล้วผสมกลับขึ้นมา
 *  0.99.31 รูป = ข้าม ใช้สีหน้าที่อยู่หลังรูป (สีเฉลี่ยของรูปไม่เหมือนสีไหนในหน้าเลย และเปลี่ยนทุกครั้งที่เลื่อน)
 *  ชั้นที่กำลังจางเข้า/ออก = นับเต็ม จะได้สีปลายทางทันที ไม่ไล่สีกลางทาง */
export function edgeColor(y = 4) {
  const w = innerWidth, stack = [];
  const add = (c, o) => { const a = alpha(c) * o; if (a > .01) stack.push([c, o]); return a > .98; };
  const seen = n => n.getAnimations?.().length ? 1 : +getComputedStyle(n).opacity;
  scan: for (const e of document.elementsFromPoint(w / 2, y)) {
    const r = e.getBoundingClientRect(); if (r.width < w * .9 || r.height < innerHeight * .9) continue; // เฉพาะชั้นที่เป็นหน้า/ม่าน ไม่ใช่ปุ่ม ป้าย หรือแบนเนอร์
    let o = 1; for (let n = e; n && n !== document.body; n = n.parentElement) o *= seen(n);
    const be = getComputedStyle(e, '::before');
    if (be.content !== 'none' && be.content !== 'normal' && be.position === 'absolute' && be.visibility === 'visible') {
      const t = r.top + parseFloat(be.top), l = r.left + parseFloat(be.left);
      if (t <= y && t + parseFloat(be.height) >= y && l <= w / 2 && parseFloat(be.width) >= w * .9) for (const c of paints(be)) if (add(c, o * be.opacity)) break scan;
    }
    for (const c of paints(getComputedStyle(e))) if (add(c, o)) break scan;
  }
  if (!stack.length) return '';
  cx.globalAlpha = 1; cx.fillStyle = document.documentElement.dataset.theme === 'dark' ? '#0D1015' : '#fff'; cx.fillRect(0, 0, 1, 1);
  for (const [c, o] of stack.reverse()) { cx.globalAlpha = o; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); }
  cx.globalAlpha = 1; return `rgb(${px().slice(0, 3).join(', ')})`;
}
let strip = null, now = '', next = '', timer = 0;
const near = (a, b) => { const x = a.match(/\d+/g), y = b.match(/\d+/g); return !!x && !!y && x.every((v, i) => Math.abs(v - y[i]) <= 2); };
/** ใส่ชิ้นใหม่ทับก่อน แล้วค่อยถอดชิ้นเก่า: ถอดก่อน = มีเฟรมที่ไม่มีแถบ ไอโฟนกระพริบ
 *  อยู่นอก body: body ใช้ :has() หลายกฎ เพิ่ม/ลดลูกของ body = คำนวณสไตล์ใหม่ทั้งแอป */
function paint(c) {
  const old = strip; now = c;
  strip = document.createElement('div'); strip.id = 'topbar-tone'; strip.setAttribute('aria-hidden', 'true');
  strip.style.backgroundColor = c; document.documentElement.append(strip);
  if (old) setTimeout(() => old.remove(), 120);
  const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = c;
}
/** อ่านได้สีเดิมสองครั้งติด = นิ่งแล้วค่อยเปลี่ยน */
function look() {
  clearTimeout(timer); timer = 0; if (document.hidden) return;
  const c = edgeColor(); if (!c) return;
  if (!now) return paint(next = c);
  if (near(c, now)) { next = c; return; }
  if (c === next) paint(c); else { next = c; timer = setTimeout(look, 60); }
}
const soon = () => { timer ||= setTimeout(look, 40); };
/** เปิดเฉพาะไอโฟน/ไอแพด · เริ่มตอนหน้าเปิดแอปเริ่มจาง: ก่อนหน้านั้นแถบขาวเท่าหน้าเปิด (ไอโฟนดูดจาก #boot) */
export function initTopbar() {
  if (!('standalone' in navigator) || navigator.maxTouchPoints < 2 || document.documentElement.dataset.dv) return;
  const go = () => {
    for (const t of ['hashchange', 'popstate', 'pageshow', 'resize']) addEventListener(t, soon);
    for (const t of ['click', 'transitionend', 'animationend']) document.addEventListener(t, soon, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) soon(); });
    setInterval(soon, 1000); look();
  };
  const b = document.getElementById('boot'), up = () => b?.isConnected && !b.classList.contains('out');
  if (!up()) return go();
  const t = setInterval(() => { if (!up()) { clearInterval(t); go(); } }, 30);
}
