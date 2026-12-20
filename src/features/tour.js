// สอนใช้งาน (0.23) — ทัวร์สั้น ๆ ทับแอปจริง: ไฟส่อง (ช่องสว่าง) วิ่งไปหาของจริงทีละฉาก + การ์ดคำอธิบายสั้น ๆ
//   ฉากในจอเดียวกัน = ช่องสว่าง "ไหล" ไปที่ใหม่ (สปริงเด้งนิด ๆ)
//   ข้ามจอ (หน้าแรก ↔ หน้าโน้ต) = ม่านปิดเป็นจุด แอปเลื่อนเอง แล้วม่านเปิดที่ของชิ้นใหม่ (ไอริส)
//   ท่าทาง (ดึงลง / ปัด / ลากเมนู) มีนิ้วผีทำให้ดู · ข้ามได้ทุกเมื่อ · Esc = ข้าม · ← → / Enter = ย้อน / ต่อไป
//   เปิดจากปุ่ม "ดูวิธีใช้" หลังทำแบบสอบถามเสร็จ (0.50) · ดูใหม่ได้ที่หน้าฉัน · prefs.toured = ดูจบหรือกดข้ามแล้ว
import { h, ic, onBack, pushBack, dropBack } from '../ui/kit.js';
import { app, S, libOn } from './shared.js';
import { setSnap, homeState, tourDetail } from './home.js';

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = ms => new Promise(r => setTimeout(r, calm() ? 0 : ms));

/* at: ตัวเลือก CSS ของจริงที่ส่อง · 'cover' = รูปโน้ตเหนือแผ่น · null = ไม่ส่องอะไร (มืดทั้งจอ การ์ดกลางจอ)
   on: 'home' (แผ่นเต็มจอ) / 'mid' (แผ่นครึ่งจอ) / 'note' (ดึงลงแล้ว) · g: นิ้วผี · tasks: ต้องมีงานถึงจะมีฉากนี้ */
const SCENES = [
  { id: 'intro', at: null, on: 'home', t: 'สอนใช้ SABAii ใน 30 วิ', s: 'ดูของจริงทีละจุด ข้ามได้ทุกเมื่อ' },
  { id: 'add', at: '#pane-home .tiles', on: 'home', t: 'จดงานได้ 4 ทาง', s: 'พูด · แนบรูป · พิมพ์ · ถ่ายรูป แอปเดาวิชากับวันส่งให้เอง' },
  { id: 'add2', at: '#pane-home .tiles', on: 'home', t: 'หรือพูด แนบรูป ถ่ายรูป', s: 'ครูพูดเร็ว ใช้ "พูด" · รูปกระดานหรือใบงาน ใช้ "ถ่ายรูป"' },
  { id: 'list', at: '#pane-home .tlist', on: 'home', tasks: true, t: 'งานใกล้ส่งอยู่ตรงนี้', s: 'เรียงตามวันส่ง แตะงานเพื่อเปิดโน้ตของงานนั้น' },
  { id: 'pull', at: '#sheet .grab', on: 'mid', g: 'down', card: 'above', tasks: true, t: 'ดึงแผ่นลงเพื่อดูโน้ต', s: 'ลากลงจนสุด รูปโน้ตของงานจะเต็มจอ' },
  { id: 'swipe', at: 'cover', on: 'note', g: 'swipe', tasks: true, nolib: true, t: 'ปัดดูให้ครบ', s: 'ปัดขึ้นไปงานถัดไป ปัดข้างดูโน้ตอื่นของงานนี้' },
  // 0.42 คลังโน้ต (ปุ่มที่ 2 ของหน้าโน้ต · ยังทดลอง)
  { id: 'lib', lib: true, at: '#note-lib', on: 'note', tasks: true, t: 'คลังโน้ต', s: 'ทุกอย่างที่จดหรือถ่ายไว้ รวมไว้ที่นี่แบบบอร์ด แตะโน้ตเพื่อเปิดงานนั้น' },
  { id: 'start', at: '#pane-note .fctl', on: 'detail', tasks: true, t: 'กดเริ่มทำ แอปจับเวลาให้', s: 'ทำเสร็จกดอีกที ได้ตราปั๊มเป็นรางวัล' },
  { id: 'clock', at: '#note-clock', on: 'detail', tasks: true, t: 'ตั้งเตือนแบบพูดเอา', s: 'แตะนาฬิกาแล้วพูด เช่น "หกโมงเย็น" หรือ "พรุ่งนี้เช้า"' },
  { id: 'nav', at: '#nav', on: 'home', g: 'side', t: 'เมนูลากได้', s: 'แตะ หรือวางนิ้วแล้วลากไปหน้าหลัก คลัง ห้อง และหน้าฉัน' },
  { id: 'end', at: null, on: 'home', t: 'แค่นี้ก็ใช้ได้แล้ว', s: 'อยากดูอีกรอบ ไปที่ หน้าฉัน › ตั้งค่า › ดูวิธีใช้แอป' },
];

let root = null;
export const tourOpen = () => !!root;

export function startTour({ name = S().prefs.display_name || '' } = {}) {
  if (root) return;
  if (!$home()) return;
  const hasTasks = homeState().pages.length > 0;
  const lib = libOn(), scenes = SCENES.filter(x => (!x.tasks || hasTasks) && !(lib ? x.nolib : x.lib));
  let i = 0, busy = false, where = null, card = null;

  const hole = h('div.tr-hole', { 'aria-hidden': 'true' });
  const ghost = h('div.tr-ghost', { 'aria-hidden': 'true' }, h('i'));
  const skipBtn = h('button.tr-skip', { id: 'tour-skip', onclick: () => end(false) }, 'ข้าม');
  root = h('div.tour', { id: 'tour', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'สอนใช้งาน SABAii' }, hole, ghost, skipBtn);
  document.body.append(root);
  document.body.classList.add('tour-on');
  // เริ่มจากจุดเดียวกลางจอ (มืดทั้งจอ) แล้วค่อยเฉลยฉากแรก
  place(hole, centerDot());
  requestAnimationFrame(() => root.classList.add('in'));

  const keys = e => {
    if (!root || busy) return;
    if (e.key === 'Escape') { e.preventDefault(); end(false); }
    else if (e.key === 'ArrowRight' || e.key === 'Enter') { if (e.target.closest?.('button')) return; e.preventDefault(); go(i + 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); go(i - 1); }
  };
  const onResize = () => { if (root && !busy) show(scenes[i], true); };
  addEventListener('keydown', keys);
  const offBack = onBack(() => { if (!root) return false; end(false); return true; }, 'tour'); pushBack({ tour: 1 }); // ปุ่มย้อนกลับ = ข้าม (เดิมหน้าข้างใต้เปลี่ยน ตัวสอนค้างทับ)
  addEventListener('resize', onResize);

  async function go(n) {
    if (busy || n < 0) return;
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
      await wait(280); if (!root) return; // กดข้าม/ย้อนกลับระหว่างเปลี่ยนฉาก = หยุดตรงนี้
    }
    await stageFor(to); if (!root) return;
    if (cut) { place(hole, dotAt(targetRect(to))); await wait(30); if (!root) return; hole.classList.remove('iris'); }
    show(to);
    busy = false;
  }

  async function stageFor(sc) {
    if (sc.on === where) return;
    const prev = where; where = sc.on;
    if (sc.on === 'note' || sc.on === 'detail') { if (!document.body.classList.contains('note-mode') || homeState().snapIdx) { setSnap(0); await wait(560); } if (root) tourDetail(); }
    else { setSnap(sc.on === 'mid' ? 1 : 2); await wait(prev ? 480 : 60); }
  }

  function show(sc, quiet = false) {
    const r = targetRect(sc);
    root.dataset.scene = sc.id;
    hole.classList.toggle('none', !r);
    place(hole, r || centerDot());
    root.classList.toggle('skip-low', !!r && r.y < 70 && r.x + r.w > innerWidth - 100); // 0.53.68 ของที่ส่องอยู่มุมขวาบน (นาฬิกา) = ย้าย "ข้าม" ลงล่าง ไม่ทับ
    // นิ้วผี: วางกลางช่องสว่าง · ฉากปัด = กลางรูปโน้ต
    if (sc.g && r) { ghost.style.setProperty('--gx', (r.x + r.w / 2) + 'px'); ghost.style.setProperty('--gy', (r.y + r.h / 2) + 'px'); ghost.className = 'tr-ghost on g-' + sc.g; }
    if (quiet && card) { placeCard(card, r, sc.card); return; }
    card = makeCard(sc);
    root.append(card);
    placeCard(card, r, sc.card);
    requestAnimationFrame(() => card.querySelector('.tr-next')?.focus({ preventScroll: true }));
  }

  function makeCard(sc) {
    const k = i, last = k === scenes.length - 1, first = k === 0;
    const words = t => t.split(/(\s+)/).map((w, n) => /^\s+$/.test(w) ? w : h('span.tr-w', { style: { '--k': n } }, w));
    const title = sc.id === 'intro' && name ? `${name} มาดูวิธีใช้กัน` : sc.id === 'end' && name ? `แค่นี้ก็ใช้ได้แล้ว ${name}` : sc.t;
    const dots = h('div.tr-dots', { 'aria-hidden': 'true' }, scenes.map((_, n) => h('i', { class: n === k ? 'on' : n < k ? 'done' : '' })));
    return h('div.tr-card' + (sc.at ? '' : '.center') + (last ? '.final' : ''), { role: 'group', 'aria-label': `ฉาก ${k + 1} จาก ${scenes.length}`, 'aria-live': 'polite' },
      last ? h('span.tr-badge', { html: ic('check') }) : first ? h('span.tr-badge.spark', { html: ic('help') }) : '',
      dots,
      h('h2.tr-t', words(title)),
      h('p.tr-s', sc.s),
      h('div.tr-act',
        k > 0 && !last ? h('button.tr-prev', { 'aria-label': 'ย้อนกลับ', html: ic('back'), onclick: () => go(i - 1) }) : h('span'),
        h('button.tr-next', { id: 'tour-next', onclick: () => go(i + 1) }, last ? 'เริ่มใช้งาน' : first ? 'เริ่มดู' : 'ต่อไป', last ? '' : h('span', { html: ic('arrow') }))));
  }

  async function end(done) {
    if (!root) return;
    offBack();
    removeEventListener('keydown', keys); removeEventListener('resize', onResize);
    const r = root; root = null;
    r.classList.add('out');
    document.body.classList.remove('tour-on');
    if (where !== 'home') setSnap(2);
    dropBack('tour'); // หลัง setSnap: มันถอยชั้นหน้าโน้ตก่อน แล้วชั้นนี้ต่อคิว
    setTimeout(() => r.remove(), 380);
    try { await app.store?.setPref('toured', true); } catch {}
    if (done) burst();
  }

  go(0).catch(() => end(false));
}

const $home = () => document.getElementById('pane-home');
const centerDot = () => ({ x: innerWidth / 2, y: innerHeight * .46, w: 0, h: 0, r: 0 });
const dotAt = r => r ? { x: r.x + r.w / 2, y: r.y + r.h / 2, w: 0, h: 0, r: 0 } : centerDot();
const dotOf = el => { const b = el.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, w: 0, h: 0, r: 0 }; };

/** กรอบของของจริงที่ส่อง (+ขอบรอบ ๆ) · ตัดให้อยู่ในจอ · ไม่เจอ = null */
function targetRect(sc) {
  if (!sc.at) return null;
  const pad = 8, vw = innerWidth, vh = innerHeight;
  let b, rad;
  if (sc.at === 'cover') {
    const sh = document.getElementById('sheet').getBoundingClientRect();
    b = { left: 14, right: vw - 14, top: 70, bottom: Math.max(150, sh.top - 14) };
    rad = 26;
  } else {
    const el = document.querySelector(sc.at);
    if (!el) return null;
    b = el.getBoundingClientRect();
    if (!b.width || !b.height) return null;
    const cr = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
    rad = Math.min(Math.max(cr, 14) + pad, (b.height + pad * 2) / 2);
  }
  const x = Math.max(6, b.left - pad), y = Math.max(6, b.top - pad);
  const w = Math.min(vw - 6, b.right + pad) - x, hh = Math.min(vh - 6, b.bottom + pad) - y;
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
  const below = side ? side === 'below' : r.y + r.h / 2 < vh * .5;
  if (below) card.style.top = Math.min(r.y + r.h + gap, vh - 200) + 'px';
  else card.style.bottom = Math.min(vh - r.y + gap, vh - 200) + 'px';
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
