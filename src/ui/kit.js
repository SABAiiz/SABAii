// ชิ้นส่วนหน้าจอที่ทุกหน้าใช้: สร้าง DOM · ไอคอน · ข้อความลอย · กล่องล่าง (modal) · กล่องยืนยัน · ป้ายวิชา
// ข้อความผู้ใช้ผ่าน textContent เสมอ — innerHTML ใช้กับไอคอนคงที่เท่านั้น

// 0.97 ไอคอนตัวเดิมแปลงจากข้อความครั้งเดียว แล้วใช้สำเนา (คลังหนึ่งหน้ามีไอคอนเป็นร้อย เครื่องช้าแปลงใหม่ทุกครั้งไม่ไหว)
const drawn = new Map();
function setHtml(el, v) {
  if (typeof v !== 'string' || !v.startsWith('<svg') || v.length > 1500) { el.innerHTML = v; return; }
  let t = drawn.get(v);
  if (!t) { if (drawn.size > 300) drawn.clear(); t = document.createElement('template'); t.innerHTML = v; drawn.set(v, t); }
  el.replaceChildren(document.importNode(t.content, true));
}
/** h('button.go', { onclick }, 'ทำเลย') */
export function h(tag, props, ...kids) {
  const [name, ...cls] = tag.split('.');
  const el = document.createElement(name || 'div');
  if (cls.length) el.className = cls.join(' ');
  if (props != null && (typeof props !== 'object' || props instanceof Node || Array.isArray(props))) { kids.unshift(props); props = null; }
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'html') setHtml(el, v);
    else if (k === 'style' && typeof v === 'object') { for (const [sk, sv] of Object.entries(v)) sk.startsWith('--') ? el.style.setProperty(sk, sv) : (el.style[sk] = sv); }
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  // 0.53.64 รูปทุกรูปถอดรหัสนอกเธรดหลัก (ไม่ได้ตั้งเอง) → เลื่อนรายการ/เปิดหน้าที่มีรูปเยอะไม่กระตุก
  if (name === 'img' && !el.hasAttribute('decoding')) el.decoding = 'async';
  append(el, kids);
  return el;
}
export function append(el, kids) {
  for (const c of [kids].flat(Infinity)) if (c != null && c !== false && c !== '') el.append(c instanceof Node ? c : String(c));
  return el;
}
export const put = (el, ...kids) => {
  // 0.57.24 โครงรอโหลด → ของจริง: โครงเดิมค้างทับแล้วค่อยจาง ไม่ตัดฉับ (วัดก่อนเปลี่ยน)
  const sk = el.isConnected && !document.hidden ? el.querySelector('.ld-skel') : null, r = sk?.getBoundingClientRect(), at = r?.height ? el.getBoundingClientRect() : null;
  el.replaceChildren(); append(el, kids);
  if (at && !el.querySelector('.ld-skel') && getComputedStyle(el).position !== 'static') {
    sk.removeAttribute('role'); sk.setAttribute('aria-hidden', 'true'); sk.classList.add('ld-off'); delete sk.dataset.since;
    Object.assign(sk.style, { left: r.left - at.left + el.scrollLeft + 'px', top: r.top - at.top + el.scrollTop + 'px', width: r.width + 'px', height: r.height + 'px' });
    el.append(sk); leave(sk, 260);
  }
  return el;
};
/** 0.99.26 วาดทับแบบแก้เฉพาะชิ้นที่เปลี่ยน: ชิ้นที่หน้าตาเหมือนเดิม = ใช้ชิ้นเดิมต่อ (รูปไม่กระพริบ แถวที่ปัดข้างไม่เด้งกลับ ช่องพิมพ์ไม่หลุด)
 *  into = กล่องที่ลงไปเทียบลูกข้างในต่อ (กล่องพวกนี้ห้ามมีปุ่ม/ตัวฟังของตัวเอง) · นอกนั้นต่างแม้นิดเดียว = เปลี่ยนทั้งชิ้น
 *  ชิ้นเดิมใช้ตัวฟังเดิม → ข้อมูลที่ตัวฟังถืออยู่ต้องเป็นชิ้นเดิมที่อัปเดตในที่ (ดู adopt ใน room.js) */
export function patch(el, into, ...kids) {
  const next = append(document.createElement('div'), kids), box = n => n.nodeType === 1 && n.matches(into);
  const auto = n => n.nodeType === 1 && n.dataset.fk?.[0] === '§' && delete n.dataset.fk; // กุญแจที่ glide ใส่ให้เอง
  const keyOf = n => n.nodeType !== 1 ? '#' : n.dataset.card || n.dataset.fk || n.localName + '.' + (n.classList[0] || '');
  const walk = (old, fresh) => {
    const was = [...old.childNodes], pool = new Map(); was.forEach(auto);
    for (const n of was) { const k = keyOf(n); pool.has(k) ? pool.get(k).push(n) : pool.set(k, [n]); }
    const out = [...fresh.childNodes].map(n => {
      const same = pool.get(keyOf(n)) || [], i = same.findIndex(o => o.isEqualNode(n));
      if (i >= 0) return same.splice(i, 1)[0];
      const j = box(n) ? same.findIndex(box) : -1;
      if (j >= 0) {
        const o = same.splice(j, 1)[0];
        if (!(o.classList.contains('swap') && n.classList.contains('swap'))) { // กำลังเล่นท่าอยู่ = ไม่แตะเวลาของท่า
          for (const a of [...o.attributes]) if (!n.hasAttribute(a.name)) o.removeAttribute(a.name);
          for (const a of n.attributes) if (o.getAttribute(a.name) !== a.value) o.setAttribute(a.name, a.value);
        }
        walk(o, n); return o;
      }
      const o = same.shift(); if (o?.scrollLeft) n._sx = o.scrollLeft; // เปลี่ยนทั้งแถว = ยังอยู่ตรงที่ปัดไว้
      return n;
    });
    const keep = new Set(out); for (const n of was) if (!keep.has(n)) n.remove();
    let at = old.firstChild;
    for (const n of out) { if (n === at) at = at.nextSibling; else old.insertBefore(n, at); if (n._sx) { n.scrollLeft = n._sx; delete n._sx; } }
  };
  walk(el, next);
  return el;
}
export const $ = s => document.querySelector(s);

const P = {
  back: '<path d="M19 12H5M11 6l-6 6 6 6"/>', up: '<path d="M6 15l6-6 6 6"/>', down: '<path d="M6 9l6 6 6-6"/>',
  grip: '<path d="M9 5.5v.01M15 5.5v.01M9 12v.01M15 12v.01M9 18.5v.01M15 18.5v.01" stroke-width="3"/>', left: '<path d="M15 5l-7 7 7 7"/>', right: '<path d="M9 5l7 7-7 7"/>', plus: '<path d="M12 5v14M5 12h14"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>', expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', flame: '<path d="M12 3c.8 3.4 5.5 5.3 5.5 10.2a5.5 5.5 0 01-11 0c0-2.4 1.1-4.1 2.6-5.3.3 1.8 1.3 2.9 2.4 3.1-.6-2.7-.4-5.4.5-8z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>', cal: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>', camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  text: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13 7l4 4"/>', mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/>',
  home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>', tasks: '<path d="M6 3h9l4 4v14H6z"/><path d="M9 11h7M9 15h7M9 7h3"/>', me: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="10" r="3"/><path d="M6.5 18a6.5 6.5 0 0111 0"/>',
  check: '<path d="M5 12l5 5 9-10"/>', moon: '<path d="M20 14A8 8 0 1110 4a6.5 6.5 0 0010 10z"/>', reset: '<path d="M4 12a8 8 0 108-8 8.5 8.5 0 00-6 2.5L4 8"/><path d="M4 3v5h5"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>', img: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/>',
  notebook: '<path d="M3.5 5.5c2.7-1 5.6-1 8.5.6v13.4c-2.9-1.6-5.8-1.6-8.5-.6zM20.5 5.5c-2.7-1-5.6-1-8.5.6v13.4c2.9-1.6 5.8-1.6 8.5-.6z"/>',
  pin: '<path d="M9 3h6l-1 6 4 4H6l4-4z"/><path d="M12 13v8"/>', book: '<path d="M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2z"/><path d="M4 19V5"/>',
  save: '<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 17v3h16v-3"/>', restore: '<path d="M12 21V9M7 14l5-5 5 5"/><path d="M4 7V4h16v3"/>',
  spark: '<path d="M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/>', help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.2a2.6 2.6 0 015 .9c0 1.8-2.5 2.3-2.5 4"/><path d="M12 17.3h.01"/>', // 0.53.21 วงกลม + ? = วิธีใช้
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M4 7.5l8 6 8-6"/>',
  flag: '<path d="M5 21V4M5 4h12l-2.5 4L17 12H5"/>', block: '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>',
  cloud: '<path d="M7 18a5 5 0 01-.6-10A6 6 0 0118 9a4.5 4.5 0 01-.5 9z"/>', cloudoff: '<path d="M7 18a5 5 0 01-.6-10 6 6 0 011.4-2.6M11 5.2A6 6 0 0118 9a4.5 4.5 0 012.3 8"/><path d="M17 18H9.5M3 3l18 18"/>', logout: '<path d="M10 4H5v16h5M15 8l4 4-4 4M19 12H9"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z"/>', pause: '<path d="M9 5v14M15 5v14"/>', arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  share: '<path d="M12 15V3M7 8l5-5 5 5"/><path d="M5 12v7a2 2 0 002 2h10a2 2 0 002-2v-7"/>',
  qr: '<rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1.6"/><rect x="14" y="3.5" width="6.5" height="6.5" rx="1.6"/><rect x="3.5" y="14" width="6.5" height="6.5" rx="1.6"/><path d="M14 14h2.5v2.5M20.5 14v.01M14 20.5h.01M17.5 18v2.5h3v-3"/>',
  grid: '<rect x="3.5" y="3.5" width="7" height="9" rx="2"/><rect x="13.5" y="3.5" width="7" height="5.5" rx="2"/><rect x="3.5" y="15.5" width="7" height="5" rx="2"/><rect x="13.5" y="12" width="7" height="8.5" rx="2"/>',
  layout: '<rect x="4" y="3" width="16" height="18" rx="3"/><path d="M4 14h16M9 17.5h6"/>',
  hand: '<path d="M18 11V6a2 2 0 00-4 0v5M14 10V4a2 2 0 00-4 0v6M10 10.5V6a2 2 0 00-4 0v8"/><path d="M18 8a2 2 0 114 0v6a8 8 0 01-8 8h-2c-2.8 0-4.5-.9-6-2.4l-3.6-3.6a2 2 0 012.8-2.8L7 15"/>',
  gear: '<path d="M10.3 3.5h3.4l.5 2.3 1.6.9 2.2-.8 1.7 2.9-1.7 1.6v1.9l1.7 1.6-1.7 2.9-2.2-.8-1.6.9-.5 2.3h-3.4l-.5-2.3-1.6-.9-2.2.8-1.7-2.9 1.7-1.6v-1.9L4.3 8.8 6 5.9l2.2.8 1.6-.9z"/><circle cx="12" cy="12" r="2.8"/>',
  at: '<circle cx="12" cy="12" r="4"/><path d="M16 8v5a3 3 0 006 0v-1a10 10 0 10-4 8"/>',
  userplus: '<circle cx="9" cy="9" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0113 0M19 8v6M16 11h6"/>',
  users: '<circle cx="9" cy="9" r="3"/><circle cx="17" cy="10" r="2.5"/><path d="M3.5 19a5.5 5.5 0 0111 0M15 15.5a4.5 4.5 0 016 3.5"/>',
  link: '<path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1"/>', bell: '<path d="M6 16V11a6 6 0 0112 0v5l2 2H4z"/><path d="M10 20a2 2 0 004 0"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', eyeoff: '<path d="M3 3l18 18M10.6 6.1A10 10 0 0112 6c6 0 10 6 10 6a17 17 0 01-3.2 3.8M6.6 7.6A17 17 0 002 12s4 7 10 7a9.6 9.6 0 004.4-1"/>',
  // 0.50 แทนอีโมจิทั้งแอป (กดตอบ · ยศ · ประเภทห้อง · โลโก้ห้อง · สติกเกอร์ห้องอ่าน) — เส้นแบบเดียวกับชุดเดิม
  thumb: '<path d="M7 11v9H4v-9z"/><path d="M7 11l4-7a2 2 0 013 2l-1 4h6a2 2 0 012 2.3l-1.2 6A2 2 0 0117.8 20H7"/>',
  heart: '<path d="M12 20s-7.5-4.6-9.2-9.3A4.8 4.8 0 0112 6.6a4.8 4.8 0 019.2 4.1C19.5 15.4 12 20 12 20z"/>',
  laugh: '<circle cx="12" cy="12" r="9"/><path d="M7.5 13.5h9a4.5 4.5 0 01-9 0zM8 9.5l1.5-1 1.5 1M13 9.5l1.5-1 1.5 1"/>',
  wow: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="15.5" r="2"/><path d="M9 9.5v.5M15 9.5v.5"/>',
  sad: '<circle cx="12" cy="12" r="9"/><path d="M8.5 16.5a4.5 4.5 0 017 0M9 10v.5M15 10v.5"/>',
  fire: '<path d="M12 21a6.5 6.5 0 01-6.5-6.5c0-3.2 2.3-5.4 3.5-8 .6 1.8 1.4 2.8 2.6 3.4.3-2.6 1.5-5 3.4-6.9.2 3.3 3.5 5.6 3.5 10.5A6.5 6.5 0 0112 21z"/><path d="M12 21a2.8 2.8 0 01-2.8-2.8c0-1.6 1.4-2.6 2.8-4.2 1.4 1.6 2.8 2.6 2.8 4.2A2.8 2.8 0 0112 21z"/>',
  thanks: '<path d="M12 4v13M12 4c-1.5 1-3 3.5-3 6.5v3.5l-3.5 3.5L8 20l4-3M12 4c1.5 1 3 3.5 3 6.5v3.5l3.5 3.5L16 20l-4-3"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/>',
  shield: '<path d="M12 3l8 3v5.5c0 4.6-3.3 8-8 9.5-4.7-1.5-8-4.9-8-9.5V6z"/>',
  // 0.53.63 แม่กุญแจ — เดิมเรียก ic('lock') อยู่ 5 ที่ (รหัสเชิญ · ข้อมูลของฉัน · โน้ตเพื่อนที่ล็อก · ห้อง · ล็อกในกระดานวาด) แต่ไม่มีในชุด → ช่องว่าง
  
  crown: '<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/>',
  school: '<path d="M3 21h18M5 21V11l7-4 7 4v10M12 7V3h4M10 21v-5h4v5"/>',
  music: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
  flask: '<path d="M9 3h6M10 3v6L4.5 18.5A1.7 1.7 0 006 21h12a1.7 1.7 0 001.5-2.5L14 9V3M7.5 15h9"/>',
  calc: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16h.01M12 16h.01M15.5 16h.01"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/>',
  palette: '<path d="M12 3a9 9 0 000 18c1.4 0 2-1 1.4-2.2-.7-1.4.3-2.8 1.8-2.8H18a3 3 0 003-3c0-5.5-4-10-9-10z"/><path d="M7.5 11h.01M10 7.5h.01M14.5 7.5h.01"/>',
  ball: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5l4 2.9-1.5 4.6h-5L8 10.4zM12 7.5V3M16 10.4l4.2-1.4M14.5 15l2.6 3.6M9.5 15l-2.6 3.6M8 10.4L3.8 9"/>',
  hoop: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3v18M5.6 5.6a9 9 0 010 12.8M18.4 5.6a9 9 0 000 12.8"/>',
  game: '<path d="M7 7h10a5 5 0 014.8 6.4l-1 3.4a2.5 2.5 0 01-4.3.9L14.5 16h-5l-2 1.7a2.5 2.5 0 01-4.3-.9l-1-3.4A5 5 0 017 7z"/><path d="M8 10v3M6.5 11.5h3M15.5 11h.01M17.5 13h.01"/>',
  star: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/>',
  rainbow: '<path d="M2.5 18a9.5 9.5 0 0119 0M6 18a6 6 0 0112 0M9.5 18a2.5 2.5 0 015 0"/>',
  leaf: '<path d="M5 19c0-8 5-14 15-14 0 10-6 15-14 15"/><path d="M5 19c3-4 6-6.5 9.5-8"/>',
  cat: '<path d="M5 11V4l4 3.5h6L19 4v7a7 7 0 01-14 0z"/><path d="M9.5 12v.5M14.5 12v.5M10.5 15.5h3"/>',
  rocket: '<path d="M12 15l-3-3c1.5-4.5 4.6-8 10-9 -1 5.4-4.5 8.5-9 10"/><path d="M9 12H5l2.5-3.5H11M12 15v4l3.5-2.5V13M6.5 17.5L4 20"/><circle cx="15" cy="9" r="1.5"/>',
  bolt: '<path d="M13 3L5 13.5h6L10 21l8-10.5h-6z"/>',
  // 0.57.7 เจ้าของ: "อิโมจิปรับให้เป็นโลโก้" → ไอคอนเส้นแทน 🎉 😴 😡 🪵
  party: '<path d="M4 20l4.6-11.2 6.6 6.6z"/><path d="M14.5 3.5v2M19 8h2M17.5 5l1.6-1.6M13 9.5c1.6-1.4 3.6-1.8 5.2-1.2"/>',
  sleep: '<circle cx="11" cy="13" r="8"/><path d="M7.4 12.6h2.2M12.4 12.6h2.2M9.2 16.4h3.6M16.5 3h3.5l-3.5 4h3.5"/>',
  angry: '<circle cx="12" cy="12" r="9"/><path d="M7.8 8.8l2.8 1.4M16.2 8.8l-2.8 1.4M9 16.6a4.4 4.4 0 016 0"/>',
  log: '<ellipse cx="7" cy="14" rx="3" ry="5"/><path d="M7 9h10.5a3 5 0 010 10H7M7 12.6v2.8M12 9v2M15 19v-2"/>',
  devices: '<rect x="3" y="4" width="13" height="16" rx="2"/><rect x="14" y="9" width="7" height="11" rx="1.6"/><path d="M8 17h3"/>',
  more: '<circle cx="5.5" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="18.5" cy="12" r="1.6" fill="currentColor" stroke="none"/>',
};
export const ic = n => `<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n]}</svg>`;

/** 0.50 อีโมจิที่เก็บในข้อมูล (กดตอบในแชท · โลโก้ห้อง · สติกเกอร์ห้องอ่าน) → ไอคอนของแอป ตอนแสดงผล
 *  ค่าที่บันทึกยังเป็นอีโมจิเดิม (ข้อมูลเก่า/เครื่องรุ่นเก่ายังอ่านได้) · ไม่รู้จัก = แสดงตัวเดิม · tint = สีประจำไอคอน (สดตามแอป) */
export const EMOJI_ICON = {
  '👍': ['thumb', '#1450D8'], '❤️': ['heart', '#E5484D'], '😂': ['laugh', '#E8A21A'], '😮': ['wow', '#E8A21A'], '😢': ['sad', '#3B82C4'],
  '🔥': ['fire', '#F06A1D'], '✅': ['check', '#12A150'], '🙏': ['thanks', '#12A150'], '👏': ['spark', '#E8A21A'], '💪': ['bolt', '#F06A1D'],
  '💬': ['chat'], '✏️': ['edit'], '🛡️': ['shield'], '👑': ['crown'], '🏫': ['school'], '🎸': ['music'], '🎵': ['music'], '👥': ['users'],
  '📚': ['notebook'], '🧪': ['flask'], '🧮': ['calc'], '🌏': ['globe'], '🎨': ['palette'], '⚽': ['ball'], '🏀': ['hoop'], '🎮': ['game'],
  '🎉': ['party', '#E8A21A'], '😴': ['sleep', '#3B82C4'], '😡': ['angry', '#E2453A'],
  '⭐': ['star'], '🌈': ['rainbow'], '🍀': ['leaf'], '🐱': ['cat'], '🚀': ['rocket'],
};
export const iconOf = e => EMOJI_ICON[e]?.[0] || null;
/** ไอคอนแทนอีโมจิหนึ่งตัว · tint: true = ใช้สีประจำไอคอน */
export const glyph = (e, { tint = false } = {}) => {
  const m = EMOJI_ICON[e];
  return m ? h('span.gl', { 'aria-hidden': 'true', html: ic(m[0]), style: tint && m[1] ? { color: m[1] } : {} }) : h('span.gl.txt', { 'aria-hidden': 'true' }, e);
};
/** ไอคอนตามชื่อ (ยศ · ประเภทห้อง) เป็นชิ้นใส่ในข้อความ */
export const icon = name => name ? h('span.gl', { 'aria-hidden': 'true', html: ic(name) }) : '';

import { tr, trText, isEn } from '../i18n.js';
import { subjLogo } from './subject-icon.js';
export { subjIcon, subjHit } from './subject-icon.js';
export { subjLogo };

// ภาพประกอบปุ่มเพิ่มงาน 4 แบบ · เส้นเข้ม = สีตัวอักษร พื้นขาว = สีแผ่น (ธีมมืดจะไม่หาย)
const W = 'style="fill:var(--sheet-bg)" stroke="currentColor"';
export const ART = {
  speak: `<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="17" y="4" width="14" height="26" rx="7" fill="#0A6CF1"/><rect x="20" y="9" width="8" height="3" rx="1.5" fill="#fff" opacity=".5"/><path d="M11 22a13 13 0 0026 0" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><path d="M24 35v7M17 43h14" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>`,
  attach: `<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="6" y="9" width="30" height="32" rx="4" ${W} stroke-width="3"/><circle cx="16" cy="19" r="3.5" fill="#F4A340"/><path d="M8 37l10-10 7 7 4-4 7 7" fill="#0A6CF1" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/><circle cx="37" cy="10" r="8" fill="#0A6CF1"/><path d="M37 6v8M33 10h8" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/></svg>`,
  type: `<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="4" y="14" width="40" height="24" rx="5" ${W} stroke-width="3"/><g fill="currentColor"><rect x="10" y="20" width="4" height="4" rx="1"/><rect x="17" y="20" width="4" height="4" rx="1"/><rect x="24" y="20" width="4" height="4" rx="1"/><rect x="31" y="20" width="4" height="4" rx="1"/><rect x="14" y="28" width="20" height="4" rx="1"/></g><rect x="14" y="5" width="20" height="7" rx="3.5" fill="#0A6CF1"/></svg>`,
  shoot: `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M6 15h8l3-5h14l3 5h8v25H6z" fill="currentColor"/><circle cx="24" cy="27" r="9" style="fill:var(--sheet-bg)"/><circle cx="24" cy="27" r="5.5" fill="#0A6CF1"/><rect x="36" y="18" width="4" height="3" rx="1" style="fill:var(--sheet-bg)"/></svg>`,
};

/* ---------- ข้อความลอย (มีปุ่มเลิกทำได้) ---------- */
let toastT;
/** opt.ok = ติ๊กเขียวเด้งหน้าข้อความ (ทำเสร็จ/สำเร็จ) · มีปุ่ม = เส้นเวลาที่ยังกดได้ใต้แถบ · แทนอันที่ขึ้นอยู่ = เด้งเบา ๆ ให้รู้ว่าเป็นข้อความใหม่ */
/** 0.57.16 แบบแจ้งเตือนมือถือ: ปัดขึ้นหรือแตะ = เก็บเลย (ปุ่มในแถบกดได้ตามปกติ) */
function toastSwipe(el) {
  let y0 = null, d = 0;
  const hide = () => hideToast();
  const reset = () => { y0 = null; el.classList.remove('drag'); el.style.transform = ''; };
  el.addEventListener('pointerdown', e => { if (e.button || e.target.closest('button')) return; y0 = e.clientY; d = 0; el.setPointerCapture?.(e.pointerId); });
  el.addEventListener('pointermove', e => { if (y0 == null) return; d = e.clientY - y0; el.classList.add('drag'); el.style.transform = `translate(-50%, ${d < 0 ? d : d * .2}px)`; });
  el.addEventListener('pointerup', () => { if (y0 == null) return; const go = d < -14 || Math.abs(d) < 6; reset(); if (go) hide(); });
  el.addEventListener('pointercancel', reset);
}
/** 0.57.30 แจ้งเตือนซ้อน: อันใหม่มาทับอันที่ยังกด "เลิกทำ" ได้ → อันเก่าไปรออยู่ข้างหลัง (โผล่ขอบล่าง) อันบนหายแล้วกลับมาให้กดต่อ · รอได้ 2 อัน */
let toastNow = null, toastUnder = [], plates = null;
function paintPlates(el) {
  if (!plates) { if (!toastUnder.length) return; plates = [1, 2].map(i => h('div.t-plate', { 'aria-hidden': 'true', style: { '--n': i } })); document.body.append(...plates); void el.offsetWidth; }
  plates.forEach((p, i) => { p.style.height = el.offsetHeight + 'px'; p.classList.toggle('on', i < toastUnder.length); });
}
function showToast(el, t) {
  const { msg, action, opt, ms } = t;
  put(el, opt.ok ? h('span.t-ok', { 'aria-hidden': 'true', html: ic('check') }) : h('img.t-app', { src: 'icon-192.png', alt: '', width: 38, height: 38 }), h('span.t-msg', msg),
    action ? h('button', { onclick: () => { hideToast(); action.run(); } }, action.label) : null,
    action ? h('i.t-time', { 'aria-hidden': 'true', style: { '--t': ms + 'ms' } }) : null);
  toastNow = { ...t, until: Date.now() + ms };
  el.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(hideToast, ms);
  paintPlates(el);
}
function hideToast() {
  const el = $('#toast'); clearTimeout(toastT); toastNow = null; el?.classList.remove('show', 'bump');
  if (!el) return;
  // 0.99.7 แถบหายแล้วปุ่มต้องหายด้วย: เดิมแค่จาง → Tab ยังไปโดนปุ่มล่องหน กด Enter = สั่งเลิกทำ · ล้างหลังจางจบ (กล่องแถบต้องอยู่ โปรแกรมอ่านจอถึงอ่านข้อความถัดไป)
  el.querySelectorAll('button').forEach(b => { b.inert = true; });
  setTimeout(() => { if (!toastNow) el.replaceChildren(); }, 320);
  if (!toastUnder.length) return;
  setTimeout(() => {
    if (toastNow || !toastUnder.length) return; // มีอันใหม่ขึ้นมาก่อน = รอต่อ
    el.style.transition = 'none'; showToast(el, toastUnder.shift());
    if (!calmMotion()) el.animate([{ transform: 'translate(-50%, 9px) scale(.95)', opacity: 0 }, { transform: 'translate(-50%, 0)', opacity: 1 }], { duration: 260, easing: EASE });
    void el.offsetWidth; el.style.transition = '';
  }, 200);
}
export function toast(msg, action, opt = {}) {
  let el = $('#toast');
  if (!el) { el = h('div'); el.id = 'toast'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite'); toastSwipe(el); document.body.append(el); void el.offsetWidth; } // 0.53.36 ครั้งแรกก็เลื่อนเข้า (ให้เบราว์เซอร์เห็นสถานะซ่อนก่อน)
  const ms = action ? 6000 : Math.max(2600, Math.min(6000, String(msg).length * 70)), again = el.classList.contains('show'); // 0.45 ข้อความยาว อยู่นานขึ้นให้อ่านทัน
  // 0.91 ลบติดกันหลายชิ้น (opt.gone = 'งาน'/'โน้ต'/'รูป'): เดิมข้อความเหมือนกันเลยทับกัน เลิกทำได้แค่ชิ้นหลังสุด → รวมเป็นอันเดียว กดเลิกทำแล้วได้คืนครบ
  const same = again && action && opt.gone && toastNow?.action && toastNow.opt.gone === opt.gone ? toastNow : null;
  if (same) {
    const all = [...(same.action.all || [same.action.run]), action.run];
    msg = tr`ลบ ${all.length} ${opt.gone}แล้ว`;
    action = { ...action, all, run: async () => { for (const f of [...all].reverse()) try { await f(); } catch (e) { toast(e?.message || tr`เลิกทำไม่สำเร็จ`); } } };
  }
  const old = !same && again && toastNow?.action && (opt.gone || String(toastNow.msg) !== String(msg)) ? toastNow : null; // ข้อความเดิมซ้ำ = แทนที่ ไม่ซ้อน
  if (old) toastUnder = [{ ...old, ms: Math.max(2500, old.until - Date.now()) }, ...toastUnder].slice(0, 2);
  el.style.transform = '';
  showToast(el, { msg, action, opt, ms });
  if (old) { if (!calmMotion()) el.animate([{ transform: 'translate(-50%, -115%)' }, { transform: 'translate(-50%, 0)' }], { duration: 380, easing: 'cubic-bezier(.2,1.15,.35,1)' }); }
  else if (again) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
}

/* ---------- 0.57.13 ช่องกรอก + ปุ่มคัดลอก ---------- */
/** ตัวนับอักษรใต้ช่อง: เงียบไว้จนใกล้เต็ม (80%) แล้วบอกที่เหลือ · เต็ม/เกิน = แดง
 *  ช่องที่ไม่มี maxlength พิมพ์เกินได้ (ข้อความที่วางมาไม่โดนตัดเงียบ ๆ) → ผู้เรียกเช็ก el.value.length เองก่อนบันทึก */
export function counter(el, max = el.maxLength) {
  const out = h('small.f-cnt', { 'aria-live': 'polite', hidden: true });
  const paint = () => {
    const left = max - el.value.length;
    out.hidden = left > max * .2; out.classList.toggle('over', left <= 0);
    out.textContent = left < 0 ? tr`เกินมา ${-left} ตัว` : left ? tr`เหลืออีก ${left} ตัว` : tr`ครบ ${max} ตัวแล้ว`;
  };
  el.addEventListener('input', paint); paint();
  out.paint = paint; // โค้ดตั้งค่าในช่องเอง (ไม่มี event input) → เรียกนับใหม่ได้
  return out;
}
/** บอกข้อผิดใต้ช่องหลังกรอกเสร็จ (ออกจากช่อง) ไม่ใช่ระหว่างพิมพ์ · ผิดแล้วแก้ถูก = หายทันที
 *  check(value) → ข้อความผิด หรือ '' · คืน { err: วางใต้ช่อง, ok(): เช็กตอนกดส่ง + พาไปที่ช่อง } */
export function inlineCheck(el, check) {
  const err = h('small.f-err', { id: (el.id || 'f') + '-err', role: 'alert' });
  const show = msg => { err.textContent = msg; if (msg) { el.setAttribute('aria-invalid', 'true'); el.setAttribute('aria-describedby', err.id); } else { el.removeAttribute('aria-invalid'); el.removeAttribute('aria-describedby'); } return !msg; };
  el.addEventListener('blur', () => { if (el.value.trim()) show(check(el.value)); });
  el.addEventListener('input', () => { if (err.textContent) show(check(el.value)); });
  return { err, ok: () => { const good = show(check(el.value)); if (!good) el.focus(); return good; } };
}
/** 0.57.14 ชื่อช่องลอย: ว่าง = ชื่ออยู่กลางช่อง · แตะ/มีข้อความ = ลอยขึ้นมุมบน ไม่หายไปตอนพิมพ์ · คืนกล่องหุ้ม (.setLabel เปลี่ยนชื่อทีหลังได้)
 *  ลอยขึ้นลงด้วย CSS ล้วน (:placeholder-shown) → ค่าที่โค้ดใส่ให้เองก็ดันชื่อขึ้น · ตัวอย่างในช่องโผล่เฉพาะตอนแตะ ไม่ทับชื่อ
 *  cls: 'up' = ลอยค้างไว้ (ช่องที่ต้องเห็นคำแนะนำตลอด) · 'mid' = ช่องจัดกลาง (รหัส) */
export function floatLabel(el, label, cls = '') {
  if ('placeholder' in el && (!el.placeholder || el.placeholder === label)) el.placeholder = ' ';
  el.setAttribute('aria-label', label);
  const l = h('span.fl-l', { 'aria-hidden': 'true' }, label);
  const box = h('div.fl' + (cls ? '.' + cls : ''), el, l);
  if (el.tagName === 'TEXTAREA') el.addEventListener('scroll', () => box.classList.toggle('scr', el.scrollTop > 3), { passive: true });
  box.setLabel = t => { l.textContent = t; el.setAttribute('aria-label', t); };
  return box;
}

/* ---------- 0.88 เมาส์ลากแถบที่เลื่อนข้างได้ (แท็บกรอง ชิปวิชา รูปปก …) เหมือนใช้นิ้ว · ล้อเมาส์แนวตั้งยังเลื่อนหน้าเหมือนเดิม ---------- */
const NO_PAN = 'input, textarea, select, canvas, [contenteditable], .nrow, .sws, .kl-card, .viewer, .sk-stage, #sk, #cam, .cp-stage';
export function panTarget(from) {
  for (let el = from; el && el !== document.body; el = el.parentElement) {
    if (el.matches?.(NO_PAN)) return null;
    if (el.scrollWidth > el.clientWidth + 4 && /auto|scroll/.test(getComputedStyle(el).overflowX)) return el;
  }
  return null;
}
addEventListener('pointerdown', e => {
  if (e.pointerType !== 'mouse' || e.button) return;
  const el = panTarget(e.target); if (!el) return;
  const x0 = e.clientX, l0 = el.scrollLeft; let on = false, last = x0, at = e.timeStamp, v = 0;
  const move = m => {
    const dx = m.clientX - x0; if (!on) { if (Math.abs(dx) < 6) return; on = true; el.classList.add('panning'); el.style.scrollSnapType = 'none'; }
    v = (m.clientX - last) / Math.max(1, m.timeStamp - at); last = m.clientX; at = m.timeStamp; el.scrollLeft = l0 - dx; m.preventDefault();
  };
  const up = u => {
    removeEventListener('pointermove', move, true); removeEventListener('pointerup', up, true); removeEventListener('pointercancel', up, true); if (!on) return;
    el.classList.remove('panning'); const stop = c => { c.stopPropagation(); c.preventDefault(); }; addEventListener('click', stop, { capture: true, once: true }); setTimeout(() => removeEventListener('click', stop, true), 60); // ลาก ≠ แตะ
    const page = el.classList.contains('hb-track'), k = page ? Math.round((el.scrollLeft - Math.sign(v) * (Math.abs(v) > .25 ? el.clientWidth * .4 : 0)) / el.clientWidth) * el.clientWidth : el.scrollLeft - (u.timeStamp - at < 60 ? v * 160 : 0);
    el.scrollTo({ left: k, behavior: calmMotion() ? 'auto' : 'smooth' }); setTimeout(() => { el.style.scrollSnapType = ''; }, 420);
  };
  addEventListener('pointermove', move, true); addEventListener('pointerup', up, true); addEventListener('pointercancel', up, true);
}, true);
addEventListener('dragstart', e => { if (document.querySelector('.panning') || document.documentElement.dataset.dv) e.preventDefault(); }, true);

/* ---------- 0.90 ในกรอบเครื่องบนคอม เมาส์ = นิ้ว: กดแล้วลากขึ้นลง = เลื่อนหน้า (เจ้าของ: "มันเลื่อนไม่ได้") · ปล่อยแล้วไหลต่อ ----------
   เคารพ touch-action เหมือนนิ้ว: ชิ้นไหนจัดการการลากเอง (touch-action: none) จะไม่ยุ่ง */
const NO_PAN_Y = 'input, textarea, select, canvas, [contenteditable], .viewer, .sk-stage, #sk, #cam, .cp-stage, #stage, .ned-sheet.inking';
export function scrollerY(from, dy) {
  for (let el = from; el && el !== document.body; el = el.parentElement) {
    if (el.matches?.(NO_PAN_Y)) return null;
    const cs = getComputedStyle(el); if (/none|pan-x/.test(cs.touchAction) && !/pan-y/.test(cs.touchAction)) return null;
    if (/auto|scroll/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 2 && (dy < 0 ? el.scrollTop < el.scrollHeight - el.clientHeight - 1 : el.scrollTop > 0)) return el;
  }
  return null;
}
let coast = 0;
addEventListener('pointerdown', e => {
  cancelAnimationFrame(coast); if (!document.documentElement.dataset.dv || e.pointerType !== 'mouse' || e.button) return;
  const x0 = e.clientX, y0 = e.clientY; let el = null, y1 = 0, top = 0, last = y0, at = e.timeStamp, v = 0;
  const off = () => { removeEventListener('pointermove', move, true); removeEventListener('pointerup', up, true); removeEventListener('pointercancel', up, true); };
  const move = m => {
    if (!el) {
      const dx = m.clientX - x0, dy = m.clientY - y0; if (document.querySelector('.kl-ghost')) return off(); if (Math.hypot(dx, dy) < 11) return; // การ์ดถูกยกแล้ว = กำลังจัดลำดับ
      if (Math.abs(dx) > Math.abs(dy) || !(el = scrollerY(e.target, dy))) return off();
      y1 = m.clientY; top = el.scrollTop; document.body.classList.add('pan-y'); getSelection?.()?.removeAllRanges();
    }
    v = .6 * v + .4 * (m.clientY - last) / Math.max(1, m.timeStamp - at); last = m.clientY; at = m.timeStamp; el.scrollTop = top - (m.clientY - y1); m.preventDefault();
  };
  const up = u => {
    off(); if (!el) return; document.body.classList.remove('pan-y');
    const stop = c => { c.stopPropagation(); c.preventDefault(); }; addEventListener('click', stop, { capture: true, once: true }); setTimeout(() => removeEventListener('click', stop, true), 60); // ลาก ≠ แตะ
    if (u.timeStamp - at > 70 || calmMotion()) return; let t0 = performance.now();
    const go = t => { const dt = Math.min(40, t - t0); t0 = t; el.scrollTop -= v * dt; v *= Math.exp(-dt / 325); if (Math.abs(v) > .03 && el.isConnected) coast = requestAnimationFrame(go); }; coast = requestAnimationFrame(go);
  };
  addEventListener('pointermove', move, true); addEventListener('pointerup', up, true); addEventListener('pointercancel', up, true);
}, true);
// 0.90 เลื่อนลงแล้ว เนื้อหาจางหายใต้นาฬิกา (เดิมตัวหนังสือซ้อนกับเวลา)
// 0.99.43 เต็มจอ (html.full): รูปปกยังอยู่ใต้เวลา = ไม่ต้องมีม่าน รูปถึงขอบจอ · เลื่อนพ้นรูปแล้วค่อยขึ้น
const coverUp = p => { const c = document.documentElement.classList.contains('full') && p.querySelector('.hb-cover, .rm2-ph.has'); return !!c && c.getBoundingClientRect().bottom > 80; };
addEventListener('scroll', e => { const p = e.target; if (p.id === 'page') p.classList.toggle('under', p.scrollTop > 24 && !coverUp(p)); }, { capture: true, passive: true });

/* ---------- 0.88 ออกจากหน้า = หน้าเก่าเลื่อนออกทางขวา หน้าเดิมกลับเข้ามา (เจ้าของ: "ทำอนิเมชั่นตอนออกในทุกการออก") ---------- */
const DEPTH = hash => { const p = String(hash || '').replace(/^#\/?/, '').split('/').filter(Boolean); return !p.length || (p.length === 1 && /^(home|tasks|room|me)$/.test(p[0])) ? 0 : p.length > 1 ? p.length : 1; };
const trail = [typeof location === 'undefined' ? '' : location.hash];
/** จาก → ไป นับเป็น "ออก" ไหม (จำเส้นทางไว้: ย้อนไปหน้าก่อน หรือขึ้นไปชั้นที่ตื้นกว่า) */
export function isExit(to, path = trail) {
  const from = path.at(-1); if (from === to) return false;
  const back = path.length > 1 && path.at(-2) === to && DEPTH(from) > 0, out = back || DEPTH(to) < DEPTH(from);
  if (back) path.pop(); else { path.push(to); if (path.length > 40) path.shift(); }
  return out;
}
export function exitSwap(render) {
  const root = document.documentElement;
  if (!isExit(location.hash) || !document.startViewTransition || document.hidden || calmMotion() || root.classList.contains('theme-swap')) return render();
  root.classList.add('nav-out'); let did = false; const run = () => { if (!did) { did = true; render(); } };
  const t = document.startViewTransition(run); setTimeout(() => { if (!did) { t.skipTransition(); run(); } }, 400);
  // ระหว่างเล่นท่า หน้าจริงถูกภาพบัง แตะแล้วไม่โดนปุ่ม → จบท่าทันที แล้วส่งการแตะต่อให้ปุ่มตรงนั้น (แตะเร็ว ๆ ต้องติดทุกครั้ง)
  const end = t.finished.catch(() => {}), tap = c => { if (c.target !== root) return; c.stopPropagation(); t.skipTransition(); end.then(() => document.elementFromPoint(c.clientX, c.clientY)?.closest('button, a, input, label')?.click()); };
  addEventListener('click', tap, true); t.ready.catch(() => {}); end.then(() => { removeEventListener('click', tap, true); root.classList.remove('nav-out'); });
}

/* ---------- 0.57.14 ปัดแถว (มีปุ่มปกติที่ทำอย่างเดียวกันเสมอ) ---------- */
let swRow = null, swOn = false;
/** กำลังปัดแถวอยู่ = แผ่นหน้าแรกต้องไม่ขยับตามนิ้ว (event ถึงแถวก่อนถึง window) */
export const rowSwiping = () => swOn;
document.addEventListener('pointerdown', e => { if (swRow && !swRow.li.contains(e.target)) swRow.settle(false); }, true);
/** ปัดซ้าย = ปุ่มใน back โผล่ · front = เนื้อแถวที่เลื่อน · เปิดได้ทีละแถว · แตะที่อื่น/แตะแถว = ปิด */
export function swipeRow(li, front, back) {
  let s = null, x = 0, eat = false;
  const move = v => { x = v; front.style.transform = v ? `translateX(${v}px)` : ''; };
  const me = { li, settle(open) {
    li.classList.remove('swiping'); li.classList.toggle('sw-open', open); back.inert = !open; move(open ? -back.offsetWidth : 0);
    if (open) { if (swRow && swRow !== me) swRow.settle(false); swRow = me; } else if (swRow === me) swRow = null;
  } };
  back.inert = true;
  li.addEventListener('pointerdown', e => { eat = false; s = e.button || back.contains(e.target) ? null : { id: e.pointerId, x: e.clientX, y: e.clientY, from: x, on: false, last: e.clientX, v: 0, t: e.timeStamp }; });
  li.addEventListener('pointermove', e => {
    if (!s || e.pointerId !== s.id) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (!s.on) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dx) < Math.abs(dy) * 1.3 || (dx > 0 && !s.from) || li.closest('.dragging')) { s = null; return; } // แนวตั้ง = เลื่อน/ลากแผ่น
      s.on = swOn = true; li.classList.add('swiping'); li.setPointerCapture?.(e.pointerId);
    }
    s.v = (e.clientX - s.last) / Math.max(1, e.timeStamp - s.t); s.last = e.clientX; s.t = e.timeStamp;
    const w = back.offsetWidth, to = Math.min(0, s.from + dx);
    move(to < -w ? -w + (to + w) * .25 : to); // เลยปุ่มแล้วหนืด
  });
  const end = ok => e => {
    if (!s || e.pointerId !== s.id) return;
    const d = s; s = null; if (!d.on) return;
    swOn = false; eat = true;
    me.settle(!ok ? !!d.from : d.v < -.35 ? true : d.v > .35 ? false : x < -back.offsetWidth / 2);
  };
  li.addEventListener('pointerup', end(true)); li.addEventListener('pointercancel', end(false));
  li.addEventListener('click', e => {
    if (back.contains(e.target)) { me.settle(false); return; }
    if (!eat && !x) return;
    e.preventDefault(); e.stopPropagation();
    if (!eat) me.settle(false); // แตะเนื้อแถวตอนเปิดค้าง = ปิด · click ที่ตามมาจากการปัด (eat) = ไม่ทำอะไร
    eat = false;
  }, true);
  return li;
}
/** คัดลอก + ปุ่มที่กดเปลี่ยนเป็น ✓ คัดลอกแล้ว ครู่หนึ่ง · คืน false = คัดลอกไม่ได้ (ผู้เรียกบอกทางอื่น) */
const copiedT = new WeakMap();
export async function copyText(text, btn) {
  try { await navigator.clipboard.writeText(text); } catch { return false; }
  if (!btn?.isConnected) { toast(tr`คัดลอกแล้ว`, null, { ok: true }); return true; }
  const was = copiedT.get(btn), kids = was?.kids || [...btn.childNodes]; // กดซ้ำระหว่างโชว์ติ๊ก = นับเวลาใหม่ ไม่จำติ๊กเป็นหน้าเดิม
  clearTimeout(was?.t);
  btn.style.minWidth = btn.offsetWidth + 'px'; btn.setAttribute('aria-live', 'polite'); btn.classList.add('copied');
  btn.replaceChildren(h('span.cp-ok', { 'aria-hidden': 'true', html: ic('check') }), tr`คัดลอกแล้ว`);
  copiedT.set(btn, { kids, t: setTimeout(() => { btn.replaceChildren(...kids); btn.style.minWidth = ''; btn.classList.remove('copied'); copiedT.delete(btn); }, 1600) });
  return true;
}

/* ---------- 0.57.23 ความลื่น (เจ้าของ: "ทำให้แอปดูสมูทในทุกจุด") ----------
   แอปวาดหน้าใหม่ทั้งหน้าทุกครั้งที่ข้อมูลเปลี่ยน → ของเคยวาร์ป · glide จำตำแหน่งก่อนวาด แล้วไหลจากที่เดิมไปที่ใหม่ (transform/opacity ล้วน)
   data-fk = กุญแจของชิ้น (ของเดิม = ไหล · ของใหม่ = ค่อย ๆ ขึ้น · หายไป = ค่อย ๆ จาง) · data-fbox = กล่องที่ชิ้นอยู่ (ที่วางเงาตอนจาง)
   บล็อกใหญ่ของหน้า (ลูกตรงของ host) ได้กุญแจเองจากชื่อคลาส → มีอะไรแทรกเข้ามา ของข้างล่างไหลลงให้ */
export const calmMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const EASE = 'cubic-bezier(.2,.8,.2,1)', gliding = new Map(), inGlide = new Set();
const keyBlocks = host => { const n = {}; for (const el of host.children) if (!el.dataset.fk && el.classList[0]) { const c = el.classList[0]; n[c] = (n[c] || 0) + 1; el.dataset.fk = `§${c}${n[c]}`; } };
export function glide(root, render, hostOf = r => r) {
  if (inGlide.has(root)) return render(); // ซ้อนกัน (วาดห้อง → วาดเวที) = นับเป็นครั้งเดียว
  // 0.99.86 หน้าที่ซ่อนอยู่ / กำลังเปิดแอป = ไม่มีอะไรให้ไหล → วาดเลย ไม่วัด (getClientRects บังคับคำนวณทั้งแอปทุกครั้งที่เปลี่ยนแท็บ)
  if (!root?.isConnected || root.hidden || document.hidden || document.documentElement.classList.contains('booting') || calmMotion() || !root.getClientRects().length) return render();
  const near = r => r.height && r.bottom > -160 && r.top < innerHeight + 160;
  // ในแผ่นล่าง: วัดเทียบขอบบนของแผ่น (แผ่นสูง/เตี้ยแบบไหลด้วย smoothHeight พร้อมกัน เวลาเท่ากัน → แถวที่อยู่กับที่ดูนิ่งจริง)
  const sheet = root.closest('.modal'), top = () => sheet ? sheet.getBoundingClientRect().top : 0;
  let g = gliding.get(root); // วาดซ้ำก่อนเฟรมถัดไป = ใช้ตำแหน่งที่จำไว้ตัวแรก
  if (g) cancelAnimationFrame(g.raf);
  else {
    g = { was: new Map(), all: new Set(), top: top() }; const host = hostOf(root); if (host) keyBlocks(host);
    for (const el of root.querySelectorAll('[data-fk]')) { const r = el.getBoundingClientRect(); g.all.add(el.dataset.fk); if (near(r)) g.was.set(el.dataset.fk, { r, el, box: el.parentNode.closest?.('[data-fbox]')?.dataset.fbox }); }
    gliding.set(root, g);
  }
  inGlide.add(root);
  let out; try { out = render(); } finally { inGlide.delete(root); }
  g.raf = requestAnimationFrame(() => {
    gliding.delete(root);
    const host = hostOf(root); if (!g.was.size || !root.isConnected || !host || /\b(enter|rm-swap)\b/.test(root.className)) return; // เพิ่งเปลี่ยนหน้า = มีท่าเข้าของหน้าอยู่แล้ว
    keyBlocks(host);
    const els = [...root.querySelectorAll('[data-fk]')], item = k => k[0] !== '§', now = new Map(els.map(el => [el.dataset.fk, { el, r: el.getBoundingClientRect() }]));
    const same = els.some(el => !item(el.dataset.fk) && g.all.has(el.dataset.fk)), kept = els.some(el => item(el.dataset.fk) && g.all.has(el.dataset.fk)); // ไม่มีชิ้นเดิมเหลือเลย = เปลี่ยนชุด ไม่ใช่ขยับ
    const moved = new Map(), shift = top() - g.top;
    for (const el of els) {
      const k = el.dataset.fk, w = g.was.get(k), { r } = now.get(k), up = moved.get(el.parentNode.closest('[data-fk]')) || [0, 0];
      if (!w) { moved.set(el, up); if (!g.all.has(k) && near(r) && (item(k) ? kept : same)) el.animate([{ opacity: 0, transform: 'translateY(6px) scale(.98)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: EASE }); continue; }
      const d = [w.r.left - r.left, w.r.top - r.top + shift]; moved.set(el, d);
      const x = d[0] - up[0], y = d[1] - up[1];
      if (near(r) && (Math.abs(x) > 1 || Math.abs(y) > 1) && Math.abs(y) < innerHeight) el.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }], { duration: 300, easing: EASE });
    }
    if (kept) for (const [k, w] of g.was) {
      const n = now.get(k); if (!item(k) || !w.box || (n && near(n.r)) || w.r.bottom < 0 || w.r.top > innerHeight) continue;
      const sel = `[data-fbox="${CSS.escape(w.box)}"]`, box = root.matches(sel) ? root : root.querySelector(sel); if (!box || w.el.isConnected) continue;
      const b = box.getBoundingClientRect(), o = w.el; delete o.dataset.fk; o.inert = true; o.setAttribute('aria-hidden', 'true'); o.classList.add('fk-bye');
      Object.assign(o.style, { left: w.r.left - b.left - box.clientLeft + box.scrollLeft + 'px', top: w.r.top - b.top + shift - box.clientTop + box.scrollTop + 'px', width: w.r.width + 'px', height: w.r.height + 'px' });
      box.append(o); fold(o);
    }
  });
  return out;
}
/** 0.57.30 แถว/การ์ดที่ลบ: ยุบขึ้นจากข้างล่าง ใบถัดไปเลื่อนขึ้นมาปิดพอดี (เวลาเดียวกับ glide) */
function fold(el) {
  if (calmMotion() || document.hidden) return leave(el);
  el.inert = true; el.style.pointerEvents = 'none';
  el.animate([{ clipPath: 'inset(-16px -16px -16px -16px round 20px)', opacity: 1 }, { opacity: .5, offset: .6 }, { clipPath: 'inset(-16px -16px 100% -16px round 20px)', opacity: 0 }], { duration: 280, easing: EASE, fill: 'forwards' });
  setTimeout(() => el.remove(), 280);
}
/** เอาออกแบบค่อย ๆ จาง แล้วค่อยลบจริง */
export function leave(el, ms = 160) {
  el.inert = true; el.style.pointerEvents = 'none';
  if (!document.hidden) el.animate([{ opacity: 1 }, { opacity: 0, ...(calmMotion() ? {} : { transform: 'scale(.98)' }) }], { duration: ms, easing: 'ease-out', fill: 'forwards' });
  setTimeout(() => el.remove(), ms);
}
/** แผ่นล่างสูงขึ้น/เตี้ยลงตามเนื้อหาแบบไหล (กาง "เพิ่มเติม" · ขึ้นข้อผิด · เพิ่ม/ลบแถว) · ดูขนาดจากเนื้อข้างใน แล้วขยับเฉพาะกรอบนอก */
function smoothHeight(box) {
  let last = 0, vh = innerHeight, a = null;
  const step = () => {
    if (a || !box.isConnected) return;
    const n = box.offsetHeight, from = last; last = n;
    if (!from || vh !== innerHeight || Math.abs(n - from) < 3 || !box.classList.contains('show') || document.hidden || calmMotion()) { vh = innerHeight; return; } // คีย์บอร์ดขึ้นลง = ตามจอทันที
    if (box.getAnimations({ subtree: true }).some(t => /height|grid-template-rows/.test(t.transitionProperty || ''))) return; // ข้างในกางเองอยู่แล้ว = ตามไปทีละเฟรม ไม่ซ้อนสองท่า
    a = box.animate([{ height: from + 'px' }, { height: n + 'px' }], { duration: 300, easing: EASE });
    a.onfinish = a.oncancel = () => { a = null; step(); };
  };
  const ro = new ResizeObserver(step);
  for (const el of [...box.querySelector('.mbody').children, ...box.querySelectorAll(':scope > .mfoot')]) ro.observe(el);
  return () => ro.disconnect();
}

/* ---------- 0.57.31 สลับธีม: สีใหม่กวาดเป็นวงจากจุดที่แตะ ---------- */
/** at = ปุ่มที่แตะ หรือกรอบของปุ่ม · เบราว์เซอร์ไม่รองรับ/ลดการเคลื่อนไหว/ชุดสีมืดยังโหลดไม่เสร็จ = เปลี่ยนทันที */
let wipeNo = 0;
export function themeWipe(at, change) {
  const root = document.documentElement, r = at?.getBoundingClientRect?.() || at;
  if (!document.startViewTransition || calmMotion() || document.hidden || !r?.width || !document.getElementById('dark-css')?.sheet) return change();
  const x = r.left + r.width / 2, y = r.top + r.height / 2, R = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  const no = ++wipeNo, soft = Math.round(R * .22); // ขอบวงจางกว้างเท่านี้ (0.83.3 เดิมขอบคม)
  root.classList.add('theme-swap'); root.style.setProperty('--tw-x', x + 'px'); root.style.setProperty('--tw-y', y + 'px'); root.style.setProperty('--tw-s', soft + 'px');
  let did = false; const run = () => { if (!did) { did = true; change(); } };
  const t = document.startViewTransition(run);
  setTimeout(() => { if (!did) { t.skipTransition(); run(); } }, 500); // เบราว์เซอร์ไม่วาดเฟรม (แท็บอยู่ข้างหลัง) = เปลี่ยนเลย ไม่ค้าง
  t.ready.then(() => {
    const on = { duration: 680, easing: 'cubic-bezier(.45,.05,.2,1)', fill: 'both', pseudoElement: '::view-transition-new(root)' };
    root.animate({ '--tw': ['0px', `${Math.ceil(R + soft)}px`] }, on); // วงสีใหม่กวาดออกจากปุ่ม
    root.animate({ transform: ['scale(1.035)', 'none'], transformOrigin: [`${x}px ${y}px`, `${x}px ${y}px`] }, { ...on, easing: EASE }); // หน้าใหม่ค่อย ๆ เข้าที่
  }).catch(() => {});
  // ระหว่างกวาด หน้าจริงถูกภาพบังอยู่ แตะแล้วไม่โดนปุ่ม → จบท่าทันที แล้วส่งการแตะต่อให้ปุ่มตรงนั้น
  const tap = e => { if (e.target !== root) return; e.stopPropagation(); t.skipTransition(); t.finished.finally(() => document.elementFromPoint(e.clientX, e.clientY)?.closest('button, a, input, label')?.click()); };
  addEventListener('click', tap, true);
  t.finished.finally(() => { removeEventListener('click', tap, true); if (no === wipeNo) { root.classList.remove('theme-swap'); for (const k of ['x', 'y', 's']) root.style.removeProperty('--tw-' + k); } }); // แตะซ้อนเร็ว ๆ = รอบเก่าไม่ถอดของรอบใหม่
}

/* ---------- 0.57.30 ตัวเลขหมุน + ตัวหนังสือถอดรหัส · เนื้อความจริงอยู่ในหน้าเสมอ ท่าวาดทับด้วย CSS (โปรแกรมอ่านจอ/คัดลอก = ค่าจริง) ---------- */
const odoAt = new Map(), ODO_MS = 480;
/** เลขที่เปลี่ยน = หมุนเฉพาะหลักที่เปลี่ยน (เพิ่ม = ขึ้น · ลด = ลง) · key จำค่าเดิม หน้าวาดใหม่กลางทางก็หมุนต่อ */
export function odo(key, n) {
  const txt = String(n), now = Date.now(); let s = odoAt.get(key);
  if (!s) odoAt.set(key, s = { n: txt, was: txt, t: 0 }); else if (s.n !== txt) Object.assign(s, { was: s.n, n: txt, t: now });
  const age = now - s.t; if (age >= ODO_MS || calmMotion()) return h('bdi.odo', txt);
  const was = s.was.padStart(txt.length).slice(-txt.length);
  return h('bdi.odo' + (+s.n < +s.was ? '.dn' : ''), { style: { '--od': -age + 'ms' } }, [...txt].map((c, i) => c === was[i] ? h('bdi', c) : h('bdi.r', { 'data-was': was[i].trim() }, h('bdi', c))));
}
/** รหัสห้อง: ตัวอักษรสุ่มวิ่งก่อน แล้วล็อกทีละตัวจากซ้ายไปขวา (ราว 0.7 วิ) · ใช้กับ A–Z 0–9 เท่านั้น (ไทยมีสระ/วรรณยุกต์ สุ่มแล้วเพี้ยน) */
export function decode(cells) {
  if (calmMotion() || document.hidden) return;
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', t0 = performance.now(), end = i => 260 + i * 80;
  cells.forEach(c => c.classList.add('dec'));
  const t = setInterval(() => {
    const age = performance.now() - t0; let left = 0;
    cells.forEach((c, i) => { if (age < end(i) && c.isConnected) { left++; c.dataset.x = abc[Math.random() * abc.length | 0]; } else if (c.classList.contains('dec')) { c.classList.remove('dec'); delete c.dataset.x; c.classList.add('dec-ok'); } });
    if (!left) clearInterval(t);
  }, 45);
  cells.forEach(c => { c.dataset.x = abc[Math.random() * abc.length | 0]; });
}

/* ---------- 0.57.24 ท่าละเอียด (เจ้าของส่งรายการ "10 High Craft Transitions") ---------- */
/** เมนูกางออกจากปุ่มที่กด (มุมที่ใกล้ปุ่มเป็นจุดเริ่ม) · at = ปุ่ม · items = [[ไอคอน, ข้อความ, ทำอะไร, คลาส]] · ↑↓ Esc ปุ่มย้อนกลับ แตะข้างนอก = ปิด */
let popNow = null;
export function popMenu({ at, title = '', items }) {
  popNow?.();
  const prev = document.activeElement, r = at.getBoundingClientRect();
  const menu = h('div.pmenu', { role: 'menu', 'aria-label': title || tr`เมนู` }, title ? h('p', { 'aria-hidden': 'true' }, title) : '',
    items.filter(Boolean).map(([icon, text, fn, cls = '']) => h('button' + cls, { type: 'button', role: 'menuitem', onclick: () => { close(); setTimeout(fn, 130); } }, h('span', { 'aria-hidden': 'true', html: ic(icon) }), text)));
  const veil = h('div.pmenu-veil', { onclick: () => close(), oncontextmenu: e => { e.preventDefault(); close(); } });
  const onKey = e => {
    const b = [...menu.querySelectorAll('button')], i = b.indexOf(document.activeElement), to = { ArrowDown: i + 1, ArrowUp: i - 1 + b.length, Home: 0, End: b.length - 1, Tab: i + (e.shiftKey ? b.length - 1 : 1) }[e.key];
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } else if (to !== undefined) { e.preventDefault(); e.stopPropagation(); b[to % b.length].focus(); }
  };
  function close(fromPop = false) {
    if (popNow !== close) return;
    popNow = null; removeEventListener('keydown', onKey, true); if (fromPop !== true) dropBack('pmenu');
    leave(veil, 130); leave(menu, 130); prev?.isConnected && prev.focus?.({ preventScroll: true });
  }
  document.body.append(veil, menu); popNow = close;
  const W = menu.offsetWidth, H = menu.offsetHeight, side = document.documentElement.dataset.size === 'phone' && innerWidth > 500 ? (innerWidth - 430) / 2 : 0, down = r.bottom + 6 + H <= innerHeight - 12 || r.top < innerHeight - r.bottom;
  const left = Math.max(side + 10, Math.min(innerWidth - side - 10 - W, r.right - W)), top = Math.max(10, Math.min(innerHeight - 10 - H, down ? r.bottom + 6 : r.top - 6 - H));
  Object.assign(menu.style, { left: left + 'px', top: top + 'px', transformOrigin: `${r.left + r.width / 2 - left}px ${down ? 0 : H}px` });
  addEventListener('keydown', onKey, true); pushBack({ pmenu: 1 });
  menu.querySelector('button')?.focus({ preventScroll: true });
}
// สวิตช์: หัวสวิตช์ยืดตอนวิ่ง แบนตอนถึง (ใช้ scale แยก ไม่ตีกับ transform ที่เลื่อนหัว)
const SQUASH = [{ scale: '1 1' }, { scale: '1.32 .8', offset: .38 }, { scale: '.88 1.1', offset: .72 }, { scale: '1 1' }];
if (globalThis.MutationObserver) new MutationObserver(list => {
  for (const { target: el } of list) {
    if (el.getAttribute('role') !== 'switch' || calmMotion()) continue;
    const i = el.querySelector('.pin-sw i'), s = i ? null : el.querySelector('.rs-sw') || (el.matches('.rs-sw') ? el : null);
    (i || s)?.animate(SQUASH, { duration: 340, easing: 'ease-out', ...(i ? {} : { pseudoElement: '::after' }) });
  }
}).observe(document.documentElement, { subtree: true, attributeFilter: ['aria-checked'] });
// แถบเลือกที่ยังไม่มีเม็ดเลื่อน (สมุด): เม็ดวิ่งจากตัวเดิมไปตัวใหม่
const PILLS = '.nb-seg, .sk-ins-tabs', PICKED = ':is([aria-pressed="true"], [aria-selected="true"])';
document.addEventListener('click', e => {
  const box = e.target.closest?.(PILLS), old = box?.querySelector(PICKED); if (!old || calmMotion()) return;
  const a = old.getBoundingClientRect(), cs = getComputedStyle(old), look = { background: cs.backgroundColor, borderRadius: cs.borderRadius, boxShadow: cs.boxShadow };
  setTimeout(() => {
    const now = box.isConnected && box.querySelector(PICKED); if (!now) return;
    const b = now.getBoundingClientRect(), p = box.getBoundingClientRect(), from = a.left - b.left; if (Math.abs(from) < 2) return;
    const pill = h('i.pill-fly', { 'aria-hidden': 'true', style: { ...look, left: b.left - p.left - box.clientLeft + box.scrollLeft + 'px', top: b.top - p.top - box.clientTop + 'px', width: b.width + 'px', height: b.height + 'px' } });
    box.prepend(pill); now.classList.add('pill-in');
    const done = () => { pill.remove(); now.classList.remove('pill-in'); };
    pill.animate([{ transform: `translateX(${from}px)`, width: a.width + 'px' }, { transform: 'none', width: b.width + 'px' }], { duration: 280, easing: EASE }).onfinish = done; setTimeout(done, 400);
  });
}, true);
// ปุ่มแม่เหล็ก: เมาส์อยู่บนปุ่มหลัก ปุ่มเอนตามนิดเดียว (ไม่เกิน 5px) · มือถือไม่มีเมาส์ = ไม่ทำอะไร
const MAG = ':is(.btn.primary, .pbtn.p, .cal-btn, .rm-add, .st-b.p, .me4-sj.add, .cta, .tile):not(:disabled)';
if (globalThis.matchMedia?.('(hover: hover) and (pointer: fine)').matches) {
  let on = null;
  const off = () => { if (on) { on.classList.remove('mag'); on.style.translate = ''; on = null; } };
  document.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || e.buttons || calmMotion()) return off();
    const b = e.target.closest?.(MAG); if (b !== on) off();
    if (!b) return;
    const r = b.getBoundingClientRect(), k = (v, half) => Math.max(-1, Math.min(1, v / half)) * 5, dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    on = b; b.classList.add('mag'); b.style.translate = `${k(dx, r.width / 2).toFixed(1)}px ${k(dy, r.height / 2).toFixed(1)}px`;
  }, { passive: true });
  document.addEventListener('pointerleave', off); document.addEventListener('pointerdown', off, true);
}

/* ---------- 0.96 แป้นพิมพ์กับโปรแกรมอ่านจอ ---------- */
/** การ์ด/กระดาษโน้ตที่กดได้แต่เป็น <button> ไม่ได้ (มีปุ่มอื่นอยู่ข้างใน): Enter กับ Space = กด เหมือนปุ่มจริง
 *  นับเฉพาะตอนโฟกัสอยู่ที่ตัวมันเอง — กดปุ่มข้างในแล้วการ์ดต้องไม่เปิดตาม */
export const tapKeys = fn => e => {
  if (e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return;
  e.preventDefault(); if (!e.repeat) fn(e); // กันปุ่มเดียวกันไปโดนช่องพิมพ์ของหน้าที่เพิ่งเปิด
};
/** หน้าต่างบนสุดที่เปิดอยู่ = ตัวหลังสุดที่ติดป้าย aria-modal (กำลังปิด = inert ไม่นับ) */
export const topLayer = () => [...document.querySelectorAll('[aria-modal="true"]')].filter(e => !e.closest('[inert]')).at(-1) || null;
const CAN_FOCUS = 'a[href], button:not(:disabled), input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled), iframe, summary, [contenteditable="true"], [tabindex]';
const focusables = box => [...box?.querySelectorAll(CAN_FOCUS) || []].filter(e => e.tabIndex >= 0 && !e.closest('[inert]') && (e.checkVisibility ? e.checkVisibility({ checkVisibilityCSS: true, visibilityProperty: true }) : e.getClientRects().length));
// มีหน้าต่างเปิดอยู่ = Tab วนอยู่ในนั้น ไม่หลุดไปปุ่มข้างหลังที่มองไม่เห็น · ปุ่มบนข้อความลอย (เลิกทำ) ยังไปถึงได้ · เมนู/กล้องที่คุม Tab เองได้ก่อน
document.addEventListener('keydown', e => {
  if (e.key !== 'Tab' || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
  const box = topLayer(); if (!box) return;
  const mine = focusables(box), all = [...mine, ...focusables($('#toast.show'))], a = document.activeElement, i = all.indexOf(a), back = e.shiftKey;
  if (box.contains(a) && a !== (back ? mine[0] : mine.at(-1)) && !(back && a === box)) return; // กลางหน้าต่าง = ให้เบราว์เซอร์ทำเอง
  e.preventDefault(); (all[i < 0 ? (back ? all.length - 1 : 0) : (i + (back ? -1 : 1) + all.length) % all.length] || box).focus();
});
/** เปิดหน้าต่างแล้วย้ายโฟกัสเข้าไป (ที่ตัวหน้าต่าง ไม่ใช่ช่องพิมพ์ = คีย์บอร์ดมือถือไม่เด้ง) · คืนฟังก์ชันเรียกตอนปิด = โฟกัสกลับไปปุ่มที่เปิด */
export function focusInto(box, from = document.activeElement) {
  const prev = from?._from || from; // _from = ช่องพิมพ์ชั่วคราวที่ค้างคีย์บอร์ด iPhone ไว้ (add.js holdKeyboard) ห้ามแย่งโฟกัส
  box.tabIndex = -1;
  if (!document.activeElement?._from && !box.contains(document.activeElement)) box.focus({ preventScroll: true });
  return () => {
    const a = document.activeElement, away = a && a !== document.body && !box.contains(a) && !a.closest('[inert]'); // ปุ่มของกล่องถามที่กำลังปิด = ยังไม่มีใครรับโฟกัส
    box.inert = true;
    if (away || !prev || prev === document.body) return;
    prev.focus?.({ preventScroll: true });
    // หน้าข้างหลังถูกวาดใหม่ระหว่าง/หลังปิด (ปิดแชท → วาดห้องใหม่) ปุ่มเดิมหายไป = หาปุ่มใหม่ที่ id เดียวกัน
    if (prev.id) setTimeout(() => { if (document.activeElement === document.body) document.getElementById(prev.id)?.focus({ preventScroll: true }); }, 30);
  };
}

/* ---------- ประวัติของเบราว์เซอร์: ปุ่มย้อนกลับของเครื่องปิดกล่อง/ออกจากโหมดโน้ต ---------- */
let skipPop = 0;
const backHandlers = [], afterPop = [];
/** ลงทะเบียนตัวรับปุ่มย้อนกลับ — ตัวที่ลงทีหลังได้ก่อน · คืน true = จัดการแล้ว */
export const onBack = fn => backHandlers.unshift(fn);
queueMicrotask(() => setTimeout(() => onBack(() => { if (!popNow) return false; popNow(true); return true; }))); // เมนูกาง: ลงทีหลังทุกหน้า = ได้ก่อน
window.addEventListener('popstate', e => {
  if (skipPop) { skipPop--; if (!skipPop) afterPop.splice(0).forEach(f => f()); return; }
  for (const fn of backHandlers) if (fn(e)) return;
});
/** ใส่ประวัติให้ปุ่มย้อนกลับ · ถ้ายังมี history.back() ของกล่องเดิมค้างคิว (ปิดกล่องหนึ่งแล้วเปิดอีกกล่องทันที)
    ต้องรอให้ถอยเสร็จก่อน ไม่งั้นการถอยนั้นจะกินประวัติของกล่องใหม่ → กดย้อนกลับแล้วข้ามไปไกลเกิน */
export function pushBack(state) {
  if (skipPop) { afterPop.push(() => pushBack(state)); return true; }
  try { history.pushState(state, ''); return true; } catch { return false; }
}
/** ถอยประวัติที่เราใส่เองไว้ โดยไม่ให้ตัวรับปุ่มย้อนกลับทำงาน */
export function dropBack(key) { if (history.state?.[key]) { skipPop++; history.back(); } }
/** ถอยหลายชั้นทีเดียว (n ชั้นที่เราใส่เอง) โดยไม่ให้ตัวรับปุ่มย้อนกลับทำงาน */
export function dropBackN(n) { if (n > 0) { skipPop++; history.go(-n); } }

/* ---------- กล่องล่าง (modal): ปิดด้วยปุ่มปิด · แตะพื้นหลัง · Esc · ปุ่มย้อนกลับ — ถ้ายังมีข้อความค้างจะถามก่อน ---------- */
let cur = null;
export const modalOpen = () => !!cur;
export function openModal({ title, body, foot, isDirty = () => false, onClose, label }) {
  if (cur) cur.close(true);
  const scrim = h('div.mscrim');
  const box = h('section.modal', { role: 'dialog', 'aria-modal': 'true', 'aria-label': label || title });
  let closed = false, refocus = () => {}, unfit = () => {};
  const api = {
    box, setDirty: fn => { isDirty = fn; },
    close: async (force = false, fromPop = false) => {
      if (closed) return true;
      if (!force && isDirty()) {
        if (fromPop) pushBack({ modal: 1 });
        const ok = await confirmBox({ title: tr`ทิ้งข้อความที่พิมพ์ไว้?`, body: tr`ยังไม่ได้บันทึก ถ้าปิดตอนนี้ข้อความจะหาย`, ok: tr`ทิ้ง`, cancel: tr`กลับไปแก้ต่อ`, danger: true });
        if (closed) return true; // ปิดไปแล้วระหว่างที่ถาม (เช่นส่งเข้าห้องเสร็จพอดี)
        if (!ok) return false;
      }
      closed = true; if (cur === api) { cur = null; document.body.classList.remove('modal-on'); } unfit();
      if (!fromPop) dropBack('modal');
      box.classList.remove('show'); scrim.classList.remove('show');
      setTimeout(() => { box.remove(); scrim.remove(); }, 300);
      document.removeEventListener('keydown', onKey);
      vv?.removeEventListener('resize', kb); vv?.removeEventListener('scroll', kb);
      refocus();
      onClose?.(force); // force = ปิดเอง (บันทึกแล้ว/กล่องอื่นมาแทน) · false = ผู้ใช้ปิด
      return true;
    },
  };
  const onKey = e => { if (e.key === 'Escape' && cur === api && !$('.confirm') && topLayer() === box) api.close(); };
  box.append(h('div.mhead', h('h2', title), h('button.iconbtn', { 'aria-label': tr`ปิด`, onclick: () => api.close(), html: ic('close') })),
    h('div.mbody', body), foot ? h('div.mfoot', foot) : '');
  if (box.querySelector('#add-text')) box.classList.add('m-add'); // กล่องจดงาน: ของข้างในลอยขึ้นทีละชิ้น
  scrim.onclick = () => api.close();
  // 0.62.1 iPhone: คีย์บอร์ดไม่ดันกล่องล่างขึ้นเอง (โดยเฉพาะแตะครั้งแรกที่คีย์บอร์ดขึ้นก่อนกล่องเปิด) → กล่องวางเหนือคีย์บอร์ดตามพื้นที่ที่มองเห็นจริง
  const vv = globalThis.visualViewport;
  const kb = () => {
    if (!vv) return;
    const k = Math.max(0, Math.round(innerHeight - vv.height - vv.offsetTop));
    box.style.setProperty('--kb', k + 'px'); box.style.setProperty('--vvh', Math.round(vv.height) + 'px');
    box.classList.toggle('kb', k > 40);
  };
  kb(); vv?.addEventListener('resize', kb); vv?.addEventListener('scroll', kb);
  document.body.append(scrim, box); refocus = focusInto(box);
  document.addEventListener('keydown', onKey);
  requestAnimationFrame(() => { box.classList.add('show'); scrim.classList.add('show'); });
  unfit = smoothHeight(box);
  pushBack({ modal: 1 });
  cur = api; document.body.classList.add('modal-on'); // 0.99.69 ภาพเคลื่อนไหวข้างหลังหยุดด้วยคลาสนี้ (ไม่ใช้ :has ที่ทำให้คำนวณใหม่ทั้งหน้า)
  return api;
}
export const closeModal = (force = true) => cur?.close(force);
onBack(() => { if (!cur) return false; cur.close(false, true); return true; });

/* ---------- กล่องยืนยัน ---------- */
/** hold = ลบแล้วกู้ไม่ได้จริง ๆ → ต้องกดค้าง 1.2 วิ (ปล่อยก่อน = ถอย) · คีย์บอร์ดกด Enter/Space ค้างได้ · โปรแกรมอ่านจอ (กดค้างไม่ได้) = แตะสองครั้ง */
export function confirmBox({ title, body, ok = tr`ตกลง`, cancel = tr`ยกเลิก`, danger = false, hold = false }) {
  return new Promise(resolve => {
    const prev = document.activeElement;
    const done = v => {
      leave(wrap, 140); document.removeEventListener('keydown', onKey, true); resolve(v);
      // กลับไปจุดเดิม ถ้ายังไม่มีใครรับโฟกัสต่อ และจุดเดิมไม่ได้อยู่ในกล่องที่กำลังปิด (กด "ทิ้ง" แล้วคีย์บอร์ดต้องไม่เด้งกลับมา)
      setTimeout(() => { const a = document.activeElement; if ((!a || a === document.body || wrap.contains(a)) && prev?.isConnected && !prev.closest('[inert]')) prev.focus?.({ preventScroll: true }); });
    };
    const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); done(false); } };
    const okBtn = h('button.btn' + (danger ? '.danger' : '.primary') + (hold ? '.hold' : ''), { type: 'button', onclick: () => hold || done(true) }, hold ? [h('span', tr`กดค้างเพื่อ${ok}`), h('i.hold-f', { 'aria-hidden': 'true' }, tr`กดค้างเพื่อ${ok}`)] : ok);
    if (hold) {
      let t = 0, armed = false, touched = false;
      const stop = () => { clearTimeout(t); t = 0; okBtn.classList.remove('on'); };
      const start = () => { if (t) return; okBtn.classList.add('on'); t = setTimeout(() => { stop(); navigator.vibrate?.(16); done(true); }, 1200); };
      okBtn.addEventListener('pointerdown', e => { touched = true; if (!e.button) { okBtn.setPointerCapture?.(e.pointerId); start(); } });
      for (const n of ['pointerup', 'pointercancel', 'blur']) okBtn.addEventListener(n, stop);
      okBtn.addEventListener('contextmenu', e => e.preventDefault());
      okBtn.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!e.repeat) start(); } });
      okBtn.addEventListener('keyup', stop);
      okBtn.addEventListener('click', () => { if (touched) { touched = false; return; } if (armed) return done(true); armed = true; okBtn.querySelector('span').textContent = okBtn.querySelector('.hold-f').textContent = tr`แตะอีกครั้งเพื่อ${ok}`; });
    }
    const noBtn = h('button.btn.ghost', { onclick: () => done(false) }, cancel);
    const wrap = h('div.confirm', { role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'cf-t', onclick: e => { if (e.target === wrap) done(false); } },
      h('div.cbox', h('h3', { id: 'cf-t' }, title), body ? h('p', body) : '', h('div.row2' + (hold ? '.row-hold' : ''), noBtn, okBtn)));
    document.body.append(wrap);
    document.addEventListener('keydown', onKey, true);
    (danger ? noBtn : okBtn).focus(); // 0.50 ทำแล้วย้อนไม่ได้ (ทิ้ง/ลบ) = โฟกัสปุ่มถอยไว้ก่อน กด Enter พลาดก็ไม่เสียของ
  });
}

/* ---------- วิชา: ตัวย่อ สีอ่อน ป้าย ---------- */
const SHORT = { 'คณิตศาสตร์': tr`คณิต`, 'ภาษาไทย': tr`ไทย`, 'ภาษาอังกฤษ': 'Eng', 'วิทยาศาสตร์': tr`วิทย์`, 'ฟิสิกส์': tr`ฟิส`, 'เคมี': tr`เคมี`, 'ชีววิทยา': tr`ชีวะ`, 'สังคมศึกษา': tr`สังคม` };
export const NONE = { id: '', name: tr`ไม่ระบุวิชา`, color: '#69778F', aliases: [] };
export function shortOf(s) {
  if (!s?.id) return '—';
  if (SHORT[s.name]) return SHORT[s.name];
  const base = subjText(s.name).replace(/^(ภาษา|วิชา)/, '');
  const nick = (s.aliases || []).find(a => a.length <= 5);
  return base.length <= 5 ? base : (nick || base.slice(0, 4));
}
/** ชื่อวิชาตามภาษาของแอป: วิชาตั้งต้นเก็บเป็นไทยเสมอ · วิชาที่ผู้ใช้ตั้งเองโชว์ตามที่พิมพ์ */
export const subjText = name => isEn ? trText(name || '') : name || '';
export const nameOf = s => s?.id ? subjText(s.name).replace(/^ภาษา/, '') : '';
export const tintOf = s => (s?.color || '#69778F') + '1F'; // สีวิชาโปร่ง 12%

/** 0.50 สีตัวหนังสือบนป้ายวิชา: สีวิชาเดิมบางสี (เขียว ม่วงอ่อน) จางเกินบนพื้นสีอ่อนของตัวเอง (Eng 2.3:1 · ฟิส 3.6:1)
 *  → คืนสีโทนเดียวกันที่เข้มพอให้อ่านได้ ≥4.5:1 บนพื้น tintOf (สีวิชา 12% บนขาว) · สีที่ผ่านอยู่แล้วคืนเดิม · ผู้ใช้เลือกสีวิชาเองได้ จึงต้องคำนวณ ไม่ใช่จดตาราง */
const hexRgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const lum = rgb => { const [r, g, b] = rgb.map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
const toHex = rgb => '#' + rgb.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
export function inkOf(color = '#69778F') {
  const c = hexRgb(color), bg = c.map(v => v * .12 + 255 * .88); // พื้นป้ายจริง: สีวิชา 12% ผสมขาว
  if (ratio(c, bg) >= 4.5) return color;
  // คูณทุกช่องด้วยตัวเลขเดียวกัน = โทนสีเดิมแค่มืดลง (ลบค่าคงที่จะเพี้ยนไปทางเทา) · k ถึง 0 = ดำ ผ่านแน่นอน วนไม่เกิน 20 รอบ
  for (let k = .95; k > 0; k -= .05) { const ink = c.map(v => v * k); if (ratio(ink, bg) >= 4.5) return toHex(ink); }
  return '#000000';
}
/** 0.87 ป้ายวิชา = โลโก้ (เดิมตัวย่อ "ฟิส" "ชีวะ") · ชื่อวิชาเต็มอยู่ในบรรทัดเล็กข้าง ๆ เสมอ */
export const badge = s => h('span.badge.slogo' + (s?.id ? '' : '.none'), { style: { '--bc': s?.color || '#69778F' }, 'aria-hidden': 'true', html: s?.id ? subjLogo(s) : ic('tasks') });

/* ---------- 0.52 ตัวบอก "กำลังรอ" ชุดเดียวทั้งแอป (เจ้าของส่งภาพ 8 แบบมา) ----------
   ใช้เฉพาะที่แอปรอของจริง (เครือข่าย กล้อง การซิงก์) · ทุกแบบมีข้อความให้โปรแกรมอ่านจอ · ลดการเคลื่อนไหว = นิ่ง */
/** วงหมุนเล็ก (ใส่ในปุ่ม/แถว) */
export const spinner = (cls = '') => h('span.ld-spin' + cls, { 'aria-hidden': 'true' });
/** จุดสามจุดกะพริบไล่กัน (รอส่ง) */
export const dots = () => h('span.ld-dots', { 'aria-hidden': 'true' }, h('i'), h('i'), h('i'));
/** โครงหน้ากำลังโหลด: กล่องเทาวิบวับตามรูปทรงของหน้าจริง + ข้อความซ่อนให้โปรแกรมอ่านจอ */
export const skeleton = (label, ...parts) => h('div.ld-skel', { role: 'status' }, h('span.ld-sr', label), ...parts);
/** ชิ้นเทาหนึ่งชิ้นในโครง · w กว้าง (เช่น '60%') · hgt สูง px · cls เช่น '.c' = วงกลม */
export const bone = (w = '100%', hgt = 14, cls = '') => h('i.ld-b' + cls, { style: { width: typeof w === 'number' ? w + 'px' : w, height: hgt + 'px' } });

/** ปุ่มกำลังทำงาน: กดซ้ำไม่ได้ + วงหมุนหน้าข้อความ + aria-busy · ล็อกความกว้างไว้ ปุ่มไม่หดตอนข้อความเปลี่ยน */
export function busy(btn, on) {
  if (!btn) return;
  btn.disabled = on;
  btn.setAttribute('aria-busy', String(on));
  btn.classList.toggle('is-busy', on);
  if (on) { btn.style.minWidth = btn.offsetWidth + 'px'; if (!btn.querySelector(':scope > .ld-spin')) btn.prepend(spinner()); }
  else { btn.style.minWidth = ''; btn.querySelector(':scope > .ld-spin')?.remove(); }
}

/** 0.53.69 เจ้าของ: "ระหว่างกดให้มีการโหลด จะได้ไม่ค้าง/ไม่บัค" — ปุ่มที่เพิ่งแตะ (ภายใน 1.5 วิ) ระหว่างรอเซิร์ฟเวอร์:
 *  กดซ้ำไม่ได้ (กันส่งซ้ำ) · ปุ่มใหญ่ (.btn/.pbtn) มีวงหมุน · ปุ่มเล็กจางลง · แถบบางบนจอวิ่ง · ใช้ครอบงานที่เรียกหลังบ้านจากการแตะ */
let lastTap = null, lastTapAt = 0;
// การ์ดในห้อง: ปุ่มจริงคือชื่องาน แต่ตอนรอให้จางทั้งใบ (0.99.8)
const tapOf = el => { const b = el?.closest?.('button, a.pbtn, [role="button"], .rm-card') || null; return b?.matches('.rm-tap') ? b.closest('.rm-card') : b; };
document.addEventListener('pointerdown', e => { lastTap = tapOf(e.target); lastTapAt = Date.now(); }, true);
document.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { lastTap = tapOf(document.activeElement); lastTapAt = Date.now(); } }, true);
globalThis.sabaiiBusy = run => whileBusy(run); // data/cloud.js เรียกผ่านตัวนี้ทุก rpc (ไม่ import ข้ามชั้น ui ↔ data)
export async function whileBusy(run) {
  const b = Date.now() - lastTapAt < 1500 && lastTap?.isConnected ? lastTap : null;
  lastTap = null; // ใช้ครั้งเดียว · งานถัดไปที่ไม่ได้มาจากการแตะ ไม่ไปล็อกปุ่มเดิม
  const big = b?.matches('.btn, .pbtn');
  if (b) { if (big) busy(b, true); else { b.classList.add('is-wait'); b.setAttribute('aria-busy', 'true'); if ('disabled' in b) b.disabled = true; } }
  topBusy(true);
  try { return await run(); }
  finally {
    topBusy(false);
    if (b) { if (big) busy(b, false); else { b.classList.remove('is-wait'); b.removeAttribute('aria-busy'); if ('disabled' in b) b.disabled = false; } }
  }
}

/** แถบบางบนสุดของจอ = กำลังโหลดของใหม่ทั้งที่หน้ายังโชว์ของเดิมอยู่ (นับซ้อนได้ · โผล่หลังรอ 0.3 วิ ไม่กะพริบตอนโหลดเร็ว) */
let topN = 0, topEl = null;
export function topBusy(on) {
  topN = Math.max(0, topN + (on ? 1 : -1));
  if (!topEl) { topEl = h('div.ld-top', { role: 'progressbar', 'aria-label': tr`กำลังโหลด`, hidden: true }); document.body.append(topEl); }
  topEl.hidden = !topN;
}

/* ---------- 0.53.49 เน็ตหลุด / เน็ตช้า (ต่อจากชุดตัวบอก "กำลังรอ" 0.52) ----------
   ป้ายเล็กเหนือเมนูล่างตอนเครื่องออฟไลน์ · กลับมาออนไลน์ = ป้ายเขียวสั้น ๆ แล้วหน้าที่โหลดไม่ขึ้นลองใหม่เอง
   (ป้ายดูแค่เน็ตของเครื่อง · เซิร์ฟเวอร์ตอบช้า/ล้ม = บอกในหน้านั้นพร้อมปุ่มลองอีกครั้ง) */
export const net = { online: navigator.onLine !== false };
const netFns = new Set();
/** ฟังตอนเน็ตกลับมา fn(true) / หลุด fn(false) · คืนตัวเลิกฟัง */
export const onNet = fn => (netFns.add(fn), () => netFns.delete(fn));
let chipEl = null, chipT = 0;
function paintNet(back) {
  if (!chipEl) { chipEl = h('div.net-chip', { role: 'status', 'aria-live': 'polite', hidden: true }); document.body.append(chipEl); }
  clearTimeout(chipT);
  if (!net.online) {
    chipEl.className = 'net-chip off';
    chipEl.innerHTML = ic('cloudoff') + tr`<span>ออฟไลน์อยู่</span><small>งานในเครื่องใช้ได้ปกติ</small>`;
    chipEl.hidden = false;
  } else if (back) {
    chipEl.className = 'net-chip back';
    chipEl.innerHTML = ic('check') + tr`<span>กลับมาออนไลน์แล้ว</span>`;
    chipEl.hidden = false;
    chipT = setTimeout(() => { chipEl.classList.add('bye'); chipT = setTimeout(() => { chipEl.hidden = true; }, 260); }, 2200);
  } else chipEl.hidden = true;
}
/** 0.99.71 ป้ายเตือนที่แตะได้ (ซิงก์ไม่ผ่าน) ใช้ที่เดียวกับป้ายออฟไลน์ · 8 วิแล้วหาย · text null = เอาออก · คืน true = ขึ้นแล้ว */
export function netWarn(text, act, run) {
  const on = !!chipEl?.classList.contains('warn') && !chipEl.hidden;
  if (!text) { if (on) { clearTimeout(chipT); chipEl.hidden = true; } return false; }
  if (!net.online) return false;
  paintNet(false); clearTimeout(chipT);
  const hide = () => { chipEl.classList.add('bye'); chipT = setTimeout(() => { chipEl.hidden = true; }, 260); };
  chipEl.className = 'net-chip warn'; chipEl.hidden = false;
  chipEl.replaceChildren(h('button', { type: 'button', onclick: () => { clearTimeout(chipT); hide(); run(); } }, h('i', { 'aria-hidden': 'true', html: ic('cloudoff') }), h('span', text), h('u', act)));
  chipT = setTimeout(hide, 8000);
  return true;
}
function setOnline(v) {
  if (v === net.online) return;
  net.online = v; paintNet(v);
  netFns.forEach(f => { try { f(v); } catch {} });
}
addEventListener('online', () => setOnline(true));
addEventListener('offline', () => setOnline(false));
if (!net.online) queueMicrotask(() => paintNet(false)); // เปิดแอปตอนไม่มีเน็ต (เปิดจากชุดในเครื่อง)

/** โครงหน้าระดับทั้งหน้า: เหมือน skeleton() + รอเกิน 5 วิ มีบรรทัด "เน็ตช้า · ยังโหลดอยู่" โผล่ใต้โครง
 *  วาดโครงซ้ำ (หน้าอัปเดตระหว่างรอ) นับเวลาต่อจากโครงเดิม ไม่เริ่มนับใหม่ */
export function pageSkeleton(label, ...parts) {
  const old = [...document.querySelectorAll('.ld-skel[data-since]')].find(el => el.dataset.label === label);
  // 0.53.56 (รีวิว) โครงเก่าที่ค้างอยู่นานเกินนาที (เช่นในหน้าที่ซ่อนไว้) ไม่นับต่อ — ไม่งั้นโหลดรอบใหม่ขึ้น "เน็ตช้า" ทันที
  const prev = old ? Number(old.dataset.since) : 0, since = prev && Date.now() - prev < 60e3 ? prev : Date.now();
  const hint = h('p.ld-slow', h('span', tr`เน็ตช้ากว่าปกติ · ยังโหลดอยู่`), dots());
  // โผล่ด้วยตัวจับเวลา ไม่ใช่ animation-delay: คนที่ปิดการเคลื่อนไหว กฎรวมตัด animation ทิ้ง → เคยเห็น "เน็ตช้า" ทันทีแม้เน็ตเร็ว
  setTimeout(() => hint.classList.add('on'), Math.max(0, 5000 - (Date.now() - since)));
  const el = skeleton(label, ...parts, hint);
  el.dataset.since = since; el.dataset.label = label;
  return el;
}

/** หน้าโหลดไม่ขึ้น: ไอคอน + เหตุผล + ปุ่ม "ลองอีกครั้ง" · off = ล้มเพราะเน็ต (ต่อไม่ได้/ช้าจนหมดเวลา)
 *  what = ชื่อสิ่งที่จะโหลดเองตอนเน็ตกลับ (เช่น 'ห้อง') · small = ใส่ในกล่อง/แผ่น ไม่ใช่ทั้งหน้า */
export function netFail({ off = true, what = tr`หน้านี้`, msg = '', retry, small = false } = {}) {
  const offline = off && !net.online, fixed = !off && !retry; // fixed = คำตอบแน่นอน (เช่น ไม่เจอผู้ใช้นี้) ลองใหม่ไม่ช่วย → ไม่มีปุ่ม
  const btn = retry ? h('button.net-retry', { type: 'button' }, h('span.net-ri', { html: ic('reset') }), tr`ลองอีกครั้ง`) : '';
  if (btn) btn.onclick = async () => { busy(btn, true); try { await retry(); } catch {} finally { busy(btn, false); } };
  return h('div.net-fail' + (small ? '.sm' : '') + (fixed ? '.fixed' : ''), { role: 'status' },
    h('span.net-ic', { html: ic(off ? 'cloudoff' : 'info') }),
    h('b', offline ? tr`ออฟไลน์อยู่` : off ? tr`เน็ตช้าหรือต่อไม่ติด` : fixed ? (msg || tr`เปิดไม่ได้`) : tr`โหลดไม่สำเร็จ`),
    fixed ? '' : h('p', offline ? tr`${what}จะโหลดเองเมื่อกลับมาออนไลน์`
      : off ? tr`เน็ตช้ามากหรือเซิร์ฟเวอร์ยังไม่ตอบ` : (msg || tr`ลองอีกครั้งนะ`)),
    btn);
}

/** ดึงลงเพื่อโหลดใหม่ (เฉพาะนิ้ว · เฉพาะตอนอยู่บนสุดของหน้า) · when() = หน้านี้ให้ดึงได้ไหม · run() = โหลด (คืน Promise) */
export function pullToRefresh(el, { when, run }) {
  const T = 64, MAX = 96;
  const ind = h('div.ld-ptr', { 'aria-hidden': 'true' }, h('i'));
  const say = h('span.ld-sr', { role: 'status' });
  document.body.append(ind, say);
  let y0 = null, x0 = 0, d = 0, busyNow = false;
  const set = v => { d = v; ind.style.setProperty('--d', v + 'px'); ind.style.setProperty('--p', Math.min(1, v / T).toFixed(3)); ind.classList.toggle('ready', v >= T); ind.classList.toggle('show', v > 4); };
  el.addEventListener('touchstart', e => {
    y0 = null;
    if (busyNow || e.touches.length !== 1 || el.scrollTop > 0 || !when()) return;
    y0 = e.touches[0].clientY; x0 = e.touches[0].clientX;
  }, { passive: true });
  el.addEventListener('touchmove', e => {
    if (y0 == null) return;
    const dy = e.touches[0].clientY - y0, dx = e.touches[0].clientX - x0;
    if (d === 0 && (dy <= 0 || Math.abs(dx) > Math.abs(dy))) { y0 = null; return; } // เลื่อนขึ้น/ปัดข้าง (ชิปห้อง) = ไม่ใช่ดึงลง
    if (el.scrollTop > 0) { y0 = null; set(0); return; }
    set(Math.min(MAX, dy * .5));
  }, { passive: true });
  const end = async () => {
    if (y0 == null) return;
    y0 = null;
    if (d < T) { set(0); return; }
    busyNow = true; ind.classList.add('on'); set(T); say.textContent = tr`กำลังโหลดใหม่`;
    try { await run(); } catch {} finally { busyNow = false; ind.classList.remove('on'); set(0); say.textContent = ''; }
  };
  el.addEventListener('touchend', end);
  el.addEventListener('touchcancel', () => { y0 = null; if (!busyNow) set(0); });
}

/** 0.99.33 การ์ดตอนยังไม่มีงาน ใช้ชิ้นเดียวกันทั้งหน้าแรก คลัง และโน้ตในหน้าฉัน: ป้ายวิชาของนักเรียนเอง · ข้อความเดียว · ปุ่มหลัก (ปุ่มที่สองสีอ่อน) · งานตัวอย่างเป็นลิงก์ */
export const emptyCard = (title, subjects, acts, sample) => h('div.nw', subjects.length ? h('div.nw-fan', { 'aria-hidden': 'true' }, subjects.slice(0, 3).map(s => badge(s))) : '', h('b', title),
  h('div.nw-acts', acts.map(([icon, label, go]) => h('button', { type: 'button', onclick: go }, h('span', { html: ic(icon) }), label))),
  sample ? h('button.nw-try', { type: 'button', onclick: sample }, tr`ลองงานตัวอย่าง`) : '');
