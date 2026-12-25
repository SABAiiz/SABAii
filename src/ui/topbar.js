// 0.99.30 แถบเวลาของไอโฟน = สีเดียวกับส่วนของหน้าที่ติดขอบบน (เจ้าของ: "ขอแบบตรงกับพื้นที่ใกล้ ๆ กันกับของขอบจอ")
//   iOS 26 ไม่ใช้ theme-color: ดูดสีจากกล่องที่ตรึงชิดขอบบน (กว้างเต็มจอ · สูงเกิน 10px · background-color ทึบ)
//   และดูดใหม่เฉพาะตอนกล่องนั้นโผล่/หายไป → เปลี่ยนสี = ใส่ชิ้นใหม่ ไม่ใช่แก้สีของชิ้นเดิม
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
/** 0.99.36 สีเฉลี่ยของแถวบนสุดของรูปที่วางเต็มกล่อง (cover) · อ่านครั้งเดียวต่อรูป เลื่อนแล้วสีไม่เปลี่ยน
 *  ยังโหลดไม่เสร็จ = 'wait' (คงสีเดิมไว้ก่อน) · อ่านไม่ได้ = null (ใช้สีชั้นถัดไป) */
function photo(url, w, h, pos) {
  const k = [url, Math.round(w), Math.round(h), pos].join('|'), got = pics.get(k); if (got !== undefined) return got;
  if (pics.size > 60) pics.clear();
  const im = new Image(); if (/^https?:/.test(url) && !url.startsWith(location.origin + '/')) im.crossOrigin = 'anonymous';
  const done = c => { pics.set(k, c); soon(); };
  im.onerror = () => done(null);
  im.onload = () => {
    try {
      const nw = im.naturalWidth, nh = im.naturalHeight, z = Math.max(w / nw, h / nh), [fx, fy] = pos.split(' ').map(v => (/%$/.test(v) ? parseFloat(v) / 100 : .5));
      const t = document.createElement('canvas'); t.width = 32; t.height = 1; const x = t.getContext('2d');
      x.drawImage(im, (nw - w / z) * fx, (nh - h / z) * (fy ?? .5), w / z, Math.min(nh, 12 / z), 0, 0, 32, 1);
      const d = x.getImageData(0, 0, 32, 1).data, m = [0, 0, 0, 0]; for (let n = 0; n < 128; n++) m[n % 4] += d[n] / 32;
      done(m[3] > 250 ? `rgb(${m.slice(0, 3).map(Math.round).join(', ')})` : null);
    } catch { done(null); } // รูปข้ามโดเมนที่ไม่ให้อ่าน
  };
  pics.set(k, 'wait'); im.src = url; return 'wait';
}
/** สีที่ขอบบนของชั้นสี/ไล่สี (บนสุดก่อน) · ไล่สีแนวนอนกับวงกลมบอกสีขอบบนไม่ได้ = ข้าม */
export function paints(cs) {
  const list = [];
  if (cs.backgroundImage !== 'none') for (const g of split(cs.backgroundImage)) {
    if (/^url\(/.test(g)) { if (cs.filter === 'none') list.push(g); continue; } // รูปที่เบลอ/หรี่ไว้ = ไม่ใช่สีที่ตาเห็น
    if (!/^linear-gradient/.test(g) || /^linear-gradient\((?:-?90deg|270deg|to (?:left|right))\b/.test(g)) continue;
    const c = g.match(COLOR); if (c) list.push(/^linear-gradient\((?:0deg|360deg|to top)/.test(g) ? c.at(-1) : c[0]);
  }
  list.push(cs.backgroundColor); return list;
}
/** สีของหน้าที่ติดขอบบนกลางจอ: ไล่จากชั้นบนลงล่างจนเจอสีทึบ แล้วผสมกลับขึ้นมา
 *  0.99.36 รูปอยู่บนสุด = สีของแถวบนสุดของรูปเอง (เจ้าของ: "ขอบจอบนต้องเป็นของรูป") · 0.99.31 เคยข้ามรูป แล้วได้สีพื้นหลังรูปที่ไม่เข้ากันเลย
 *  ชั้นที่กำลังจางเข้า/ออก = นับเต็ม จะได้สีปลายทางทันที ไม่ไล่สีกลางทาง */
export function edgeColor(y = 4) {
  const w = innerWidth, stack = [];
  let box = null, wait = false, veil = null;
  const add = (c, o, pos) => { if (/^url\(/.test(c)) { c = photo(c.slice(4, -1).replace(/^["']|["']$/g, ''), box.width, box.height, pos); if (c === 'wait') return wait = true; if (!c) return false; } const a = alpha(c) * o; if (a > .01) stack.push([c, o]); return a > .98; };
  const seen = n => n.getAnimations?.().length ? 1 : +getComputedStyle(n).opacity;
  scan: for (const e of document.elementsFromPoint(w / 2, y)) {
    const r = e.getBoundingClientRect(); if (r.width < w * .98 || r.height < 60) continue; // เฉพาะชั้นเต็มความกว้าง (หน้า ม่าน ปก) ไม่ใช่ปุ่ม ป้าย หรือการ์ดข้อความ
    if (e.closest('.hb-cover, .rm2-ph.has')) continue; // 0.99.39 ปกคลัง/ห้อง: แถบใช้สีหน้า ปกละลายเข้าหาแถบเอง (--edge) · ปกคลังเลื่อนเอง ถ้าตามสีรูป แถบจะเปลี่ยนสีเองไม่หยุด
    if (!veil && (veil = e.closest('#page.under'))) { const v = getComputedStyle(veil, '::before'); if (parseFloat(v.height) > y) add(v.backgroundColor, 1); } // ม่านเบลอตอนเลื่อน อยู่เหนือทุกอย่างในหน้า
    box = r; let o = 1; for (let n = e; n && n !== document.body; n = n.parentElement) o *= seen(n);
    const cs = getComputedStyle(e), be = getComputedStyle(e, '::before');
    if (e.tagName === 'IMG') { if (e.currentSrc && add(`url(${e.currentSrc})`, o, cs.objectPosition)) break; continue; }
    if (be.content !== 'none' && be.content !== 'normal' && be.position === 'absolute' && be.visibility === 'visible') {
      const t = r.top + parseFloat(be.top), l = r.left + parseFloat(be.left);
      if (t <= y && t + parseFloat(be.height) >= y && l <= w / 2 && parseFloat(be.width) >= w * .9) for (const c of paints(be)) if (add(c, o * be.opacity, be.backgroundPosition)) break scan;
    }
    for (const c of paints(cs)) if (add(c, o, cs.backgroundPosition)) break scan;
  }
  if (wait || !stack.length) return ''; flat = stack.length === 1;
  cx.globalAlpha = 1; cx.fillStyle = document.documentElement.dataset.theme === 'dark' ? '#0D1015' : '#fff'; cx.fillRect(0, 0, 1, 1);
  for (const [c, o] of stack.reverse()) { cx.globalAlpha = o; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); }
  cx.globalAlpha = 1; return `rgb(${px().slice(0, 3).join(', ')})`;
}
let flat = true, strip = null, now = '', next = '', timer = 0;
const near = (a, b) => { const x = a.match(/\d+/g), y = b.match(/\d+/g); return !!x && !!y && x.every((v, i) => Math.abs(v - y[i]) <= 2); };
/** ใส่ชิ้นใหม่ทับก่อน แล้วค่อยถอดชิ้นเก่า: ถอดก่อน = มีเฟรมที่ไม่มีแถบ ไอโฟนกระพริบ
 *  อยู่นอก body: body ใช้ :has() หลายกฎ เพิ่ม/ลดลูกของ body = คำนวณสไตล์ใหม่ทั้งแอป */
function paint(c) {
  const old = strip; now = c;
  strip = document.createElement('div'); strip.id = 'topbar-tone'; strip.setAttribute('aria-hidden', 'true');
  if (!old) strip.className = 'first'; // หน้าเปิดยังจางไม่หมด: ให้ไอโฟนดูดสีได้ แต่ตายังไม่เห็นแถบ
  strip.style.backgroundColor = c; if (flat) document.getElementById('page')?.style.setProperty('--edge', c); document.documentElement.append(strip);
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
let still = 0; const scrolled = () => { clearTimeout(still); still = setTimeout(soon, 90); }; // หยุดเลื่อนแล้วค่อยดู (รูปอาจพ้นขอบบนไปแล้ว)
/** 0.99.40 ไอคอนที่เพิ่มจาก /full/ (black-translucent): หน้าอยู่ใต้เวลาจริง iOS บอก inset > 0 → ไม่ต้องมีแถบและรอยจาง ปล่อยให้รูป/พื้นหลังถึงขอบจอเอง */
function isFull() {
  if (navigator.standalone !== true) return false;
  const p = document.createElement('div'); p.style.cssText = 'position:fixed;visibility:hidden;padding-top:env(safe-area-inset-top,0px)';
  document.documentElement.append(p); const t = parseFloat(getComputedStyle(p).paddingTop); p.remove(); return t > 0;
}
/** เปิดเฉพาะไอโฟน/ไอแพด · เริ่มตอนหน้าเปิดแอปเริ่มจาง: ก่อนหน้านั้นแถบขาวเท่าหน้าเปิด (ไอโฟนดูดจาก #boot) */
export function initTopbar() {
  if (!('standalone' in navigator) || navigator.maxTouchPoints < 2 || document.documentElement.dataset.dv) return;
  if (isFull()) return void document.documentElement.classList.add('full');
  const go = () => {
    for (const t of ['hashchange', 'popstate', 'pageshow', 'resize']) addEventListener(t, soon);
    for (const t of ['click', 'transitionend', 'animationend']) document.addEventListener(t, soon, { capture: true, passive: true });
    document.addEventListener('scroll', scrolled, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) soon(); });
    setInterval(soon, 1000); look();
  };
  const b = document.getElementById('boot'), up = () => b?.isConnected && !b.classList.contains('out');
  if (!up()) return go();
  const t = setInterval(() => { if (!up()) { clearInterval(t); go(); } }, 30);
}
