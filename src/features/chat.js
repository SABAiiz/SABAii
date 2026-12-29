// คุยใต้งานของห้อง (หน้าโพสต์) — แตะโพสต์ในฟีด → งานเป็นโพสต์ด้านบน คำตอบเรียงใต้ แบบ X
//   0.99.102 ลบแชทห้องออก (เจ้าของ: "ลบแชทไปเลยแอปเราไม่ต้องการมัน") เหลือเฉพาะที่คุยของงานแต่ละใบ · ชื่อไฟล์/คลาส ch-* คงเดิม
//   ตอบกลับ · @แท็กเพื่อน · ❓ คำถาม + ✓ คำตอบที่ใช้ได้ · ถาม "ส่งวันไหน/ใครเสร็จ" → แอปตอบจากการ์ดให้เอง · อีโมจิ · ส่งรูป · แก้ไข/ลบ · "กำลังพิมพ์"
//   หลังบ้าน: supabase/migrations/20261202_0014_room_chat.sql (room_chat_*) · หัวข้อแชทเก่ายังอยู่ในฐานข้อมูล แต่แอปไม่เปิดแล้ว · ส่งสดผ่านช่องเดียวกับห้อง (data/live.js)
import { tr, trc, isEn, LOCALE } from '../i18n.js';
import { h, ic, subjText, icon, put, toast, openModal, closeModal, confirmBox, pushBack, dropBack, onBack, bone, dots, busy, pageSkeleton, netFail, onNet, counter, topLayer, focusInto } from '../ui/kit.js';
import { smallPhoto } from '../data/cloud.js';
import { pickImages, prepareImage } from './images.js';
import { viewPhoto } from './add.js';
import { reportSheet, setBlock, isBlocked, loadBlocks, onBlocks, ensureTerms } from './safety.js';

// 0.53.28 เจ้าของ: "ทำให้เป็นอีโมจิที่ใช้จริง อีโมจิพื้นฐาน" → อีโมจิจริงของเครื่อง (ชุดพื้นฐานแบบแอปแชท 6 ตัว + 🔥 🙏) แทนไอคอนเส้นของแอป
//   ค่าที่เก็บเป็นอีโมจิอยู่แล้ว (ของเก่าเช่น ✅ ยังโชว์ได้เป็นตัวอีโมจิ)
const QUICK = ['❤️', '😂', '😮', '😢', '😡', '👍'];
// 0.99.100 ปุ่ม + ท้ายแถบ = อีโมจิอื่น (เซิร์ฟเวอร์รับอีโมจิอะไรก็ได้ ไม่เกิน 20 แบบต่อข้อความ)
const MORE = ['🔥', '🙏', '🥰', '😍', '🤣', '😊', '😅', '😭', '🥺', '😎', '🤔', '😴', '🤯', '😱', '🫡', '🥳', '😋', '🙄', '👏', '🙌', '💪', '🤝', '👌', '✌️', '🤞', '👀', '💯', '✨', '🎉', '✅', '❌', '❓', '⭐', '💙', '💚', '💛', '💜', '🖤', '📚', '📝', '⏰', '🧋', '🍜', '⚽', '🎮', '🎵', '🐱', '🐶'];
const MAX_SHOTS = 10; // รูปต่อครั้ง (เซิร์ฟเวอร์รับ 20 ข้อความ/นาที)
const emj = e => h('span.emj', { 'aria-hidden': 'true' }, e); // 0.57.29 เจ้าของ: "อโมจิของจริง" → อิโมจิของเครื่อง (0.57.7 เคยเป็นไอคอนของแอป)
let ctx = null; // { cloud, live, view, face, myRole, roles, rerender }
const ch = { card: null, ask: false, room: null, chans: null, cur: null, shown: new Set(), freshAt: new Map(), animOK: false, msgs: new Map(), more: new Map(), typing: new Map(), reply: null, edit: null, shots: [], drafts: new Map(), unreadN: new Map(), newN: null, newId: null, err: '', open: false, el: null, stick: true };
const cloud = () => ctx.cloud();
const me = () => cloud()?.user()?.id;
const isMod = () => ['head', 'mod'].includes(ctx.myRole());
const curChan = () => ch.chans?.find(c => c.id === ch.cur) || null;
const member = id => ctx.view()?.members.find(m => m.id === id) || { id: id || 'gone', name: id ? tr`คนที่ออกจากห้องแล้ว` : tr`บัญชีที่ลบแล้ว`, role: 'member' };
const nameOf = id => id === me() ? tr`ฉัน` : member(id).name;
const roleOf = m => m.role || (m.head ? 'head' : 'member');
/** room.js เรียกตอนโหลดห้องเสร็จ — เปลี่ยนห้อง = ล้างของห้องเดิม */
export function attachChat(c) {
  try { if (localStorage.getItem('sabaii.chatbg')) { localStorage.removeItem('sabaii.chatbg'); caches.delete('chat-bg'); } } catch {} // 0.99.102 ธีมแชทที่ลบไปแล้ว: ไม่ทิ้งรูปค้างในเครื่อง
  ctx = c;
  const rid = ctx.view()?.room.id;
  if (rid !== ch.room) {
    if (ch.open) closeChat();
    Object.assign(ch, { room: rid, chans: null, cur: null, msgs: new Map(), more: new Map(), typing: new Map(), reply: null, edit: null, shots: [], newN: null, newId: null, err: '' });
  }
  loadChans();
  loadBlocks();
}
onBlocks(() => { if (ch.open) { ch.msgs.delete(ch.cur); loadMsgs(); } });

/* ---------------------------------------------------------------- ข้อมูล */
let chansAt = 0;
const chansBusy = new Map(); // 0.53.68 กันซ้อนต่อห้อง (เดิมตัวเดียวทั้งแอป: สลับห้องเร็ว = ห้องใหม่ไม่โหลด) · เรียกระหว่างวิ่ง = นัดอีกรอบหลังจบ
/** 0.53.49 ลองโหลดแชทใหม่ (ปุ่ม "ลองอีกครั้ง" / เน็ตกลับมา) */
async function chatRetry() { if (!ch.room) return; if (!curChan()) await loadChans(); await loadMsgs(); if (ch.open) draw(); }
onNet(up => { if (up && ch.err && ch.retry) chatRetry(); });
function loadChans() {
  const rid = ch.room;
  if (!rid) return Promise.resolve();
  const run = chansBusy.get(rid);
  if (run) return (run.next ||= run.p.then(() => rid === ch.room && loadChans()));
  const me = { p: null, next: null };
  chansBusy.set(rid, me);
  me.p = fetchChans(rid).finally(() => { if (chansBusy.get(rid) === me) chansBusy.delete(rid); });
  return me.p;
}
async function fetchChans(rid) {
  try {
    const list = await cloud().rpc('room_chat_channels', { p_room: rid });
    if (rid !== ch.room || !Array.isArray(list)) return; // 0.53.68 สลับห้องระหว่างรอ = ทิ้งของห้องเก่า (เดิมเอาหัวข้อห้อง A มาใส่ห้อง B → ส่งข้อความผิดห้อง)
    ch.chans = list; chansAt = Date.now(); ch.err = ''; ch.off = false;
    // ข้อความแชทห้องเก่าไม่มีหน้าให้เปิดแล้ว → นับว่าอ่านแล้ว (ไม่งั้นเลขแดงของห้องค้างตลอด)
    for (const c of list) if (!c.card && c.unread) cloud().rpc('room_chat_read', { p_channel: c.id }).catch(() => {});
    if (ch.open) { const c = curChan(); if (c) { if (c.unread && !ch.msgs.has(c.id)) ch.unreadN.set(c.id, c.unread); c.unread = c.mention = 0; } draw(); }
    ctx.rerender();
  } catch (e) { if (rid !== ch.room) return; ch.off = !!e.offline; ch.retry = !!e.retryable; ch.err = e.offline ? tr`ออฟไลน์อยู่` : e.message || tr`โหลดคำตอบไม่ได้`; if (ch.open) draw(); }
}
// 0.53.57 (รีวิว) ข้อความล่าสุดของหัวข้อเดียวกัน: วิ่งอยู่ได้ทีละรอบ + รอคิวได้อีกรอบเดียว
//   เดิมเน็ตกระพริบ/กลับเข้าแอป/รอบเช็ก/ข้อความใหม่ ยิง room_chat_list ซ้อนกันหลายรอบ
//   รอบที่มาระหว่างวิ่ง = นัดโหลดอีกครั้งหลังจบ (ไม่ทิ้ง — ข้อความที่เพิ่งมาอาจไม่อยู่ในรอบที่วิ่งอยู่) · คนเรียกพร้อมกันใช้รอบคิวเดียวกัน
const msgsBusy = new Map();
function loadMsgs(id = ch.cur, older = false) {
  if (!id) return Promise.resolve();
  if (older) return fetchMsgs(id, true);
  const run = msgsBusy.get(id);
  if (run) return (run.next ||= run.p.then(() => loadMsgs(id)));
  const me = { p: null, next: null };
  msgsBusy.set(id, me);
  me.p = fetchMsgs(id, false).finally(() => { if (msgsBusy.get(id) === me) msgsBusy.delete(id); });
  return me.p;
}
async function fetchMsgs(id, older) {
  const have = ch.msgs.get(id) || [];
  try {
    const list = await cloud().rpc('room_chat_list', { p_channel: id, p_before: older ? have[0]?.at : null, p_limit: 50 });
    if (!Array.isArray(list)) return;
    if (older) { ch.more.set(id, list.length >= 50); list.forEach(m => ch.shown.add(m.id)); }
    else if (!ch.more.has(id)) ch.more.set(id, list.length >= 50);
    // 0.53.68 อ่านของในเครื่องใหม่หลังรอ (เดิมใช้ `have` ก่อนรอ: ระหว่างนั้น deliver() สลับข้อความรอส่งเป็นแถวจริงแล้ว → ซ้ำ + "กำลังส่ง" ค้าง)
    const cur = ch.msgs.get(id) || [], ids = new Set(list.map(m => m.id)), t0 = Date.parse(list[0]?.at || 0), t1 = Date.parse(list.at(-1)?.at || 0);
    const pend = cur.filter(m => m.pending && !ids.has(m.id));
    const by = new Map((older ? cur.filter(m => !m.pending) : cur.filter(m => !m.pending && (Date.parse(m.at) < t0 || list.length && Date.parse(m.at) > t1))).map(m => [m.id, m]));
    for (const m of list) by.set(m.id, m);
    ch.msgs.set(id, [...by.values()].sort((a, b) => Date.parse(a.at) - Date.parse(b.at)).concat(pend));
    if (!older && ch.newN?.id === id) { ch.newId = firstNew(ch.msgs.get(id), ch.newN.n); ch.newN = null; ch.toNew = !!ch.newId; }
    ch.err = ''; ch.off = false;
  } catch (e) { ch.off = !!e.offline; ch.retry = !!e.retryable; ch.err = e.offline ? tr`ออฟไลน์อยู่ ต่อเน็ตแล้วคำตอบจะโหลดเอง` : e.message || tr`โหลดคำตอบไม่ได้`; }
  if (ch.open && id === ch.cur) draw(older ? 'keep' : undefined);
}
/** 0.99.100 ข้อความแรกที่ยังไม่ได้อ่าน (นับจากท้าย ไม่รวมของฉันและที่ลบแล้ว) → เส้น "ข้อความใหม่" */
function firstNew(list, n) {
  const theirs = list.filter(m => !m.pending && !m.deleted && m.by !== me() && !isBlocked(m.by));
  return theirs[Math.max(0, theirs.length - n)]?.id || null;
}
/* 0.99.100 พิมพ์ค้างไว้ = จำแยกหัวข้อ (เดิมสลับหัวข้อแล้วข้อความตามไปหัวข้อใหม่ · ปิดแชทแล้วหาย) */
const draftKey = id => me() + '|' + id;
function keepDraft() {
  const ta = ch.el?.querySelector('#ch-in'); if (!ta || !ch.cur || ta.dataset.edit) return;
  if (ta.value.trim() && !/^(ข้อ|Question)\s*$/.test(ta.value)) ch.drafts.set(draftKey(ch.cur), ta.value); else ch.drafts.delete(draftKey(ch.cur));
}
const draftOf = id => ch.drafts.get(draftKey(id)) || '';
function markRead(id = ch.cur) {
  const c = ch.chans?.find(x => x.id === id);
  if (c) c.unread = c.mention = 0;
  cloud().rpc('room_chat_read', { p_channel: id }).catch(() => {});
  ctx.rerender();
}
const cast = () => ctx.live()?.cast('chat', { ch: ch.cur });
let castT = 0;
/** เพื่อนในห้องส่ง/แก้/ลบ/กดอีโมจิ หรือกำลังพิมพ์ (room.js ส่งต่อมาจากช่องสด) */
export function chatCast(event, p = {}) {
  if (event === 'typing' && p.id && p.id !== me() && !isBlocked(p.id) && ctx?.view()?.members.some(m => m.id === p.id)) { // คนนอกห้องปลอมชื่อไม่ได้
    ch.typing.set(p.id, { ch: p.ch, until: Date.now() + 6e3 });
    if (ch.open && p.ch === ch.cur) drawTyping();
    setTimeout(() => ch.open && drawTyping(), 6200);
    return;
  }
  // live.js รวบหลายหัวข้อมาในครั้งเดียว (chs) · null = หลายหัวข้อเกินจะบอกชื่อ → ถือว่าหัวข้อที่เปิดอยู่เปลี่ยนด้วย
  const chs = Array.isArray(p.chs) ? p.chs : p.chs === null ? null : [p.ch], has = c => !chs || chs.includes(c), here = ch.open && has(ch.cur);
  if (event !== 'chat') return;
  for (const [id, t] of ch.typing) if (has(t.ch)) ch.typing.delete(id);
  if (here) { loadMsgs(ch.cur).then(() => markRead()); }
  clearTimeout(castT); castT = setTimeout(loadChans, here ? 1500 : 300);
}

/* ---------------------------------------------------------------- บรรทัดใต้การ์ดงาน */
/** บรรทัดใต้การ์ดงานในหน้าห้อง: มีคำถามรอคำตอบ (เหลือง) / ข้อความล่าสุด + เลขยังไม่อ่าน · ยังไม่มีใครคุย = ไม่แสดง (ไม่รก) */
/** ที่คุยของการ์ดงาน (ไม่มี = null) · 0.67.1 ตัวเลขบนไอคอนคุยในฟีด */
export const cardTalk = id => ch.chans?.find(x => x.card === id) || null;
export function talkLine(card, dark = false, always = false) {
  const c = ch.chans?.find(x => x.card === card.id);
  // 0.55 แบบ X: ใต้โพสต์งานในฟีดมีปุ่ม "ตอบกลับ" เสมอ (ยังไม่มีใครคุยก็เห็นว่าพิมพ์ใต้งานนี้ได้)
  if ((!c || (!c.ask && !c.last)) && always) return h('button.ch-talk.x0', { onclick: e => { e.stopPropagation(); openCardTalk(card); }, 'aria-label': tr`ตอบกลับใต้งาน ${card.title}` },
    h('span.ch-tico', { html: BUBBLE }), h('span', tr`ตอบกลับ · ถามเรื่องงานนี้`));
  if (!c || (!c.ask && !c.last)) return '';
  const q = c.ask, go = e => { e.stopPropagation(); openCardTalk(card); };
  const who = q ? q.by : c.last.by, text = q ? q.body : c.last.body || (c.last.photo ? tr`ส่งรูป` : '');
  return h('button.ch-talk' + (q ? '.q' : '') + (dark ? '.dark' : ''), { onclick: go, 'aria-label': tr`คุยเรื่อง ${card.title}${q ? tr` · มีคำถามรอคำตอบ` : ''}${c.unread ? tr` · ใหม่ ${c.unread}` : ''}` },
    who === 'app' ? '' : ctx.face(member(who), 22, false),
    h('span', h('b', nameOf(who) + ': '), text),
    q ? h('em', q.answers ? tr`ตอบแล้ว ${q.answers}` : tr`รอคำตอบ`) : c.unread ? h('b.ch-badge', String(Math.min(c.unread, 99))) : h('span.ch-tico', { html: BUBBLE }));
}
/** เปิดที่คุยของการ์ดงาน (ยังไม่มี = สร้าง) */
export async function openCardTalk(card) {
  if (!ctx?.view() || ch.open) return;
  let id = ch.chans?.find(x => x.card === card.id)?.id;
  if (!id) {
    try { id = await cloud().rpc('room_chat_card', { p_card: card.id }); }
    catch (e) { return toast(e.offline ? tr`ต่อเน็ตก่อนนะ แล้วลองอีกครั้ง` : e.message || tr`เปิดไม่ได้`); }
    if (!id) return;
    ch.card = card.id; openTalk(id); await loadChans(); return;
  }
  ch.card = card.id; openTalk(id);
}
const BUBBLE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4H6.5A2.5 2.5 0 0 1 4 13.5z"/><path d="M8.5 8.5h7M8.5 11.5h4.5"/></svg>';
const COPY = '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6.5A2.5 2.5 0 0 0 13.5 4h-7A2.5 2.5 0 0 0 4 6.5v7A2.5 2.5 0 0 0 6.5 16H8"/></svg>';
const HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 20.6s-7.4-4.5-9.4-9.1C1.1 8 3.2 4.6 6.6 4.6c2 0 3.6 1.1 5.4 3.1 1.8-2 3.4-3.1 5.4-3.1 3.4 0 5.5 3.4 4 6.9-2 4.6-9.4 9.1-9.4 9.1z"/></svg>';
// 0.57.24 หัวใจน้ำ: ขอบหัวใจก่อน แล้วน้ำสีแดงมีคลื่นเต็มขึ้นจากข้างล่าง
const HEART_D = 'M12 20.6s-7.4-4.5-9.4-9.1C1.1 8 3.2 4.6 6.6 4.6c2 0 3.6 1.1 5.4 3.1 1.8-2 3.4-3.1 5.4-3.1 3.4 0 5.5 3.4 4 6.9-2 4.6-9.4 9.1-9.4 9.1z';
let lqN = 0;
const liquid = () => { const id = 'lq' + ++lqN; return `<svg viewBox="0 0 24 24" aria-hidden="true"><defs><clipPath id="${id}"><path d="${HEART_D}"/></clipPath></defs><g clip-path="url(#${id})"><path class="lq-w" fill="currentColor" d="M-24 3q3-2.6 6 0t6 0t6 0t6 0t6 0t6 0t6 0t6 0V32H-24z"/></g><path class="lq-o" d="${HEART_D}"/></svg>`; };
const REPLY = '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 6l-6 5.5 6 5.5v-3.6c4.6 0 7.8 1.4 10 4.6-.6-5.2-3.8-8.4-10-8.9z"/></svg>';
const SEND = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3.4 20.4 21 12 3.4 3.6l.1 6.5L15 12 3.5 13.9z"/></svg>';

/* ---------------------------------------------------------------- เต็มจอ */
function openTalk(id) {
  if (!ctx?.view() || ch.open) return;
  ch.cur = id;
  ch.open = true; ch.stick = true;
  ch.el = h('section.x', { id: 'chat', role: 'dialog', 'aria-modal': 'true', 'aria-label': tr`โพสต์` });
  document.body.append(ch.el); ch.refocus = focusInto(ch.el);
  draw();
  requestAnimationFrame(() => ch.el?.classList.add('show'));
  pushBack({ chat: 1 });
  if (!ch.chans) loadChans().then(() => ch.open && enter(ch.cur)); else enter(ch.cur);
}
export function closeChat(fromPop = false) {
  if (!ch.open) return;
  keepDraft();
  ch.open = false; ch.ask = false;
  if (!fromPop) dropBack('chat');
  ch.refocus?.(); const el = ch.el; ch.el = null;
  el?.classList.remove('show'); setTimeout(() => el?.remove(), 260);
  ctx?.rerender();
}
onBack(() => { if (!ch.open) return false; closeChat(true); return true; });
// 0.96 Esc = ปิดแชท (ทีละชั้น: มีกล่อง/เมนูทับอยู่ = ชั้นนั้นก่อน) · พิมพ์ค้างอยู่ = ออกจากช่องพิมพ์ก่อน ข้อความไม่หาย
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || e.defaultPrevented || !ch.open || topLayer() !== ch.el) return;
  e.stopImmediatePropagation(); const ta = ch.el.querySelector('#ch-in');
  if (ta && ta === document.activeElement && ta.value.trim()) ch.el.focus({ preventScroll: true }); else closeChat();
});
function enter(id) {
  if (id !== ch.cur) { keepDraft(); const ta = ch.el?.querySelector('#ch-in'); if (ta) { ta.value = draftOf(id); delete ta.dataset.edit; } }
  const n = (ch.chans || []).find(c => c.id === id)?.unread || ch.unreadN.get(id) || 0; ch.unreadN.delete(id);
  ch.newN = n ? { id, n } : null; ch.newId = null; ch.toNew = false;
  ch.cur = id; ch.reply = ch.edit = null; ch.stick = true; ch.animOK = false;
  draw();
  loadMsgs(id).then(() => markRead(id));
}
// เปิดแชทค้างไว้: ช่องสดหลุด = ถามเซิร์ฟเวอร์ทุก 8 วิ · ต่ออยู่ = ทุก 45 วิ (กันพลาด)
let pollN = 0;
setInterval(() => {
  if (!ch.open || document.visibilityState !== 'visible') return;
  pollN++;
  if (!ctx.live()?.connected() || pollN % 6 === 0) loadMsgs(ch.cur).then(() => markRead());
}, 8e3);
document.addEventListener('visibilitychange', () => { if (ch.open && document.visibilityState === 'visible') { loadMsgs(ch.cur).then(() => markRead()); loadChans(); } });

/* ---------------------------------------------------------------- วาด */
/** 0.40 กระดิ่ง: ตั้งแจ้งเตือนของห้องนี้ได้จากหน้าโพสต์เลย */
function bellBtn() {
  if (!ctx.notify) return '';
  const st = ctx.bell?.() || 'on';
  return h('button.ch-bell' + (st !== 'on' ? '.off' : ''), { id: 'ch-bell', onclick: () => ctx.notify(),
    'aria-label': st === 'snooze' ? tr`แจ้งเตือนห้องนี้: พักอยู่` : st === 'off' ? tr`แจ้งเตือนคำตอบ: ปิดอยู่` : tr`ตั้งแจ้งเตือนห้องนี้`, html: ic('bell') });
}
function draw(scroll) {
  const el = ch.el; if (!el) return;
  const card = cardNow(); if (!card) { toast(tr`งานนี้ถูกลบไปแล้ว`); return closeChat(); }
  const old = el.querySelector('.ch-list'), fromBottom = old ? old.scrollHeight - old.scrollTop : 0;
  const keepInput = el.querySelector('#ch-in');
  // 0.53.27 มีข้อความใหม่ตอนเลื่อนขึ้นไปอ่านของเก่า = ปุ่ม "ข้อความใหม่ ↓" (แบบแอปแชท) · เลื่อนขึ้นเยอะ = ปุ่ม ↓ กลับล่างสุด
  const n = (ch.msgs.get(ch.cur) || []).length, grew = ch.cur === ch.lastCur && n > (ch.lastN || 0);
  ch.lastN = n; ch.lastCur = ch.cur;
  if (grew && !ch.stick && old) ch.below = true;
  if (ch.stick) ch.below = false;
  const jumpBtn = h('button.ch-jump' + (ch.below ? '.new' : ''), { type: 'button', hidden: ch.stick, 'aria-label': ch.below ? tr`มีข้อความใหม่ · ไปข้อความล่าสุด` : tr`ไปข้อความล่าสุด`,
    onclick: () => { ch.stick = true; ch.below = false; jumpBtn.hidden = true; list.scrollTo({ top: list.scrollHeight, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); } },
    h('span', { html: ic('down') }), h('b', tr`ข้อความใหม่`));
  const list = h('div.ch-list', { onscroll: e => { const t = e.target; if (!t.isConnected) return; // รายการเก่าที่เพิ่งถูกแทน (วาดใหม่) ยิง scroll มาทีหลัง = ไม่ใช่คนเลื่อน
    ch.stick = t.scrollHeight - t.scrollTop - t.clientHeight < 80;
    jumpBtn.hidden = ch.stick; if (ch.stick) { ch.below = false; jumpBtn.classList.remove('new'); } } }, msgsView(), h('div.ch-typing', { 'aria-live': 'polite' }), jumpBtn);
  put(el,
    h('header.ch-top.card',
      h('button.ch-back', { onclick: () => closeChat(), 'aria-label': tr`กลับไปหน้าห้อง`, html: ic('back') }),
      h('div.ch-title.mid', h('b', tr`โพสต์`)), bellBtn(), // 0.67.2 หัวแบบหน้าโพสต์ X: ‹ · "โพสต์" กลาง · กระดิ่ง · •••
      ctx.more ? h('button.ch-pmore', { type: 'button', 'aria-label': tr`รายละเอียด แก้ไข ลบ`, html: ic('more'), onclick: () => { const c = cardNow(); closeChat(); if (c) setTimeout(() => ctx.more(c), 280); } }) : ''),
    list,
    composer(keepInput));
  if (menu) el.append(menu); // 0.53.27 มีข้อความใหม่เข้ามาตอนเปิดเมนูข้อความค้างอยู่ = เมนูยังอยู่
  drawTyping();
  if (ch.toNew) { // เปิดมามีของค้างอ่านยาวเกินจอ = เริ่มที่เส้น "ข้อความใหม่" ไม่ใช่ล่างสุด
    ch.toNew = false;
    const line = list.querySelector('.ch-new');
    if (line) { const up = list.scrollHeight - (line.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop); if (up > list.clientHeight) { list.scrollTop = list.scrollHeight - up - 56; ch.stick = false; jumpBtn.hidden = false; return watchOlder(list); } }
  }
  if (scroll === 'keep') list.scrollTop = list.scrollHeight - fromBottom;
  else if (ch.stick || scroll === 'bottom') requestAnimationFrame(() => { list.scrollTop = list.scrollHeight; });
  else if (old) list.scrollTop = list.scrollHeight - fromBottom;
  watchOlder(list);
}
function watchOlder(list) {
  // 0.52 เลื่อนขึ้นจนเห็นปุ่ม "ดูข้อความก่อนหน้า" = โหลดเอง · รอให้จัดตำแหน่งเลื่อนเสร็จก่อน (ตอนเปิดแชท list ยังอยู่บนสุดชั่วครู่)
  const ob = list.querySelector('.ch-older');
  if (ob && !ch.err && 'IntersectionObserver' in window) requestAnimationFrame(() => requestAnimationFrame(() => {
    if (!ob.isConnected) return;
    const io = new IntersectionObserver(es => { if (es.some(x => x.isIntersecting)) { io.disconnect(); olderNow(ob); } }, { root: list, rootMargin: '160px 0px 0px' });
    io.observe(ob);
  }));
}
/** โหลดข้อความเก่าอีก 50 (กดเอง หรือเลื่อนถึงเอง) · ปุ่มเป็นวงหมุนระหว่างรอ */
function olderNow(btn) {
  if (ch.olderBusy) return;
  ch.olderBusy = true;
  busy(btn, true); btn.lastChild.textContent = tr`กำลังโหลดข้อความเก่า`;
  loadMsgs(ch.cur, true).finally(() => { ch.olderBusy = false; });
}
const chatSkeleton = () => pageSkeleton(tr`กำลังโหลดข้อความ`,
  ...[['62%', 0], ['44%', 0], ['52%', 1], ['70%', 0], ['36%', 1], ['48%', 0]].map(([w, me]) => h('div.ld-row' + (me ? '.ld-me' : ''), me ? '' : bone(32, 32, '.c'), bone(w, 42, '.r'))));
const cardNow = () => ch.card ? ctx.view()?.cards.find(c => c.id === ch.card) || null : null;
function dayLabel(d) {
  const t = new Date(), y = new Date(Date.now() - 864e5), same = (a, b) => a.toDateString() === b.toDateString();
  return same(d, t) ? tr`วันนี้` : same(d, y) ? tr`เมื่อวาน` : d.toLocaleDateString(LOCALE, { weekday: 'short', day: 'numeric', month: 'short' });
}
const hm = d => d.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' });
function msgsView() {
  const c = curChan(), list = ch.msgs.get(ch.cur);
  if (!c || !list) return ch.err ? netFail({ off: ch.off, what: tr`คำตอบ`, msg: ch.err, retry: ch.retry ? chatRetry : null, small: true }) : chatSkeleton(); // 0.52 โครงฟองข้อความระหว่างรอ · 0.53.49 ล้ม = เหตุผล + ปุ่มลองใหม่
  const out = [], card = cardNow(), autoAt = list.findLast(m => !m.deleted && ASK_RE.test(m.body || ''));
  if (ch.more.get(ch.cur)) out.push(h('button.ch-older', { onclick: e => olderNow(e.currentTarget) }, tr`ดูข้อความก่อนหน้า`));
  else out.push(postHead(card, list));
  if (!list.length) out.push(h('div.chx-none', h('b', tr`ยังไม่มีใครตอบ`), h('small', tr`ติดข้อไหน ถามได้เลย`)));
  for (const m of list) {
    if (isBlocked(m.by)) continue; // บล็อกแล้ว (เซิร์ฟเวอร์กรองให้อยู่แล้ว · กันข้อความที่ค้างในเครื่อง)
    if (m.id === ch.newId) out.push(h('div.ch-new', { role: 'separator' }, h('span', tr`ข้อความใหม่`)));
    // 0.53.29 ข้อความใหม่เลื่อนเข้า · วาดใหม่ระหว่างเล่น = เล่นต่อจากจุดเดิม ไม่เริ่มใหม่/ไม่สะดุด
    if (ch.animOK && !ch.shown.has(m.id)) ch.freshAt.set(m.id, Date.now());
    ch.shown.add(m.id);
    const age = ch.freshAt.has(m.id) ? Date.now() - ch.freshAt.get(m.id) : Infinity;
    if (age > 1500) ch.freshAt.delete(m.id);
    out.push(msgView(m, list, age < IN_MS ? age : null));
    if (m === autoAt) out.push(autoAnswer(card));
  }
  ch.animOK = true; // 0.53.29 วาดรอบแรกของช่องนี้แล้ว · ข้อความที่มาหลังจากนี้ค่อยเลื่อนเข้ามา
  if (ch.err) out.push(h('p.ch-err', ch.err));
  return out;
}
/** 0.55 หัวโพสต์ของงาน (แบบ X): คนโพสต์ · งาน · วิชา/วันส่ง · รูปกระดาน · จำนวนคำตอบ + ห้องเสร็จกี่คน */
const ago = at => { const m = Math.max(0, Math.round((Date.now() - Date.parse(at)) / 60e3)); return m < 1 ? tr`เมื่อกี้` : m < 60 ? tr`${m} นาที` : m < 1440 ? tr`${Math.floor(m / 60)} ชม.` : new Date(at).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' }); };
function postHead(card, list) {
  // 0.67.2 หน้าโพสต์แบบ X (แตะโพสต์ในฟีด → เปิดหน้านี้ · เจ้าของส่งหน้าโพสต์ X เป็นอารมณ์ที่ต้องการ):
  //   คนโพสต์ → ป้ายวันส่ง + ชื่องาน → รายละเอียดเต็มตัวใหญ่ (ไม่ตัด) → รูปเต็มไม่ครอป → เวลา · วันที่ · วิชา →
  //   แถวไอคอนมีตัวเลขเรียงเท่ากัน (คุย · ส่งแล้ว x/ห้อง · LINE · + งานฉัน) ระหว่างเส้นบาง → คำตอบเรียงข้างล่าง → ช่องตอบล่างสุด
  const v = ctx.view(), by = card.by_id ? member(card.by_id) : null, n = list.filter(m => !m.deleted && !isBlocked(m.by)).length;
  const due = card.due_date ? ctx.dueText(card.due_date, card.title) : null; // hot = ด่วนหรือเลยกำหนด · สอบที่ผ่านไปแล้วไม่ hot (0.99.48 เดิมขึ้นแดง "เลยกำหนด · สอบไปแล้ว")
  const at = card.created_at ? new Date(card.created_at) : null;
  const when = at ? `${at.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' })} · ${at.toLocaleDateString(LOCALE, { day: 'numeric', month: 'numeric', year: '2-digit' })}` : '';
  const gc = ctx.gcFace?.(card); // 0.99.83 การ์ดจาก Classroom: หัวเหมือนในฟีด ไม่ใช่ชื่อคนที่ผูกวิชา
  return h('article.chx-post',
    h('div.chx-row', gc || (by && canSee(by.id) ? h('button.chx-by', { type: 'button', 'aria-label': tr`ดูโปรไฟล์ ` + by.name, onclick: () => toProfile(by.id) }, ctx.face(by, 44, false)) : by ? ctx.face(by, 44, false) : ctx.cardIcon(card)),
      h('div.chx-who', h('b', gc ? tr`จาก Classroom` : card.mine ? tr`ฉัน` : card.by || by?.name || tr`เพื่อน`), h('small', gc ? [ctx.subject(card), card.created_at ? ctx.since(card.created_at) : ''].filter(Boolean).join(' · ') : tr`โพสต์งานใน ${v.room.name}`))),
    due ? h('span.chx-due' + (due.hot ? '.late' : ''), due.text) : '',
    h('h2.chx-title', card.title),
    card.note ? h('p.chx-note', card.note) : '',
    ctx.cardPhoto ? ctx.cardPhoto(card) : '',
    ctx.cardFiles ? ctx.cardFiles(card) : '',
    h('p.chx-meta', [when, gc ? '' : subjText(card.subject)].filter(Boolean).join(' · ')),
    ctx.postActs ? ctx.postActs(card, n) : '');
}
/** 0.57.32 แตะรูปเพื่อนในแชท = หน้าโปรไฟล์ (เดิม = พิมพ์ @ชื่อ · ยัง @ ได้ด้วยการพิมพ์ @) · ปิดแชทก่อน แล้วกดกลับ = แชทเดิมเปิดต่อ */
const canSee = id => !!ctx.openProfile && id !== me() && !!ctx.view()?.members.some(x => x.id === id);
function toProfile(id) {
  if (!canSee(id)) return;
  const back = { card: ch.card };
  closeChat(); setTimeout(() => ctx.openProfile(id, back), 280);
}
// ถามเรื่องที่แอปรู้อยู่แล้ว → แอปตอบจากการ์ด (ข้อมูลสด ไม่ใช่ AI)
const ASK_RE = /ส่ง\s*(วัน)?ไหน|ส่งเมื่อ(ไร|ไหร่)|กำหนดส่ง|วันไหนส่ง|สอบ\s*(วัน)?ไหน|นัด\s*(วัน)?ไหน|ใคร\s*(ทำ)?\s*เสร็จ|เสร็จ(แล้ว)?\s*กี่คน|\bwhen('s| is| are)?\b.*\b(due|exam|test|quiz)\b|\bwhat day\b.*\bdue\b|\bdue (when|date)\b|\bwho('s| is| has)\b.*\b(done|finished)\b|\bhow many\b.*\b(done|finished)\b/i;
function autoAnswer(card) {
  const v = ctx.view(), done = (card.done_by || []).map(id => v.members.find(m => m.id === id)).filter(Boolean);
  const doing = (card.doing || []).map(id => v.members.find(m => m.id === id)).filter(Boolean);
  return h('div.ch-auto', h('span.ch-app', { html: SPARK }),
    h('div', h('small', tr`SABAii ตอบจากการ์ด`), h('b', ctx.dueText(card.due_date, card.title).text + (card.due_date ? ' · ' + new Date(card.due_date + 'T00:00').toLocaleDateString(LOCALE, { weekday: 'short', day: 'numeric', month: 'short' }) : '')),
      h('span.ch-autorow', done.length ? h('span.ch-on', done.slice(0, 4).map(m => ctx.face(m, 20, false))) : '',
        tr`เสร็จแล้ว ${card.done}/${v.members.length} คน` + (doing.length ? ' · ' + doing.map(m => m.me ? tr`ฉัน` : m.name).join(isEn ? ', ' : ' ') + ' ' + trc('chat', 'กำลังทำ') : ''))));
}
const SPARK = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.5c1 3.8 3.7 6.5 7.5 7.5-3.8 1-6.5 3.7-7.5 7.5-1-3.8-3.7-6.5-7.5-7.5 3.8-1 6.5-3.7 7.5-7.5z"/></svg>';
/** ข้อความที่ตอบถึง: กล่องอ้างอิง แตะ = ไปข้อความนั้น */
const quoteView = q => h('button.ch-quote', { type: 'button', onclick: e => { e.stopPropagation(); jump(q.id); } }, h('b', nameOf(q.by)), h('span', q.body || (q.photo ? tr`รูป` : tr`ข้อความถูกลบ`)));
function msgView(m, list, fresh = null) {
  const who = member(m.by), r = roleOf(who), mine = m.by === me();
  const atMe = !mine && ((m.mentions || []).includes(me()) || (m.reply && m.reply.by === me()));
  const bub = [], chosenBy = list.find(q => q.q && q.best === m.id);
  if (m.q && !m.deleted) bub.push(h('span.ch-tag.q', m.best ? tr`คำถาม · ได้คำตอบแล้ว` : tr`คำถาม`));
  if (chosenBy && !m.deleted) bub.push(h('span.ch-tag.best', tr`✓ ใช้ได้ · ${nameOf(chosenBy.by)}เลือก`));
  if (m.reply && !m.deleted && !isBlocked(m.reply.by)) bub.push(quoteView(m.reply));
  if (m.deleted) bub.push(h('p.ch-gone', tr`ข้อความถูกลบ`));
  else {
    if (m.photo) bub.push(picView(m));
    if (m.body) bub.push(h('p.ch-text', richText(m.body)));
  }
  let tapAt = 0, tapT = 0;
  const props = { 'data-id': m.id, title: hm(new Date(m.at)), style: fresh != null ? { '--in-d': -fresh + 'ms' } : null, onclick: e => {
    if (e.target.closest('a,button,.ch-pic')) return;
    if (m.failed) return retry(m);
    if (m.pending || m.deleted) return;
    // 0.53.23 แตะสองครั้ง = ส่งหัวใจ (แบบแอปแชท) · แตะครั้งเดียว = เมนูข้อความ (รอดูก่อนว่ามีแตะที่สองไหม)
    if (Date.now() - tapAt < 300) { clearTimeout(tapT); tapAt = 0; heart(m); return; }
    tapAt = Date.now(); tapT = setTimeout(() => { tapAt = 0; actions(m); }, 300);
  } };
  hold(props, m);
  return xView(m, who, r, mine, atMe, bub, props, fresh, !!chosenBy && !m.deleted);
}
/** 0.55 คำตอบใต้โพสต์แบบ X: รูป · ชื่อ · เวลา ทุกแถว (ของฉันก็ชิดซ้าย) · ข้อความไม่อยู่ในฟอง · ปุ่ม ตอบ / ❤️ ใต้ข้อความ */
function xView(m, who, r, mine, atMe, bub, props, fresh, best) {
  const love = (m.reactions || []).find(x => x.e === '❤️'), others = (m.reactions || []).filter(x => x.e !== '❤️');
  return h('article.ch-msg.chx' + (atMe ? '.atme' : '') + (m.pending ? '.pend' : '') + (m.q && !m.deleted ? '.isq' : '') + (best ? '.isbest' : '') + (fresh != null ? '.in' : ''), props,
    canSee(who.id) ? h('button.ch-av', { type: 'button', 'aria-label': tr`ดูโปรไฟล์ ` + who.name, onclick: e => { e.stopPropagation(); toProfile(who.id); } }, ctx.face(who, 36, false)) : h('span.ch-av', { 'aria-hidden': 'true' }, ctx.face(who, 36, false)),
    h('div.ch-main',
      h('div.ch-head', h('b', mine ? tr`ฉัน` : who.name), r !== 'member' ? h('span.ch-role', ctx.roles[r][0] ? icon(ctx.roles[r][0]) : '', ' ' + ctx.roles[r][1]) : '', h('small', '· ' + ago(m.at))),
      h('div.ch-bub', bub),
      others.length ? h('div.ch-reacts', others.map(x => h('button.ch-rx' + (x.me ? '.me' : ''), { 'data-e': x.e, 'aria-pressed': String(!!x.me), 'aria-label': tr`${x.e} ${x.n} คน`, onclick: e => { e.stopPropagation(); react(m, x.e, !x.me); } }, emj(x.e), x.n > 1 ? h('b', String(x.n)) : ''))) : '',
      m.pending ? (m.failed ? h('small.ch-pend.bad', tr`ส่งไม่ได้ · แตะเพื่อลองใหม่`) : h('small.ch-pend', tr`กำลังส่ง`, dots()))
        : m.deleted ? '' : h('div.chx-acts',
          h('button', { type: 'button', 'aria-label': tr`ตอบ ${who.name}`, onclick: e => { e.stopPropagation(); ch.reply = m; ch.ask = false; draw(); ch.el?.querySelector('#ch-in')?.focus(); } }, h('span', { html: BUBBLE }), tr`ตอบ`),
          h('button' + (love?.me ? '.on' : ''), { type: 'button', 'aria-pressed': String(!!love?.me), 'aria-label': tr`ถูกใจ${love ? tr` ${love.n} คน` : ''}`, onclick: e => { e.stopPropagation(); if (!love?.me) { ch.liked = { id: m.id, t: Date.now() }; navigator.vibrate?.(8); } react(m, '❤️', !love?.me); } },
            love?.me && ch.liked?.id === m.id && Date.now() - ch.liked.t < 900 ? h('span.liq', { style: { '--lq-d': ch.liked.t - Date.now() + 'ms' }, html: liquid() }) : h('span', { html: HEART }), love ? String(love.n) : ''))));
}
/** กดค้าง = เมนูข้อความ (มือถือ) */
function hold(props, m) {
  let t = null, x0 = 0, y0 = 0, mode = '', main = null, hit = false;
  const REPLY_AT = 56;
  props.ontouchstart = e => {
    const p = e.touches[0]; x0 = p.clientX; y0 = p.clientY; mode = ''; hit = false; main = e.currentTarget.querySelector('.ch-main');
    t = setTimeout(() => { t = null; if (!m.pending && !mode) { navigator.vibrate?.(10); actions(m); } }, 450);
  };
  // 0.53.23 ปัดขวา = ตอบกลับ · ปัดขึ้นลง = เลื่อนตามปกติ
  props.ontouchmove = e => {
    const p = e.touches[0], mx = p.clientX - x0, my = p.clientY - y0, flat = Math.abs(mx) > Math.abs(my) * 1.4;
    if (!mode && (Math.abs(mx) > 8 || Math.abs(my) > 8)) { clearTimeout(t); t = null; mode = flat && mx > 0 && !m.pending && !m.deleted ? 'swipe' : 'scroll'; }
    if (mode !== 'swipe' || !main) return;
    const d = Math.max(0, mx), k = d > REPLY_AT ? REPLY_AT + (d - REPLY_AT) * .25 : d;
    main.style.transition = 'none'; main.style.transform = `translateX(${k.toFixed(1)}px)`;
    e.currentTarget.style.setProperty('--sw', Math.min(1, d / REPLY_AT).toFixed(2));
    if (d >= REPLY_AT && !hit) { hit = true; navigator.vibrate?.(8); }
    else if (d < REPLY_AT) hit = false;
  };
  props.ontouchend = props.ontouchcancel = e => {
    clearTimeout(t); t = null;
    if (mode === 'swipe' && main) {
      main.style.transition = ''; main.style.transform = ''; e.currentTarget.style.removeProperty('--sw');
      if (hit) { ch.reply = m; ch.edit = null; draw(); ch.el?.querySelector('#ch-in')?.focus(); }
    }
    mode = '';
  };
  props.oncontextmenu = e => { e.preventDefault(); if (!m.pending) actions(m); };
}
/** แตะสองครั้ง: หัวใจ (กดซ้ำ = เอาออก) + หัวใจเด้งบนฟอง */
function heart(m) {
  const had = (m.reactions || []).find(r => r.e === '❤️')?.me;
  react(m, '❤️', !had);
  if (had) return;
  navigator.vibrate?.(8);
  const bub = ch.el?.querySelector(`.ch-msg[data-id="${CSS.escape(String(m.id))}"] .ch-bub`);
  if (bub && !matchMedia('(prefers-reduced-motion: reduce)').matches) { const b = h('span.ch-burst', { 'aria-hidden': 'true', html: liquid() }, Array.from({ length: 7 }, (_, i) => h('i', { style: { '--r': i * 360 / 7 + 'deg' } }))); bub.append(b); setTimeout(() => b.remove(), 900); }
  pillOf(m, '❤️')?.classList.add('pop');
}
const pillOf = (m, e) => { const row = ch.el?.querySelector(`.ch-msg[data-id="${CSS.escape(String(m.id))}"]`); return row ? [...row.querySelectorAll('.ch-rx')].find(p => p.dataset.e === e) : null; };
/** 0.53.29 เลือกอีโมจิจากเมนู = อีโมจิลอยจากแถบลงไปเกาะใต้ฟอง แล้วเม็ดอีโมจิเด้ง (แบบแอปแชท) */
function flyTo(m, e, from) {
  const pill = pillOf(m, e); if (!pill) return;
  const dot = pill.querySelector('.emj');
  if (!from || !dot || !motionOK()) return pill.classList.add('pop');
  const to = dot.getBoundingClientRect(), f = h('span.emj.ch-fly', { 'aria-hidden': 'true' }, e);
  f.style.left = from.left + 'px'; f.style.top = from.top + 'px';
  ch.el.append(f); pill.classList.add('wait'); // อยู่ในหน้าแชท (body อาจถูกเลื่อน/แปลงตำแหน่ง ทำให้พิกัดเพี้ยน)
  const dx = to.left - from.left, dy = to.top - from.top, k = Math.max(.3, to.width / from.width);
  f.animate([{ transform: 'translate(0, 0) scale(1)' }, { transform: `translate(${dx * .45}px, ${dy * .45 - 46}px) scale(1.35)`, offset: .42 }, { transform: `translate(${dx}px, ${dy}px) scale(${k})` }],
    { duration: FLY_MS, easing: 'cubic-bezier(.35,.7,.3,1)', fill: 'forwards' }).onfinish = () => { f.remove(); const p = pillOf(m, e); if (p) { p.classList.remove('wait'); p.classList.add('pop'); } navigator.vibrate?.(6); }; // หาเม็ดใหม่ตอนจบ (ระหว่างลอยอาจวาดใหม่ไปแล้ว)
}
const IN_MS = 420, FLY_MS = 540;
const motionOK = () => !matchMedia('(prefers-reduced-motion: reduce)').matches && !!Element.prototype.animate;
/** ลิงก์กดได้ · @ชื่อเพื่อน เป็นป้ายสี (ของฉัน = เด่นกว่า) — ข้อความผู้ใช้เป็น text node เสมอ */
function richText(s) {
  const names = (ctx.view()?.members || []).map(m => m.name).filter(Boolean).sort((a, b) => b.length - a.length).map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const re = new RegExp(`(https?://[^\\s<]+${names.length ? `|@(?:${names.join('|')})` : ''})`, 'g');
  const myName = ctx.view()?.members.find(m => m.me)?.name;
  return String(s).split(re).map((part, i) => {
    if (i % 2 === 0) return part;
    if (part.startsWith('@')) return h('span.ch-at' + (part.slice(1) === myName ? '.me' : ''), part);
    return h('a', { href: part, target: '_blank', rel: 'noopener noreferrer nofollow' }, part);
  });
}
// รูปในแชท: รูปย่อก่อน (เร็ว) แตะ = รูปเต็มซูมได้
const pics = new Map();
// 0.53.64 รูปในแชทเก็บในเครื่อง (ชื่อไฟล์ไม่ซ้ำ ไม่เปลี่ยน) → เปิดแชทครั้งต่อไปขึ้นทันที ไม่โหลดซ้ำ · เก็บล่าสุด 300 รูป · ออกจากระบบ = ลบ (account.js)
const CHAT_PHOTO_CACHE = 'chat-photos';
async function chatPhoto(name) {
  const key = new URL('/__chat-photo/' + name, location.origin).href;
  try { const hit = await (await caches.open(CHAT_PHOTO_CACHE)).match(key); if (hit) return await hit.blob(); } catch {}
  const b = await cloud().downloadRoomPhoto(name);
  (async () => {
    const c = await caches.open(CHAT_PHOTO_CACHE);
    await c.put(key, new Response(b, { headers: { 'content-type': b.type || 'image/jpeg' } }));
    const ks = await c.keys();
    for (const k of ks.slice(0, Math.max(0, ks.length - 300))) await c.delete(k);
  })().catch(() => {});
  return b;
}
function picSrc(path, full = false) {
  const key = full ? path : path + '#s';
  if (!pics.has(key)) pics.set(key, chatPhoto(full ? path : smallPhoto(path))
    .catch(() => full ? Promise.reject() : chatPhoto(path)).then(b => URL.createObjectURL(b)).catch(e => { pics.delete(key); throw e; }));
  return pics.get(key);
}
function picView(m) {
  const img = h('img', { alt: tr`รูปจาก ` + nameOf(m.by), decoding: 'async' });
  const box = h('button.ch-pic', { 'aria-label': tr`ดูรูปเต็มจอ`, onclick: async e => { e.stopPropagation(); if (m.failed) return retry(m); if (m.pending) return; try { viewPhoto(m.local || await picSrc(m.photo, true), tr`รูปในคำตอบ`); } catch { toast(tr`เปิดรูปไม่ได้ ลองอีกครั้ง`); } } }, img);
  if (m.local) img.src = m.local;
  else picSrc(m.photo).then(u => { img.src = u; }, () => box.classList.add('bad'));
  img.onload = () => { box.classList.add('ok'); if (ch.stick) { const l = ch.el?.querySelector('.ch-list'); if (l) l.scrollTop = l.scrollHeight; } };
  return box;
}
function jump(id) {
  const el = ch.el?.querySelector(`.ch-msg[data-id="${CSS.escape(id)}"]`);
  if (!el) return toast(tr`ข้อความนี้เก่าไป เลื่อนขึ้นไปดูก่อนหน้า`);
  el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1400);
}
function drawTyping() {
  const el = ch.el?.querySelector('.ch-typing'); if (!el) return;
  const now = Date.now(), ids = [...ch.typing].filter(([, t]) => t.ch === ch.cur && t.until > now).map(([id]) => id), who = ids.map(nameOf);
  // 0.53.29 เด้งเข้าเฉพาะตอนเริ่มมีคนพิมพ์ · วาดใหม่ระหว่างเด้ง = เล่นต่อจากจุดเดิม
  if (who.length && !ch.tyOn) ch.tyAt = Date.now();
  ch.tyOn = who.length > 0;
  const tyAge = Date.now() - (ch.tyAt || 0);
  el.classList.toggle('in', ch.tyOn && tyAge < 400); el.style.setProperty('--ty-d', -tyAge + 'ms');
  put(el, who.length ? [h('span.ch-tyfaces', { 'aria-hidden': 'true' }, ids.slice(0, 3).map(id => ctx.face(member(id), 24, false))), h('span.ch-tybub', { 'aria-hidden': 'true' }, h('span.ch-dots', h('i'), h('i'), h('i'))),
    h('span.ch-tyname', who.length > 2 ? tr`${who.length} คนกำลังพิมพ์…` : tr`${who.join(tr` กับ `)} กำลังพิมพ์…`)] : '');
  const list = el.closest('.ch-list'); if (who.length && ch.stick && list) list.scrollTop = list.scrollHeight; // 0.99.100 เป็นฟองท้ายแชท (เดิมเป็นแถบบังข้อความล่าสุด)
}

/* ---------------------------------------------------------------- ช่องพิมพ์ */
function composer(keep) {
  const c = curChan(), v = ctx.view();
  if (!c) return h('div.ch-compose.off');
  if (v.room.muted_until) return h('div.ch-compose.off', h('p', tr`ถูกปิดสิทธิ์โพสต์ชั่วคราว ยังอ่านและกดอีโมจิได้`));
  const ta = keep || h('textarea', { id: 'ch-in', rows: 1, maxlength: 2000, enterkeyhint: 'send', 'aria-label': tr`พิมพ์ข้อความ` });
  if (!keep) ta.value = draftOf(c.id);
  const card = cardNow();
  ta.placeholder = ch.edit ? tr`แก้ข้อความ` : ch.ask ? tr`ข้อไหน ติดตรงไหน…` : card ? tr`ตอบกลับ…` : tr`ข้อความ…`;
  const pop = h('div.ch-mention', { hidden: true });
  const cnt = ta._cnt ||= counter(ta); // ช่องเดิมถูกใช้ต่อหลังวาดใหม่ → ใช้ตัวนับเดิม
  const fit = () => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 132) + 'px'; cnt.paint(); };
  let typedAt = 0;
  ta.oninput = () => {
    fit(); mentionPop(ta, pop); sendBtn.disabled = !ta.value.trim() && !ch.shots.length;
    if (!ch.edit && ta.value && Date.now() - typedAt > 3e3) { typedAt = Date.now(); ctx.live()?.cast('typing', { ch: ch.cur, id: me() }); }
  };
  ta.onkeydown = e => {
    if (!pop.hidden && (e.key === 'Enter' || e.key === 'Tab')) { const b = pop.querySelector('button'); if (b) { e.preventDefault(); b.click(); return; } }
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(ta); }
    if (e.key === 'Escape' && !pop.hidden) { e.stopPropagation(); pop.hidden = true; return; }
    if (e.key === 'Escape' && (ch.reply || ch.edit || ch.ask)) { e.stopPropagation(); ch.reply = ch.edit = null; ch.ask = false; if (ta.dataset.edit) ta.value = ''; delete ta.dataset.edit; draw(); }
  };
  const sendBtn = h('button.ch-send', { id: 'ch-send', type: 'button', 'aria-label': ch.edit ? tr`บันทึก` : trc('send', 'ส่ง'), html: ch.edit ? ic('check') : SEND, onclick: () => send(ta) });
  sendBtn.disabled = !ta.value.trim() && !ch.shots.length;
  const bar = ch.edit ? h('div.ch-bar', h('span', h('b', tr`กำลังแก้ข้อความ`)), h('button', { 'aria-label': tr`ยกเลิกแก้ไข`, html: ic('close'), onclick: () => { ch.edit = null; ta.value = ''; delete ta.dataset.edit; draw(); } }))
    : ch.ask ? h('div.ch-bar.ask', h('span', h('b', tr`กำลังถาม`)), h('button', { 'aria-label': tr`ยกเลิกถาม`, html: ic('close'), onclick: () => { ch.ask = false; if (/^(ข้อ|Question)\s*$/.test(ta.value)) ta.value = ''; draw(); } }))
    : ch.reply ? h('div.ch-bar', h('span', h('b', trc('to', 'ตอบ') + ' ', h('em', nameOf(ch.reply.by))), h('small', ch.reply.body || tr`รูป`)), h('button', { 'aria-label': tr`ยกเลิกตอบกลับ`, html: ic('close'), onclick: () => { ch.reply = null; draw(); } }))
    : '';
  const shot = ch.shots.length && !ch.edit ? h('div.ch-shots', { role: 'group', 'aria-label': tr`รูปที่จะส่ง` }, ch.shots.map(x => h('div.ch-shot', h('img', { src: x.url, alt: '' }), h('button', { type: 'button', 'aria-label': tr`เอารูปออก`, html: ic('close'), onclick: () => { ch.shots = ch.shots.filter(y => y !== x); draw(); } }))),
    ch.shots.length < MAX_SHOTS ? h('button.ch-shadd', { type: 'button', 'aria-label': tr`เพิ่มรูปอีก`, html: ic('plus'), onclick: () => addPhoto(false) }) : '') : '';
  requestAnimationFrame(fit);
  const chips = card && !ch.edit && !ch.ask ? quickChips(card, ta) : '';
  return h('div.ch-compose', pop, chips, bar, shot, cnt,
    h('div.ch-inrow',
      ch.edit ? '' : h('button.ch-plus', { type: 'button', id: 'ch-cam', 'aria-label': tr`ถ่ายรูป`, html: ic('camera'), onclick: () => addPhoto(true) }),
      ta, sendBtn,
      ch.edit ? '' : h('button.ch-gal', { type: 'button', id: 'ch-gal', 'aria-label': trc('act', 'ส่งรูป'), html: ic('img'), onclick: () => addPhoto(false) }),
      ch.edit ? '' : h('button.ch-like', { type: 'button', 'aria-label': tr`ส่งหัวใจ`, html: HEART, onclick: () => { ta.value = '❤️'; send(ta); } })));
}
function mentionPop(ta, pop) {
  const before = ta.value.slice(0, ta.selectionStart), m = before.match(/(^|\s)@([^\s@]*)$/);
  if (!m) { pop.hidden = true; return; }
  const q = m[2].toLowerCase(), list = ctx.view().members.filter(x => !x.me && x.name.toLowerCase().includes(q)).slice(0, 6);
  if (!list.length) { pop.hidden = true; return; }
  pop.hidden = false;
  put(pop, list.map(x => h('button', { type: 'button', onmousedown: e => e.preventDefault(), onclick: () => {
    const start = before.length - m[2].length - 1, ins = '@' + x.name + ' ';
    ta.value = ta.value.slice(0, start) + ins + ta.value.slice(ta.selectionStart);
    ta.selectionStart = ta.selectionEnd = start + ins.length; pop.hidden = true; ta.focus(); ta.oninput();
  } }, ctx.face(x, 26, false), h('b', x.name))));
}
/** ถ่ายรูป (กล้องของแอป) หรือเลือกจากคลังได้หลายรูป */
async function addPhoto(camera) {
  const room = ch.room, got = [camera ? await (await import('./camera.js')).liveCamera({ many: true }) : await pickImages()].flat().filter(Boolean);
  const files = got.slice(0, MAX_SHOTS - ch.shots.length); let bad = '';
  if (got.length > files.length) toast(tr`ส่งได้ครั้งละ ${MAX_SHOTS} รูป`);
  for (const f of files) {
    try { const p = await prepareImage(f, { withThumbnail: true }); if (room !== ch.room) return; ch.shots.push({ blob: p.blob, small: p.thumbnail, url: p.url }); }
    catch (e) { bad = e.message || tr`เปิดรูปนี้ไม่ได้`; }
  }
  if (bad) toast(bad);
  if (files.length) draw('bottom');
}
/** ปุ่มถาม/ตอบสำเร็จรูปของการ์ดงาน — แตะเดียว */
function quickChips(card, ta) {
  const chip = (label, cls, fn) => h('button.ch-chip' + cls, { type: 'button', onclick: fn }, label);
  return h('div.ch-chips', { role: 'group', 'aria-label': tr`ถามตอบเร็ว` },
    chip(tr`ถามข้อ…`, '.y', () => { ch.ask = true; ch.reply = null; if (!ta.value.trim()) ta.value = tr`ข้อ `; draw(); const t = ch.el?.querySelector('#ch-in'); t?.focus(); if (t) t.selectionStart = t.selectionEnd = t.value.length; }),
    chip(tr`ขอดูรูปหน่อย`, '', () => quickSend(tr`ใครมีรูปงานนี้ ขอดูหน่อย`, true)),
    chip(tr`ส่งวันไหน?`, '', () => quickSend(tr`ส่งวันไหนนะ`)),
    chip(tr`ใครว่างติว?`, '', () => quickSend(tr`ใครว่างติวงานนี้ด้วยกันบ้าง`)),
    card.status !== 'done' ? chip(tr`เสร็จแล้ว`, '.g', async () => { if (await ctx.setDone(card)) quickSend(tr`ทำเสร็จแล้ว`); }) : '');
}
function quickSend(text, q = false) {
  const msg = { id: 'tmp-' + Date.now().toString(36), by: me(), at: new Date().toISOString(), body: text, q, reactions: [], mentions: [], pending: true, chan: ch.cur };
  ch.msgs.set(ch.cur, [...(ch.msgs.get(ch.cur) || []), msg]); ch.stick = true; ch.newId = null; draw('bottom'); deliver(msg);
}
const mentionsIn = text => ctx.view().members.filter(m => !m.me && text.includes('@' + m.name)).map(m => m.id);
async function send(ta) {
  const text = ta.value.trim();
  if (ch.edit) {
    const m = ch.edit; if (!text && !m.photo) return;
    try { await cloud().rpc('room_chat_edit', { p_msg: m.id, p_body: text }); Object.assign(now(m), { body: text, edited: true }); cast(); }
    catch (e) { return toast(e.offline ? tr`ต่อเน็ตก่อนนะ แล้วลองอีกครั้ง` : e.message || tr`แก้ไม่สำเร็จ`); }
    ch.edit = null; ta.value = ''; delete ta.dataset.edit; draw(); return;
  }
  if (!text && !ch.shots.length) return;
  if (!await ensureTerms()) return; // 0.41 คนเดิมที่ยังไม่ได้ยอมรับข้อตกลง
  // หลายรูป = ข้อความละรูป (เซิร์ฟเวอร์เก็บข้อความละรูป) → ขึ้นเป็นอัลบั้ม แล้วคำที่พิมพ์ตามมาอีกข้อความ · รูปเดียว = คำอยู่ในฟองเดียวกับรูป · ที่ตอบกลับไปกับข้อความแรก
  const shots = ch.shots.length > 1 && text ? [...ch.shots, null] : ch.shots.length ? ch.shots : [null], end = shots.length - 1, t0 = Date.now(), reply = ch.reply && { id: ch.reply.id, by: ch.reply.by, body: ch.reply.body, photo: !!ch.reply.photo };
  const msgs = shots.map((shot, i) => ({ id: 'tmp-' + t0.toString(36) + '-' + i, by: me(), at: new Date(t0 + i).toISOString(), body: i === end ? text : '', photo: shot ? 'local' : null, local: shot?.url, shot,
    reply: i ? null : reply, mentions: i === end ? mentionsIn(text) : [], q: i === end && ch.ask, reactions: [], pending: true, chan: ch.cur }));
  ch.msgs.set(ch.cur, [...(ch.msgs.get(ch.cur) || []), ...msgs]);
  ta.value = ''; ch.drafts.delete(draftKey(ch.cur)); ch.reply = null; ch.shots = []; ch.ask = false; ch.stick = true; ch.newId = null;
  draw('bottom'); ta.focus();
  deliverAll(msgs);
}
/** ส่งทีละข้อความตามลำดับ · อันไหนไม่ผ่าน = ที่เหลือรอให้แตะส่งใหม่ (แตะอันเดียว ส่งต่อให้ทั้งชุด) */
async function deliverAll(msgs) {
  msgs.forEach(x => { x.batch = msgs; x.failed = false; });
  for (const m of msgs) {
    await deliver(m);
    if (m.failed) { msgs.slice(msgs.indexOf(m) + 1).forEach(x => { x.failed = true; }); if (ch.open) draw(); break; }
  }
}
/** 0.99.27 ข้อความเดิมในรายการล่าสุด — ระหว่างแก้/ถามยืนยัน รายการอาจโหลดใหม่แล้ว (เดิมแก้ตัวเก่า จอยังโชว์ข้อความเดิม) */
const now = m => (ch.msgs.get(ch.cur) || []).find(x => x.id === m.id) || m;
async function deliver(msg) {
  msg.failed = false;
  try {
    let photo = null;
    if (msg.shot) { photo = msg.uploaded ||= await cloud().uploadRoomPhoto(ch.room, msg.shot.blob, msg.shot.small); pics.set(photo + '#s', Promise.resolve(msg.local)); pics.set(photo, Promise.resolve(msg.local)); }
    const out = await cloud().rpc('room_chat_send', { p_channel: msg.chan, p_body: msg.body, p_photo: photo, p_reply: msg.reply?.id || null, p_mentions: msg.mentions, p_q: !!msg.q });
    if (out?.id) ch.shown.add(out.id);
    const list = ch.msgs.get(msg.chan) || [];
    ch.msgs.set(msg.chan, list.some(x => x.id === out?.id) ? list.filter(x => x !== msg) : list.map(x => x === msg ? { ...out, local: msg.local } : x));
    ctx.live()?.cast('chat', { ch: msg.chan });
    const c = ch.chans?.find(x => x.id === msg.chan); if (c) c.last = { by: me(), body: msg.body, photo: !!photo, at: out?.at || msg.at };
  } catch (e) {
    msg.failed = true;
    toast(e.offline ? tr`ส่งไม่ได้ ต่อเน็ตก่อนนะ` : e.message || tr`ส่งไม่สำเร็จ`);
    if (!e.offline && e.status && e.status < 500) { const list = ch.msgs.get(msg.chan) || []; ch.msgs.set(msg.chan, list.filter(x => x !== msg)); } // ถูกปฏิเสธ (ช่องล็อก/ปิดสิทธิ์) = ไม่ต้องค้าง
  }
  if (ch.open && msg.chan === ch.cur) draw();
}
const retry = m => { const all = (m.batch || [m]).filter(x => x.failed); const p = deliverAll(all); draw(); return p; };

/* ---------------------------------------------------------------- เมนูข้อความ */
/** 0.53.27 กดค้าง/แตะ = เมนูแบบแอปแชท: พื้นหลังมัว · ฟองที่เลือกลอยอยู่ที่เดิม · แถบอีโมจิด้านบน · รายการคำสั่งด้านล่าง
 *  (เดิมเป็นกล่องล่างเต็มความกว้าง) · ปิด: แตะพื้นหลัง · Esc · ปุ่มย้อนกลับ */
let menu = null;
onBack(() => { if (!menu) return false; closeMenu(true); return true; });
function closeMenu(fromPop = false) {
  if (!menu) return;
  const el = menu; menu = null;
  el.classList.remove('show'); setTimeout(() => el.remove(), 180);
  document.removeEventListener('keydown', menuKey, true);
  if (!fromPop) dropBack('chatmenu');
  el._from?.focus?.({ preventScroll: true });
}
const menuKey = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeMenu(); } };
function actions(m) {
  if (m.deleted || !ch.el || menu) return;
  const mine = m.by === me(), mod = isMod();
  const list = ch.msgs.get(ch.cur) || [];
  const openQ = !m.q && list.filter(q => q.q && !q.deleted && !q.best && q.by !== m.by && Date.parse(q.at) < Date.parse(m.at) && (q.by === me() || mod)).at(-1);
  const myBest = m.q && m.best && (mine || mod);
  const run = fn => () => { closeMenu(); setTimeout(fn, 60); };
  const item = (label, icon, fn, cls = '') => h('button.ch-mi' + cls, { type: 'button', role: 'menuitem', onclick: run(fn) }, h('span', label), h('i', { html: icon === 'copy' ? COPY : icon === 'reply' ? REPLY : ic(icon), 'aria-hidden': 'true' }));
  const items = [
    openQ ? item(tr`เลือกเป็นคำตอบ`, 'check', () => best(openQ, m), '.good') : '',
    myBest ? item(tr`ยกเลิกคำตอบที่เลือก`, 'reset', () => best(m, null)) : '',
    item(tr`ตอบกลับ`, 'reply', () => { ch.reply = m; ch.edit = null; draw(); ch.el?.querySelector('#ch-in')?.focus(); }),
    m.body ? item(tr`คัดลอก`, 'copy', async () => { try { await navigator.clipboard.writeText(m.body); toast(tr`คัดลอกแล้ว`); } catch { toast(tr`คัดลอกไม่ได้`); } }) : '',
    // 0.65 ข้อความที่เพื่อนบอกว่าครูสั่งอะไร → เปิดกล่องพิมพ์งานพร้อมข้อความนี้ · AI แยกงาน เติมวิชา วันส่ง รายละเอียดให้ (ออฟไลน์ = ตัวแกะในเครื่อง)
    m.body?.trim().length >= 3 ? item(tr`เพิ่มเป็นงาน`, 'plus', async () => { const { addTask } = await import('./add.js'); addTask('text', m.body.trim(), { ai: true }); }) : '',
    mine ? item(tr`แก้ไข`, 'edit', () => { ch.edit = m; ch.reply = null; draw(); const ta = ch.el?.querySelector('#ch-in'); if (ta) { ta.value = m.body || ''; ta.dataset.edit = '1'; ta.focus(); ta.oninput(); } }) : '',
    mine || mod ? item(mine ? tr`ยกเลิกการส่ง` : tr`ลบข้อความ (ผู้ดูแล)`, 'trash', () => remove(m), '.danger') : '',
    !mine && m.by ? item(tr`รายงาน`, 'flag', () => reportSheet({ kind: 'message', id: m.id, who: { id: m.by, name: nameOf(m.by) }, onDone: r => { if (r?.hidden) loadMsgs(); } }), '.danger') : '',
    !mine && m.by ? item(tr`บล็อก ${nameOf(m.by)}`, 'block', () => setBlock({ id: m.by, name: nameOf(m.by) }, true), '.danger') : '',
  ].filter(Boolean);
  const pick = (e, btn) => {
    const from = btn?.querySelector('.emj')?.getBoundingClientRect(), had = (m.reactions || []).find(r => r.e === e)?.me;
    closeMenu();
    react(m, e, !had);
    if (!had) requestAnimationFrame(() => flyTo(m, e, from)); // รอแชทเลื่อนเข้าที่ก่อน (วาดใหม่แล้วเลื่อนลงล่างในเฟรมถัดไป) ค่อยวัดตำแหน่งเม็ด
  };
  const bar = h('div.ch-mbar', { role: 'group', 'aria-label': tr`ส่งอีโมจิ` }, QUICK.map(e => h('button', { type: 'button', 'aria-label': trc('send', 'ส่ง') + ' ' + e, 'aria-pressed': String(!!(m.reactions || []).find(r => r.e === e && r.me)), onclick: ev => pick(e, ev.currentTarget) }, emj(e))),
    h('button.ch-mmore', { type: 'button', 'aria-label': tr`อีโมจิอื่น`, html: ic('plus'), onclick: run(() => emojiSheet(m)) }));
  const card = h('div.ch-mlist', { role: 'menu', 'aria-label': tr`คำสั่งของข้อความ` }, h('small.ch-mtime', (m.edited ? tr`แก้ไขแล้ว · ` : '') + dayLabel(new Date(m.at)) + ' ' + hm(new Date(m.at))), items);
  // ฟองที่เลือก: สำเนาวางทับตำแหน่งเดิม (เลื่อนขึ้น/ลงถ้าแถบอีโมจิหรือรายการคำสั่งล้นจอ)
  const src = ch.el.querySelector(`.ch-msg[data-id="${CSS.escape(String(m.id))}"] .ch-bub`); if (!src) return;
  const r = src.getBoundingClientRect(), vh = innerHeight, vw = innerWidth;
  const ghost = src.cloneNode(true); ghost.classList.add('ch-ghost'); ghost.querySelectorAll('button, a').forEach(b => b.setAttribute('tabindex', '-1'));
  const gwrap = h('div.ch-gwrap'); gwrap.className = src.closest('.ch-msg').className + ' ch-gwrap'; gwrap.append(ghost); // สีฟองตามแบบข้อความเดิม (ของฉัน/ของเพื่อน/คำถาม)
  const wrap = h('div.ch-mwrap' + (mine ? '.mine' : ''), bar, gwrap, card);
  menu = h('div.ch-menu', { role: 'dialog', 'aria-modal': 'true', 'aria-label': tr`เมนูข้อความ`, onclick: e => { if (e.target === menu || e.target === wrap) closeMenu(); } }, h('div.ch-mscrim', { 'aria-hidden': 'true' }), wrap);
  menu._from = document.activeElement;
  ch.el.append(menu);
  const barH = bar.offsetHeight + 10, cardH = card.offsetHeight + 10, gh = Math.min(r.height, vh * .42);
  ghost.style.width = r.width + 'px'; ghost.style.maxHeight = gh + 'px';
  const safeTop = 16 + (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-t')) || 0);
  let top = r.top - barH;
  top = Math.min(top, vh - 16 - (barH + gh + cardH)); top = Math.max(top, safeTop);
  wrap.style.top = top + 'px';
  const edge = Math.max(8, mine ? vw - r.right : r.left); wrap.style[mine ? 'right' : 'left'] = edge + 'px'; wrap.style.maxWidth = vw - edge - 8 + 'px'; // 0.57.29 จอแคบ: แถบอิโมจิไม่ล้นขอบ
  pushBack({ chatmenu: 1 });
  document.addEventListener('keydown', menuKey, true);
  navigator.vibrate?.(8);
  requestAnimationFrame(() => { menu?.classList.add('show'); bar.querySelector('button')?.focus({ preventScroll: true, focusVisible: false }); });
}
/** 0.99.100 อีโมจิอื่นนอกแถบ */
function emojiSheet(m) {
  const mineOf = e => !!(m.reactions || []).find(r => r.e === e && r.me);
  openModal({ title: tr`เลือกอีโมจิ`, body: h('div.ch-emos', [...QUICK, ...MORE].map(e => h('button', { type: 'button', 'aria-label': trc('send', 'ส่ง') + ' ' + e, 'aria-pressed': String(mineOf(e)),
    onclick: () => { const x = now(m), had = mineOf(e); closeModal(); react(x, e, !had); } }, emj(e)))) });
}
async function best(q, a) {
  const was = q.best; q.best = a?.id || null; draw();
  try { await cloud().rpc('room_chat_best', { p_q: q.id, p_answer: a?.id || null }); cast(); toast(a ? tr`เลือกคำตอบแล้ว อย่าลืมขอบคุณเพื่อนนะ` : tr`ยกเลิกแล้ว`); loadChans(); }
  catch (e) { q.best = was; draw(); toast(e.offline ? tr`ต่อเน็ตก่อนนะ` : e.message || tr`ทำไม่สำเร็จ`); }
}
async function react(m, e, on) {
  const list = m.reactions ||= [], x = list.find(r => r.e === e);
  if (on) { if (x) { x.n++; x.me = true; } else list.push({ e, n: 1, me: true }); }
  else if (x) { x.n--; x.me = false; if (x.n <= 0) list.splice(list.indexOf(x), 1); }
  draw();
  try { await cloud().rpc('room_chat_react', { p_msg: m.id, p_emoji: e, p_on: on }); cast(); }
  catch (err) { toast(err.offline ? tr`ต่อเน็ตก่อนนะ` : err.message || tr`ทำไม่สำเร็จ`); loadMsgs(); }
}
async function remove(m) {
  if (!await confirmBox({ title: tr`ลบข้อความนี้?`, body: m.by === me() ? tr`ทุกคนในห้องจะเห็นว่า "ข้อความถูกลบ"` : tr`ลบข้อความของ ${nameOf(m.by)} · ทุกคนจะเห็นว่า "ข้อความถูกลบ"`, ok: tr`ลบ`, danger: true })) return;
  try { await cloud().rpc('room_chat_delete', { p_msg: m.id }); Object.assign(now(m), { deleted: true, body: null, photo: null, reactions: [] }); cast(); draw(); toast(tr`ลบแล้ว`); }
  catch (e) { toast(e.offline ? tr`ต่อเน็ตก่อนนะ` : e.message || tr`ลบไม่สำเร็จ`); }
}

export const chatOpen = () => ch.open;
/** 0.67.2 หน้าห้องวาดใหม่ (ส่งแล้ว/รูปโหลดเสร็จ) → หน้าโพสต์ที่เปิดค้างอยู่วาดตามด้วย */
export const redrawChat = () => { if (ch.open) draw(); };
