// แชทของห้อง (0.35) — เจ้าของ: "เอาแบบเดิมที่มีอยู่ แค่เพิ่มการคุยกันได้ทุกอย่างเหมือน discord"
//   หน้าห้องเหมือนเดิมทุกอย่าง + แถว "แชทของห้อง" ใต้หน้าเพื่อน → แตะแล้วเปิดแชทเต็มจอ
//   ทำได้แบบ Discord แต่หน้าตาเป็นของ SABAii (เจ้าของ: Discord ตรง ๆ "เหมือนเกิ้น"): หัวข้อคุยเป็นแท็บชิป (ทั่วไป · การบ้าน · ประกาศ 📢)
//   · ฟองข้อความ (ของฉันขวาสีฟ้า) · ตอบกลับ · @แท็กเพื่อน
//   คุยใต้การ์ดงาน (เลือก A จาก mockups/sabaii-room-talk.html): การ์ดแต่ละใบมีที่คุยของมันเอง · ❓ คำถาม + ✓ คำตอบที่ใช้ได้
//   · ปุ่มถามสำเร็จรูป 1 แตะ · ถาม "ส่งวันไหน/ใครเสร็จ" → แอปตอบจากการ์ดให้เอง
//   · อีโมจิใต้ข้อความ · ส่งรูป · แก้ไข/ลบ · "… กำลังพิมพ์" · เลขยังไม่อ่าน + เลข @ ถึงฉัน · หัวห้อง/ผู้ดูแลลบข้อความใครก็ได้ เพิ่ม/แก้ช่องได้
//   หลังบ้าน: supabase/migrations/20261202_0014_room_chat.sql (room_chat_* · room_channel_*) · ส่งสดผ่านช่องเดียวกับห้อง (data/live.js: broadcast "chat" / "typing")
import { tr, trc, trText, isEn, LOCALE } from '../i18n.js';
import { h, ic, subjText, icon, put, toast, openModal, closeModal, confirmBox, pushBack, dropBack, onBack, skeleton, bone, dots, busy, whileBusy, pageSkeleton, netFail, onNet, counter, inlineCheck, floatLabel, topLayer, focusInto } from '../ui/kit.js';
import { smallPhoto } from '../data/cloud.js';
import { pickImage, pickImages, prepareImage } from './images.js';
import { viewPhoto } from './add.js';
import { reportSheet, setBlock, isBlocked, loadBlocks, onBlocks, ensureTerms } from './safety.js';

// 0.53.28 เจ้าของ: "ทำให้เป็นอีโมจิที่ใช้จริง อีโมจิพื้นฐาน" → อีโมจิจริงของเครื่อง (ชุดพื้นฐานแบบแอปแชท 6 ตัว + 🔥 🙏) แทนไอคอนเส้นของแอป
//   ค่าที่เก็บเป็นอีโมจิอยู่แล้ว (ของเก่าเช่น ✅ ยังโชว์ได้เป็นตัวอีโมจิ)
const QUICK = ['❤️', '😂', '😮', '😢', '😡', '👍'];
// 0.99.100 ปุ่ม + ท้ายแถบ = อีโมจิอื่น (เซิร์ฟเวอร์รับอีโมจิอะไรก็ได้ ไม่เกิน 20 แบบต่อข้อความ)
const MORE = ['🔥', '🙏', '🥰', '😍', '🤣', '😊', '😅', '😭', '🥺', '😎', '🤔', '😴', '🤯', '😱', '🫡', '🥳', '😋', '🙄', '👏', '🙌', '💪', '🤝', '👌', '✌️', '🤞', '👀', '💯', '✨', '🎉', '✅', '❌', '❓', '⭐', '💙', '💚', '💛', '💜', '🖤', '📚', '📝', '⏰', '🧋', '🍜', '⚽', '🎮', '🎵', '🐱', '🐶'];
const MAX_SHOTS = 10; // รูปต่อครั้ง (เซิร์ฟเวอร์รับ 20 ข้อความ/นาที)
const emj = e => h('span.emj', { 'aria-hidden': 'true' }, e); // 0.57.29 เจ้าของ: "อโมจิของจริง" → อิโมจิของเครื่อง (0.57.7 เคยเป็นไอคอนของแอป)
const GROUP_MS = 5 * 60e3;
const GAP_MS = 60 * 60e3; // 0.53.23 ห่างกันเกินชั่วโมง = ขึ้นเวลากลางจอใหม่ // ข้อความของคนเดียวกันห่างกันไม่เกิน 5 นาที = ก้อนเดียว
let ctx = null; // { cloud, live, view, face, myRole, roles, rerender }
const ch = { card: null, ask: false, room: null, chans: null, cur: null, shown: new Set(), freshAt: new Map(), rxAt: new Map(), animOK: false, msgs: new Map(), reads: new Map(), more: new Map(), typing: new Map(), reply: null, edit: null, shots: [], drafts: new Map(), unreadN: new Map(), newN: null, newId: null, err: '', open: false, el: null, stick: true };
const cloud = () => ctx.cloud();
const me = () => cloud()?.user()?.id;
const isMod = () => ['head', 'mod'].includes(ctx.myRole());
const curChan = () => ch.chans?.find(c => c.id === ch.cur) || null;
const member = id => ctx.view()?.members.find(m => m.id === id) || { id: id || 'gone', name: id ? tr`คนที่ออกจากห้องแล้ว` : tr`บัญชีที่ลบแล้ว`, role: 'member' };
const nameOf = id => id === me() ? tr`ฉัน` : member(id).name;
const roleOf = m => m.role || (m.head ? 'head' : 'member');
/* 0.42 ยศเลือกได้ว่าใครพิมพ์ในหัวข้อไหนได้ (supabase/migrations/20261203_0020_room_theme_post_role.sql · room_channel_post_role)
   all ทุกคน · scribe คนจดขึ้นไป · mod ผู้ดูแลขึ้นไป · head หัวห้องเท่านั้น — ทุกคนยังอ่านและกดอีโมจิได้ · หัวข้อของการ์ดงาน = ทุกคน */
const RANK = { member: 0, scribe: 1, mod: 2, head: 3 }, NEED = { all: 0, scribe: 1, mod: 2, head: 3 };
const POST = { all: ['chat', tr`ทุกคน`], scribe: ['edit', tr`คนจดขึ้นไป`], mod: ['shield', tr`ผู้ดูแลขึ้นไป`], head: ['crown', tr`หัวห้องเท่านั้น`] }; // [0] = ชื่อไอคอน
const postOf = c => c?.card ? 'all' : POST[c?.post_role] ? c.post_role : c?.locked ? 'mod' : 'all';
const canPost = c => (RANK[ctx.myRole()] ?? 0) >= NEED[postOf(c)];
/** ชื่อยศตามประเภทห้อง (ชมรม: ทีมงาน ฯลฯ) จาก room.js */
const roleWord = r => ctx.roles?.[r]?.[1] || { head: tr`หัวห้อง`, mod: tr`ผู้ดูแล`, scribe: tr`คนจด` }[r];
const postLabel = k => k === 'all' ? tr`ทุกคน` : k === 'head' ? tr`${roleWord('head')}เท่านั้น` : tr`${roleWord(k)}ขึ้นไป`;

/** room.js เรียกตอนโหลดห้องเสร็จ — เปลี่ยนห้อง = ล้างของห้องเดิม */
export function attachChat(c) {
  ctx = c;
  const rid = ctx.view()?.room.id;
  if (rid !== ch.room) {
    if (ch.open) dropChat();
    Object.assign(ch, { room: rid, chans: null, cur: null, msgs: new Map(), reads: new Map(), more: new Map(), typing: new Map(), reply: null, edit: null, shots: [], newN: null, newId: null, err: '' });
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
    if (!ch.cur || !list.some(c => c.id === ch.cur)) ch.cur = list.find(c => !c.card)?.id || null;
    if (ch.open) { const c = curChan(); if (c) { if (c.unread && !ch.msgs.has(c.id)) ch.unreadN.set(c.id, c.unread); c.unread = c.mention = 0; } draw(); }
    ctx.rerender();
  } catch (e) { if (rid !== ch.room) return; ch.off = !!e.offline; ch.retry = !!e.retryable; ch.err = e.offline ? tr`ออฟไลน์อยู่` : e.message || tr`โหลดแชทไม่ได้`; if (ch.open) draw(); }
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
  } catch (e) { ch.off = !!e.offline; ch.retry = !!e.retryable; ch.err = e.offline ? tr`ออฟไลน์อยู่ ต่อเน็ตแล้วแชทจะโหลดเอง` : e.message || tr`โหลดแชทไม่ได้`; }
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
  if (!ctx || !ch.chans) return '';
  const room = ch.chans.filter(c => !c.card);
  const unread = room.reduce((a, c) => a + (c.unread || 0), 0), at = room.reduce((a, c) => a + (c.mention || 0), 0);
  const last = room.map(c => c.last && { ...c.last, chan: c.name }).filter(Boolean).sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0];
  const line = last ? `${nameOf(last.by)}: ${last.body || (last.photo ? tr`ส่งรูป` : '')}` : tr`ยังไม่มีใครคุย`;
  return h('button.ch-row' + (unread ? '.new' : ''), { id: 'ch-open', onclick: () => openChat(), 'aria-label': tr`แชทของห้อง${unread ? tr` · ยังไม่อ่าน ${unread}` : ''}${at ? tr` · มีคนแท็กคุณ ${at}` : ''}` },
    h('span.ch-ico', { html: BUBBLE }),
    h('span.ch-rt', h('b', tr`แชทของห้อง`, last ? h('small', '· ' + last.chan) : ''), h('small', line)),
    at ? h('b.ch-badge.at', '@' + (at > 1 ? at : '')) : unread ? h('b.ch-badge', String(Math.min(unread, 99))) : h('span.chev', { html: ic('right') }));
}
/** บรรทัดใต้การ์ดงานในหน้าห้อง: มีคำถามรอคำตอบ (เหลือง) / ข้อความล่าสุด + เลขยังไม่อ่าน · ยังไม่มีใครคุย = ไม่แสดง (ไม่รก) */
/** 0.36 ปุ่ม "แชท" ในแถวทางลัดของห้อง: ยังไม่อ่านกี่ข้อความ · มีคนแท็กไหม · ข้อความล่าสุดสั้น ๆ */
export function chatInfo() {
  if (!ctx || !ch.chans) return null;
  const room = ch.chans.filter(c => !c.card);
  const last = room.map(c => c.last).filter(Boolean).sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0];
  return { unread: room.reduce((a, c) => a + (c.unread || 0), 0), at: room.reduce((a, c) => a + (c.mention || 0), 0), line: last ? `${nameOf(last.by)}: ${last.body || (last.photo ? tr`ส่งรูป` : '')}` : '' };
}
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
const REPLY = '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 6l-6 5.5 6 5.5v-3.6c4.6 0 7.8 1.4 10 4.6-.6-5.2-3.8-8.4-10-8.9z"/></svg>';
const SEND = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3.4 20.4 21 12 3.4 3.6l.1 6.5L15 12 3.5 13.9z"/></svg>';

/* ---------------------------------------------------------------- เต็มจอ */
export function openChat(chanId, card = false) {
  if (!ctx?.view() || ch.open) return;
  if (!card) { ch.card = null; if (curChan()?.card) ch.cur = ch.chans.find(c => !c.card)?.id || null; }
  if (chanId) ch.cur = chanId;
  ch.open = true; ch.stick = true;
  ch.el = h('section', { id: 'chat', role: 'dialog', 'aria-modal': 'true', 'aria-label': tr`แชทของห้อง` });
  document.body.append(ch.el); ch.refocus = focusInto(ch.el);
  paintWall(); draw();
  requestAnimationFrame(() => ch.el?.classList.add('show'));
  pushBack({ chat: 1 });
  if (!ch.chans) loadChans().then(() => ch.cur && enter(ch.cur));
  else if (ch.cur) enter(ch.cur);
}
export function closeChat(fromPop = false) {
  if (!ch.open) return;
  keepDraft();
  ch.open = false; ch.ask = false;
  if (!fromPop) dropBack('chat');
  ch.refocus?.(); const el = ch.el; ch.el = null;
  el?.classList.remove('show'); setTimeout(() => el?.remove(), 260);
  ctx?.rerender();
  const back = ch.card && ch.backTo; ch.backTo = null; // เข้าโพสต์จากแชท → กลับ = แชทเดิม
  if (back) { const room = ch.room; setTimeout(() => { if (!ch.open && room === ch.room) openChat(back); }, 280); }
}
/** ปิดเพราะห้องหาย/สลับห้อง = ไม่กลับไปแชทเดิม */
export const dropChat = () => { ch.backTo = null; closeChat(); };
onBack(() => { if (!ch.open) return false; closeChat(true); return true; });
// 0.96 Esc = ปิดแชท (ทีละชั้น: มีกล่อง/เมนูทับอยู่ = ชั้นนั้นก่อน) · พิมพ์ค้างอยู่ = ออกจากช่องพิมพ์ก่อน ข้อความไม่หาย
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || e.defaultPrevented || !ch.open || topLayer() !== ch.el) return;
  e.stopImmediatePropagation(); const ta = ch.el.querySelector('#ch-in');
  if (ta && ta === document.activeElement && ta.value.trim()) ch.el.focus({ preventScroll: true }); else closeChat();
});
function enter(id) {
  const order = (ch.chans || []).filter(c => !c.card).map(c => c.id), a = order.indexOf(ch.cur), b = order.indexOf(id);
  if (ch.open && a >= 0 && b >= 0 && a !== b) { ch.swapAt = Date.now(); ch.swapDir = b > a ? 1 : -1; } // 0.53.33 ข้อความของหัวข้อใหม่เลื่อนเข้ามาจากฝั่งที่กด
  if (id !== ch.cur) { keepDraft(); const ta = ch.el?.querySelector('#ch-in'); if (ta) { ta.value = draftOf(id); delete ta.dataset.edit; } }
  const n = (ch.chans || []).find(c => c.id === id)?.unread || ch.unreadN.get(id) || 0; ch.unreadN.delete(id);
  ch.newN = n ? { id, n } : null; ch.newId = null; ch.toNew = false;
  ch.cur = id; ch.reply = ch.edit = null; ch.stick = true; ch.animOK = false;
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
const WALLS = [['', tr`เดิม`], ['sky', tr`ฟ้า`], ['mint', tr`เขียว`], ['rose', tr`ชมพู`], ['lilac', tr`ม่วง`], ['sand', tr`ครีม`], ['grid', tr`กระดาษกราฟ`], ['rule', tr`สมุดเส้น`], ['dusk', tr`กรมท่า`]];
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
function setWall(k) { try { const w = walls(); if (k) w[ch.room] = k; else delete w[ch.room]; localStorage.setItem(WALL_KEY, JSON.stringify(w)); } catch { toast(tr`เครื่องนี้จำพื้นหลังไว้ไม่ได้`); } return paintWall(); }
async function wallSheet() {
  const room = ch.room, grid = h('div.ch-walls', { role: 'group', 'aria-label': tr`ธีมแชท` }), mini = () => [h('i'), h('i.me'), h('i')];
  const own = async () => {
    const f = await pickImage(); if (!f) return;
    try {
      const { blob, url } = await prepareImage(f); URL.revokeObjectURL(url);
      await (await caches.open(WALL_CACHE)).put(wallReq(room), new Response(blob, { headers: { 'content-type': blob.type } }));
      if (wallUrl.has(room)) URL.revokeObjectURL(wallUrl.get(room)); wallUrl.delete(room);
      if (room === ch.room) await setWall('photo'); paint();
    } catch (e) { toast(e.message || tr`ใช้รูปนี้ไม่ได้ ลองรูปอื่น`); }
  };
  const paint = async () => {
    const now = walls()[room] || '', pic = await wallPhoto(room).catch(() => '');
    put(grid, WALLS.map(([k, label]) => h('button.ch-sw', { type: 'button', 'aria-pressed': String(now === k), onclick: async () => { await setWall(k); paint(); } }, h('span', { 'data-wall': k || 'none', 'aria-hidden': 'true' }, mini()), label)),
      pic ? h('button.ch-sw', { type: 'button', 'aria-pressed': String(now === 'photo'), onclick: async () => { await setWall('photo'); paint(); } }, h('span', { 'data-wall': 'photo', 'aria-hidden': 'true', style: { '--wall': `url("${pic}")` } }, mini()), tr`รูปของฉัน`) : '',
      h('button.ch-sw.add', { type: 'button', onclick: own }, h('span', { 'aria-hidden': 'true', html: ic('img') }), pic ? tr`เปลี่ยนรูป` : tr`ใช้รูปของฉัน`));
  };
  await paint();
  openModal({ title: tr`ธีมแชท`, body: h('div', h('p.muted', tr`เห็นแค่คุณ`), grid) });
}
const wallBtn = () => h('button.ch-wp', { type: 'button', id: 'ch-wall', 'aria-label': tr`เปลี่ยนธีมแชท`, onclick: wallSheet, html: ic('palette') });

/* ---------------------------------------------------------------- วาด */
/** 0.40 กระดิ่ง: ตั้งแจ้งเตือนแชทของห้องนี้ได้จากในแชทเลย (เปิด/เรียกฉัน/ปิด · พัก) */
function bellBtn() {
  if (!ctx.notify) return '';
  const st = ctx.bell?.() || 'on';
  return h('button.ch-bell' + (st !== 'on' ? '.off' : ''), { id: 'ch-bell', onclick: () => ctx.notify(),
    'aria-label': st === 'snooze' ? tr`แจ้งเตือนห้องนี้: พักอยู่` : st === 'off' ? tr`แจ้งเตือนแชท: ปิดอยู่` : tr`ตั้งแจ้งเตือนแชท`, html: ic('bell') });
}
/** 0.99.101 รูปกลุ่ม: ห้องที่ตั้งรูป/โลโก้เอง = ของห้อง · ยังไม่ตั้ง = หน้าเพื่อน 2 คนซ้อนกัน (เดิมเป็นไอคอนโรงเรียนสำเร็จรูป เหมือนกันทุกห้อง) */
function groupPic(size) {
  const pals = ctx.view().members.filter(m => !m.me && !isBlocked(m.id)).sort((a, b) => !!b.avatar - !!a.avatar).slice(0, 2);
  if (!pals.length || ctx.ownLogo?.()) return ctx.logo ? ctx.logo(size > 60 ? 'span.rlogo.ch-ilogo' : 'span.rlogo.ch-logo') : '';
  return h('span.ch-duo' + (pals.length < 2 ? '.one' : ''), { style: { '--d': size + 'px' }, 'aria-hidden': 'true' }, pals.map(m => ctx.face(m, Math.round(size * (pals.length < 2 ? 1 : .68)), false)));
}
function draw(scroll) {
  const el = ch.el; if (!el) return;
  const v = ctx.view(), c = curChan();
  const old = el.querySelector('.ch-list'), fromBottom = old ? old.scrollHeight - old.scrollTop : 0;
  const keepInput = el.querySelector('#ch-in'), tabX = el.querySelector('.ch-tabs')?.scrollLeft || 0;
  const on = v.members.filter(m => !m.me && ctx.online(m));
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
  const card = cardNow();
  const tabs = card ? h('div.ch-tabs.none') : tabsView();
  el.classList.toggle('x', !!card); // 0.55 คุยใต้งานแบบ X: งานเป็นโพสต์ด้านบน คำตอบเรียงใต้ ทุกแถวมีรูป ชื่อ เวลา
  put(el,
    card ? h('header.ch-top.card',
      h('button.ch-back', { onclick: () => closeChat(), 'aria-label': tr`กลับไปหน้าห้อง`, html: ic('back') }),
      h('div.ch-title.mid', h('b', tr`โพสต์`)), bellBtn(), // 0.67.2 หัวแบบหน้าโพสต์ X: ‹ · "โพสต์" กลาง · กระดิ่ง · •••
      ctx.more ? h('button.ch-pmore', { type: 'button', 'aria-label': tr`รายละเอียด แก้ไข ลบ`, html: ic('more'), onclick: () => { const c = cardNow(); ch.backTo = null; closeChat(); if (c) setTimeout(() => ctx.more(c), 280); } }) : '')
    : h('header.ch-top',
      h('button.ch-back', { onclick: () => closeChat(), 'aria-label': tr`กลับไปหน้าห้อง`, html: ic('left') }),
      // 0.53.14 หัวแชทแบบแอปแชท: รูปห้องวงกลม (จุดเขียว = มีคนออนไลน์) · ชื่อ · สถานะ
      h('button.ch-who', { type: 'button', onclick: () => ctx.profile?.(), 'aria-label': tr`โปรไฟล์กลุ่ม ${v.room.name}`, disabled: !ctx.profile },
        h('span.ch-hav', { 'aria-hidden': 'true' }, groupPic(40), on.length ? h('i.ch-ondot') : ''),
        h('span.ch-title' + (on.length ? '' : '.off'), h('b', v.room.name), h('small', on.length ? tr`ออนไลน์ ${on.length + 1} คน` : tr`${v.members.length} คน`))), wallBtn(), bellBtn()),
    tabs, list,
    composer(keepInput));
  tabs.scrollLeft = tabX;
  slideTabPill(tabs);
  // ข้อความของหัวข้อใหม่เลื่อนเข้า · วาดใหม่ระหว่างเล่น (โหลดข้อความเสร็จ) = เล่นต่อจากจุดเดิม
  const swapAge = Date.now() - (ch.swapAt || 0);
  if (swapAge < SWAP_MS && motionOK()) { list.classList.add(ch.swapDir > 0 ? 'sw-r' : 'sw-l'); list.style.setProperty('--sw-d', -swapAge + 'ms'); }
  if (menu) el.append(menu); // 0.53.27 มีข้อความใหม่เข้ามาตอนเปิดเมนูข้อความค้างอยู่ = เมนูยังอยู่
  requestAnimationFrame(() => tabs.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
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
/** หัวข้อคุย (ช่อง) เป็นแท็บแบบชิปของแอป · แตะหัวข้อที่เปิดอยู่ซ้ำ (หัวห้อง/ผู้ดูแล) = แก้หัวข้อ */
function tabsView() {
  const mod = isMod();
  return h('nav.ch-tabs', { role: 'tablist', 'aria-label': tr`หัวข้อคุย` },
    h('span.ch-tabpill', { 'aria-hidden': 'true' }), // 0.53.33 เม็ดกรมท่าของหัวข้อที่เลือก เลื่อนไปหาหัวข้อใหม่
    (ch.chans || []).filter(c => !c.card).map(c => h('button.ch-tab' + (c.id === ch.cur ? '.on' : '') + (c.unread ? '.new' : ''), { role: 'tab', 'aria-selected': String(c.id === ch.cur), 'data-ch': c.id,
      'aria-label': trText(c.name) + (postOf(c) !== 'all' ? tr` (พิมพ์ได้: ${postLabel(postOf(c))})` : '') + (c.unread ? tr` · ยังไม่อ่าน ${c.unread}` : ''),
      onclick: () => c.id !== ch.cur ? enter(c.id) : mod && chanEdit(c) },
      postOf(c) !== 'all' ? h('span.ch-lk', { html: ic(POST[postOf(c)][0]) }) : '', trText(c.name),
      c.mention ? h('b.ch-badge.at', '@') : c.unread && c.id !== ch.cur ? h('b.ch-badge', String(Math.min(c.unread, 99))) : '')),
    mod ? h('button.ch-tab.add', { 'aria-label': tr`เพิ่มหัวข้อคุย`, onclick: () => chanEdit(null), html: ic('plus') }) : '');
}

function dayLabel(d) {
  const t = new Date(), y = new Date(Date.now() - 864e5), same = (a, b) => a.toDateString() === b.toDateString();
  return same(d, t) ? tr`วันนี้` : same(d, y) ? tr`เมื่อวาน` : d.toLocaleDateString(LOCALE, { weekday: 'short', day: 'numeric', month: 'short' });
}
const hm = d => d.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' });
function msgsView() {
  const c = curChan(), list = ch.msgs.get(ch.cur);
  if (!c || !list) return ch.err ? netFail({ off: ch.off, what: tr`แชท`, msg: ch.err, retry: ch.retry ? chatRetry : null, small: true }) : chatSkeleton(); // 0.52 โครงฟองข้อความระหว่างรอ · 0.53.49 ล้ม = เหตุผล + ปุ่มลองใหม่
  const out = [];
  if (ch.more.get(ch.cur)) out.push(h('button.ch-older', { onclick: e => olderNow(e.currentTarget) }, tr`ดูข้อความก่อนหน้า`));
  // 0.53.14 หน้าแนะนำห้อง แบบแอปแชท · 0.53.24 โชว์ที่ต้นแชทเสมอ (เลื่อนถึงข้อความแรกสุด = เจอหัวห้องแบบ IG) ไม่ใช่แค่ตอนยังไม่มีใครคุย
  if (!cardNow() && ctx.logo && !ch.more.get(ch.cur)) { const v = ctx.view();
    out.push(h('div.ch-intro' + (list.length ? '.top' : ''), groupPic(84), h('b', v.room.name), h('small', tr`${v.members.length} คน · หัวข้อ${trText(c.name)}`),
      ctx.profile ? h('button.ch-iprof', { type: 'button', onclick: () => ctx.profile() }, tr`ดูโปรไฟล์กลุ่ม`) : '',
      list.length ? '' : h('p', postOf(c) !== 'all' ? tr`${postLabel(postOf(c))}พิมพ์ได้` : tr`ยังไม่มีใครคุย`))); }
  const xc = cardNow();
  if (xc && !ch.more.get(ch.cur)) out.push(postHead(xc, list));
  if (!list.length && xc) out.push(h('div.chx-none', h('b', tr`ยังไม่มีใครตอบ`), h('small', tr`ติดข้อไหน ถามได้เลย`)));
  if (!list.length && !xc && !ctx.logo) out.push(h('div.ch-hello', h('span', { html: BUBBLE }), h('b', cardNow() ? tr`ยังไม่มีใครถามเรื่องงานนี้` : tr`ยังไม่มีใครคุยเรื่อง${trText(c.name)}`),
    !cardNow() && postOf(c) !== 'all' ? h('small', tr`${postLabel(postOf(c))}พิมพ์ได้`) : ''));
  const card = cardNow(), autoAt = card ? list.findLast(m => !m.deleted && ASK_RE.test(m.body || '')) : null;
  const last = list.findLast(m => !isBlocked(m.by)), seenAt = seenMap(list);
  const runs = xc ? new Map() : albums(list);
  const posts = xc ? [] : postsIn(list);
  let prev = null, alb = null, albSeen = [], pi = 0;
  const untilPost = at => { for (; pi < posts.length && Date.parse(posts[pi].created_at) < at; pi++) { // งานของห้องแทรกตามเวลาที่โพสต์
    const p = posts[pi], d = new Date(p.created_at), day = !prev || new Date(prev.at).toDateString() !== d.toDateString();
    if (day || d - new Date(prev.at) >= GAP_MS) out.push(h('div.ch-day', h('span', day ? `${dayLabel(d)} ${hm(d)}` : hm(d))));
    out.push(postView(p)); prev = { at: p.created_at, by: 'post' };
  } };
  for (const m of list) {
    if (isBlocked(m.by)) continue; // บล็อกแล้ว (เซิร์ฟเวอร์กรองให้อยู่แล้ว · กันข้อความที่ค้างในเครื่อง)
    const d = new Date(m.at); untilPost(+d);
    const newDay = !prev || new Date(prev.at).toDateString() !== d.toDateString();
    if (!xc && (newDay || d - new Date(prev.at) >= GAP_MS)) { out.push(h('div.ch-day', h('span', newDay ? `${dayLabel(d)} ${hm(d)}` : hm(d)))); prev = null; } // 0.53.23 เวลากลางจอ แทนเวลาในทุกฟอง
    if (m.id === ch.newId) { out.push(h('div.ch-new', { role: 'separator' }, h('span', tr`ข้อความใหม่`))); prev = null; }
    const join = !xc && prev && prev.by === m.by && !m.reply && !prev.deleted && d - new Date(prev.at) < GROUP_MS;
    // 0.53.29 ข้อความใหม่เลื่อนเข้า · วาดใหม่ระหว่างเล่น (เช่น "อ่านแล้ว" อัปเดต) = เล่นต่อจากจุดเดิม ไม่เริ่มใหม่/ไม่สะดุด
    if (ch.animOK && !ch.shown.has(m.id)) ch.freshAt.set(m.id, Date.now());
    ch.shown.add(m.id);
    const age = ch.freshAt.has(m.id) ? Date.now() - ch.freshAt.get(m.id) : Infinity;
    if (age > 1500) ch.freshAt.delete(m.id);
    const run = runs.get(m.id), node = msgView(m, join || !!run, list, age < IN_MS ? age : null);
    if (run) { // 0.99.100 รูปติดกันของคนเดียวกัน = อัลบั้ม 2 คอลัมน์ · แต่ละรูปยังกดดู กดอีโมจิ ตอบกลับได้เหมือนเดิม
      if (m === run[0]) { alb = albumView(m, join, run); albSeen = []; out.push(alb.el); }
      alb.grid.append(node);
      if (m !== run.at(-1)) { albSeen.push(...(seenAt.get(m.id) || [])); prev = m; continue; }
      if (albSeen.length) seenAt.set(m.id, [...albSeen, ...(seenAt.get(m.id) || [])]);
    } else out.push(node);
    if (xc) { /* แบบ X ไม่มี "อ่านแล้ว" ใต้ข้อความ */ }
    else if (m === last && m.by === me() && !m.pending && !m.deleted) out.push(receipt(m, seenAt.get(m.id) || []));
    else if (seenAt.get(m.id)?.length) out.push(seenRow(m, seenAt.get(m.id)));
    if (m === autoAt) out.push(autoAnswer(card));
    prev = m;
  }
  untilPost(Infinity);
  ch.animOK = true; // 0.53.29 วาดรอบแรกของช่องนี้แล้ว · ข้อความที่มาหลังจากนี้ค่อยเลื่อนเข้ามา
  if (ch.err) out.push(h('p.ch-err', ch.err));
  return out;
}
/* 0.99.101 งานที่โพสต์ในห้องขึ้นในหัวข้อแรกของแชทเอง เหมือนแชร์โพสต์ (ข้อมูลจากฟีด ไม่ได้เพิ่มข้อความในฐานข้อมูล · ไม่นับเป็นข้อความใหม่)
   ข้อความเก่ายังโหลดไม่หมด = เอาเฉพาะงานในช่วงที่เห็น · ถึงต้นแชทแล้ว = งานก่อนหน้านั้นอีกไม่เกิน 3 */
function postsIn(list) {
  if (ch.cur !== (ch.chans || []).find(c => !c.card)?.id) return [];
  const all = (ctx.view().cards || []).filter(c => c.created_at && (!c.state || c.state === 'live') && !(c.by_id && isBlocked(c.by_id))).sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
  const t0 = list.length ? Date.parse(list[0].at) : Infinity, at = all.findIndex(c => Date.parse(c.created_at) >= t0), cut = at < 0 ? all.length : at;
  return all.slice(ch.more.get(ch.cur) ? cut : Math.max(0, cut - 3));
}
function postView(card) {
  const by = card.by_id ? member(card.by_id) : null, mine = !!card.mine || card.by_id === me(), gc = ctx.gcFace?.(card), who = gc ? 'Classroom' : mine ? tr`ฉัน` : card.by || by?.name || tr`เพื่อน`;
  const due = card.due_date ? ctx.dueText(card.due_date, card.title) : null, pic = card.photo ? ctx.cardPic?.(card, () => ch.open && !ch.card && draw()) : '', total = ctx.view().members.length;
  const go = () => { const from = ch.cur; closeChat(); setTimeout(() => { ch.backTo = from; openCardTalk(card); }, 300); };
  return h('div.ch-post' + (mine ? '.mine' : ''), { 'data-card': card.id },
    mine ? '' : h('span.ch-av', { 'aria-hidden': 'true' }, gc || (by ? ctx.face(by, 28, false) : ctx.cardIcon(card))),
    h('button.ch-pcard', { type: 'button', onclick: go, 'aria-label': tr`${who} โพสต์งาน ${card.title}` },
      h('span.ch-pby', h('b', who), ' ' + tr`โพสต์งาน`),
      card.photo ? h('span.ch-ppic' + (pic ? '' : '.ld-img'), pic ? h('img', { src: pic, alt: '' }) : '') : '',
      h('span.ch-ptxt', h('b', card.title), !card.photo && card.note ? h('span.ch-pnote', card.note) : '',
        h('span.ch-pmeta', due ? h('em' + (due.hot ? '.hot' : ''), due.text) : '', card.subject ? h('span', subjText(card.subject)) : '', h('span', tr`เสร็จ ${card.done || 0}/${total}`)))));
}
/** รูปล้วนของคนเดียวกันส่งติด ๆ กัน 2 รูปขึ้นไป → Map(id → ข้อความทั้งชุด) */
function albums(list) {
  const out = new Map(); let run = [];
  const end = () => { if (run.length > 1) run.forEach(m => out.set(m.id, run)); run = []; };
  for (const m of list) {
    if (isBlocked(m.by)) continue;
    const pic = m.photo && !m.body && !m.reply && !m.deleted && !m.q, p = run.at(-1);
    if (!pic || p && (p.by !== m.by || m.id === ch.newId || new Date(m.at) - new Date(p.at) >= GROUP_MS || new Date(m.at).toDateString() !== new Date(p.at).toDateString())) end();
    if (pic) run.push(m);
  }
  end(); return out;
}
function albumView(m, join, run) {
  const who = member(m.by), mine = m.by === me(), grid = h('div.ch-grid');
  return { grid, el: h('div.ch-alb' + (mine ? '.mine' : '') + (join ? '.join' : ''), { role: 'group', 'aria-label': tr`${run.length} รูปจาก ${nameOf(m.by)}` },
    mine ? '' : avView(who, join), h('div.ch-albm', mine || join ? '' : headView(who), grid)) };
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
  return h('button.ch-seen' + (m.by === me() ? '.mine' : ''), { type: 'button', onclick: () => seenSheet(m), 'aria-label': tr`อ่านถึงตรงนี้: ${ids.map(nameOf).join(', ')}` }, faces(ids));
}
/** ใต้ข้อความล่าสุดของฉัน: ส่งแล้ว → อ่านแล้ว N คน → อ่านแล้วทุกคน */
function receipt(m, here) {
  const all = readersOf(m), others = (ctx.view()?.members || []).filter(x => !x.me && !isBlocked(x.id)).length;
  if (!all.length || readsOff) return h('small.ch-sent', trc('msg', 'ส่งแล้ว'));
  const label = all.length >= others ? tr`อ่านแล้วทุกคน` : tr`อ่านแล้ว ${all.length} คน`;
  return h('button.ch-seen.mine.rc', { type: 'button', onclick: () => seenSheet(m), 'aria-label': `${label}: ${all.map(nameOf).join(', ')}` }, faces(here.length ? here : all), h('small', label));
}
/** 0.57.32 แตะรูปเพื่อนในแชท = หน้าโปรไฟล์ (เดิม = พิมพ์ @ชื่อ · ยัง @ ได้ด้วยการพิมพ์ @) · ปิดแชทก่อน แล้วกดกลับ = แชทเดิมเปิดต่อ */
const canSee = id => !!ctx.openProfile && id !== me() && !!ctx.view()?.members.some(x => x.id === id);
function toProfile(id) {
  if (!canSee(id)) return;
  const back = { chan: ch.cur, card: ch.card || null };
  ch.backTo = null; closeChat(); setTimeout(() => ctx.openProfile(id, back), 280);
}
/** แตะ "อ่านแล้ว" = ใครอ่านแล้ว · ใครยังไม่อ่าน */
function seenSheet(m) {
  const read = readersOf(m), v = ctx.view(), not = (v?.members || []).filter(x => !x.me && x.id !== m.by && !isBlocked(x.id) && !read.includes(x.id));
  const at = id => ch.reads.get(ch.cur)?.get(id), row = (x, t) => h(canSee(x.id) ? 'button.ch-rdrow' : 'div.ch-rdrow', canSee(x.id) ? { type: 'button', 'aria-label': tr`ดูโปรไฟล์ ` + x.name, onclick: () => { closeModal(); setTimeout(() => toProfile(x.id), 320); } } : {}, ctx.face(x, 32, false), h('b.ch-rdname', x.name), t ? h('small', hm(new Date(t))) : '');
  openModal({ title: tr`อ่านแล้ว`, label: tr`คนที่อ่านข้อความนี้`, body: h('div.ch-rdbox',
    h('p.ch-prev', h('b', nameOf(m.by)), h('span', m.body || tr`รูป`)),
    h('p.rm-grp', tr`อ่านแล้ว · ${read.length}`), read.length ? read.map(id => row(member(id), at(id))) : h('p.muted', tr`ยังไม่มีใครอ่าน`),
    not.length ? [h('p.rm-grp', tr`ยังไม่อ่าน · ${not.length}`), not.map(x => row(x))] : '') });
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
const avView = (who, join) => h('button.ch-av' + (join ? '.j' : ''), { onclick: e => { e.stopPropagation(); toProfile(who.id); }, 'aria-label': tr`ดูโปรไฟล์ ` + who.name, tabindex: join ? '-1' : null }, ctx.face(who, 28, false));
/** ชื่อเพื่อน + ไอคอนยศ (0.99.101 ชื่อยศให้โปรแกรมอ่านจอ · ไม่พิมพ์ซ้ำทุกก้อน) */
const headView = who => { const r = roleOf(who); return h('div.ch-head', h('b', who.name), r !== 'member' ? h('span.ch-role', { title: ctx.roles[r][1] }, ctx.roles[r][0] ? icon(ctx.roles[r][0]) : '', h('span.ch-sr', ctx.roles[r][1])) : ''); };
/** 0.99.100 ข้อความที่ตอบถึง: อยู่เหนือฟอง ซ้อนใต้ฟองนิดนึง (แบบ IG) · เป็นรูป = เห็นรูปย่อ · หน้าโพสต์ (x) = กล่องอ้างอิงในข้อความแบบเดิม */
function quoteView(m, list, x) {
  const q = m.reply, name = nameOf(q.by), src = list.find(y => y.id === q.id && y.photo && !y.deleted), text = q.body || (q.photo ? tr`รูป` : tr`ข้อความถูกลบ`);
  const go = { type: 'button', onclick: e => { e.stopPropagation(); jump(q.id); } };
  if (x) return h('button.ch-quote', go, h('b', name), h('span', text));
  const mine = m.by === me(), self = q.by === m.by;
  const label = mine ? self ? tr`คุณตอบกลับตัวเอง` : tr`คุณตอบกลับ ${name}` : q.by === me() ? tr`ตอบกลับคุณ` : self ? tr`ตอบกลับตัวเอง` : tr`ตอบกลับ ${name}`;
  return h('button.ch-quote.up', go, h('small.ch-qto', h('i', { html: REPLY }), label), h('span.ch-qb' + (src ? '.pic' : ''), src ? thumb(src) : '', src && !q.body ? '' : h('span', text)));
}
function thumb(m) { const img = h('img.ch-qpic', { alt: tr`รูป`, decoding: 'async' }); if (m.local) img.src = m.local; else picSrc(m.photo).then(u => { img.src = u; }, () => {}); return img; }
function msgView(m, join, list = [], fresh = null) {
  const who = member(m.by), r = roleOf(who), mine = m.by === me();
  const atMe = !mine && ((m.mentions || []).includes(me()) || (m.reply && m.reply.by === me()));
  const bub = [], chosenBy = list.find(q => q.q && q.best === m.id);
  if (m.q && !m.deleted) bub.push(h('span.ch-tag.q', m.best ? tr`คำถาม · ได้คำตอบแล้ว` : tr`คำถาม`));
  if (chosenBy && !m.deleted) bub.push(h('span.ch-tag.best', tr`✓ ใช้ได้ · ${nameOf(chosenBy.by)}เลือก`));
  const x = !!cardNow(), quote = m.reply && !m.deleted && !isBlocked(m.reply.by) ? quoteView(m, list, x) : '';
  if (quote && x) bub.push(quote);
  if (m.deleted) bub.push(h('p.ch-gone', tr`ข้อความถูกลบ`));
  else {
    if (m.photo) bub.push(picView(m));
    if (m.body) bub.push(h('p.ch-text', richText(m.body)));
  }
  bub.push(h('small.ch-time', m.edited && !m.deleted ? tr`แก้แล้ว · ` : '', hm(new Date(m.at))));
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
  if (x) return xView(m, who, r, mine, atMe, bub, props, fresh, !!chosenBy && !m.deleted);
  return h('article.ch-msg' + (mine ? '.mine' : '') + (join ? '.join' : '') + (atMe ? '.atme' : '') + (m.pending ? '.pend' : '') + (m.deleted ? '.gone' : '') + (quote ? '.re' : '') + (m.q && !m.deleted ? '.isq' : '') + (chosenBy && !m.deleted ? '.isbest' : '') + (m.photo && !m.body && !m.reply ? '.onlypic' : '') + (emojiOnly(m) ? '.emo' : '') + (fresh != null ? '.in' : ''), props,
    mine ? '' : avView(who, join), // 0.53.14 รูปทุกข้อความ แต่โชว์เฉพาะข้อความสุดท้ายของกลุ่ม (CSS)
    h('div.ch-main',
      mine || join ? '' : headView(who), quote,
      h('div.ch-bub', bub),
      (m.reactions || []).length ? h('div.ch-reacts', m.reactions.map(x =>
        h('button.ch-rx' + (x.me ? '.me' : '') + (x.e === '❤️' ? '.love' : '') + rxState(m, x.e).cls, { 'data-e': x.e, style: rxState(m, x.e).style, 'aria-pressed': String(!!x.me), 'aria-label': tr`${x.e} ${x.n} คน`, onclick: e => { e.stopPropagation(); react(m, x.e, !x.me); } }, emj(x.e), x.n > 1 ? h('b', String(x.n)) : ''))) : '',
      m.edited && !m.deleted ? h('small.ch-edited', tr`แก้ไขแล้ว`) : '',
      m.pending ? (m.failed ? h('small.ch-pend.bad', tr`ส่งไม่ได้ · แตะเพื่อลองใหม่`) : h('small.ch-pend', tr`กำลังส่ง`, dots())) : ''),
    stamp);
}
/** 0.55 คำตอบใต้โพสต์แบบ X: รูป · ชื่อ · เวลา ทุกแถว (ของฉันก็ชิดซ้าย) · ข้อความไม่อยู่ในฟอง · ปุ่ม ตอบ / ❤️ ใต้ข้อความ */
function xView(m, who, r, mine, atMe, bub, props, fresh, best) {
  const love = (m.reactions || []).find(x => x.e === '❤️'), others = (m.reactions || []).filter(x => x.e !== '❤️');
  return h('article.ch-msg.chx' + (atMe ? '.atme' : '') + (m.pending ? '.pend' : '') + (m.q && !m.deleted ? '.isq' : '') + (best ? '.isbest' : '') + (fresh != null ? '.in' : ''), props,
    canSee(who.id) ? h('button.ch-av', { type: 'button', 'aria-label': tr`ดูโปรไฟล์ ` + who.name, onclick: e => { e.stopPropagation(); toProfile(who.id); } }, ctx.face(who, 36, false)) : h('span.ch-av', { 'aria-hidden': 'true' }, ctx.face(who, 36, false)),
    h('div.ch-main',
      h('div.ch-head', h('b', mine ? tr`ฉัน` : who.name), r !== 'member' ? h('span.ch-role', ctx.roles[r][0] ? icon(ctx.roles[r][0]) : '', ' ' + ctx.roles[r][1]) : '', h('small', '· ' + ago(m.at))),
      h('div.ch-bub', bub.slice(0, -1)),
      others.length ? h('div.ch-reacts', others.map(x => h('button.ch-rx' + (x.me ? '.me' : ''), { 'data-e': x.e, 'aria-pressed': String(!!x.me), 'aria-label': tr`${x.e} ${x.n} คน`, onclick: e => { e.stopPropagation(); react(m, x.e, !x.me); } }, emj(x.e), x.n > 1 ? h('b', String(x.n)) : ''))) : '',
      m.pending ? (m.failed ? h('small.ch-pend.bad', tr`ส่งไม่ได้ · แตะเพื่อลองใหม่`) : h('small.ch-pend', tr`กำลังส่ง`, dots()))
        : m.deleted ? '' : h('div.chx-acts',
          h('button', { type: 'button', 'aria-label': tr`ตอบ ${who.name}`, onclick: e => { e.stopPropagation(); ch.reply = m; ch.ask = false; draw(); ch.el?.querySelector('#ch-in')?.focus(); } }, h('span', { html: BUBBLE }), tr`ตอบ`),
          h('button' + (love?.me ? '.on' : ''), { type: 'button', 'aria-pressed': String(!!love?.me), 'aria-label': tr`ถูกใจ${love ? tr` ${love.n} คน` : ''}`, onclick: e => { e.stopPropagation(); if (!love?.me) { ch.liked = { id: m.id, t: Date.now() }; navigator.vibrate?.(8); } react(m, '❤️', !love?.me); } },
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
const motionOK = () => !matchMedia('(prefers-reduced-motion: reduce)').matches && !!Element.prototype.animate;
/** ข้อความที่มีแต่อีโมจิ 1–3 ตัว = ตัวใหญ่ ไม่มีฟอง (แบบแอปแชท) */
const EMO_RE = /^(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\u200d|\ufe0f|\s)+$/u;
const emojiOnly = m => {
  const b = m.body?.trim();
  if (!b || m.deleted || m.photo || m.reply || m.q || b.length > 24 || !EMO_RE.test(b)) return false;
  return typeof Intl.Segmenter !== 'function' || [...new Intl.Segmenter().segment(b.replace(/\s/g, ''))].length <= 3;
};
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
  const box = h('button.ch-pic', { 'aria-label': tr`ดูรูปเต็มจอ`, onclick: async e => { e.stopPropagation(); if (m.failed) return retry(m); if (m.pending) return; try { viewPhoto(m.local || await picSrc(m.photo, true), tr`รูปในแชท`); } catch { toast(tr`เปิดรูปไม่ได้ ลองอีกครั้ง`); } } }, img);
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
  if (!canPost(c)) return h('div.ch-compose.off', h('p', icon(POST[postOf(c)][0]), tr` หัวข้อนี้ให้${postLabel(postOf(c))}พิมพ์`));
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
    if (!had && from && motionOK()) ch.rxAt.set(m.id + '|' + e, { t0: Date.now(), fly: true }); // วาดเม็ดแบบ "รออีโมจิลอยมา" ตั้งแต่แรก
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
    onclick: () => { const x = now(m), had = mineOf(e); closeModal(); if (!had) ch.rxAt.set(m.id + '|' + e, { t0: Date.now(), fly: false }); react(x, e, !had); } }, emj(e)))) });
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

/* ---------------------------------------------------------------- หัวข้อคุย (ช่อง) */
function chanEdit(c) {
  const inp = h('input.field', { id: 'ch-cname', maxlength: 24, value: trText(c?.name || ''), 'aria-label': tr`ชื่อหัวข้อ`, autocomplete: 'off' });
  const clean = v => v.replace(/^#+/, '').trim(), nameOk = inlineCheck(inp, v => clean(v) ? '' : tr`ตั้งชื่อหัวข้อก่อน`);
  // 0.42 ใครพิมพ์ได้ (แทนติ๊ก "หัวข้อประกาศ") · ผู้ดูแลเลือก "หัวห้องเท่านั้น" ไม่ได้
  let who = postOf(c);
  const head = ctx.myRole() === 'head', fixed = !head && who === 'head';
  const opts = Object.keys(POST).filter(k => head || k !== 'head');
  const tip = h('small.ch-whotip');
  const tipOf = k => k === 'all' ? tr`ทุกคนในห้องพิมพ์ได้` : tr`${postLabel(k)}พิมพ์ได้ · คนอื่นอ่านได้`;
  const seg = h('div.ch-who', { role: 'radiogroup', 'aria-label': tr`ใครพิมพ์ในหัวข้อนี้ได้` }, opts.map(k => h('button', { type: 'button', role: 'radio', 'data-who': k, 'aria-checked': String(k === who), disabled: fixed,
    onclick: e => { who = k; seg.querySelectorAll('button').forEach(b => b.setAttribute('aria-checked', String(b === e.currentTarget))); tip.textContent = tipOf(k); } },
    h('span', { html: ic(POST[k][0]) }), postLabel(k))));
  tip.textContent = fixed ? tr`${roleWord('head')}ตั้งไว้ · แก้ได้เฉพาะ${roleWord('head')}` : tipOf(who);
  const go = async () => {
    let name = clean(inp.value); if (!nameOk.ok()) return; if (c && name === trText(c.name)) name = c.name; // ชื่อที่ไม่ได้แก้ = เก็บตามเดิม (โหมดอังกฤษโชว์คำแปล)
    try {
      let id = c?.id;
      await whileBusy(async () => { // 0.53.69 ปุ่มบันทึกหมุน/กดซ้ำไม่ได้ระหว่างรอ (2–3 คำสั่งต่อกัน)
        if (c) await cloud().rpc('room_channel_edit', { p_channel: c.id, p_name: name, p_locked: null });
        else { id = await cloud().rpc('room_channel_add', { p_room: ch.room, p_name: name, p_locked: false }); if (id) ch.cur = id; }
        if (id && !fixed && who !== (c ? postOf(c) : 'all')) await cloud().rpc('room_channel_post_role', { p_channel: id, p_role: who });
      });
      closeModal(); toast(c ? tr`แก้หัวข้อแล้ว` : tr`เพิ่มหัวข้อ ${name} แล้ว`); cast(); await loadChans(); if (!c) enter(ch.cur); else draw();
    } catch (e) { toast(e.offline ? tr`ต่อเน็ตก่อนนะ` : e.message || tr`ทำไม่สำเร็จ`); }
  };
  inp.onkeydown = e => { if (e.key === 'Enter') go(); };
  openModal({ title: c ? tr`แก้หัวข้อ ${trText(c.name)}` : tr`เพิ่มหัวข้อคุย`, body: h('div.ch-cform',
    h('div', floatLabel(inp, tr`ชื่อหัวข้อ`), nameOk.err, counter(inp)),
    h('div.ch-whobox', h('p.rm-grp', tr`ใครพิมพ์ในหัวข้อนี้ได้`), seg, tip),
    c ? h('button.linkbtn.danger', { onclick: async () => {
      closeModal();
      if (!await confirmBox({ title: tr`ลบหัวข้อ ${trText(c.name)}?`, body: tr`ข้อความทั้งหมดในหัวข้อนี้จะหายไปด้วย`, ok: tr`ลบหัวข้อ`, danger: true })) return;
      try { await cloud().rpc('room_channel_delete', { p_channel: c.id }); toast(tr`ลบหัวข้อแล้ว`); cast(); if (ch.cur === c.id) ch.cur = null; await loadChans(); if (ch.cur) enter(ch.cur); }
      catch (e) { toast(e.offline ? tr`ต่อเน็ตก่อนนะ` : e.message || tr`ลบไม่สำเร็จ`); }
    } }, tr`ลบหัวข้อนี้`) : ''),
    foot: h('button.btn.primary', { id: 'ch-cgo', onclick: go }, c ? tr`บันทึก` : tr`เพิ่มหัวข้อ`) });
  setTimeout(() => inp.focus(), 300);
}
export const chatOpen = () => ch.open;
/** 0.67.2 หน้าห้องวาดใหม่ (ส่งแล้ว/รูปโหลดเสร็จ) → หน้าโพสต์ที่เปิดค้างอยู่วาดตามด้วย */
export const redrawChat = () => { if (ch.open && ch.card) draw(); };
