// สอนใช้งาน (0.23) — ทัวร์สั้น ๆ ทับแอปจริง: ไฟส่อง (ช่องสว่าง) วิ่งไปหาของจริงทีละฉาก + การ์ดคำอธิบายสั้น ๆ
//   ฉากในจอเดียวกัน = ช่องสว่าง "ไหล" ไปที่ใหม่ (สปริงเด้งนิด ๆ)
//   ข้ามจอ (หน้าแรก ↔ หน้าโน้ต ↔ คลัง ↔ ห้อง) = ม่านปิดเป็นจุด แอปเลื่อนเอง แล้วม่านเปิดที่ของชิ้นใหม่ (ไอริส)
//   ท่าทาง (ดึงลง) มีนิ้วผีทำให้ดู · ข้ามได้ทุกเมื่อ · Esc = ข้าม · ← → / Enter = ย้อน / ต่อไป
//   0.99.77 เปิดเองครั้งแรกที่ถึงหน้าแรก (firstTour · onboard.js เรียก) · ดูใหม่ได้ที่หน้าฉัน · prefs.toured = ดูจบหรือกดข้ามแล้ว
//   แก้หน้าไหนในแอป ให้ดูว่าฉากของหน้านั้นยังตรงอยู่ไหม (tests/tour.e2e.cjs เช็กว่าทุกฉากหาของที่ส่องเจอ)
import { tr } from '../i18n.js';
import { h, ic } from '../ui/kit.js';
import { app, S } from './shared.js';
import { classroomReady } from './classroom.js';
import { setSnap, homeState, tourDetail } from './home.js';

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = ms => new Promise(r => setTimeout(r, calm() ? 0 : ms));

/* at: ตัวเลือก CSS ของจริงที่ส่อง (หลายตัว = อันแรกที่เจอ) · null = ไม่ส่องอะไร (มืดทั้งจอ การ์ดกลางจอ)
   on: 'home' (แผ่นเต็มจอ) / 'mid' (แผ่นครึ่งจอ) / 'detail' (หน้างาน) / '#/…' (หน้าอื่นในเมนู) · g: นิ้วผี
   tasks: true = ต้องมีงานถึงจะมีฉากนี้ · false = เฉพาะตอนยังไม่มีงาน */
const SCENES = [
  { id: 'intro', at: null, on: 'home', t: tr`มาดูวิธีใช้กัน`, s: tr`30 วิ ข้ามได้ทุกเมื่อ` },
  { id: 'add', at: ['#pane-home .tiles'], on: 'home', t: tr`จดงานได้ 4 ทาง`, s: tr`ครูพูดเร็ว ใช้ "พูด" · รูปกระดานหรือใบงาน ใช้ "ถ่ายรูป"` },
  { id: 'type', at: ['#pane-home .tile[data-art="type"]'], on: 'home', t: tr`พิมพ์บรรทัดเดียวพอ`, s: tr`เช่น "คณิต หน้า 42 ส่งศุกร์" แอปแยกวิชากับวันส่งให้` },
  { id: 'empty', at: ['#pane-home .nw'], on: 'home', tasks: false, t: tr`งานที่จดจะอยู่ตรงนี้`, s: tr`ใกล้ส่งขึ้นก่อน แตะงานเพื่อดูโน้ต จับเวลา และตั้งเตือน` },
  { id: 'list', at: ['#pane-home .tlist'], on: 'home', tasks: true, t: tr`งานใกล้ส่งอยู่ตรงนี้`, s: tr`เรียงตามวันส่ง แตะงานเพื่อเปิดโน้ตของงานนั้น` },
  { id: 'pull', at: ['#sheet .grab'], on: 'mid', g: 'down', card: 'above', tasks: true, t: tr`ดึงแผ่นลงเพื่อดูโน้ต`, s: tr`ลากลงจนสุด รูปโน้ตของงานจะเต็มจอ` },
  { id: 'start', at: ['#pane-note .fctl'], on: 'detail', tasks: true, t: tr`กดเริ่มทำ แอปจับเวลาให้`, s: tr`ทำเสร็จกดอีกที ได้ตราปั๊มเป็นรางวัล` },
  { id: 'clock', at: ['#note-clock'], on: 'detail', tasks: true, t: tr`ตั้งเตือนแบบพูดเอา`, s: tr`แตะ "แจ้งเตือน" แล้วพูด เช่น "หกโมงเย็น" หรือ "พรุ่งนี้เช้า"` },
  { id: 'lib', at: ['#page .hb-doors', '#nav a[data-r="tasks"]'], on: '#/tasks', t: tr`คลังเก็บทุกอย่างที่จด`, s: tr`งานและโน้ตของฉัน กับของแต่ละห้อง แยกไว้ให้`, gc: tr`ของฉัน ของแต่ละห้อง และงานจาก Google Classroom` },
  { id: 'room', at: ['#page .rm-j0btns', '#nav a[data-r="room"]'], on: '#/room', t: tr`คนเดียวจด ทั้งห้องได้งาน`, s: tr`ใส่รหัสจากเพื่อน หรือสร้างห้องแล้วชวนกันเข้ามา` },
  { id: 'end', at: null, on: 'home', t: tr`แค่นี้ก็ใช้ได้แล้ว`, s: tr`อยากดูอีกรอบ ไปที่ หน้าฉัน › ตั้งค่า › ดูวิธีใช้แอป` },
];
const isPage = on => !!on && on[0] === '#';
const atHome = () => /^(#\/?(home)?)?$/.test(location.hash);

let root = null;
export const tourOpen = () => !!root;

/** 0.99.77 ครั้งแรก: เปิดเองเมื่ออยู่หน้าแรก · มาจากลิงก์ชวนเข้าห้อง = รอให้เข้าห้องเสร็จแล้วกลับมาหน้าแรกก่อน ไม่ทับกล่องเข้าห้อง หรืองานที่เปิดอยู่ */
export function firstTour() {
  const tryIt = () => {
    if (S().prefs.toured) return true;
    if (!atHome() || root || document.body.classList.contains('note-mode') || document.querySelector('#onboard:not(.out), .modal.show, .pa')) return false;
    startTour(); return true;
  };
  if (tryIt()) return;
  const later = () => setTimeout(() => { if (tryIt()) removeEventListener('hashchange', later); }, 400);
  addEventListener('hashchange', later);
}

export function startTour({ name = S().prefs.display_name || '' } = {}) {
  if (root) return;
  if (!$home()) return;
  const hasTasks = homeState().pages.length > 0;
  const scenes = SCENES.filter(x => x.tasks === undefined || x.tasks === hasTasks);
  document.getElementById('toast')?.classList.remove('show'); // ข้อความลอยที่ค้างอยู่ไม่ทับฉากแรก
  let i = 0, busy = false, where = null, card = null;

  const hole = h('div.tr-hole', { 'aria-hidden': 'true' });
  const ghost = h('div.tr-ghost', { 'aria-hidden': 'true' }, h('i'));
  const skipBtn = h('button.tr-skip', { id: 'tour-skip', onclick: () => end(false) }, tr`ข้าม`);
  root = h('div.tour', { id: 'tour', role: 'dialog', 'aria-modal': 'true', 'aria-label': tr`สอนใช้งาน SABAii` }, hole, ghost, skipBtn);
  document.body.append(root);
  document.body.classList.add('tour-on');
  // เริ่มจากจุดเดียวกลางจอ (มืดทั้งจอ) แล้วค่อยเฉลยฉากแรก
  place(hole, centerDot());
  const me = root, gone = () => root !== me; // gone = กดข้ามไปแล้วระหว่างฉากกำลังเปลี่ยน → หยุดทันที ไม่พาเปลี่ยนหน้าต่อ
  requestAnimationFrame(() => me.classList.add('in'));

  const keys = e => {
    if (!root || busy) return;
    if (e.key === 'Escape') { e.preventDefault(); end(false); }
    else if (e.key === 'ArrowRight' || e.key === 'Enter') { if (e.target.closest?.('button')) return; e.preventDefault(); go(i + 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); go(i - 1); }
  };
  const onResize = () => { if (root && !busy) show(scenes[i], true); };
  addEventListener('keydown', keys);
  addEventListener('resize', onResize);

  async function go(n) {
    if (gone() || busy || n < 0) return;
    if (n >= scenes.length) return end(true);
    busy = true;
    const to = scenes[n], dir = n < i ? -1 : 1;
    i = n;
    card?.classList.add('out', dir < 0 ? 'rev' : 'fwd');
    const old = card; setTimeout(() => old?.remove(), 260);
    ghost.className = 'tr-ghost';
    // เปลี่ยนจอ = ไอริส: ปิดช่องเป็นจุดก่อน ให้แอปเลื่อนใต้ม่านมืด แล้วเปิดที่ใหม่
    const cut = where !== null && to.on !== where;
    if (cut) {
      hole.classList.add('iris');
      place(hole, dotOf(hole));
      await wait(280);
    }
    if (gone()) return;
    await stageFor(to);
    if (gone()) return;
    if (cut) { place(hole, dotAt(targetRect(to))); await wait(30); hole.classList.remove('iris'); if (gone()) return; }
    show(to);
    busy = false;
  }

  async function stageFor(sc) {
    if (sc.on === where) return;
    const prev = where; where = sc.on;
    if (isPage(prev) || !atHome()) { goHash(isPage(sc.on) ? sc.on : '#/home'); await wait(300); if (gone()) return; }
    if (isPage(sc.on)) {
      if (!isPage(prev)) { setSnap(2); await wait(prev === 'home' ? 0 : 480); if (gone()) return; goHash(sc.on); } // หน้าโน้ตถอยประวัติของตัวเองให้เสร็จก่อน ค่อยเปลี่ยนหน้า
      for (let n = 0; n < 12 && !document.querySelector(sc.at[0]); n++) await new Promise(r => setTimeout(r, 100)); // หน้าโหลดครั้งแรก
      await wait(320);
    }
    else if (sc.on === 'detail') { if (!document.body.classList.contains('note-mode') || homeState().snapIdx) { setSnap(0); await wait(560); if (gone()) return; } tourDetail(); }
    else { setSnap(sc.on === 'mid' ? 1 : 2); await wait(prev ? 480 : 60); }
  }

  function show(sc, quiet = false) {
    reveal(sc);
    const r = targetRect(sc);
    root.dataset.scene = sc.id;
    hole.classList.toggle('none', !r);
    place(hole, r || centerDot());
    root.classList.toggle('skip-low', !!r && r.y < 70 && r.x + r.w > innerWidth - 100); // 0.53.68 ของที่ส่องอยู่มุมขวาบน (นาฬิกา) = ย้าย "ข้าม" ลงล่าง ไม่ทับ
    // นิ้วผี: วางกลางช่องสว่าง · ฉากปัด = กลางรูปโน้ต
    if (sc.g && r) { ghost.style.setProperty('--gx', (r.x + r.w / 2) + 'px'); ghost.style.setProperty('--gy', (r.y + r.h / 2) + 'px'); ghost.className = 'tr-ghost on g-' + sc.g; }
    if (quiet && card) { placeCard(card, r, sc.card); return; }
    card = makeCard(sc, !r);
    root.append(card);
    placeCard(card, r, sc.card);
    if (r && card.offsetTop < 60) root.classList.add('skip-low'); // จอเตี้ย: การ์ดขึ้นไปถึงบนสุด = ย้าย "ข้าม" ลงล่าง ไม่โดนการ์ดบัง
    requestAnimationFrame(() => card?.querySelector('.tr-next')?.focus({ preventScroll: true }));
  }

  function makeCard(sc, center) {
    const k = i, last = k === scenes.length - 1, first = k === 0;
    const words = t => t.split(/(\s+)/).map((w, n) => /^\s+$/.test(w) ? w : h('span.tr-w', { style: { '--k': n } }, w));
    const title = sc.id === 'intro' && name ? tr`${name} มาดูวิธีใช้กัน` : sc.id === 'end' && name ? tr`แค่นี้ก็ใช้ได้แล้ว ${name}` : sc.t;
    const dots = h('div.tr-dots', { 'aria-hidden': 'true' }, scenes.map((_, n) => h('i', { class: n === k ? 'on' : n < k ? 'done' : '' })));
    return h('div.tr-card' + (center ? '.center' : '') + (last ? '.final' : ''), { role: 'group', 'aria-label': tr`ฉาก ${k + 1} จาก ${scenes.length}`, 'aria-live': 'polite' },
      last ? h('span.tr-badge', { html: ic('check') }) : first ? h('span.tr-badge.spark', { html: ic('spark') }) : '',
      dots,
      h('h2.tr-t', words(title)),
      h('p.tr-s', sc.gc && classroomReady() ? sc.gc : sc.s),
      h('div.tr-act',
        k > 0 && !last ? h('button.tr-prev', { 'aria-label': tr`ย้อนกลับ`, html: ic('back'), onclick: () => go(i - 1) }) : h('span'),
        h('button.tr-next', { id: 'tour-next', onclick: () => go(i + 1) }, last ? tr`เริ่มใช้งาน` : first ? tr`เริ่มดู` : tr`ต่อไป`, last ? '' : h('span', { html: ic('arrow') }))));
  }

  async function end(done) {
    if (!root) return;
    removeEventListener('keydown', keys); removeEventListener('resize', onResize);
    const r = root; root = null;
    r.classList.add('out');
    document.body.classList.remove('tour-on');
    if (isPage(where) || !atHome()) goHash('#/home');
    else if (where !== 'home') setSnap(2);
    setTimeout(() => r.remove(), 380);
    try { await app.store?.setPref('toured', true); } catch {}
    if (done) burst();
  }

  go(0).catch(() => end(false));
}

/** เปลี่ยนหน้าโดยไม่ทิ้งประวัติไว้ (ปุ่มย้อนกลับหลังจบทัวร์ไม่พากลับมาหน้าที่ทัวร์เปิด) */
const goHash = to => { if (location.hash !== to) location.replace(to); };
const $home = () => document.getElementById('pane-home');
const centerDot = () => ({ x: innerWidth / 2, y: innerHeight * .46, w: 0, h: 0, r: 0 });
const dotAt = r => r ? { x: r.x + r.w / 2, y: r.y + r.h / 2, w: 0, h: 0, r: 0 } : centerDot();
const dotOf = el => { const b = el.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, w: 0, h: 0, r: 0 }; };

/** ของจริงที่ส่อง = ตัวเลือกแรกที่เห็นอยู่บนจอ */
const targetEl = sc => (sc.at || []).map(q => document.querySelector(q)).find(el => el?.getClientRects().length) || null;
/** จอเตี้ย: ของอยู่ต่ำกว่าขอบจอ = เลื่อนขึ้นมาให้เห็นก่อนส่อง */
function reveal(sc) {
  if (!sc.at) return;
  const el = targetEl(sc), pane = $home();
  if (sc.on === 'home') pane.scrollTop = 0;
  if (!el || el.closest('#nav')) return;
  const b = el.getBoundingClientRect(), low = innerHeight - 96; // 96 = ที่ของเมนูล่าง
  if (b.top + Math.min(b.height, MAX_H) > low) (sc.on === 'home' ? pane : isPage(sc.on) ? document.getElementById('page') : null)?.scrollBy({ top: b.top + Math.min(b.height, MAX_H) - low, behavior: 'instant' });
}
const MAX_H = 260; // งานเยอะ/ห้องเยอะ = ส่องแค่ช่วงบน เหลือที่ให้การ์ด

/** กรอบของของจริงที่ส่อง (+ขอบรอบ ๆ) · ตัดให้อยู่ในจอ · ไม่เจอ = null */
function targetRect(sc) {
  const el = targetEl(sc);
  if (!el) return null;
  const pad = 8, vw = innerWidth, vh = innerHeight, b = el.getBoundingClientRect();
  if (!b.width || !b.height || b.top > vh || b.bottom < 0) return null;
  const tall = sc.id === 'add' || el.closest('#nav') ? b.height : Math.min(b.height, MAX_H);
  const cr = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
  const rad = Math.min(Math.max(cr, 14) + pad, (tall + pad * 2) / 2);
  const x = Math.max(6, b.left - pad), y = Math.max(6, b.top - pad);
  const w = Math.min(vw - 6, b.right + pad) - x, hh = Math.min(vh - 6, b.top + tall + pad) - y;
  return { x, y, w, h: hh, r: rad };
}

function place(el, r) {
  el.style.setProperty('--x', r.x + 'px'); el.style.setProperty('--y', r.y + 'px');
  el.style.setProperty('--w', r.w + 'px'); el.style.setProperty('--h', r.h + 'px'); el.style.setProperty('--r', r.r + 'px');
}

/** การ์ด: ช่องอยู่ครึ่งบน → การ์ดใต้ช่อง · ครึ่งล่าง → เหนือช่อง · ไม่มีช่อง → กลางจอ */
function placeCard(card, r, side) {
  card.style.top = card.style.bottom = '';
  if (!r) return;
  const vh = innerHeight, gap = 18;
  if (r.w < innerWidth * .3 && r.h > vh * .6) { card.style.top = Math.max(16, (vh - card.offsetHeight) / 2) + 'px'; return; } // 0.92 แถบเมนูไอแพดยาวเต็มจอ: การ์ดอยู่ข้าง ๆ กลางจอ
  const below = side ? side === 'below' : r.y + r.h / 2 < vh * .5;
  const max = vh - card.offsetHeight - 12; // การ์ดอยู่ในจอครบเสมอ แม้จอเตี้ย
  if (below) card.style.top = Math.min(r.y + r.h + gap, max) + 'px';
  else card.style.bottom = Math.min(vh - r.y + gap, max) + 'px';
}

/** จบทัวร์: กระดาษสีกระจายเบา ๆ กลางจอ */
function burst() {
  if (calm()) return;
  const box = h('div.tr-burst', { 'aria-hidden': 'true' }), C = ['#0A6CF1', '#FFD84D', '#FF6B5E', '#1FB47A', '#7C4DFF', '#FFB454'];
  for (let k = 0; k < 28; k++) {
    const a = Math.random() * Math.PI * 2, v = 80 + Math.random() * 160;
    box.append(h('i', { style: { '--dx': Math.cos(a) * v + 'px', '--dy': Math.sin(a) * v * .8 + 140 + 'px', '--r': (Math.random() * 720 - 360) + 'deg', '--d': Math.random() * 100 + 'ms', '--c': C[k % C.length] } }));
  }
  document.body.append(box); setTimeout(() => box.remove(), 1500);
}
