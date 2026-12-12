// อ่านด้วยกัน (0.26 · ห้อง ขั้น 4) — แถบเหนือเมนูล่าง + ห้องอ่านโต๊ะยาว (mockups/sabaii-room-profile.html · sabaii-board-best.html)
//   ไม่มีกล้อง ไม่มีแชท: เพื่อนเห็นแค่ว่าใครนั่งอยู่ (รูปโปรไฟล์จริง) ทำอะไรอยู่ อ่านมานานเท่าไร พักอยู่ไหม · ส่งได้แค่สติกเกอร์ 👏 🔥 💪
//   ข้อมูลไปกับ presence ของช่องสด (data/live.js track) — ไม่เก็บลงฐานข้อมูล · ปิดแอป = ลุกจากโต๊ะ (เปิดกลับมาเวลายังเดินต่อจากในเครื่อง)
//   เลือกการ์ดของห้องที่จะทำ → การ์ดนั้นขึ้น "กำลังทำ" · กด "เสร็จแล้ว" → การ์ดขึ้น "เสร็จ"
import { h, ic, glyph, put, toast, openModal, closeModal, onBack, pushBack, dropBack } from '../ui/kit.js';

const KEY = 'sabaii-study', STICKERS = ['👏', '🔥', '💪'];
// 0.53.68 ที่เก็บในเครื่องผูกกับห้อง (held.room) · st = เฉพาะตอนห้องที่เปิดอยู่ตรงกัน → สลับห้องแล้วไม่ไปนั่งห้องอื่น/ไม่หาการ์ดผิดห้อง
let ctx = null, held = read(), st = null, open = false, overlay = null, bar = null;
function read() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } }
const roomId = () => ctx?.view()?.room?.id || null;
function save() {
  held = st || (held && held.room !== roomId() ? held : null); // จบในห้องนี้ = ลบ · ของห้องอื่นยังเก็บไว้
  try { held ? localStorage.setItem(KEY, JSON.stringify(held)) : localStorage.removeItem(KEY); } catch {}
}

const now = () => Date.now();
const elapsed = s => Math.max(0, (s.pausedAt || now()) - s.since - (s.pausedMs || 0));
/** สิ่งที่เพื่อนเห็น: since = เวลาเริ่มที่หักช่วงพักแล้ว → เพื่อนคำนวณเวลาเองได้โดยไม่ต้องส่งทุกวินาที */
const meta = () => st ? { study: { what: st.what || '', subject: st.subject || '', card: st.card || null, since: st.since + (st.pausedMs || 0), paused: !!st.pausedAt } } : {};
const clock = ms => { const s = Math.floor(ms / 1000), hh = Math.floor(s / 3600), mm = Math.floor(s / 60) % 60, ss = s % 60; return (hh ? hh + ':' + String(mm).padStart(2, '0') : String(mm)) + ':' + String(ss).padStart(2, '0'); };
const short = ms => { const m = Math.floor(ms / 60e3); return m < 60 ? `${m} น.` : `${Math.floor(m / 60)} ชม. ${m % 60} น.`; };

/** room.js เรียกครั้งแรกที่มีห้อง: ช่องสด · ข้อมูลห้อง · ตัวช่วยเรียกหลังบ้าน */
export function attachStudy(c) {
  ctx = c;
  const id = roomId();
  if (st && st.room !== id) { if (open) closeRoom(); st = null; }
  if (!st && held?.room === id) st = held;
  if (!bar) {
    bar = h('div', { id: 'study-bar', hidden: true });
    document.body.append(bar);
    addEventListener('hashchange', paint);
    new MutationObserver(paint).observe(document.body, { attributes: true, attributeFilter: ['class'] }); // หลบตอนดูโน้ต
  }
  ctx.live().track(meta());
  paint();
}
/** มีคนเข้า/ออก/เปลี่ยนสถานะ หรือห้องโหลดใหม่ */
export function studyChanged() { paint(); if (open) drawRoom(); }
/** สติกเกอร์จากเพื่อน */
export function studyCast(event, p) { if (event === 'cheer' && STICKERS.includes(p.e)) float(p.from, p.e); }

function people() {
  const v = ctx?.view(); if (!v) return [];
  const live = ctx.live().online(), me = ctx.me();
  const list = [];
  if (st) { const m = v.members.find(x => x.id === me) || { id: me, name: 'ฉัน' }; list.push({ ...m, me: true, study: meta().study }); }
  for (const [id, mt] of live) if (id !== me && mt?.study) { const m = v.members.find(x => x.id === id); if (m) list.push({ ...m, study: mt.study }); }
  return list;
}
const others = () => people().filter(p => !p.me);

/* ---------------------------------------------------------------- แถบเหนือเมนูล่าง */
function paint() {
  if (!bar || !ctx) return;
  const onRoom = /^#\/?room(\/|$)/.test(location.hash) && !/^#\/?room\/set$/.test(location.hash), // 0.51 หน้าตั้งค่าห้องไม่ต้องมีแถบชวนนั่ง
    noteMode = document.body.classList.contains('note-mode');
  // 0.36 แถบลอยขึ้นเฉพาะตอน "มีคนนั่งอยู่จริง" (ฉันนั่ง หรือเพื่อนนั่งในหน้าห้อง) — ตอนว่างใช้ปุ่ม "อ่านด้วยกัน" ในแถวทางลัดของห้องแทน ไม่ลอยทับการ์ด
  const show = !!ctx.view() && !noteMode && !open && (st || (onRoom && ctx.view().room?.kind !== 'club' && others().length > 0)); // 0.32 ชมรมไม่มีอ่านด้วยกัน
  bar.hidden = !show;
  document.body.classList.toggle('has-study-bar', show);
  if (!show) return;
  const ps = others();
  const faces = h('span.sb-faces', ps.slice(0, 3).map(p => ctx.face(p, 26, false)));
  if (st) {
    const C = 2 * Math.PI * 14, part = (elapsed(st) % (25 * 60e3)) / (25 * 60e3);
    put(bar, h('button.sb-main', { onclick: openRoom, 'aria-label': 'เปิดห้องอ่าน' },
      h('span.sb-ring', { html: `<svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="14"/><circle class="on" cx="16" cy="16" r="14" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - part)).toFixed(1)}"/></svg>` }),
      h('span.sb-t', h('b.num', st.pausedAt ? 'พักอยู่' : clock(elapsed(st))), h('small', ps.length ? `อ่านอยู่กับเพื่อน ${ps.length} คน` : 'อ่านอยู่ · ยังไม่มีเพื่อนมานั่ง'))),
      h('button.sb-pause', { onclick: togglePause, 'aria-label': st.pausedAt ? 'อ่านต่อ' : 'พัก', html: ic(st.pausedAt ? 'play' : 'pause') }));
  } else {
    put(bar, h('button.sb-main', { onclick: pickWhat, 'aria-label': 'อ่านด้วยกัน เข้าไปนั่ง' },
      ps.length ? faces : h('span.sb-ico', { html: ic('clock') }),
      h('span.sb-t', h('b', 'อ่านด้วยกัน'), h('small', ps.length ? `${ps.length} คนนั่งอ่านอยู่` : 'ยังไม่มีใครนั่ง · เริ่มเป็นคนแรก'))),
      h('button.sb-go', { onclick: pickWhat }, 'เข้าไปนั่ง'));
  }
}
setInterval(() => { if (st && !st.pausedAt) { if (open) drawClock(); else paint(); } }, 1000);

/* ---------------------------------------------------------------- เริ่ม / พัก / เสร็จ */
function pickWhat() {
  const v = ctx.view(); if (!v) return;
  const cards = v.cards.filter(c => (c.state || 'live') === 'live' && c.status !== 'done');
  const go = c => { closeModal(); setTimeout(() => start(c), 280); };
  openModal({ title: 'อ่านอะไรอยู่?', label: 'เลือกงานที่จะทำ', body: h('div.sb-pick',
    h('p.muted', 'เพื่อนในห้องจะเห็นว่าคุณนั่งทำอะไรอยู่ (ไม่มีกล้อง ไม่มีแชท)'),
    cards.map(c => h('button.list-btn', { onclick: () => go(c) }, h('span.lk', c.title, h('small', [c.subject || 'ไม่ระบุวิชา', c.status === 'doing' ? 'กำลังทำ' : ''].filter(Boolean).join(' · '))), h('span.chev', { html: ic('right') }))),
    h('button.list-btn', { onclick: () => go(null) }, h('span.lk', 'อ่านทบทวน / ไม่ระบุงาน'), h('span.chev', { html: ic('right') }))) });
}
/** 0.36 ปุ่มในแถวทางลัดของห้อง: นั่งอยู่กี่คน · ฉันนั่งอยู่ไหม */
export function studyInfo() { return { me: !!st, n: ctx ? others().length : 0 }; }
export function studyOpen() { if (!ctx) return; if (st) return openRoom(); pickWhat(); }
/** 0.31 การ์ดพระเอก "ทำด้วยกัน" → เข้าห้องอ่านพร้อมงานนั้นเลย (นั่งอยู่แล้ว = เปิดห้องอ่าน) */
export function studyStart(card) { if (!ctx) return; if (st) return openRoom(); start(card); }
function start(card) {
  st = { room: ctx.view().room.id, card: card?.id || null, what: card?.title || 'อ่านทบทวน', subject: card?.subject || '', since: now(), pausedMs: 0, pausedAt: 0 };
  save(); ctx.live().track(meta());
  if (card && card.status === 'todo') ctx.setCard(card, 'doing');
  openRoom();
}
function togglePause() {
  if (!st) return;
  if (st.pausedAt) { st.pausedMs += now() - st.pausedAt; st.pausedAt = 0; } else st.pausedAt = now();
  save(); ctx.live().track(meta()); paint(); if (open) drawRoom();
}
async function finish(done) {
  if (!st) return;
  const s = st, card = s.card && ctx.view()?.cards.find(c => c.id === s.card);
  st = null; save(); ctx.live().track({}); closeRoom();
  if (done && card) await ctx.setCard(card, 'done');
  toast(`${done ? 'เก่งมาก! ' : ''}วันนี้นั่ง${done ? 'ทำ' : 'อ่าน'}ไป ${short(elapsed(s))}`);
  paint();
}

/* ---------------------------------------------------------------- ห้องอ่าน (เต็มจอ) */
function openRoom() {
  if (!st || open) return;
  open = true;
  overlay = h('section', { id: 'study', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'ห้องอ่านด้วยกัน' });
  document.body.append(overlay);
  drawRoom(); paint();
  requestAnimationFrame(() => overlay?.classList.add('show'));
  pushBack({ study: 1 });
}
function closeRoom(fromPop = false) {
  if (!open) return;
  open = false;
  if (!fromPop) dropBack('study');
  const el = overlay; overlay = null;
  el?.classList.remove('show'); setTimeout(() => el?.remove(), 260);
  paint();
}
onBack(() => { if (!open) return false; closeRoom(true); return true; });

function seat(p) {
  if (!p) return h('div.st-seat.empty', h('i'), h('small', 'ว่าง'));
  const s = p.study, label = s.paused ? 'พัก' : short(now() - s.since);
  return h('div.st-seat' + (s.paused ? '.paused' : '') + (p.me ? '.me' : ''), { 'data-id': p.id },
    ctx.face(p, 46, false), h('b', p.me ? 'ฉัน' : p.name), h('small', label), h('span.st-what', s.what || ''));
}
function drawRoom() {
  if (!overlay || !st) return;
  const ps = people(), n = Math.max(6, ps.length + (ps.length % 2 ? 1 : 2)); // มีที่ว่างเหลือเสมอ
  const seats = Array.from({ length: Math.min(n, 10) }, (_, i) => ps[i] || null);
  const left = seats.filter((_, i) => i % 2 === 0), right = seats.filter((_, i) => i % 2 === 1);
  const v = ctx.view();
  put(overlay,
    h('div.st-top', h('button.st-min', { onclick: () => closeRoom(), 'aria-label': 'ย่อ' }, h('span', { html: ic('down') }), 'ย่อ'), h('span', `${v.room.name} · ${ps.length} คน`)),
    h('div.st-head', h('small', [st.subject, st.what].filter(Boolean).join(' · ')), h('b.num', { id: 'st-clock' }, st.pausedAt ? 'พักอยู่' : clock(elapsed(st)))),
    h('div.st-table', h('div.st-side', left.map(seat)), h('div.st-desk', { 'aria-hidden': 'true' }, seats.map(() => h('i'))), h('div.st-side', right.map(seat))),
    h('div.st-cheer', STICKERS.map(e => h('button', { 'aria-label': 'ส่ง ' + e, onclick: () => { ctx.live().cast('cheer', { from: ctx.me(), e }); float(ctx.me(), e); } }, glyph(e, { tint: true })))),
    h('div.st-btns',
      h('button.st-b', { onclick: togglePause }, st.pausedAt ? 'อ่านต่อ' : 'พัก'),
      h('button.st-b.p', { onclick: () => finish(true) }, st.card ? 'เสร็จแล้ว' : 'เลิกอ่าน')),
    st.card ? h('button.st-leave', { onclick: () => finish(false) }, 'ลุกจากโต๊ะ (งานยังไม่เสร็จ)') : '');
}
function drawClock() { const el = overlay?.querySelector('#st-clock'); if (el && st) el.textContent = st.pausedAt ? 'พักอยู่' : clock(elapsed(st)); }
function float(id, e) {
  if (!overlay) return;
  const at = overlay.querySelector(`.st-seat[data-id="${CSS.escape(id)}"]`) || overlay.querySelector('.st-cheer');
  const r = at.getBoundingClientRect();
  const el = h('span.st-float', { style: { left: r.left + r.width / 2 + 'px', top: r.top + 'px' } }, glyph(e, { tint: true }));
  overlay.append(el); setTimeout(() => el.remove(), 1400);
}
