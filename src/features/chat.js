// แชทของห้อง (0.35) — เจ้าของ: "เอาแบบเดิมที่มีอยู่ แค่เพิ่มการคุยกันได้ทุกอย่างเหมือน discord"
//   หน้าห้องเหมือนเดิมทุกอย่าง + แถว "แชทของห้อง" ใต้หน้าเพื่อน → แตะแล้วเปิดแชทเต็มจอ
//   ทำได้แบบ Discord แต่หน้าตาเป็นของ SABAii (เจ้าของ: Discord ตรง ๆ "เหมือนเกิ้น"): หัวข้อคุยเป็นแท็บชิป (ทั่วไป · การบ้าน · ประกาศ 📢)
//   · ฟองข้อความ (ของฉันขวาสีฟ้า) · ตอบกลับ · @แท็กเพื่อน
//   คุยใต้การ์ดงาน (เลือก A จาก mockups/sabaii-room-talk.html): การ์ดแต่ละใบมีที่คุยของมันเอง · ❓ คำถาม + ✓ คำตอบที่ใช้ได้
//   · ปุ่มถามสำเร็จรูป 1 แตะ · ถาม "ส่งวันไหน/ใครเสร็จ" → แอปตอบจากการ์ดให้เอง
//   · อีโมจิใต้ข้อความ · ส่งรูป · แก้ไข/ลบ · "… กำลังพิมพ์" · เลขยังไม่อ่าน + เลข @ ถึงฉัน · หัวห้อง/ผู้ดูแลลบข้อความใครก็ได้ เพิ่ม/แก้ช่องได้
//   หลังบ้าน: supabase/migrations/20261202_0014_room_chat.sql (room_chat_* · room_channel_*) · ส่งสดผ่านช่องเดียวกับห้อง (data/live.js: broadcast "chat" / "typing")
import { h, ic, icon, put, overSkel, toast, openModal, closeModal, modalNow, confirmBox, pushBack, dropBack, onBack, skeleton, bone, dots, busy, whileBusy, pageSkeleton, netFail, onNet, counter, enterPress, inlineCheck, floatLabel } from '../ui/kit.js';
import { smallPhoto } from '../data/cloud.js';
import { pickImage, prepareImage } from './images.js';
import { viewPhoto } from './add.js';
import { reportSheet, setBlock, isBlocked, loadBlocks, onBlocks, ensureTerms } from './safety.js';

// 0.53.28 เจ้าของ: "ทำให้เป็นอีโมจิที่ใช้จริง อีโมจิพื้นฐาน" → อีโมจิจริงของเครื่อง (ชุดพื้นฐานแบบแอปแชท 6 ตัว + 🔥 🙏) แทนไอคอนเส้นของแอป
//   ค่าที่เก็บเป็นอีโมจิอยู่แล้ว (ของเก่าเช่น ✅ ยังโชว์ได้เป็นตัวอีโมจิ)
const QUICK = ['❤️', '😂', '😮', '😢', '😡', '👍', '🔥', '🙏'];
const emj = e => h('span.emj', { 'aria-hidden': 'true' }, e); // 0.57.29 เจ้าของ: "อโมจิของจริง" → อิโมจิของเครื่อง (0.57.7 เคยเป็นไอคอนของแอป)
const GROUP_MS = 5 * 60e3;
const GAP_MS = 60 * 60e3; // 0.53.23 ห่างกันเกินชั่วโมง = ขึ้นเวลากลางจอใหม่ // ข้อความของคนเดียวกันห่างกันไม่เกิน 5 นาที = ก้อนเดียว
let ctx = null; // { cloud, live, view, face, myRole, roles, rerender }
const ch = { card: null, ask: false, room: null, chans: null, cur: null, box: null, held: '', next: '', miss: 0, shown: new Set(), freshAt: new Map(), rxAt: new Map(), animOK: false, msgs: new Map(), reads: new Map(), more: new Map(), typing: new Map(), reply: null, edit: null, shot: null, err: '', open: false, el: null, stick: true };
const cloud = () => ctx.cloud();
const me = () => cloud()?.user()?.id;
const isMod = () => ['head', 'mod'].includes(ctx.myRole());
const curChan = () => ch.chans?.find(c => c.id === ch.cur) || null;
const member = id => ctx.view()?.members.find(m => m.id === id) || { id: id || 'gone', name: id ? 'คนที่ออกจากห้องแล้ว' : 'บัญชีที่ลบแล้ว', role: 'member' };
const nameOf = id => id === me() ? 'ฉัน' : member(id).name;
const roleOf = m => m.role || (m.head ? 'head' : 'member');
/* 0.42 ยศเลือกได้ว่าใครพิมพ์ในหัวข้อไหนได้ (supabase/migrations/20261203_0020_room_theme_post_role.sql · room_channel_post_role)
   all ทุกคน · scribe คนจดขึ้นไป · mod ผู้ดูแลขึ้นไป · head หัวห้องเท่านั้น — ทุกคนยังอ่านและกดอีโมจิได้ · หัวข้อของการ์ดงาน = ทุกคน */
const RANK = { member: 0, scribe: 1, mod: 2, head: 3 }, NEED = { all: 0, scribe: 1, mod: 2, head: 3 };
const POST = { all: ['chat', 'ทุกคน'], scribe: ['edit', 'คนจดขึ้นไป'], mod: ['shield', 'ผู้ดูแลขึ้นไป'], head: ['crown', 'หัวห้องเท่านั้น'] }; // [0] = ชื่อไอคอน
const postOf = c => c?.card ? 'all' : POST[c?.post_role] ? c.post_role : c?.locked ? 'mod' : 'all';
const canPost = c => (RANK[ctx.myRole()] ?? 0) >= NEED[postOf(c)];
/** ชื่อยศตามประเภทห้อง (ชมรม: ทีมงาน ฯลฯ) จาก room.js */
const roleWord = r => ctx.roles?.[r]?.[1] || { head: 'หัวห้อง', mod: 'ผู้ดูแล', scribe: 'คนจด' }[r];
const postLabel = k => k === 'all' ? 'ทุกคน' : k === 'head' ? `${roleWord('head')}เท่านั้น` : `${roleWord(k)}ขึ้นไป`;

/** room.js เรียกตอนโหลดห้องเสร็จ — เปลี่ยนห้อง = ล้างของห้องเดิม */
export function attachChat(c) {
  ctx = c;
  const rid = ctx.view()?.room.id;
  if (rid !== ch.room) {
    if (ch.open) closeChat();
    const unsent = new Map([...ch.msgs].map(([k, l]) => [k, l.filter(m => m.pending)]).filter(([, l]) => l.length)); // ข้อความที่ยังส่งไม่ออกของห้องเดิม กลับมาแล้วยังกดส่งใหม่ได้
    Object.assign(ch, { room: rid, chans: null, cur: null, msgs: unsent, reads: new Map(), more: new Map(), typing: new Map(), reply: null, edit: null, shot: null, err: '' });
  }
  loadChans();
  loadBlocks();
}
/** 0.73.0 แตะสลับห้อง: หน้าห้องเปลี่ยนทันทีจากของที่จำไว้ แต่แชทเพิ่งเปลี่ยนตามตอนโหลดเสร็จ → เปิดแชทระหว่างนั้นได้แชทห้องเดิม ส่งข้อความผิดห้อง · เรียกก่อนเปิด/ส่งทุกครั้ง */
const syncRoom = () => { if (ctx?.view() && ctx.view().room.id !== ch.room) attachChat(ctx); };
const sameRoom = () => ctx?.view()?.room.id === ch.room;
/* 0.73.0 สิ่งที่ค้างในช่องพิมพ์เป็นของหัวข้อนั้น (ข้อความ · รูปที่แนบ · ตอบใคร · กำลังถาม) — เดิมมีช่องเดียวใช้ร่วมกันทั้งแอป:
   สลับหัวข้อแล้วรูป/ข้อความตามไปโผล่อีกที่ · ปิดแชทแล้วหาย · ch.box = ของในช่องตอนนี้เป็นของหัวข้อไหน */
const drafts = new Map();
const boxEl = () => ch.el?.querySelector('#ch-in') || null;
function stow() {
  const id = ch.box; if (!id) return;
  const ta = boxEl(); if (ta?.dataset.edit) ch.reply = ch.heldReply || null;
  const text = ta ? (ta.dataset.edit ? ch.held || '' : ta.value) : ch.next || ''; // กำลังแก้ข้อความเก่าอยู่ = เก็บของที่พิมพ์ค้างไว้ก่อนกดแก้
  if (text.trim() || ch.shot) drafts.set(id, { text, shot: ch.shot, reply: ch.reply, ask: ch.ask }); else drafts.delete(id);
  ch.box = null; ch.shot = ch.reply = ch.edit = null; ch.ask = false; ch.held = ch.next = ''; ch.heldReply = null;
}
function unstow(id) {
  const d = drafts.get(id) || {}, ta = boxEl();
  ch.box = id; ch.shot = d.shot || null; ch.reply = d.reply || null; ch.ask = !!d.ask; ch.edit = null; ch.held = ''; ch.next = d.text || '';
  if (ta) { ta.value = ch.next; delete ta.dataset.edit; ch.next = ''; }
}
/** จบการแก้ข้อความเก่า → ของที่พิมพ์ค้างไว้ก่อนแก้กลับมา */
function endEdit(ta = boxEl()) { ch.edit = null; if (ta?.dataset.edit) { ta.value = ch.held || ''; delete ta.dataset.edit; ch.reply = ch.heldReply || null; } ch.held = ''; ch.heldReply = null; }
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
    if (!ch.cur || !list.some(c => c.id === ch.cur)) {
      // เปิดที่คุยใต้งานที่เพิ่งสร้าง แต่รายการนี้ขอไว้ก่อนหน้า = ยังไม่มีชื่อมัน → ขอใหม่ ไม่เด้งไปหัวข้อทั่วไป (เดิมพิมพ์ใต้งานแล้วไปโผล่ในทั่วไป)
      if (ch.open && ch.card && ch.cur) { if (++ch.miss <= 3) { setTimeout(loadChans, 300 * ch.miss); ctx.rerender(); return; } closeChat(); toast('โพสต์นี้ไม่อยู่ในห้องแล้ว'); }
      ch.cur = list.find(c => !c.card)?.id || null;
    }
    ch.miss = 0;
    if (ch.open) { const c = curChan(); if (c) c.unread = c.mention = 0; draw(); }
    ctx.rerender();
  } catch (e) { if (rid !== ch.room) return; ch.off = !!e.offline; ch.retry = !!e.retryable; ch.err = e.offline ? 'ออฟไลน์อยู่' : e.message || 'โหลดแชทไม่ได้'; if (ch.open) draw(); }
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
    ch.err = ''; ch.off = false;
  } catch (e) { ch.off = !!e.offline; ch.retry = !!e.retryable; ch.err = e.offline ? 'ออฟไลน์อยู่ ต่อเน็ตแล้วแชทจะโหลดเอง' : e.message || 'โหลดแชทไม่ได้'; }
  if (ch.open && id === ch.cur) draw(older ? 'keep' : undefined);
}
function markRead(id = ch.cur) {
  const c = ch.chans?.find(x => x.id === id);
  if (c) c.unread = c.mention = 0;
  cloud().rpc('room_chat_read', { p_channel: id }).then(() => {
    if (Date.now() - readCastAt > 3e3) { readCastAt = Date.now(); ctx.live()?.cast('read', { ch: id }); } // 0.53.26 บอกเพื่อนว่าอ่านแล้ว (เพื่อนไปถามเซิร์ฟเวอร์เอง ไม่เชื่อค่าที่ส่งมา)
  }).catch(() => {});
  ctx.rerender();
}
/** 0.53.26 อ่านแล้ว: เพื่อนแต่ละคนอ่านถึงเมื่อไร (ต่อช่อง) · เซิร์ฟเวอร์ยังไม่มีฟังก์ชันนี้ (ยังไม่ลง migration 0023) = ไม่โชว์ ยังเห็น "ส่งแล้ว" */
let readsOff = false, readsT = 0, readCastAt = 0;
async function loadReads(id = ch.cur) {
  if (!id || readsOff || !ch.open) return;
  try {
    const list = await cloud().rpc('room_chat_reads', { p_channel: id });
    if (!Array.isArray(list)) return;
    const next = new Map(list.map(r => [r.user, Date.parse(r.at)])), prev = ch.reads.get(id);
    ch.reads.set(id, next);
    const same = prev && prev.size === next.size && [...next].every(([u, t]) => prev.get(u) === t);
    if (!same && ch.open && id === ch.cur) draw();
  } catch (e) { if (e.status === 404 || e.code === 'PGRST202') readsOff = true; }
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
  if (event === 'read') { if (here) { clearTimeout(readsT); readsT = setTimeout(() => loadReads(ch.cur), 500); } return; }
  if (event !== 'chat') return;
  for (const [id, t] of ch.typing) if (has(t.ch)) ch.typing.delete(id);
  if (here) { loadMsgs(ch.cur).then(() => { markRead(); loadReads(); }); }
  clearTimeout(castT); castT = setTimeout(loadChans, here ? 1500 : 300);
}

/* ---------------------------------------------------------------- แถวในหน้าห้อง */
/** แถว "แชทของห้อง" ใต้หน้าเพื่อน: ข้อความล่าสุด + เลขยังไม่อ่าน (เลข @ ถึงฉัน = สีแดง) */
export function chatRow() {
  if (!ctx || !ch.chans || !sameRoom()) return '';
  const room = ch.chans.filter(c => !c.card);
  const unread = room.reduce((a, c) => a + (c.unread || 0), 0), at = room.reduce((a, c) => a + (c.mention || 0), 0);
  const last = room.map(c => c.last && { ...c.last, chan: c.name }).filter(Boolean).sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0];
  const line = last ? `${nameOf(last.by)}: ${last.body || (last.photo ? 'ส่งรูป' : '')}` : 'ยังไม่มีใครคุย · ทักเพื่อนเป็นคนแรก';
  return h('button.ch-row' + (unread ? '.new' : ''), { id: 'ch-open', onclick: () => openChat(), 'aria-label': `แชทของห้อง${unread ? ` · ยังไม่อ่าน ${unread}` : ''}${at ? ` · มีคนแท็กคุณ ${at}` : ''}` },
    h('span.ch-ico', { html: BUBBLE }),
    h('span.ch-rt', h('b', 'แชทของห้อง', last ? h('small', '· ' + last.chan) : ''), h('small', line)),
    at ? h('b.ch-badge.at', '@' + (at > 1 ? at : '')) : unread ? h('b.ch-badge', String(Math.min(unread, 99))) : h('span.chev', { html: ic('right') }));
}
/** บรรทัดใต้การ์ดงานในหน้าห้อง: มีคำถามรอคำตอบ (เหลือง) / ข้อความล่าสุด + เลขยังไม่อ่าน · ยังไม่มีใครคุย = ไม่แสดง (ไม่รก) */
/** 0.36 ปุ่ม "แชท" ในแถวทางลัดของห้อง: ยังไม่อ่านกี่ข้อความ · มีคนแท็กไหม · ข้อความล่าสุดสั้น ๆ */
export function chatInfo() {
  if (!ctx || !ch.chans || !sameRoom()) return null; // เพิ่งสลับห้อง เลขของห้องเดิมไม่ใช่ของห้องนี้
  const room = ch.chans.filter(c => !c.card);
  const last = room.map(c => c.last).filter(Boolean).sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0];
  return { unread: room.reduce((a, c) => a + (c.unread || 0), 0), at: room.reduce((a, c) => a + (c.mention || 0), 0), line: last ? `${nameOf(last.by)}: ${last.body || (last.photo ? 'ส่งรูป' : '')}` : '' };
}
/** ที่คุยของการ์ดงาน (ไม่มี = null) · 0.67.1 ตัวเลขบนไอคอนคุยในฟีด */
export const cardTalk = id => ch.chans?.find(x => x.card === id) || null;
export function talkLine(card, dark = false, always = false) {
  const c = ch.chans?.find(x => x.card === card.id);
  // 0.55 แบบ X: ใต้โพสต์งานในฟีดมีปุ่ม "ตอบกลับ" เสมอ (ยังไม่มีใครคุยก็เห็นว่าพิมพ์ใต้งานนี้ได้)
  if ((!c || (!c.ask && !c.last)) && always) return h('button.ch-talk.x0', { onclick: e => { e.stopPropagation(); openCardTalk(card); }, 'aria-label': `ตอบกลับใต้งาน ${card.title}` },
    h('span.ch-tico', { html: BUBBLE }), h('span', 'ตอบกลับ · ถามเรื่องงานนี้'));
  if (!c || (!c.ask && !c.last)) return '';
  const q = c.ask, go = e => { e.stopPropagation(); openCardTalk(card); };
  const who = q ? q.by : c.last.by, text = q ? q.body : c.last.body || (c.last.photo ? 'ส่งรูป' : '');
  return h('button.ch-talk' + (q ? '.q' : '') + (dark ? '.dark' : ''), { onclick: go, 'aria-label': `คุยเรื่อง ${card.title}${q ? ' · มีคำถามรอคำตอบ' : ''}${c.unread ? ` · ใหม่ ${c.unread}` : ''}` },
    who === 'app' ? '' : ctx.face(member(who), 22, false),
    h('span', h('b', nameOf(who) + ': '), text),
    q ? h('em', q.answers ? `ตอบแล้ว ${q.answers}` : 'รอคำตอบ') : c.unread ? h('b.ch-badge', String(Math.min(c.unread, 99))) : h('span.ch-tico', { html: BUBBLE }));
}
/** เปิดที่คุยของการ์ดงาน (ยังไม่มี = สร้าง) */
let talkTap = 0;
export async function openCardTalk(card) {
  if (!ctx?.view() || ch.open) return;
  syncRoom();
  const tap = ++talkTap, at = location.hash, room = ch.room;
  const moved = () => tap !== talkTap || ch.open || location.hash !== at || ch.room !== room; // แตะโพสต์อื่น/ไปหน้าอื่นระหว่างรอ = เลิกเปิด (เดิมเปิดทับกัน คอมเมนต์ไปอยู่ใต้งานผิดใบ)
  let id = ch.chans?.find(x => x.card === card.id)?.id;
  if (!id) {
    try { id = await cloud().rpc('room_chat_card', { p_card: card.id }); }
    catch (e) { return moved() ? undefined : toast(e.offline ? 'ต่อเน็ตก่อนนะ แล้วลองอีกครั้ง' : e.message || 'เปิดไม่ได้'); }
    if (!id || moved()) return;
    ch.card = card.id; openChat(id, true); await loadChans(); return;
  }
  ch.card = card.id; openChat(id, true);
}
const BUBBLE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4H6.5A2.5 2.5 0 0 1 4 13.5z"/><path d="M8.5 8.5h7M8.5 11.5h4.5"/></svg>';
const COPY = '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6.5A2.5 2.5 0 0 0 13.5 4h-7A2.5 2.5 0 0 0 4 6.5v7A2.5 2.5 0 0 0 6.5 16H8"/></svg>';
const HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 20.6s-7.4-4.5-9.4-9.1C1.1 8 3.2 4.6 6.6 4.6c2 0 3.6 1.1 5.4 3.1 1.8-2 3.4-3.1 5.4-3.1 3.4 0 5.5 3.4 4 6.9-2 4.6-9.4 9.1-9.4 9.1z"/></svg>';
// 0.57.24 หัวใจน้ำ: ขอบหัวใจก่อน แล้วน้ำสีแดงมีคลื่นเต็มขึ้นจากข้างล่าง
const HEART_D = 'M12 20.6s-7.4-4.5-9.4-9.1C1.1 8 3.2 4.6 6.6 4.6c2 0 3.6 1.1 5.4 3.1 1.8-2 3.4-3.1 5.4-3.1 3.4 0 5.5 3.4 4 6.9-2 4.6-9.4 9.1-9.4 9.1z';
let lqN = 0;
const liquid = () => { const id = 'lq' + ++lqN; return `<svg viewBox="0 0 24 24" aria-hidden="true"><defs><clipPath id="${id}"><path d="${HEART_D}"/></clipPath></defs><g clip-path="url(#${id})"><path class="lq-w" fill="currentColor" d="M-24 3q3-2.6 6 0t6 0t6 0t6 0t6 0t6 0t6 0t6 0V32H-24z"/></g><path class="lq-o" d="${HEART_D}"/></svg>`; };
const SEND = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3.4 20.4 21 12 3.4 3.6l.1 6.5L15 12 3.5 13.9z"/></svg>';

/* ---------------------------------------------------------------- เต็มจอ */
export function openChat(chanId, card = false) {
  if (!ctx?.view() || ch.open) return;
  if (!card) syncRoom(); // ใต้งาน: openCardTalk ทำแล้ว
  talkTap++; ch.miss = 0;
  if (!card) { ch.card = null; if (curChan()?.card) ch.cur = ch.chans.find(c => !c.card)?.id || null; }
  if (chanId) ch.cur = chanId;
  ch.open = true; ch.stick = true;
  ch.el = h('section', { id: 'chat', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'แชทของห้อง' });
  document.body.append(ch.el);
  paintWall(); draw();
  requestAnimationFrame(() => ch.el?.classList.add('show'));
  pushBack({ chat: 1 });
  if (!ch.chans) loadChans().then(() => ch.cur && enter(ch.cur));
  else if (ch.cur) enter(ch.cur);
}
function closeChat(fromPop = false) {
  if (!ch.open) return;
  stow();
  ch.open = false; ch.ask = false;
  if (!fromPop) dropBack('chat');
  const el = ch.el; ch.el = null;
  el?.classList.remove('show'); setTimeout(() => el?.remove(), 260);
  ctx?.rerender();
}
onBack(() => { if (!ch.open) return false; closeChat(true); return true; }, 'chat');
/** ไม่ได้อยู่ในห้องไหนแล้ว (โดนเอาออก/ออกจากอีกเครื่อง) → ปิดแชทที่ค้างอยู่ */
export function leaveChat() { if (!ch.open) return; closeChat(); toast('คุณไม่ได้อยู่ในห้องนี้แล้ว'); }
function enter(id) {
  const order = (ch.chans || []).filter(c => !c.card).map(c => c.id), a = order.indexOf(ch.cur), b = order.indexOf(id);
  if (ch.open && a >= 0 && b >= 0 && a !== b) { ch.swapAt = Date.now(); ch.swapDir = b > a ? 1 : -1; } // 0.53.33 ข้อความของหัวข้อใหม่เลื่อนเข้ามาจากฝั่งที่กด
  ch.cur = id; ch.stick = true; ch.animOK = false; // ของในช่องพิมพ์เปลี่ยนตามหัวข้อใน draw()
  draw();
  loadMsgs(id).then(() => { markRead(id); loadReads(id); });
}
// เปิดแชทค้างไว้: ช่องสดหลุด = ถามเซิร์ฟเวอร์ทุก 8 วิ · ต่ออยู่ = ทุก 45 วิ (กันพลาด)
let pollN = 0;
setInterval(() => {
  if (!ch.open || document.visibilityState !== 'visible') return;
  pollN++;
  if (!ctx.live()?.connected() || pollN % 6 === 0) loadMsgs(ch.cur).then(() => { markRead(); loadReads(); });
}, 8e3);
document.addEventListener('visibilitychange', () => { if (ch.open && document.visibilityState === 'visible') { loadMsgs(ch.cur).then(() => { markRead(); loadReads(); }); loadChans(); } });

/* ---------------------------------------------------------------- พื้นหลังแชท (0.57.39) */
/* เจ้าของ: "ทำให้เปลี่ยนพื้นหลังได้ด้วย" · แยกตามห้อง · เก็บในเครื่องนี้ ไม่ส่งให้ใคร (ออกจากระบบ = ล้าง) · สีจริงอยู่ใน app.css [data-wall] */
const WALLS = [['', 'เดิม'], ['sky', 'ฟ้า'], ['mint', 'เขียว'], ['rose', 'ชมพู'], ['lilac', 'ม่วง'], ['sand', 'ครีม'], ['grid', 'กระดาษกราฟ'], ['rule', 'สมุดเส้น'], ['dusk', 'กรมท่า']];
const WALL_KEY = 'sabaii.chatbg', WALL_CACHE = 'chat-bg', wallUrl = new Map();
const walls = () => { try { return JSON.parse(localStorage.getItem(WALL_KEY)) || {}; } catch { return {}; } };
const wallReq = room => location.origin + '/chat-bg/' + encodeURIComponent(room);
async function wallPhoto(room) {
  if (!wallUrl.has(room)) { const r = await (await caches.open(WALL_CACHE)).match(wallReq(room)); if (!r) return ''; wallUrl.set(room, URL.createObjectURL(await r.blob())); }
  return wallUrl.get(room);
}
async function paintWall() {
  const el = ch.el, room = ch.room; if (!el) return;
  let k = walls()[room] || '';
  if (k === 'photo') { const u = await wallPhoto(room).catch(() => ''); if (ch.el !== el || ch.room !== room) return; if (u) el.style.setProperty('--wall', `url("${u}")`); else k = ''; }
  if (k) el.dataset.wall = k; else delete el.dataset.wall;
}
function setWall(k) { try { const w = walls(); if (k) w[ch.room] = k; else delete w[ch.room]; localStorage.setItem(WALL_KEY, JSON.stringify(w)); } catch { toast('เครื่องนี้จำพื้นหลังไว้ไม่ได้'); } return paintWall(); }
async function wallSheet() {
  const room = ch.room, grid = h('div.ch-walls', { role: 'group', 'aria-label': 'พื้นหลังแชท' }), mini = () => [h('i'), h('i.me'), h('i')];
  const own = async () => {
    const f = await pickImage(); if (!f) return;
    try {
      const { blob, url } = await prepareImage(f); URL.revokeObjectURL(url);
      await (await caches.open(WALL_CACHE)).put(wallReq(room), new Response(blob, { headers: { 'content-type': blob.type } }));
      if (wallUrl.has(room)) URL.revokeObjectURL(wallUrl.get(room)); wallUrl.delete(room);
      if (room === ch.room) await setWall('photo'); paint();
    } catch (e) { toast(e.message || 'ใช้รูปนี้ไม่ได้ ลองรูปอื่น'); }
  };
  const paint = async () => {
    const now = walls()[room] || '', pic = await wallPhoto(room).catch(() => '');
    put(grid, WALLS.map(([k, label]) => h('button.ch-sw', { type: 'button', 'aria-pressed': String(now === k), onclick: async () => { await setWall(k); paint(); } }, h('span', { 'data-wall': k || 'none', 'aria-hidden': 'true' }, mini()), label)),
      pic ? h('button.ch-sw', { type: 'button', 'aria-pressed': String(now === 'photo'), onclick: async () => { await setWall('photo'); paint(); } }, h('span', { 'data-wall': 'photo', 'aria-hidden': 'true', style: { '--wall': `url("${pic}")` } }, mini()), 'รูปของฉัน') : '',
      h('button.ch-sw.add', { type: 'button', onclick: own }, h('span', { 'aria-hidden': 'true', html: ic('img') }), pic ? 'เปลี่ยนรูป' : 'ใช้รูปของฉัน'));
  };
  await paint();
  openModal({ title: 'พื้นหลังแชท', body: h('div', h('p.muted', 'เปลี่ยนเฉพาะห้องนี้ ในเครื่องนี้ · คนอื่นไม่เห็น'), grid) });
}
const wallBtn = () => h('button.ch-wp', { type: 'button', id: 'ch-wall', 'aria-label': 'เปลี่ยนพื้นหลังแชท', onclick: wallSheet, html: ic('palette') });

/* ---------------------------------------------------------------- วาด */
/** 0.40 กระดิ่ง: ตั้งแจ้งเตือนแชทของห้องนี้ได้จากในแชทเลย (เปิด/เรียกฉัน/ปิด · พัก) */
function bellBtn() {
  if (!ctx.notify) return '';
  const st = ctx.bell?.() || 'on';
  return h('button.ch-bell' + (st !== 'on' ? '.off' : ''), { id: 'ch-bell', onclick: () => ctx.notify(),
    'aria-label': st === 'snooze' ? 'แจ้งเตือนห้องนี้: พักอยู่' : st === 'off' ? 'แจ้งเตือนแชท: ปิดอยู่' : 'ตั้งแจ้งเตือนแชท', html: ic('bell') });
}
/** วาดรอบ ๆ ช่องพิมพ์โดยไม่ถอดมันออกจากหน้า — ถอดแล้วใส่กลับ = โฟกัสหลุด คีย์บอร์ดปิด ตัวที่กำลังพิมพ์หาย (0.73.0 เดิมเป็นทุกครั้งที่เพื่อนส่งข้อความ)
 *  keep = กล่องช่องพิมพ์เดิม · composer() คืนกล่องเดิมเมื่อใช้ช่องเดิมต่อ */
const flat = kids => { const f = h('div'); put(f, kids); return [...f.childNodes]; };
function around(el, keep, before, last) {
  if (!keep || last !== keep) return put(el, before, last);
  return overSkel(el, () => { for (const n of [...el.childNodes]) if (n !== keep) n.remove(); keep.before(...flat(before)); });
}
function draw(scroll) {
  const el = ch.el; if (!el) return;
  const v = ctx.view(), c = curChan(); if (!v) return;
  if (ch.box !== ch.cur) { stow(); if (ch.cur) unstow(ch.cur); }
  const old = el.querySelector('.ch-list'), fromBottom = old ? old.scrollHeight - old.scrollTop : 0, fromTop = old ? old.scrollTop : 0;
  const keepInput = el.querySelector('#ch-in'), tabX = el.querySelector('.ch-tabs')?.scrollLeft || 0;
  const on = v.members.filter(m => !m.me && ctx.online(m));
  // 0.53.27 มีข้อความใหม่ตอนเลื่อนขึ้นไปอ่านของเก่า = ปุ่ม "ข้อความใหม่ ↓" (แบบแอปแชท) · เลื่อนขึ้นเยอะ = ปุ่ม ↓ กลับล่างสุด
  const n = (ch.msgs.get(ch.cur) || []).length, grew = ch.cur === ch.lastCur && n > (ch.lastN || 0);
  ch.lastN = n; ch.lastCur = ch.cur;
  if (grew && !ch.stick && old) ch.below = true;
  if (ch.stick) ch.below = false;
  const jumpBtn = h('button.ch-jump' + (ch.below ? '.new' : ''), { type: 'button', hidden: ch.stick, 'aria-label': ch.below ? 'มีข้อความใหม่ · ไปข้อความล่าสุด' : 'ไปข้อความล่าสุด',
    onclick: () => { ch.stick = true; ch.below = false; jumpBtn.hidden = true; list.scrollTo({ top: list.scrollHeight, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); } },
    h('span', { html: ic('down') }), h('b', 'ข้อความใหม่'));
  const list = h('div.ch-list', { onscroll: e => { const t = e.target; if (!t.isConnected) return; // รายการเก่าที่เพิ่งถูกแทน (วาดใหม่) ยิง scroll มาทีหลัง = ไม่ใช่คนเลื่อน
    ch.stick = t.scrollHeight - t.scrollTop - t.clientHeight < 80;
    jumpBtn.hidden = ch.stick; if (ch.stick) { ch.below = false; jumpBtn.classList.remove('new'); } } }, msgsView(), jumpBtn);
  const card = cardNow();
  const tabs = card ? h('div.ch-tabs.none') : tabsView();
  el.classList.toggle('x', !!card); // 0.55 คุยใต้งานแบบ X: งานเป็นโพสต์ด้านบน คำตอบเรียงใต้ ทุกแถวมีรูป ชื่อ เวลา
  around(el, keepInput?.closest('.ch-compose'), [
    card ? h('header.ch-top.card',
      h('button.ch-back', { onclick: () => closeChat(), 'aria-label': 'กลับไปหน้าห้อง', html: ic('back') }),
      h('div.ch-title.mid', h('b', 'โพสต์')), bellBtn(), // 0.67.2 หัวแบบหน้าโพสต์ X: ‹ · "โพสต์" กลาง · กระดิ่ง · •••
      ctx.more ? h('button.ch-pmore', { type: 'button', 'aria-label': 'รายละเอียด แก้ไข ลบ', html: ic('more'), onclick: () => { const c = cardNow(); closeChat(); if (c) setTimeout(() => ctx.more(c), 280); } }) : '')
    : h('header.ch-top',
      h('button.ch-back', { onclick: () => closeChat(), 'aria-label': 'กลับไปหน้าห้อง', html: ic('back') }),
      // 0.53.14 หัวแชทแบบแอปแชท: รูปห้องวงกลม (จุดเขียว = มีคนออนไลน์) · ชื่อ · สถานะ
      h('button.ch-who', { type: 'button', onclick: () => ctx.profile?.(), 'aria-label': `โปรไฟล์กลุ่ม ${v.room.name}`, disabled: !ctx.profile },
        h('span.ch-hav', { 'aria-hidden': 'true' }, ctx.logo ? ctx.logo('span.rlogo.ch-logo') : '', on.length ? h('i.ch-ondot') : ''),
        h('span.ch-title' + (on.length ? '' : '.off'), h('b', v.room.name), h('small', on.length ? `ออนไลน์ ${on.length + 1} คน` : `${v.members.length} คน`))), wallBtn(), bellBtn()),
    tabs, list,
    h('div.ch-typing', { 'aria-live': 'polite' })], composer(keepInput));
  tabs.scrollLeft = tabX;
  slideTabPill(tabs);
  // ข้อความของหัวข้อใหม่เลื่อนเข้า · วาดใหม่ระหว่างเล่น (โหลดข้อความเสร็จ) = เล่นต่อจากจุดเดิม
  const swapAge = Date.now() - (ch.swapAt || 0);
  if (swapAge < SWAP_MS && motionOK()) { list.classList.add(ch.swapDir > 0 ? 'sw-r' : 'sw-l'); list.style.setProperty('--sw-d', -swapAge + 'ms'); }
  if (menu) el.append(menu); // 0.53.27 มีข้อความใหม่เข้ามาตอนเปิดเมนูข้อความค้างอยู่ = เมนูยังอยู่
  requestAnimationFrame(() => tabs.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
  drawTyping();
  if (scroll === 'keep') list.scrollTop = list.scrollHeight - fromBottom;
  else if (ch.stick || scroll === 'bottom') requestAnimationFrame(() => { list.scrollTop = list.scrollHeight; });
  else if (old) list.scrollTop = fromTop; // กำลังอ่านข้อความเก่า: ของใหม่ต่อท้ายข้างล่าง จอต้องไม่ขยับ (เดิมวัดจากก้น = เลื่อนตามทุกข้อความที่เข้ามา)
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
  busy(btn, true); btn.lastChild.textContent = 'กำลังโหลดข้อความเก่า';
  loadMsgs(ch.cur, true).finally(() => { ch.olderBusy = false; });
}
const chatSkeleton = () => pageSkeleton('กำลังโหลดข้อความ',
  ...[['62%', 0], ['44%', 0], ['52%', 1], ['70%', 0], ['36%', 1], ['48%', 0]].map(([w, me]) => h('div.ld-row' + (me ? '.ld-me' : ''), me ? '' : bone(32, 32, '.c'), bone(w, 42, '.r'))));
const cardNow = () => ch.card ? ctx.view()?.cards.find(c => c.id === ch.card) || null : null;
/** หัวข้อคุย (ช่อง) เป็นแท็บแบบชิปของแอป · แตะหัวข้อที่เปิดอยู่ซ้ำ (หัวห้อง/ผู้ดูแล) = แก้หัวข้อ */
function tabsView() {
  const mod = isMod();
  return h('nav.ch-tabs', { role: 'tablist', 'aria-label': 'หัวข้อคุย' },
    h('span.ch-tabpill', { 'aria-hidden': 'true' }), // 0.53.33 เม็ดกรมท่าของหัวข้อที่เลือก เลื่อนไปหาหัวข้อใหม่
    (ch.chans || []).filter(c => !c.card).map(c => h('button.ch-tab' + (c.id === ch.cur ? '.on' : '') + (c.unread ? '.new' : ''), { role: 'tab', 'aria-selected': String(c.id === ch.cur), 'data-ch': c.id,
      'aria-label': c.name + (postOf(c) !== 'all' ? ` (พิมพ์ได้: ${postLabel(postOf(c))})` : '') + (c.unread ? ` · ยังไม่อ่าน ${c.unread}` : ''),
      onclick: () => c.id !== ch.cur ? enter(c.id) : mod && chanEdit(c) },
      postOf(c) !== 'all' ? h('span.ch-lk', { html: ic(POST[postOf(c)][0]) }) : '', c.name,
      c.mention ? h('b.ch-badge.at', '@') : c.unread && c.id !== ch.cur ? h('b.ch-badge', String(Math.min(c.unread, 99))) : '')),
    mod ? h('button.ch-tab.add', { 'aria-label': 'เพิ่มหัวข้อคุย', onclick: () => chanEdit(null), html: ic('plus') }) : '');
}

function dayLabel(d) {
  const t = new Date(), y = new Date(Date.now() - 864e5), same = (a, b) => a.toDateString() === b.toDateString();
  return same(d, t) ? 'วันนี้' : same(d, y) ? 'เมื่อวาน' : d.toLocaleDateString('th-TH', { weekday: 'short', day: 'numeric', month: 'short' });
}
const hm = d => d.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
function msgsView() {
  const c = curChan(), list = ch.msgs.get(ch.cur);
  if (!c || !list) return ch.err ? netFail({ off: ch.off, what: 'แชท', msg: ch.err, retry: ch.retry ? chatRetry : null, small: true }) : chatSkeleton(); // 0.52 โครงฟองข้อความระหว่างรอ · 0.53.49 ล้ม = เหตุผล + ปุ่มลองใหม่
  const out = [];
  if (ch.more.get(ch.cur)) out.push(h('button.ch-older', { onclick: e => olderNow(e.currentTarget) }, 'ดูข้อความก่อนหน้า'));
  // 0.53.14 หน้าแนะนำห้อง แบบแอปแชท · 0.53.24 โชว์ที่ต้นแชทเสมอ (เลื่อนถึงข้อความแรกสุด = เจอหัวห้องแบบ IG) ไม่ใช่แค่ตอนยังไม่มีใครคุย
  if (!cardNow() && ctx.logo && !ch.more.get(ch.cur)) { const v = ctx.view();
    out.push(h('div.ch-intro' + (list.length ? '.top' : ''), h('span.ch-ihalo', ctx.logo('span.rlogo.ch-ilogo')), h('b', v.room.name), h('small', `${v.members.length} คน · หัวข้อ${c.name}`),
      h('span.ch-ifaces', { 'aria-hidden': 'true' }, v.members.slice(0, 5).map(m => ctx.face(m, 32, false))),
      ctx.profile ? h('button.ch-iprof', { type: 'button', onclick: () => ctx.profile() }, 'ดูโปรไฟล์กลุ่ม') : '',
      list.length ? '' : h('p', postOf(c) !== 'all' ? `${postLabel(postOf(c))}พิมพ์ที่นี่ · ทุกคนอ่านและกดอีโมจิได้` : 'ยังไม่มีใครคุย · พิมพ์ทักเพื่อนเป็นคนแรกได้เลย'))); }
  const xc = cardNow();
  if (xc && !ch.more.get(ch.cur)) out.push(postHead(xc, list));
  if (!list.length && xc) out.push(h('div.chx-none', h('b', 'ยังไม่มีใครตอบ'), h('small', 'ติดข้อไหน ถามใต้งานนี้ได้เลย · เพื่อนในห้องเห็นทุกคน')));
  if (!list.length && !xc && !ctx.logo) out.push(h('div.ch-hello', h('span', { html: BUBBLE }), h('b', cardNow() ? 'ยังไม่มีใครถามเรื่องงานนี้' : `ยังไม่มีใครคุยเรื่อง${c.name}`),
    h('small', cardNow() ? 'ติดตรงไหน แตะปุ่มด้านล่างถามเพื่อนได้เลย' : postOf(c) !== 'all' ? `${postLabel(postOf(c))}พิมพ์ที่นี่ · ทุกคนอ่านและกดอีโมจิได้` : 'พิมพ์ทักเพื่อนเป็นคนแรกได้เลย')));
  const card = cardNow(), autoAt = card ? list.findLast(m => !m.deleted && ASK_RE.test(m.body || '')) : null;
  const last = list.findLast(m => !isBlocked(m.by)), seenAt = seenMap(list);
  let prev = null;
  for (const m of list) {
    if (isBlocked(m.by)) continue; // บล็อกแล้ว (เซิร์ฟเวอร์กรองให้อยู่แล้ว · กันข้อความที่ค้างในเครื่อง)
    const d = new Date(m.at);
    const newDay = !prev || new Date(prev.at).toDateString() !== d.toDateString();
    if (!xc && (newDay || d - new Date(prev.at) >= GAP_MS)) { out.push(h('div.ch-day', h('span', newDay ? `${dayLabel(d)} ${hm(d)}` : hm(d)))); prev = null; } // 0.53.23 เวลากลางจอ แทนเวลาในทุกฟอง
    const join = !xc && prev && prev.by === m.by && !m.reply && !prev.deleted && d - new Date(prev.at) < GROUP_MS;
    // 0.53.29 ข้อความใหม่เลื่อนเข้า · วาดใหม่ระหว่างเล่น (เช่น "อ่านแล้ว" อัปเดต) = เล่นต่อจากจุดเดิม ไม่เริ่มใหม่/ไม่สะดุด
    if (ch.animOK && !ch.shown.has(m.id)) ch.freshAt.set(m.id, Date.now());
    ch.shown.add(m.id);
    const age = ch.freshAt.has(m.id) ? Date.now() - ch.freshAt.get(m.id) : Infinity;
    if (age > 1500) ch.freshAt.delete(m.id);
    out.push(msgView(m, join, list, age < IN_MS ? age : null));
    if (xc) { /* แบบ X ไม่มี "อ่านแล้ว" ใต้ข้อความ */ }
    else if (m === last && m.by === me() && !m.pending && !m.deleted) out.push(receipt(m, seenAt.get(m.id) || []));
    else if (seenAt.get(m.id)?.length) out.push(seenRow(m, seenAt.get(m.id)));
    if (m === autoAt) out.push(autoAnswer(card));
    prev = m;
  }
  ch.animOK = true; // 0.53.29 วาดรอบแรกของช่องนี้แล้ว · ข้อความที่มาหลังจากนี้ค่อยเลื่อนเข้ามา
  if (ch.err) out.push(h('p.ch-err', ch.err));
  return out;
}
/** 0.55 หัวโพสต์ของงาน (แบบ X): คนโพสต์ · งาน · วิชา/วันส่ง · รูปกระดาน · จำนวนคำตอบ + ห้องเสร็จกี่คน */
const ago = at => { const m = Math.max(0, Math.round((Date.now() - Date.parse(at)) / 60e3)); return m < 1 ? 'เมื่อกี้' : m < 60 ? `${m} นาที` : m < 1440 ? `${Math.floor(m / 60)} ชม.` : new Date(at).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' }); };
function postHead(card, list) {
  // 0.67.2 หน้าโพสต์แบบ X (แตะโพสต์ในฟีด → เปิดหน้านี้ · เจ้าของส่งหน้าโพสต์ X เป็นอารมณ์ที่ต้องการ):
  //   คนโพสต์ → ป้ายวันส่ง + ชื่องาน → รายละเอียดเต็มตัวใหญ่ (ไม่ตัด) → รูปเต็มไม่ครอป → เวลา · วันที่ · วิชา →
  //   แถวไอคอนมีตัวเลขเรียงเท่ากัน (คุย · ส่งแล้ว x/ห้อง · LINE · + งานฉัน) ระหว่างเส้นบาง → คำตอบเรียงข้างล่าง → ช่องตอบล่างสุด
  const v = ctx.view(), by = card.by_id ? member(card.by_id) : null, n = list.filter(m => !m.deleted && !isBlocked(m.by)).length;
  const due = card.due_date ? ctx.dueText(card.due_date, card.title) : null, late = card.due_date && card.due_date < new Date().toLocaleDateString('sv-SE') && card.status !== 'done';
  const at = card.created_at ? new Date(card.created_at) : null;
  const when = at ? `${at.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })} · ${at.toLocaleDateString('th-TH', { day: 'numeric', month: 'numeric', year: '2-digit' })}` : '';
  return h('article.chx-post',
    h('div.chx-row', by && canSee(by.id) ? h('button.chx-by', { type: 'button', 'aria-label': 'ดูโปรไฟล์ ' + by.name, onclick: () => toProfile(by.id) }, ctx.face(by, 44, false)) : by ? ctx.face(by, 44, false) : ctx.cardIcon(card),
      h('div.chx-who', h('b', card.mine ? 'ฉัน' : card.by || by?.name || 'เพื่อน'), h('small', `โพสต์งานใน ${v.room.name}`))),
    due ? h('span.chx-due' + (late || due.hot ? '.late' : ''), late ? 'เลยกำหนด · ' + due.text : due.text) : '',
    h('h2.chx-title', card.title),
    card.note ? h('p.chx-note', card.note) : '',
    ctx.cardPhoto ? ctx.cardPhoto(card) : '',
    h('p.chx-meta', [when, card.subject].filter(Boolean).join(' · ')),
    ctx.postActs ? ctx.postActs(card, n) : '');
}
/* ---------------------------------------------------------------- อ่านแล้ว (0.53.26 แบบแอปแชท) */
/** ข้อความ → เพื่อนที่อ่านถึงข้อความนั้นพอดี (ข้อความสุดท้ายที่อ่าน) · ไม่วางหน้าคนใต้ข้อความของตัวเอง (ส่งเอง = อ่านแล้วอยู่แล้ว) */
function seenMap(list) {
  const out = new Map(), reads = ch.reads.get(ch.cur); if (!reads) return out;
  const live = list.filter(m => !m.pending && !isBlocked(m.by));
  for (const [uid, t] of reads) {
    if (isBlocked(uid) || member(uid).id === 'gone') continue;
    const m = live.findLast(x => Date.parse(x.at) <= t + 1e3);
    if (!m || m.by === uid) continue;
    out.set(m.id, [...(out.get(m.id) || []), uid]);
  }
  return out;
}
/** ทุกคนที่อ่านข้อความนี้แล้ว (อ่านถึงข้อความนี้หรือหลังจากนี้) */
const readersOf = m => [...(ch.reads.get(ch.cur) || [])].filter(([uid, t]) => !isBlocked(uid) && member(uid).id !== 'gone' && uid !== m.by && Date.parse(m.at) <= t + 1e3).map(([uid]) => uid);
const faces = ids => [ids.slice(0, 5).map(id => ctx.face(member(id), 16, false)), ids.length > 5 ? h('small.ch-more', '+' + (ids.length - 5)) : ''];
function seenRow(m, ids) {
  return h('button.ch-seen' + (m.by === me() ? '.mine' : ''), { type: 'button', onclick: () => seenSheet(m), 'aria-label': `อ่านถึงตรงนี้: ${ids.map(nameOf).join(', ')}` }, faces(ids));
}
/** ใต้ข้อความล่าสุดของฉัน: ส่งแล้ว → อ่านแล้ว N คน → อ่านแล้วทุกคน */
function receipt(m, here) {
  const all = readersOf(m), others = (ctx.view()?.members || []).filter(x => !x.me && !isBlocked(x.id)).length;
  if (!all.length || readsOff) return h('small.ch-sent', 'ส่งแล้ว');
  const label = all.length >= others ? 'อ่านแล้วทุกคน' : `อ่านแล้ว ${all.length} คน`;
  return h('button.ch-seen.mine.rc', { type: 'button', onclick: () => seenSheet(m), 'aria-label': `${label}: ${all.map(nameOf).join(', ')}` }, faces(here.length ? here : all), h('small', label));
}
/** 0.57.32 แตะรูปเพื่อนในแชท = หน้าโปรไฟล์ (เดิม = พิมพ์ @ชื่อ · ยัง @ ได้ด้วยการพิมพ์ @) · ปิดแชทก่อน แล้วกดกลับ = แชทเดิมเปิดต่อ */
const canSee = id => !!ctx.openProfile && id !== me() && !!ctx.view()?.members.some(x => x.id === id);
function toProfile(id) {
  if (!canSee(id)) return;
  const back = { chan: ch.cur, card: ch.card || null };
  closeChat(); setTimeout(() => ctx.openProfile(id, back), 280);
}
/** แตะ "อ่านแล้ว" = ใครอ่านแล้ว · ใครยังไม่อ่าน */
function seenSheet(m) {
  const read = readersOf(m), v = ctx.view(), not = (v?.members || []).filter(x => !x.me && x.id !== m.by && !isBlocked(x.id) && !read.includes(x.id));
  const at = id => ch.reads.get(ch.cur)?.get(id), row = (x, t) => h(canSee(x.id) ? 'button.ch-rdrow' : 'div.ch-rdrow', canSee(x.id) ? { type: 'button', 'aria-label': 'ดูโปรไฟล์ ' + x.name, onclick: () => { closeModal(); setTimeout(() => toProfile(x.id), 320); } } : {}, ctx.face(x, 32, false), h('b.ch-rdname', x.name), t ? h('small', hm(new Date(t))) : '');
  openModal({ title: 'อ่านแล้ว', label: 'คนที่อ่านข้อความนี้', body: h('div.ch-rdbox',
    h('p.ch-prev', h('b', nameOf(m.by)), h('span', m.body || 'รูป')),
    h('p.rm-grp', `อ่านแล้ว · ${read.length}`), read.length ? read.map(id => row(member(id), at(id))) : h('p.muted', 'ยังไม่มีใครอ่าน'),
    not.length ? [h('p.rm-grp', `ยังไม่อ่าน · ${not.length}`), not.map(x => row(x))] : '') });
}
// ถามเรื่องที่แอปรู้อยู่แล้ว → แอปตอบจากการ์ด (ข้อมูลสด ไม่ใช่ AI)
const ASK_RE = /ส่ง\s*(วัน)?ไหน|ส่งเมื่อ(ไร|ไหร่)|กำหนดส่ง|วันไหนส่ง|สอบ\s*(วัน)?ไหน|นัด\s*(วัน)?ไหน|ใคร\s*(ทำ)?\s*เสร็จ|เสร็จ(แล้ว)?\s*กี่คน/;
function autoAnswer(card) {
  const v = ctx.view(), done = (card.done_by || []).map(id => v.members.find(m => m.id === id)).filter(Boolean);
  const doing = (card.doing || []).map(id => v.members.find(m => m.id === id)).filter(Boolean);
  return h('div.ch-auto', h('span.ch-app', { html: SPARK }),
    h('div', h('small', 'SABAii ตอบจากการ์ด'), h('b', ctx.dueText(card.due_date, card.title).text + (card.due_date ? ' · ' + new Date(card.due_date + 'T00:00').toLocaleDateString('th-TH', { weekday: 'short', day: 'numeric', month: 'short' }) : '')),
      h('span.ch-autorow', done.length ? h('span.ch-on', done.slice(0, 4).map(m => ctx.face(m, 20, false))) : '',
        `เสร็จแล้ว ${card.done}/${v.members.length} คน` + (doing.length ? ' · ' + doing.map(m => m.me ? 'ฉัน' : m.name).join(' ') + ' กำลังทำ' : ''))));
}
const SPARK = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.5c1 3.8 3.7 6.5 7.5 7.5-3.8 1-6.5 3.7-7.5 7.5-1-3.8-3.7-6.5-7.5-7.5 3.8-1 6.5-3.7 7.5-7.5z"/></svg>';
function msgView(m, join, list = [], fresh = null) {
  const who = member(m.by), r = roleOf(who), mine = m.by === me();
  const atMe = !mine && ((m.mentions || []).includes(me()) || (m.reply && m.reply.by === me()));
  const bub = [], chosenBy = list.find(q => q.q && q.best === m.id);
  if (m.q && !m.deleted) bub.push(h('span.ch-tag.q', m.best ? 'คำถาม · ได้คำตอบแล้ว' : 'คำถาม'));
  if (chosenBy && !m.deleted) bub.push(h('span.ch-tag.best', `✓ ใช้ได้ · ${nameOf(chosenBy.by)}เลือก`));
  if (m.reply && !isBlocked(m.reply.by)) bub.push(h('button.ch-quote', { onclick: e => { e.stopPropagation(); jump(m.reply.id); } },
    h('b', nameOf(m.reply.by)), h('span', m.reply.body ? m.reply.body : m.reply.photo ? 'รูป' : 'ข้อความถูกลบ')));
  if (m.deleted) bub.push(h('p.ch-gone', 'ข้อความถูกลบ'));
  else {
    if (m.photo) bub.push(picView(m));
    if (m.body) bub.push(h('p.ch-text', richText(m.body)));
  }
  bub.push(h('small.ch-time', m.edited && !m.deleted ? 'แก้แล้ว · ' : '', hm(new Date(m.at))));
  const stamp = h('small.ch-stamp', { 'aria-hidden': 'true' }, hm(new Date(m.at))); // 0.53.27 ปัดแชทไปทางซ้าย = เห็นเวลาของทุกข้อความ (แบบแอปแชท)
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
  if (cardNow()) return xView(m, who, r, mine, atMe, bub, props, fresh, !!chosenBy && !m.deleted);
  return h('article.ch-msg' + (mine ? '.mine' : '') + (join ? '.join' : '') + (atMe ? '.atme' : '') + (m.pending ? '.pend' : '') + (m.q && !m.deleted ? '.isq' : '') + (chosenBy && !m.deleted ? '.isbest' : '') + (m.photo && !m.body && !m.reply ? '.onlypic' : '') + (emojiOnly(m) ? '.emo' : '') + (fresh != null ? '.in' : ''), props,
    mine ? '' : h('button.ch-av' + (join ? '.j' : ''), { onclick: e => { e.stopPropagation(); toProfile(who.id); }, 'aria-label': 'ดูโปรไฟล์ ' + who.name, tabindex: join ? '-1' : null }, ctx.face(who, 28, false)), // 0.53.14 รูปทุกข้อความ แต่โชว์เฉพาะข้อความสุดท้ายของกลุ่ม (CSS)
    h('div.ch-main',
      mine || join ? '' : h('div.ch-head', h('b', { style: { color: `oklch(var(--name-l, .47) .13 ${hueOf(who.id)})` } }, who.name) /* 0.53.30 ชื่อเพื่อนสีเดียวกับรูป */, r !== 'member' ? h('span.ch-role', ctx.roles[r][0] ? icon(ctx.roles[r][0]) : '', ' ' + ctx.roles[r][1]) /* 0.53.68 [0] เป็นชื่อไอคอนแล้ว (เดิมพิมพ์ "edit คนจด") */ : ''),
      h('div.ch-bub', bub),
      (m.reactions || []).length ? h('div.ch-reacts', m.reactions.map(x =>
        h('button.ch-rx' + (x.me ? '.me' : '') + (x.e === '❤️' ? '.love' : '') + rxState(m, x.e).cls, { 'data-e': x.e, style: rxState(m, x.e).style, 'aria-pressed': String(!!x.me), 'aria-label': `${x.e} ${x.n} คน`, onclick: e => { e.stopPropagation(); react(m, x.e, !x.me); } }, emj(x.e), x.n > 1 ? h('b', String(x.n)) : ''))) : '',
      m.edited && !m.deleted ? h('small.ch-edited', 'แก้ไขแล้ว') : '',
      m.pending ? (m.failed ? h('small.ch-pend.bad', 'ส่งไม่ได้ · แตะเพื่อลองใหม่') : h('small.ch-pend', 'กำลังส่ง', dots())) : ''),
    stamp);
}
/** 0.55 คำตอบใต้โพสต์แบบ X: รูป · ชื่อ · เวลา ทุกแถว (ของฉันก็ชิดซ้าย) · ข้อความไม่อยู่ในฟอง · ปุ่ม ตอบ / ❤️ ใต้ข้อความ */
function xView(m, who, r, mine, atMe, bub, props, fresh, best) {
  const love = (m.reactions || []).find(x => x.e === '❤️'), others = (m.reactions || []).filter(x => x.e !== '❤️');
  return h('article.ch-msg.chx' + (atMe ? '.atme' : '') + (m.pending ? '.pend' : '') + (m.q && !m.deleted ? '.isq' : '') + (best ? '.isbest' : '') + (fresh != null ? '.in' : ''), props,
    canSee(who.id) ? h('button.ch-av', { type: 'button', 'aria-label': 'ดูโปรไฟล์ ' + who.name, onclick: e => { e.stopPropagation(); toProfile(who.id); } }, ctx.face(who, 36, false)) : h('span.ch-av', { 'aria-hidden': 'true' }, ctx.face(who, 36, false)),
    h('div.ch-main',
      h('div.ch-head', h('b', mine ? 'ฉัน' : who.name), r !== 'member' ? h('span.ch-role', ctx.roles[r][0] ? icon(ctx.roles[r][0]) : '', ' ' + ctx.roles[r][1]) : '', h('small', '· ' + ago(m.at))),
      h('div.ch-bub', bub.slice(0, -1)),
      others.length ? h('div.ch-reacts', others.map(x => h('button.ch-rx' + (x.me ? '.me' : ''), { 'data-e': x.e, 'aria-pressed': String(!!x.me), 'aria-label': `${x.e} ${x.n} คน`, onclick: e => { e.stopPropagation(); react(m, x.e, !x.me); } }, emj(x.e), x.n > 1 ? h('b', String(x.n)) : ''))) : '',
      m.pending ? (m.failed ? h('small.ch-pend.bad', 'ส่งไม่ได้ · แตะเพื่อลองใหม่') : h('small.ch-pend', 'กำลังส่ง', dots()))
        : m.deleted ? '' : h('div.chx-acts',
          h('button', { type: 'button', 'aria-label': `ตอบ ${who.name}`, onclick: e => { e.stopPropagation(); endEdit(); ch.reply = m; ch.ask = false; draw(); ch.el?.querySelector('#ch-in')?.focus(); } }, h('span', { html: BUBBLE }), 'ตอบ'),
          h('button' + (love?.me ? '.on' : ''), { type: 'button', 'aria-pressed': String(!!love?.me), 'aria-label': `ถูกใจ${love ? ` ${love.n} คน` : ''}`, onclick: e => { e.stopPropagation(); if (!love?.me) { ch.liked = { id: m.id, t: Date.now() }; navigator.vibrate?.(8); } react(m, '❤️', !love?.me); } },
            love?.me && ch.liked?.id === m.id && Date.now() - ch.liked.t < 900 ? h('span.liq', { style: { '--lq-d': ch.liked.t - Date.now() + 'ms' }, html: liquid() }) : h('span', { html: HEART }), love ? String(love.n) : ''))));
}
/** กดค้าง = เมนูข้อความ (มือถือ) */
function hold(props, m) {
  let t = null, x0 = 0, y0 = 0, mode = '', main = null, hit = false, listEl = null;
  const REPLY_AT = 56, TIMES_AT = 64;
  props.ontouchstart = e => {
    const p = e.touches[0]; x0 = p.clientX; y0 = p.clientY; mode = ''; hit = false; main = e.currentTarget.querySelector('.ch-main'); listEl = e.currentTarget.closest('.ch-list');
    t = setTimeout(() => { t = null; if (!m.pending && !mode) { navigator.vibrate?.(10); actions(m); } }, 450);
  };
  // 0.53.23 ปัดฟอง = ตอบกลับ · 0.53.27 แบบ IG: ปัดขวา = ตอบกลับ (ทุกข้อความ) · ปัดซ้าย = เลื่อนทั้งแชทไปซ้ายให้เห็นเวลา · ปัดขึ้นลง = เลื่อนแชทตามปกติ
  props.ontouchmove = e => {
    const p = e.touches[0], mx = p.clientX - x0, my = p.clientY - y0, flat = Math.abs(mx) > Math.abs(my) * 1.4;
    if (!mode && (Math.abs(mx) > 8 || Math.abs(my) > 8)) { clearTimeout(t); t = null; mode = !flat ? 'scroll' : mx > 0 ? (!m.pending && !m.deleted ? 'swipe' : 'scroll') : 'times'; }
    if (mode === 'times' && listEl) { listEl.classList.add('rv'); listEl.style.setProperty('--rv', Math.min(1, Math.max(0, -mx) / TIMES_AT).toFixed(2)); return; }
    if (mode !== 'swipe' || !main) return;
    const d = Math.max(0, mx), k = d > REPLY_AT ? REPLY_AT + (d - REPLY_AT) * .25 : d;
    main.style.transition = 'none'; main.style.transform = `translateX(${k.toFixed(1)}px)`;
    e.currentTarget.style.setProperty('--sw', Math.min(1, d / REPLY_AT).toFixed(2));
    if (d >= REPLY_AT && !hit) { hit = true; navigator.vibrate?.(8); }
    else if (d < REPLY_AT) hit = false;
  };
  props.ontouchend = props.ontouchcancel = e => {
    clearTimeout(t); t = null;
    if (mode === 'times' && listEl) { const l = listEl; l.classList.replace('rv', 'rv-out'); l.style.setProperty('--rv', '0'); setTimeout(() => { l.classList.remove('rv-out'); l.style.removeProperty('--rv'); }, 320); }
    if (mode === 'swipe' && main) {
      main.style.transition = ''; main.style.transform = ''; e.currentTarget.style.removeProperty('--sw');
      if (hit) { endEdit(); ch.reply = m; draw(); ch.el?.querySelector('#ch-in')?.focus(); }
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
  ch.rxAt.set(m.id + '|❤️', { t0: Date.now(), fly: false }); pillOf(m, '❤️')?.classList.add('pop');
}
const pillOf = (m, e) => { const row = ch.el?.querySelector(`.ch-msg[data-id="${CSS.escape(String(m.id))}"]`); return row ? [...row.querySelectorAll('.ch-rx')].find(p => p.dataset.e === e) : null; };
/** 0.53.29 เลือกอีโมจิจากเมนู = อีโมจิลอยจากแถบลงไปเกาะใต้ฟอง แล้วเม็ดอีโมจิเด้ง (แบบแอปแชท) */
function flyTo(m, e, from) {
  const pill = pillOf(m, e), key = m.id + '|' + e; if (!pill) return;
  const dot = pill.querySelector('.emj');
  if (!from || !dot || !motionOK()) { ch.rxAt.set(key, { t0: Date.now(), fly: false }); pill.classList.remove('wait'); return pill.classList.add('pop'); }
  ch.rxAt.set(key, { t0: Date.now(), fly: true });
  const to = dot.getBoundingClientRect(), f = h('span.emj.ch-fly', { 'aria-hidden': 'true' }, e);
  f.style.left = from.left + 'px'; f.style.top = from.top + 'px';
  ch.el.append(f); pill.classList.add('wait'); // อยู่ในหน้าแชท (body อาจถูกเลื่อน/แปลงตำแหน่ง ทำให้พิกัดเพี้ยน)
  const dx = to.left - from.left, dy = to.top - from.top, k = Math.max(.3, to.width / from.width);
  f.animate([{ transform: 'translate(0, 0) scale(1)' }, { transform: `translate(${dx * .45}px, ${dy * .45 - 46}px) scale(1.35)`, offset: .42 }, { transform: `translate(${dx}px, ${dy}px) scale(${k})` }],
    { duration: FLY_MS, easing: 'cubic-bezier(.35,.7,.3,1)', fill: 'forwards' }).onfinish = () => { f.remove(); const p = pillOf(m, e); if (p) { p.classList.remove('wait'); p.classList.add('pop'); } navigator.vibrate?.(6); }; // หาเม็ดใหม่ตอนจบ (ระหว่างลอยอาจวาดใหม่ไปแล้ว)
}
/** สถานะเม็ดอีโมจิตอนวาด: กำลังลอยมา = ซ่อนตัวอีโมจิไว้ก่อน · เพิ่งเกาะ = เด้ง (ต่อจากจุดเดิมถ้าวาดใหม่กลางทาง) */
function rxState(m, e) {
  const st = ch.rxAt.get(m.id + '|' + e); if (!st) return { cls: '', style: null };
  const t = Date.now() - st.t0 - (st.fly ? FLY_MS : 0);
  if (t < 0) return { cls: '.wait', style: null };
  if (t < POP_MS) return { cls: '.pop', style: { '--pop-d': -t + 'ms' } };
  ch.rxAt.delete(m.id + '|' + e); return { cls: '', style: null };
}
const IN_MS = 420, FLY_MS = 540, POP_MS = 500, SWAP_MS = 360, PILL_MS = 420;
/** 0.53.33 เม็ดของหัวข้อที่เลือก: วางที่หัวข้อเดิมก่อน แล้วเลื่อนไปหัวข้อใหม่ (แถบหัวข้อถูกวาดใหม่ทุกครั้ง จึงต้องจำตำแหน่งเดิมไว้) */
function slideTabPill(tabs) {
  const pill = tabs.querySelector('.ch-tabpill'), on = tabs.querySelector('.ch-tab.on'); if (!pill) return;
  if (!on) { pill.hidden = true; return; }
  const to = { x: on.offsetLeft, w: on.offsetWidth }, now = Date.now(), old = ch.tabPill;
  if (!old || old.cur !== ch.cur) ch.tabPill = { cur: ch.cur, t0: now, from: old ? { x: old.x, w: old.w } : null };
  const st = ch.tabPill, age = now - st.t0; st.x = to.x; st.w = to.w;
  const place = g => { pill.style.width = g.w + 'px'; pill.style.transform = `translateX(${g.x}px)`; };
  const moving = st.from && age < PILL_MS && motionOK();
  place(moving ? st.from : to);
  // วาดใหม่ระหว่างเลื่อน (เช่น โหลดข้อความเสร็จ) = เลื่อนต่อจากจุดเดิม ด้วยค่าหน่วงติดลบ
  if (moving) { void pill.offsetWidth; pill.style.transitionDelay = -age + 'ms'; pill.classList.add('go'); place(to); }
}
const hueOf = id => [...String(id)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7); // สูตรเดียวกับสีรูปหน้า (room.js face)
const motionOK = () => !matchMedia('(prefers-reduced-motion: reduce)').matches && !!Element.prototype.animate;
/** ข้อความที่มีแต่อีโมจิ 1–3 ตัว = ตัวใหญ่ ไม่มีฟอง (แบบแอปแชท) */
const EMO_RE = /^(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\u200d|\ufe0f|\s)+$/u;
const emojiOnly = m => {
  const b = m.body?.trim();
  if (!b || m.deleted || m.photo || m.reply || m.q || b.length > 24 || !EMO_RE.test(b)) return false;
  return typeof Intl.Segmenter !== 'function' || [...new Intl.Segmenter().segment(b.replace(/\s/g, ''))].length <= 3;
};
/** เครื่องหมายที่พิมพ์ต่อท้ายลิงก์ไม่ใช่ของลิงก์ · วงเล็บปิดที่มีคู่อยู่ในลิงก์ (วิกิพีเดีย) = ของลิงก์ */
export function cutUrl(s) {
  let n = s.length;
  while (n > 9 && /[.,;:!?)\]}"']/.test(s[n - 1])) {
    const u = s.slice(0, n), open = { ')': '(', ']': '[', '}': '{' }[s[n - 1]];
    if (open && u.split(open).length >= u.split(s[n - 1]).length) break;
    n--;
  }
  return [s.slice(0, n), s.slice(n)];
}
/** ลิงก์กดได้ · @ชื่อเพื่อน เป็นป้ายสี (ของฉัน = เด่นกว่า) — ข้อความผู้ใช้เป็น text node เสมอ */
function richText(s) {
  const names = (ctx.view()?.members || []).map(m => m.name).filter(Boolean).sort((a, b) => b.length - a.length).map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const re = new RegExp(`(https?://(?:[/_=-][\u0E00-\u0E7F]+|[^\\s<\u0E00-\u0E7F])+${names.length ? `|@(?:${names.join('|')})` : ''})`, 'g');
  const myName = ctx.view()?.members.find(m => m.me)?.name;
  return String(s).split(re).map((part, i) => {
    if (i % 2 === 0) return part;
    if (part.startsWith('@')) return h('span.ch-at' + (part.slice(1) === myName ? '.me' : ''), part);
    const [url, rest] = cutUrl(part);
    return [h('a', { href: url, target: '_blank', rel: 'noopener noreferrer nofollow' }, url), rest];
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
  const img = h('img', { alt: 'รูปจาก ' + nameOf(m.by), decoding: 'async' });
  const box = h('button.ch-pic', { 'aria-label': 'ดูรูปเต็มจอ', onclick: async e => { e.stopPropagation(); try { viewPhoto(m.local || await picSrc(m.photo, true), 'รูปในแชท'); } catch { toast('เปิดรูปไม่ได้ ลองอีกครั้ง'); } } }, img);
  if (m.local) img.src = m.local;
  else picSrc(m.photo).then(u => { img.src = u; }, () => box.classList.add('bad'));
  img.onload = () => { box.classList.add('ok'); if (ch.stick) { const l = ch.el?.querySelector('.ch-list'); if (l) l.scrollTop = l.scrollHeight; } };
  return box;
}
function jump(id) {
  const el = ch.el?.querySelector(`.ch-msg[data-id="${CSS.escape(id)}"]`);
  if (!el) return toast('ข้อความนี้เก่าไป เลื่อนขึ้นไปดูก่อนหน้า');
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
    h('span.ch-tyname', who.length > 2 ? `${who.length} คนกำลังพิมพ์…` : `${who.join(' กับ ')} กำลังพิมพ์…`)] : '');
}

/* ---------------------------------------------------------------- ช่องพิมพ์ */
function composer(keep) {
  const c = curChan(), v = ctx.view();
  if (!c) return keep?.closest('.ch-compose') || h('div.ch-compose.off'); // รายการหัวข้อกำลังโหลดใหม่ = ช่องเดิมอยู่ต่อ
  if (v.room.muted_until) return h('div.ch-compose.off', h('p', 'ถูกปิดสิทธิ์โพสต์ชั่วคราว ยังอ่านและกดอีโมจิได้'));
  if (!canPost(c)) return h('div.ch-compose.off', h('p', icon(POST[postOf(c)][0]), ` หัวข้อนี้ให้${postLabel(postOf(c))}พิมพ์ · คุณอ่านและกดตอบได้`));
  const ta = keep || h('textarea', { id: 'ch-in', rows: 1, maxlength: 2000, enterkeyhint: 'send', 'aria-label': 'พิมพ์ข้อความ' });
  if (!keep && ch.next) { ta.value = ch.next; ch.next = ''; }
  const card = cardNow();
  ta.placeholder = ch.edit ? 'แก้ข้อความ' : ch.ask ? 'ข้อไหน ติดตรงไหน…' : card ? 'ตอบกลับ…' : 'ข้อความ…';
  const pop = h('div.ch-mention', { hidden: true });
  const cnt = ta._cnt ||= counter(ta); // ช่องเดิมถูกใช้ต่อหลังวาดใหม่ → ใช้ตัวนับเดิม
  const fit = () => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 132) + 'px'; cnt.paint(); };
  let typedAt = 0;
  ta.oninput = () => {
    fit(); mentionPop(ta, pop); sendBtn.disabled = !ta.value.trim() && !ch.shot;
    if (!ch.edit && ta.value && Date.now() - typedAt > 3e3) { typedAt = Date.now(); ctx.live()?.cast('typing', { ch: ch.cur, id: me() }); }
  };
  ta.onkeydown = e => {
    if (!pop.hidden && (e.key === 'Enter' || e.key === 'Tab')) { const b = pop.querySelector('button'); if (b) { e.preventDefault(); b.click(); return; } }
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(ta); }
    if (e.key === 'Escape' && (ch.reply || ch.edit || ch.ask)) { ch.reply = null; ch.ask = false; endEdit(ta); draw(); }
  };
  const sendBtn = h('button.ch-send', { id: 'ch-send', type: 'button', 'aria-label': ch.edit ? 'บันทึก' : 'ส่ง', html: ch.edit ? ic('check') : SEND, onclick: () => send(ta) });
  sendBtn.disabled = !ta.value.trim() && !ch.shot;
  const bar = ch.edit ? h('div.ch-bar', h('span', h('b', 'กำลังแก้ข้อความ'), h('small', 'กด Esc หรือ ✕ เพื่อยกเลิก')), h('button', { 'aria-label': 'ยกเลิกแก้ไข', html: ic('close'), onclick: () => { endEdit(ta); draw(); } }))
    : ch.ask ? h('div.ch-bar.ask', h('span', h('b', 'กำลังถาม'), h('small', 'เพื่อนจะเห็นเป็นคำถาม · ตอบแล้วเลือกคำตอบที่ใช้ได้')), h('button', { 'aria-label': 'ยกเลิกถาม', html: ic('close'), onclick: () => { ch.ask = false; if (/^ข้อ\s*$/.test(ta.value)) ta.value = ''; draw(); } }))
    : ch.reply ? h('div.ch-bar', h('span', h('b', 'ตอบ ', h('em', nameOf(ch.reply.by))), h('small', ch.reply.body || 'รูป')), h('button', { 'aria-label': 'ยกเลิกตอบกลับ', html: ic('close'), onclick: () => { ch.reply = null; draw(); } }))
    : '';
  const shot = ch.shot ? h('div.ch-shot', h('img', { src: ch.shot.url, alt: '' }), h('button', { 'aria-label': 'เอารูปออก', html: ic('close'), onclick: () => { ch.shot = null; draw(); } })) : '';
  requestAnimationFrame(fit);
  const chips = card && !ch.edit && !ch.ask ? quickChips(card, ta) : '';
  const plus = ch.edit ? '' : h('button.ch-plus', { type: 'button', 'aria-label': 'ส่งรูป', html: ic('img'), onclick: addPhoto }),
    like = ch.edit ? '' : h('button.ch-like', { type: 'button', 'aria-label': 'ส่งหัวใจ', html: HEART, onclick: () => { ta.value = '❤️'; send(ta); } });
  const row = keep?.closest('.ch-inrow'), box = row?.closest('.ch-compose');
  if (!box) return h('div.ch-compose', pop, chips, bar, shot, cnt, h('div.ch-inrow', plus, ta, sendBtn, like));
  for (const n of [...row.childNodes]) if (n !== ta) n.remove();
  ta.before(...flat(plus)); ta.after(...flat([sendBtn, like]));
  for (const n of [...box.childNodes]) if (n !== row) n.remove();
  row.before(...flat([pop, chips, bar, shot, cnt]));
  if (document.activeElement === ta) mentionPop(ta, pop); // กำลังเลือกชื่อ @ อยู่ รายชื่อไม่หาย
  return box;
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
async function addPhoto() {
  const at = ch.cur, file = await pickImage(); if (!file) return;
  try {
    const p = await prepareImage(file, { withThumbnail: true }), shot = { blob: p.blob, small: p.thumbnail, url: p.url };
    if (ch.box !== at) { drafts.set(at, { text: '', ...drafts.get(at), shot }); return toast('แนบรูปไว้ในหัวข้อที่เลือกแล้ว'); } // ย้ายหัวข้อ/ปิดแชทไประหว่างเตรียมรูป
    ch.shot = shot; draw('bottom');
  }
  catch (e) { toast(e.message || 'เปิดรูปนี้ไม่ได้'); }
}
/** ปุ่มถาม/ตอบสำเร็จรูปของการ์ดงาน — แตะเดียว */
function quickChips(card, ta) {
  const chip = (label, cls, fn) => h('button.ch-chip' + cls, { type: 'button', onclick: fn }, label);
  return h('div.ch-chips', { role: 'group', 'aria-label': 'ถามตอบเร็ว' },
    chip('ถามข้อ…', '.y', () => { ch.ask = true; ch.reply = null; if (!ta.value.trim()) ta.value = 'ข้อ '; draw(); const t = ch.el?.querySelector('#ch-in'); t?.focus(); if (t) t.selectionStart = t.selectionEnd = t.value.length; }),
    chip('ขอดูรูปหน่อย', '', () => quickSend('ใครมีรูปงานนี้ ขอดูหน่อย', true)),
    chip('ส่งวันไหน?', '', () => quickSend('ส่งวันไหนนะ')),
    chip('ใครว่างติว?', '', () => quickSend('ใครว่างติวงานนี้ด้วยกันบ้าง')),
    card.status !== 'done' ? chip('เสร็จแล้ว', '.g', async () => { const at = ch.cur; if (await ctx.setDone(card) && ch.open && ch.cur === at) quickSend('ทำเสร็จแล้ว'); }) : '');
}
let quickAt = 0, quickKey = '';
function quickSend(text, q = false) {
  const k = ch.cur + '|' + text; if (k === quickKey && Date.now() - quickAt < 1500) return; // ปุ่มถูกวาดใหม่ใต้นิ้ว แตะสองที = ส่งครั้งเดียว
  quickKey = k; quickAt = Date.now();
  const msg = { id: 'tmp-' + Date.now().toString(36), by: me(), at: new Date().toISOString(), body: text, q, reactions: [], mentions: [], pending: true, chan: ch.cur };
  ch.msgs.set(ch.cur, [...(ch.msgs.get(ch.cur) || []), msg]); ch.stick = true; draw('bottom'); deliver(msg);
}
const mentionsIn = text => (ctx.view()?.members || []).filter(m => !m.me && text.includes('@' + m.name)).map(m => m.id);
async function send(ta) {
  if (!ctx.view()) return leaveChat();
  const text = ta.value.trim();
  if (ch.edit) {
    const m = ch.edit; if (!text && !m.photo || m.saving) return;
    m.saving = true;
    try { await cloud().rpc('room_chat_edit', { p_msg: m.id, p_body: text }); Object.assign(m, { body: text, edited: true }); cast(); }
    catch (e) { return toast(e.offline ? 'ต่อเน็ตก่อนนะ แล้วลองอีกครั้ง' : e.message || 'แก้ไม่สำเร็จ'); }
    finally { m.saving = false; }
    if (ch.edit === m) endEdit(ta); // ยกเลิกแก้แล้วพิมพ์ใหม่ระหว่างรอ = ไม่ล้างของใหม่
    draw(); return;
  }
  if (!text && !ch.shot) return;
  const at = ch.cur;
  if (!await ensureTerms() || ch.cur !== at || !ch.open) return; // 0.41 คนเดิมที่ยังไม่ได้ยอมรับข้อตกลง
  const msg = { id: 'tmp-' + Date.now().toString(36), by: me(), at: new Date().toISOString(), body: text, photo: ch.shot ? 'local' : null, local: ch.shot?.url,
    shot: ch.shot, reply: ch.reply && { id: ch.reply.id, by: ch.reply.by, body: ch.reply.body, photo: !!ch.reply.photo }, mentions: mentionsIn(text), q: ch.ask, reactions: [], pending: true, chan: ch.cur, room: ch.room };
  ch.msgs.set(ch.cur, [...(ch.msgs.get(ch.cur) || []), msg]);
  ta.value = ''; drafts.delete(ch.cur); ch.reply = null; ch.shot = null; ch.ask = false; ch.stick = true;
  draw('bottom'); ta.focus();
  deliver(msg);
}
/** 0.71 ตอบจากสตอรี่: ส่งเข้าที่คุยใต้งานนั้นเลย ไม่ต้องเปิดแชท · คืน true = ส่งแล้ว */
export async function replyToCard(card, text) {
  if (!ctx?.view() || !text.trim() || !await ensureTerms()) return false;
  syncRoom();
  try {
    const id = ch.chans?.find(x => x.card === card.id)?.id || await cloud().rpc('room_chat_card', { p_card: card.id });
    if (!id) return false;
    const out = await cloud().rpc('room_chat_send', { p_channel: id, p_body: text.trim(), p_photo: null, p_reply: null, p_mentions: mentionsIn(text), p_q: false });
    const list = ch.msgs.get(id); if (list && out?.id && !list.some(x => x.id === out.id)) ch.msgs.set(id, [...list, out]);
    ctx.live()?.cast('chat', { ch: id }); loadChans();
    return true;
  } catch (e) { toast(e.offline ? 'ส่งไม่ได้ ต่อเน็ตก่อนนะ' : e.message || 'ส่งไม่สำเร็จ'); return false; }
}
function giveBack(msg) {
  const back = { text: msg.body || '', shot: msg.shot || null, reply: msg.reply || null, ask: !!msg.q };
  if (ch.box === msg.chan) { const ta = boxEl(); if (ta && !ta.value.trim() && !ta.dataset.edit && !ch.shot) { ta.value = back.text; ch.shot = back.shot; ch.reply = back.reply; ch.ask = back.ask; return true; } }
  else if (!drafts.has(msg.chan)) { drafts.set(msg.chan, back); return true; }
  return false; // ในช่องมีของใหม่อยู่แล้ว = ข้อความเดิมค้างในแชทแบบ "แตะเพื่อลองใหม่" ไม่ทิ้ง
}
/** ส่งแล้วเน็ตหลุดก่อนได้คำตอบ = ไม่รู้ว่าถึงหรือยัง → ก่อนส่งซ้ำดูก่อนว่าเซิร์ฟเวอร์มีข้อความนี้ของเราแล้วไหม (เดิมกดส่งใหม่ = ข้อความซ้ำ) */
const claimed = new Set(); // ข้อความบนเซิร์ฟเวอร์ที่จับคู่กับของในเครื่องแล้ว (ส่งคำเดียวกันสองครั้งตอนออฟไลน์ = สองข้อความ ไม่ใช่อันเดียว)
async function alreadySent(msg) {
  const list = await cloud().rpc('room_chat_list', { p_channel: msg.chan, p_before: null, p_limit: 50 });
  const got = (Array.isArray(list) ? list : []).find(m => m.by === me() && (m.body || '') === (msg.body || '') && !!m.photo === !!msg.shot && Date.parse(m.at) > Date.parse(msg.at) - 60e3 && (m.reply?.id || null) === (msg.reply?.id || null) && !msg.known.has(m.id) && !claimed.has(m.id)) || null;
  if (got) claimed.add(got.id); // จองทันที (กดลองใหม่สองอันพร้อมกัน)
  return got;
}
async function deliver(msg) {
  msg.failed = false;
  msg.known ||= new Set((ch.msgs.get(msg.chan) || []).filter(m => !m.pending).map(m => m.id)); // ข้อความที่มีอยู่ก่อนส่งครั้งแรก (พิมพ์ซ้ำคำเดิมโดยตั้งใจ ไม่นับว่าส่งแล้ว)
  try {
    let photo = null;
    if (msg.shot) { photo = msg.uploaded ||= await cloud().uploadRoomPhoto(msg.room || ch.room, msg.shot.blob, msg.shot.small); pics.set(photo + '#s', Promise.resolve(msg.local)); pics.set(photo, Promise.resolve(msg.local)); }
    const out = (msg.unsure && await alreadySent(msg)) || await cloud().rpc('room_chat_send', { p_channel: msg.chan, p_body: msg.body, p_photo: photo, p_reply: msg.reply?.id || null, p_mentions: msg.mentions, p_q: !!msg.q });
    if (out?.id) { ch.shown.add(out.id); claimed.add(out.id); }
    const list = ch.msgs.get(msg.chan) || [];
    ch.msgs.set(msg.chan, list.some(x => x.id === out?.id) ? list.filter(x => x !== msg) : list.map(x => x === msg ? { ...out, local: msg.local } : x));
    ctx.live()?.cast('chat', { ch: msg.chan });
    const c = ch.chans?.find(x => x.id === msg.chan); if (c) c.last = { by: me(), body: msg.body, photo: !!photo, at: out?.at || msg.at };
  } catch (e) {
    msg.failed = true; if (!e.status || e.status >= 500) msg.unsure = true;
    toast(e.offline ? 'ส่งไม่ได้ ต่อเน็ตก่อนนะ' : e.message || 'ส่งไม่สำเร็จ');
    if (!e.offline && e.status && e.status < 500) { const list = ch.msgs.get(msg.chan) || []; if (giveBack(msg)) ch.msgs.set(msg.chan, list.filter(x => x !== msg)); } // ถูกปฏิเสธ (ช่องล็อก/ส่งเร็วไป) = ไม่ต้องค้างในแชท แต่ของที่พิมพ์กลับไปอยู่ในช่อง
  }
  if (ch.open && msg.chan === ch.cur) draw();
}
const retry = m => { const p = deliver(m); draw(); return p.then(() => draw()); }; // ขึ้น "กำลังส่ง" ทันทีที่แตะ

/* ---------------------------------------------------------------- เมนูข้อความ */
/** 0.53.27 กดค้าง/แตะ = เมนูแบบแอปแชท: พื้นหลังมัว · ฟองที่เลือกลอยอยู่ที่เดิม · แถบอีโมจิด้านบน · รายการคำสั่งด้านล่าง
 *  (เดิมเป็นกล่องล่างเต็มความกว้าง) · ปิด: แตะพื้นหลัง · Esc · ปุ่มย้อนกลับ */
let menu = null;
onBack(() => { if (!menu) return false; closeMenu(true); return true; }, 'chatmenu');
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
  const item = (label, icon, fn, cls = '') => h('button.ch-mi' + cls, { type: 'button', role: 'menuitem', onclick: run(fn) }, h('span', label), h('i', { html: icon === 'copy' ? COPY : ic(icon), 'aria-hidden': 'true' }));
  const items = [
    openQ ? item('เลือกเป็นคำตอบ', 'check', () => best(openQ, m), '.good') : '',
    myBest ? item('ยกเลิกคำตอบที่เลือก', 'reset', () => best(m, null)) : '',
    item('ตอบกลับ', 'back', () => { endEdit(); ch.reply = m; draw(); ch.el?.querySelector('#ch-in')?.focus(); }),
    m.body ? item('คัดลอก', 'copy', async () => { try { await navigator.clipboard.writeText(m.body); toast('คัดลอกแล้ว'); } catch { toast('คัดลอกไม่ได้'); } }) : '',
    // 0.65 ข้อความที่เพื่อนบอกว่าครูสั่งอะไร → เปิดกล่องพิมพ์งานพร้อมข้อความนี้ · AI แยกงาน เติมวิชา วันส่ง รายละเอียดให้ (ออฟไลน์ = ตัวแกะในเครื่อง)
    m.body?.trim().length >= 3 ? item('เพิ่มเป็นงาน', 'plus', async () => { const { addTask } = await import('./add.js'); addTask('text', m.body.trim(), { ai: true }); }) : '',
    mine ? item('แก้ไข', 'edit', () => { const was = boxEl(); if (was && !was.dataset.edit) { ch.held = was.value; ch.heldReply = ch.reply; } ch.edit = m; ch.reply = null; draw(); const ta = ch.el?.querySelector('#ch-in'); if (ta) { ta.value = m.body || ''; ta.dataset.edit = '1'; ta.focus(); ta.oninput(); } }) : '',
    mine || mod ? item(mine ? 'ยกเลิกการส่ง' : 'ลบข้อความ (ผู้ดูแล)', 'trash', () => remove(m), '.danger') : '',
    !mine && m.by ? item('รายงาน', 'flag', () => reportSheet({ kind: 'message', id: m.id, who: { id: m.by, name: nameOf(m.by) }, onDone: r => { if (r?.hidden) loadMsgs(); } }), '.danger') : '',
    !mine && m.by ? item(`บล็อก ${nameOf(m.by)}`, 'block', () => setBlock({ id: m.by, name: nameOf(m.by) }, true), '.danger') : '',
  ].filter(Boolean);
  const pick = (e, btn) => {
    const from = btn?.querySelector('.emj')?.getBoundingClientRect(), had = (m.reactions || []).find(r => r.e === e)?.me;
    closeMenu();
    if (!had && from && motionOK()) ch.rxAt.set(m.id + '|' + e, { t0: Date.now(), fly: true }); // วาดเม็ดแบบ "รออีโมจิลอยมา" ตั้งแต่แรก
    react(m, e, !had);
    if (!had) requestAnimationFrame(() => flyTo(m, e, from)); // รอแชทเลื่อนเข้าที่ก่อน (วาดใหม่แล้วเลื่อนลงล่างในเฟรมถัดไป) ค่อยวัดตำแหน่งเม็ด
  };
  const bar = h('div.ch-mbar', { role: 'group', 'aria-label': 'ส่งอีโมจิ' }, QUICK.map(e => h('button', { type: 'button', 'aria-label': 'ส่ง ' + e, 'aria-pressed': String(!!(m.reactions || []).find(r => r.e === e && r.me)), onclick: ev => pick(e, ev.currentTarget) }, emj(e))));
  const card = h('div.ch-mlist', { role: 'menu', 'aria-label': 'คำสั่งของข้อความ' }, h('small.ch-mtime', (m.edited ? 'แก้ไขแล้ว · ' : '') + dayLabel(new Date(m.at)) + ' ' + hm(new Date(m.at))), items);
  // ฟองที่เลือก: สำเนาวางทับตำแหน่งเดิม (เลื่อนขึ้น/ลงถ้าแถบอีโมจิหรือรายการคำสั่งล้นจอ)
  const src = ch.el.querySelector(`.ch-msg[data-id="${CSS.escape(String(m.id))}"] .ch-bub`); if (!src) return;
  const r = src.getBoundingClientRect(), vh = innerHeight, vw = innerWidth;
  const ghost = src.cloneNode(true); ghost.classList.add('ch-ghost'); ghost.querySelectorAll('button, a').forEach(b => b.setAttribute('tabindex', '-1'));
  const gwrap = h('div.ch-gwrap'); gwrap.className = src.closest('.ch-msg').className + ' ch-gwrap'; gwrap.append(ghost); // สีฟองตามแบบข้อความเดิม (ของฉัน/ของเพื่อน/คำถาม)
  const wrap = h('div.ch-mwrap' + (mine ? '.mine' : ''), bar, gwrap, card);
  menu = h('div.ch-menu', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'เมนูข้อความ', onclick: e => { if (e.target === menu || e.target === wrap) closeMenu(); } }, h('div.ch-mscrim', { 'aria-hidden': 'true' }), wrap);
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
async function best(q, a) {
  const was = q.best; q.best = a?.id || null; draw();
  try { await cloud().rpc('room_chat_best', { p_q: q.id, p_answer: a?.id || null }); cast(); toast(a ? 'เลือกคำตอบแล้ว อย่าลืมขอบคุณเพื่อนนะ' : 'ยกเลิกแล้ว'); loadChans(); }
  catch (e) { q.best = was; draw(); toast(e.offline ? 'ต่อเน็ตก่อนนะ' : e.message || 'ทำไม่สำเร็จ'); }
}
async function react(m, e, on) {
  const list = m.reactions ||= [], x = list.find(r => r.e === e);
  if (on) { if (x) { x.n++; x.me = true; } else list.push({ e, n: 1, me: true }); }
  else if (x) { x.n--; x.me = false; if (x.n <= 0) list.splice(list.indexOf(x), 1); }
  draw();
  try { await cloud().rpc('room_chat_react', { p_msg: m.id, p_emoji: e, p_on: on }); cast(); }
  catch (err) { toast(err.offline ? 'ต่อเน็ตก่อนนะ' : err.message || 'ทำไม่สำเร็จ'); loadMsgs(); }
}
async function remove(m) {
  if (!await confirmBox({ title: 'ลบข้อความนี้?', body: m.by === me() ? 'ทุกคนในห้องจะเห็นว่า "ข้อความถูกลบ"' : `ลบข้อความของ ${nameOf(m.by)} · ทุกคนจะเห็นว่า "ข้อความถูกลบ"`, ok: 'ลบ', danger: true })) return;
  try { await cloud().rpc('room_chat_delete', { p_msg: m.id }); Object.assign(m, { deleted: true, body: null, photo: null, reactions: [] }); cast(); draw(); toast('ลบแล้ว'); }
  catch (e) { toast(e.offline ? 'ต่อเน็ตก่อนนะ' : e.message || 'ลบไม่สำเร็จ'); }
}

/* ---------------------------------------------------------------- หัวข้อคุย (ช่อง) */
function chanEdit(c) {
  const inp = h('input.field', { id: 'ch-cname', maxlength: 24, value: c?.name || '', placeholder: 'เช่น กีฬาสี', 'aria-label': 'ชื่อหัวข้อ', autocomplete: 'off' });
  const clean = v => v.replace(/^#+/, '').trim(), nameOk = inlineCheck(inp, v => clean(v) ? '' : 'ตั้งชื่อหัวข้อก่อน');
  // 0.42 ใครพิมพ์ได้ (แทนติ๊ก "หัวข้อประกาศ") · ผู้ดูแลเลือก "หัวห้องเท่านั้น" ไม่ได้
  let who = postOf(c);
  const head = ctx.myRole() === 'head', fixed = !head && who === 'head';
  const opts = Object.keys(POST).filter(k => head || k !== 'head');
  const tip = h('small.ch-whotip');
  const tipOf = k => k === 'all' ? 'ทุกคนในห้องพิมพ์ได้' : `${postLabel(k)}พิมพ์ได้ · คนอื่นอ่านและกดอีโมจิได้ (เหมาะกับหัวข้อประกาศ)`;
  const seg = h('div.ch-who', { role: 'radiogroup', 'aria-label': 'ใครพิมพ์ในหัวข้อนี้ได้' }, opts.map(k => h('button', { type: 'button', role: 'radio', 'data-who': k, 'aria-checked': String(k === who), disabled: fixed,
    onclick: e => { who = k; seg.querySelectorAll('button').forEach(b => b.setAttribute('aria-checked', String(b === e.currentTarget))); tip.textContent = tipOf(k); } },
    h('span', { html: ic(POST[k][0]) }), postLabel(k))));
  tip.textContent = fixed ? `${roleWord('head')}ตั้งไว้ · แก้ได้เฉพาะ${roleWord('head')}` : tipOf(who);
  const go = async () => {
    const name = clean(inp.value); if (!nameOk.ok()) return;
    const sheet = modalNow();
    try {
      let id = c?.id;
      await whileBusy(async () => { // 0.53.69 ปุ่มบันทึกหมุน/กดซ้ำไม่ได้ระหว่างรอ (2–3 คำสั่งต่อกัน)
        if (c) await cloud().rpc('room_channel_edit', { p_channel: c.id, p_name: name, p_locked: null });
        else { id = await cloud().rpc('room_channel_add', { p_room: ch.room, p_name: name, p_locked: false }); if (id) ch.cur = id; }
        if (id && !fixed && who !== (c ? postOf(c) : 'all')) await cloud().rpc('room_channel_post_role', { p_channel: id, p_role: who });
      });
      sheet?.close(true); toast(c ? 'แก้หัวข้อแล้ว' : `เพิ่มหัวข้อ ${name} แล้ว`); cast(); await loadChans(); if (!c) enter(ch.cur); else draw();
    } catch (e) { toast(e.offline ? 'ต่อเน็ตก่อนนะ' : e.message || 'ทำไม่สำเร็จ'); }
  };
  enterPress(inp, () => document.getElementById('ch-cgo'));
  openModal({ title: c ? `แก้หัวข้อ ${c.name}` : 'เพิ่มหัวข้อคุย', body: h('div.ch-cform',
    h('div', floatLabel(inp, 'ชื่อหัวข้อ'), nameOk.err, counter(inp)),
    h('div.ch-whobox', h('p.rm-grp', 'ใครพิมพ์ในหัวข้อนี้ได้'), seg, tip),
    c ? h('button.linkbtn.danger', { onclick: async () => {
      closeModal();
      if (!await confirmBox({ title: `ลบหัวข้อ ${c.name}?`, body: 'ข้อความทั้งหมดในหัวข้อนี้จะหายไปด้วย', ok: 'ลบหัวข้อ', danger: true })) return;
      try { await cloud().rpc('room_channel_delete', { p_channel: c.id }); toast('ลบหัวข้อแล้ว'); cast(); if (ch.cur === c.id) ch.cur = null; await loadChans(); if (ch.cur) enter(ch.cur); }
      catch (e) { toast(e.offline ? 'ต่อเน็ตก่อนนะ' : e.message || 'ลบไม่สำเร็จ'); }
    } }, 'ลบหัวข้อนี้') : ''),
    foot: h('button.btn.primary', { id: 'ch-cgo', onclick: go }, c ? 'บันทึก' : 'เพิ่มหัวข้อ') });
  setTimeout(() => inp.focus(), 300);
}
export const chatOpen = () => ch.open;
/** 0.67.2 หน้าห้องวาดใหม่ (ส่งแล้ว/รูปโหลดเสร็จ) → หน้าโพสต์ที่เปิดค้างอยู่วาดตามด้วย */
export const redrawChat = () => { if (ch.open && ch.card) draw(); };
/** ช่องสดกลับมาต่อได้ = อาจมีข้อความที่ส่งกันตอนหลุด โหลดเลย ไม่รอรอบเช็ก */
export function chatBack() { if (!ctx?.view()) return; loadChans(); if (ch.open && ch.cur) loadMsgs(ch.cur).then(() => { markRead(); loadReads(); }); }
