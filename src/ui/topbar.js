// 0.99.30 แถบเวลาของไอโฟน = สีเดียวกับส่วนของหน้าที่ติดขอบบน (เจ้าของ: "ขอแบบตรงกับพื้นที่ใกล้ ๆ กันกับของขอบจอ")
//   iOS 26 ไม่ใช้ theme-color: ดูดสีจากกล่องที่ตรึงชิดขอบบน (กว้างเต็มจอ · สูงเกิน 10px · background-color ทึบ)
//   และดูดใหม่เฉพาะตอนกล่องนั้นโผล่/หายไป → เปลี่ยนสี = ถอดชิ้นเก่า ใส่ชิ้นใหม่ในเฟรมถัดไป ไม่ใช่แก้สีของชิ้นเดิม
//   theme-color ยังตั้งให้ตรงกันไว้ด้วย (iOS เก่า)
const COLOR = /(?:rgba?|hsla?|color|oklab|oklch|lab|lch)\([^()]*\)/g;
const cv = document.createElement('canvas'); cv.width = cv.height = 1;
const cx = cv.getContext('2d', { willReadFrequently: true });
const px = () => [...cx.getImageData(0, 0, 1, 1).data];
const alphaOf = new Map(), pics = new Map();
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
    if (/^url\(/.test(g)) { list.push(g); continue; }
    if (!/^linear-gradient/.test(g) || /^linear-gradient\((?:-?90deg|270deg|to (?:left|right))\b/.test(g)) continue;
    const c = g.match(COLOR); if (c) list.push(/^linear-gradient\((?:0deg|360deg|to top)/.test(g) ? c.at(-1) : c[0]);
  }
  list.push(cs.backgroundColor); return list;
}
/** สีเฉลี่ยตามแนวขอบบนของรูปที่วางแบบเต็มกล่อง (cover กลาง) · y = ระยะจากขอบบนของกล่อง · ยังโหลดไม่เสร็จ/อ่านไม่ได้ = null แล้วดูใหม่เมื่อโหลดเสร็จ */
function photo(url, w, h, y) {
  let p = pics.get(url);
  if (!p) {
    if (pics.size > 24) pics.delete(pics.keys().next().value);
    pics.set(url, p = { im: new Image(), tone: {} });
    if (/^https?:/.test(url) && !url.startsWith(location.origin + '/')) p.im.crossOrigin = 'anonymous';
    p.im.onload = soon; p.im.src = url;
  }
  const { im, tone } = p; if (!im.complete || !im.naturalWidth) return null;
  const k = [w, h, y].map(Math.round).join();
  if (!(k in tone)) {
    if (Object.keys(tone).length > 60) p.tone = {};
    let c = null;
    try {
      const z = Math.max(w / im.naturalWidth, h / im.naturalHeight), sw = w / z, sy = (im.naturalHeight - h / z) / 2 + y / z;
      const t = document.createElement('canvas'); t.width = 32; t.height = 1; const x = t.getContext('2d');
      x.drawImage(im, (im.naturalWidth - sw) / 2, Math.max(0, sy), sw, Math.max(1, 3 / z), 0, 0, 32, 1);
      const d = x.getImageData(0, 0, 32, 1).data, m = [0, 0, 0, 0]; for (let n = 0; n < 128; n++) m[n % 4] += d[n] / 32;
      if (m[3] > 250) c = `rgb(${m.slice(0, 3).map(Math.round).join(',')})`;
    } catch { /* รูปข้ามโดเมนที่ไม่ให้อ่าน */ }
    p.tone[k] = c; return c;
  }
  return tone[k];
}
/** สีที่ตาเห็นติดขอบบนกลางจอ: ไล่จากชั้นบนลงล่างจนเจอสีทึบ แล้วผสมกลับขึ้นมา */
export function edgeColor(y = 4) {
  const w = innerWidth, stack = [];
  let box = null;
  const add = (c, o) => { if (c.startsWith('url(')) c = photo(c.slice(4, -1).replace(/^["']|["']$/g, ''), box.width, box.height, y - box.top); if (!c) return false; const a = alpha(c) * o; if (a > .01) stack.push([c, o]); return a > .98; };
  scan: for (const e of document.elementsFromPoint(w / 2, y)) {
    const r = e.getBoundingClientRect(); if (r.width < w * .6) continue; // ปุ่ม/ป้ายเล็กที่บังเอิญอยู่ตรงนั้นไม่ใช่สีของหน้า
    box = r; let o = 1; for (let n = e; n && n !== document.body; n = n.parentElement) o *= +getComputedStyle(n).opacity;
    const cs = getComputedStyle(e), be = getComputedStyle(e, '::before');
    if (e.tagName === 'IMG') { if (e.currentSrc && add(`url(${e.currentSrc})`, o)) break; continue; }
    if (be.content !== 'none' && be.content !== 'normal' && be.position === 'absolute' && be.visibility === 'visible') {
      const t = r.top + parseFloat(be.top), l = r.left + parseFloat(be.left);
      if (t <= y && t + parseFloat(be.height) >= y && l <= w / 2 && parseFloat(be.width) >= w * .6) for (const c of paints(be)) if (add(c, o * be.opacity)) break scan;
    }
    for (const c of paints(cs)) if (add(c, o)) break scan;
  }
  if (!stack.length) return '';
  cx.globalAlpha = 1; cx.fillStyle = getComputedStyle(document.documentElement).colorScheme.includes('dark') ? '#0D1015' : '#fff'; cx.fillRect(0, 0, 1, 1);
  for (const [c, o] of stack.reverse()) { cx.globalAlpha = o; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); }
  cx.globalAlpha = 1; return `rgb(${px().slice(0, 3).join(', ')})`;
}
let strip = null, now = '', next = '', timer = 0, frame = 0;
function paint(c) {
  now = c; strip?.remove(); strip = null; cancelAnimationFrame(frame);
  frame = requestAnimationFrame(() => {
    strip = document.createElement('div'); strip.id = 'topbar-tone'; strip.setAttribute('aria-hidden', 'true');
    strip.style.backgroundColor = c; document.body.append(strip);
  });
}
/** อ่านได้สีเดิมสองครั้งติด = นิ่งแล้วค่อยเปลี่ยน (หน้ากำลังเลื่อน/จางอยู่ ไม่เปลี่ยนตามทุกเฟรม) */
function look() {
  clearTimeout(timer); timer = 0; if (document.hidden) return;
  const c = edgeColor(); if (!c) return;
  if (c !== now) { if (c === next) paint(c); else { next = c; timer = setTimeout(look, 90); } } else next = c;
  const m = document.querySelector('meta[name="theme-color"]'); if (m && now && m.content !== now) m.content = now;
}
const soon = () => { timer ||= setTimeout(look, 90); };
/** เปิดเฉพาะไอโฟน/ไอแพด · เรียกหลังหน้าเปิดแอปหาย (ชิ้นแรกโผล่ = ไอโฟนดูดสีใหม่แทนสีของหน้าเปิด) */
export function initTopbar() {
  if (!('standalone' in navigator) || navigator.maxTouchPoints < 2 || document.documentElement.dataset.dv) return;
  const go = () => {
    if (document.getElementById('boot')) return void setTimeout(go, 120);
    for (const t of ['hashchange', 'popstate', 'pageshow', 'resize']) addEventListener(t, soon);
    for (const t of ['scroll', 'click', 'touchend', 'transitionend', 'animationend', 'load']) document.addEventListener(t, soon, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { now = ''; soon(); } }); // กลับเข้าแอป = ย้ำสีอีกที
    setInterval(soon, 700); look();
  };
  go();
}
