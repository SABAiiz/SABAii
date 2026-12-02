// แชทของห้อง (0.35) — เจ้าของ: "เอาแบบเดิมที่มีอยู่ แค่เพิ่มการคุยกันได้ทุกอย่างเหมือน discord"
//   หน้าห้องเหมือนเดิมทุกอย่าง + แถว "แชทของห้อง" ใต้หน้าเพื่อน → แตะแล้วเปิดแชทเต็มจอ
//   แบบ Discord: ช่อง # ในห้อง (ทั่วไป · การบ้าน · ประกาศ 🔒) · ข้อความต่อกันของคนเดียวรวมเป็นก้อน · ชื่อสีตามยศ · ตอบกลับ · @แท็กเพื่อน
//   · อีโมจิใต้ข้อความ · ส่งรูป · แก้ไข/ลบ · "… กำลังพิมพ์" · เลขยังไม่อ่าน + เลข @ ถึงฉัน · หัวห้อง/ผู้ดูแลลบข้อความใครก็ได้ เพิ่ม/แก้ช่องได้
//   หลังบ้าน: supabase/migrations/20261202_0013_room_chat.sql (room_chat_* · room_channel_*) · ส่งสดผ่านช่องเดียวกับห้อง (data/live.js: broadcast "chat" / "typing")
import { h, ic, put, toast, openModal, closeModal, confirmBox, pushBack, dropBack, onBack } from '../ui/kit.js';
import { smallPhoto } from '../data/cloud.js';
import { pickImage, prepareImage } from './images.js';
import { viewPhoto } from './add.js';

const QUICK = ['👍', '❤️', '😂', '😮', '😢', '🔥', '✅', '🙏'];
const GROUP_MS = 5 * 60e3; // ข้อความของคนเดียวกันห่างกันไม่เกิน 5 นาที = ก้อนเดียว
let ctx = null; // { cloud, live, view, face, myRole, roles, rerender }
const ch = { room: null, chans: null, cur: null, msgs: new Map(), more: new Map(), typing: new Map(), reply: null, edit: null, shot: null, err: '', open: false, el: null, stick: true };
const cloud = () => ctx.cloud();
const me = () => cloud()?.user()?.id;
const isMod = () => ['head', 'mod'].includes(ctx.myRole());
const curChan = () => ch.chans?.find(c => c.id === ch.cur) || null;
const member = id => ctx.view()?.members.find(m => m.id === id) || { id: id || 'gone', name: id ? 'คนที่ออกจากห้องแล้ว' : 'บัญชีที่ลบแล้ว', role: 'member' };
const nameOf = id => id === me() ? 'ฉัน' : member(id).name;
const roleOf = m => m.role || (m.head ? 'head' : 'member');

/** room.js เรียกตอนโหลดห้องเสร็จ — เปลี่ยนห้อง = ล้างของห้องเดิม */
export function attachChat(c) {
  ctx = c;
  const rid = ctx.view()?.room.id;
  if (rid !== ch.room) {
    if (ch.open) closeChat();
    Object.assign(ch, { room: rid, chans: null, cur: null, msgs: new Map(), more: new Map(), typing: new Map(), reply: null, edit: null, shot: null, err: '' });
  }
  loadChans();
}

/* ---------------------------------------------------------------- ข้อมูล */
let chansAt = 0, chansBusy = false;
async function loadChans() {
  if (!ch.room || chansBusy) return;
  chansBusy = true;
  try {
    const list = await cloud().rpc('room_chat_channels', { p_room: ch.room });
    if (!Array.isArray(list)) return;
    ch.chans = list; chansAt = Date.now(); ch.err = '';
    if (!ch.cur || !list.some(c => c.id === ch.cur)) ch.cur = list[0]?.id || null;
    if (ch.open) { const c = curChan(); if (c) c.unread = c.mention = 0; draw(); }
    ctx.rerender();
  } catch (e) { ch.err = e.offline ? 'ออฟไลน์อยู่' : ''; }
  finally { chansBusy = false; }
}
async function loadMsgs(id = ch.cur, older = false) {
  if (!id) return;
  const have = ch.msgs.get(id) || [];
  try {
    const list = await cloud().rpc('room_chat_list', { p_channel: id, p_before: older ? have[0]?.at : null, p_limit: 50 });
    if (!Array.isArray(list)) return;
    if (older) ch.more.set(id, list.length >= 50);
    else if (!ch.more.has(id)) ch.more.set(id, list.length >= 50);
    const pend = have.filter(m => m.pending);
    const by = new Map((older ? have : have.filter(m => !m.pending && Date.parse(m.at) < Date.parse(list[0]?.at || 0))).map(m => [m.id, m]));
    for (const m of list) by.set(m.id, m);
    ch.msgs.set(id, [...by.values()].sort((a, b) => Date.parse(a.at) - Date.parse(b.at)).concat(pend));
    ch.err = '';
  } catch (e) { ch.err = e.offline ? 'ออฟไลน์อยู่ — ต่อเน็ตแล้วแชทจะโหลดเอง' : e.message || 'โหลดแชทไม่ได้'; }
  if (ch.open && id === ch.cur) draw(older ? 'keep' : undefined);
}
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
  if (event === 'typing' && p.id && p.id !== me()) {
    ch.typing.set(p.id, { ch: p.ch, until: Date.now() + 6e3 });
    if (ch.open && p.ch === ch.cur) drawTyping();
    setTimeout(() => ch.open && drawTyping(), 6200);
    return;
  }
  if (event !== 'chat') return;
  for (const [id, t] of ch.typing) if (t.ch === p.ch) ch.typing.delete(id);
  if (ch.open && p.ch === ch.cur) { loadMsgs(ch.cur).then(() => markRead()); }
  clearTimeout(castT); castT = setTimeout(loadChans, ch.open && p.ch === ch.cur ? 1500 : 300);
}

/* ---------------------------------------------------------------- แถวในหน้าห้อง */
/** แถว "แชทของห้อง" ใต้หน้าเพื่อน: ข้อความล่าสุด + เลขยังไม่อ่าน (เลข @ ถึงฉัน = สีแดง) */
export function chatRow() {
  if (!ctx || !ch.chans) return '';
  const unread = ch.chans.reduce((a, c) => a + (c.unread || 0), 0), at = ch.chans.reduce((a, c) => a + (c.mention || 0), 0);
  const last = ch.chans.map(c => c.last && { ...c.last, chan: c.name }).filter(Boolean).sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0];
  const line = last ? `${nameOf(last.by)}: ${last.body || (last.photo ? 'ส่งรูป' : '')}` : 'ยังไม่มีใครคุย · ทักเพื่อนเป็นคนแรก';
  return h('button.ch-row' + (unread ? '.new' : ''), { id: 'ch-open', onclick: () => openChat(), 'aria-label': `แชทของห้อง${unread ? ` · ยังไม่อ่าน ${unread}` : ''}${at ? ` · มีคนแท็กคุณ ${at}` : ''}` },
    h('span.ch-ico', { html: BUBBLE }),
    h('span.ch-rt', h('b', 'แชทของห้อง', last ? h('small', '# ' + last.chan) : ''), h('small', line)),
    at ? h('b.ch-badge.at', '@' + (at > 1 ? at : '')) : unread ? h('b.ch-badge', String(Math.min(unread, 99))) : h('span.chev', { html: ic('right') }));
}
const BUBBLE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4H6.5A2.5 2.5 0 0 1 4 13.5z"/><path d="M8.5 8.5h7M8.5 11.5h4.5"/></svg>';
const COPY = '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6.5A2.5 2.5 0 0 0 13.5 4h-7A2.5 2.5 0 0 0 4 6.5v7A2.5 2.5 0 0 0 6.5 16H8"/></svg>';
const SEND = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3.4 20.4 21 12 3.4 3.6l.1 6.5L15 12 3.5 13.9z"/></svg>';

/* ---------------------------------------------------------------- เต็มจอ */
export function openChat(chanId) {
  if (!ctx?.view() || ch.open) return;
  if (chanId) ch.cur = chanId;
  ch.open = true; ch.stick = true;
  ch.el = h('section', { id: 'chat', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'แชทของห้อง' });
  document.body.append(ch.el);
  draw();
  requestAnimationFrame(() => ch.el?.classList.add('show'));
  pushBack({ chat: 1 });
  if (!ch.chans) loadChans().then(() => ch.cur && enter(ch.cur));
  else if (ch.cur) enter(ch.cur);
}
function closeChat(fromPop = false) {
  if (!ch.open) return;
  ch.open = false;
  if (!fromPop) dropBack('chat');
  const el = ch.el; ch.el = null;
  el?.classList.remove('show'); setTimeout(() => el?.remove(), 260);
  ctx?.rerender();
}
onBack(() => { if (!ch.open) return false; closeChat(true); return true; });
function enter(id) {
  ch.cur = id; ch.reply = ch.edit = null; ch.stick = true;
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
function draw(scroll) {
  const el = ch.el; if (!el) return;
  const v = ctx.view(), c = curChan();
  const old = el.querySelector('.ch-list'), fromBottom = old ? old.scrollHeight - old.scrollTop : 0;
  const keepInput = el.querySelector('#ch-in');
  const otherUnread = (ch.chans || []).filter(x => x.id !== ch.cur).reduce((a, x) => a + (x.unread || 0), 0);
  const nOn = v.members.filter(m => ctx.online(m)).length;
  const list = h('div.ch-list', { onscroll: e => { const t = e.target; ch.stick = t.scrollHeight - t.scrollTop - t.clientHeight < 80; } }, msgsView());
  put(el,
    h('header.ch-top',
      h('button.ch-back', { onclick: () => closeChat(), 'aria-label': 'กลับไปหน้าห้อง', html: ic('back') }),
      h('button.ch-title', { onclick: chansSheet, 'aria-label': `ช่อง ${c?.name || ''} · แตะเพื่อเลือกช่องอื่น` },
        h('b', h('span.ch-hash', c?.locked ? '🔒' : '#'), c?.name || 'แชท', h('span.ch-caret', { html: ic('down') })),
        h('small', `${v.room.name} · ออนไลน์ ${nOn}`)),
      h('button.ch-chans' + (otherUnread ? '.dot' : ''), { onclick: chansSheet, 'aria-label': 'ช่องทั้งหมด' + (otherUnread ? ` · ช่องอื่นยังไม่อ่าน ${otherUnread}` : ''), html: HASHES })),
    list,
    h('div.ch-typing', { 'aria-live': 'polite' }),
    composer(keepInput));
  drawTyping();
  if (scroll === 'keep') list.scrollTop = list.scrollHeight - fromBottom;
  else if (ch.stick || scroll === 'bottom') requestAnimationFrame(() => { list.scrollTop = list.scrollHeight; });
  else if (old) list.scrollTop = list.scrollHeight - fromBottom;
}
const HASHES = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M9 4 7 20M17 4l-2 16M4.5 9h16M3.5 15h16"/></svg>';

function dayLabel(d) {
  const t = new Date(), y = new Date(Date.now() - 864e5), same = (a, b) => a.toDateString() === b.toDateString();
  return same(d, t) ? 'วันนี้' : same(d, y) ? 'เมื่อวาน' : d.toLocaleDateString('th-TH', { weekday: 'short', day: 'numeric', month: 'short' });
}
const hm = d => d.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
function msgsView() {
  const c = curChan(), list = ch.msgs.get(ch.cur);
  if (!c) return h('p.ch-empty', ch.err || 'กำลังเปิดแชท…');
  if (!list) return h('p.ch-empty', ch.err || 'กำลังโหลดข้อความ…');
  const out = [];
  if (ch.more.get(ch.cur)) out.push(h('button.ch-older', { onclick: () => loadMsgs(ch.cur, true) }, 'ดูข้อความก่อนหน้า'));
  else out.push(h('div.ch-start', h('span.ch-bigh', c.locked ? '🔒' : '#'), h('b', `ยินดีต้อนรับสู่ #${c.name}`),
    h('small', c.locked ? 'ช่องประกาศ · หัวห้องกับผู้ดูแลโพสต์ · ทุกคนกดอีโมจิได้' : 'นี่คือจุดเริ่มต้นของช่องนี้ · คุยกันได้เลย')));
  let prev = null;
  for (const m of list) {
    const d = new Date(m.at);
    if (!prev || new Date(prev.at).toDateString() !== d.toDateString()) { out.push(h('div.ch-day', h('span', dayLabel(d)))); prev = null; }
    const join = prev && prev.by === m.by && !m.reply && !prev.deleted && d - new Date(prev.at) < GROUP_MS;
    out.push(msgView(m, join));
    prev = m;
  }
  if (ch.err) out.push(h('p.ch-err', ch.err));
  return out;
}
function msgView(m, join) {
  const who = member(m.by), r = roleOf(who), mine = m.by === me();
  const atMe = !mine && ((m.mentions || []).includes(me()) || (m.reply && m.reply.by === me()));
  const body = [];
  if (m.reply) body.push(h('button.ch-quote', { onclick: e => { e.stopPropagation(); jump(m.reply.id); } },
    h('i'), h('b.rn-' + roleOf(member(m.reply.by)), nameOf(m.reply.by)), h('span', m.reply.body ? m.reply.body : m.reply.photo ? '📷 รูป' : 'ข้อความถูกลบ')));
  if (m.deleted) body.push(h('p.ch-gone', 'ข้อความถูกลบ'));
  else {
    if (m.body) body.push(h('p.ch-text', richText(m.body), m.edited ? h('small.ch-ed', ' (แก้ไขแล้ว)') : ''));
    if (m.photo) body.push(picView(m));
  }
  if ((m.reactions || []).length) body.push(h('div.ch-reacts', m.reactions.map(x =>
    h('button.ch-rx' + (x.me ? '.me' : ''), { 'aria-pressed': String(!!x.me), 'aria-label': `${x.e} ${x.n} คน`, onclick: e => { e.stopPropagation(); react(m, x.e, !x.me); } }, h('span', x.e), h('b', String(x.n))))));
  if (m.pending) body.push(h('small.ch-pend' + (m.failed ? '.bad' : ''), m.failed ? 'ส่งไม่ได้ · แตะเพื่อลองใหม่' : 'กำลังส่ง…'));
  const props = { 'data-id': m.id, onclick: e => { if (e.target.closest('a,button,.ch-pic')) return; m.failed ? retry(m) : !m.pending && actions(m); } };
  hold(props, m);
  return h('article.ch-msg' + (join ? '.join' : '') + (atMe ? '.atme' : '') + (m.pending ? '.pend' : ''), props,
    join ? h('time.ch-side', hm(new Date(m.at))) : h('button.ch-av', { onclick: e => { e.stopPropagation(); if (who.id !== 'gone') location.hash = mine ? '#/profile' : '#/profile/' + who.id; }, 'aria-label': who.name }, ctx.face(who, 38, false)),
    h('div.ch-main',
      join ? '' : h('div.ch-head', h('b.rn-' + r, who.name), r !== 'member' ? h('span.ch-role', ctx.roles[r][0]) : '', h('time', hm(new Date(m.at)))),
      body));
}
/** กดค้าง = เมนูข้อความ (มือถือ) */
function hold(props, m) {
  let t = null;
  props.ontouchstart = () => { t = setTimeout(() => { t = null; if (!m.pending) { navigator.vibrate?.(10); actions(m); } }, 450); };
  props.ontouchend = props.ontouchmove = () => clearTimeout(t);
  props.oncontextmenu = e => { e.preventDefault(); if (!m.pending) actions(m); };
}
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
function picSrc(path, full = false) {
  const key = full ? path : path + '#s';
  if (!pics.has(key)) pics.set(key, cloud().downloadRoomPhoto(full ? path : smallPhoto(path))
    .catch(() => full ? Promise.reject() : cloud().downloadRoomPhoto(path)).then(b => URL.createObjectURL(b)).catch(e => { pics.delete(key); throw e; }));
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
  const now = Date.now(), who = [...ch.typing].filter(([, t]) => t.ch === ch.cur && t.until > now).map(([id]) => nameOf(id));
  put(el, who.length ? [h('span.ch-dots', h('i'), h('i'), h('i')), h('span', who.length > 2 ? `${who.length} คนกำลังพิมพ์…` : `${who.join(' กับ ')} กำลังพิมพ์…`)] : '');
}

/* ---------------------------------------------------------------- ช่องพิมพ์ */
function composer(keep) {
  const c = curChan(), v = ctx.view();
  if (!c) return h('div.ch-compose.off');
  if (v.room.muted_until) return h('div.ch-compose.off', h('p', '🔇 ถูกปิดสิทธิ์โพสต์ชั่วคราว · ยังอ่านและกดอีโมจิได้'));
  if (c.locked && !isMod()) return h('div.ch-compose.off', h('p', '🔒 ช่องนี้หัวห้องกับผู้ดูแลโพสต์ได้เท่านั้น'));
  const ta = keep || h('textarea', { id: 'ch-in', rows: 1, maxlength: 2000, enterkeyhint: 'send', 'aria-label': 'พิมพ์ข้อความ' });
  ta.placeholder = ch.edit ? 'แก้ข้อความ' : `ส่งข้อความใน #${c.name}`;
  const pop = h('div.ch-mention', { hidden: true });
  const fit = () => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 132) + 'px'; };
  let typedAt = 0;
  ta.oninput = () => {
    fit(); mentionPop(ta, pop); sendBtn.disabled = !ta.value.trim() && !ch.shot;
    if (!ch.edit && ta.value && Date.now() - typedAt > 3e3) { typedAt = Date.now(); ctx.live()?.cast('typing', { ch: ch.cur, id: me() }); }
  };
  ta.onkeydown = e => {
    if (!pop.hidden && (e.key === 'Enter' || e.key === 'Tab')) { const b = pop.querySelector('button'); if (b) { e.preventDefault(); b.click(); return; } }
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(ta); }
    if (e.key === 'Escape' && (ch.reply || ch.edit)) { ch.reply = ch.edit = null; if (ta.dataset.edit) ta.value = ''; delete ta.dataset.edit; draw(); }
  };
  const sendBtn = h('button.ch-send', { id: 'ch-send', type: 'button', 'aria-label': ch.edit ? 'บันทึก' : 'ส่ง', html: ch.edit ? ic('check') : SEND, onclick: () => send(ta) });
  sendBtn.disabled = !ta.value.trim() && !ch.shot;
  const bar = ch.edit ? h('div.ch-bar', h('span', h('b', 'กำลังแก้ข้อความ'), h('small', 'กด Esc หรือ ✕ เพื่อยกเลิก')), h('button', { 'aria-label': 'ยกเลิกแก้ไข', html: ic('close'), onclick: () => { ch.edit = null; ta.value = ''; delete ta.dataset.edit; draw(); } }))
    : ch.reply ? h('div.ch-bar', h('span', h('b', 'ตอบ ', h('em.rn-' + roleOf(member(ch.reply.by)), nameOf(ch.reply.by))), h('small', ch.reply.body || '📷 รูป')), h('button', { 'aria-label': 'ยกเลิกตอบกลับ', html: ic('close'), onclick: () => { ch.reply = null; draw(); } }))
    : '';
  const shot = ch.shot ? h('div.ch-shot', h('img', { src: ch.shot.url, alt: '' }), h('button', { 'aria-label': 'เอารูปออก', html: ic('close'), onclick: () => { ch.shot = null; draw(); } })) : '';
  requestAnimationFrame(fit);
  return h('div.ch-compose', pop, bar, shot,
    h('div.ch-inrow',
      ch.edit ? '' : h('button.ch-plus', { type: 'button', 'aria-label': 'ส่งรูป', html: ic('img'), onclick: addPhoto }),
      ta, sendBtn));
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
  } }, ctx.face(x, 26, false), h('b.rn-' + roleOf(x), x.name))));
}
async function addPhoto() {
  const file = await pickImage(); if (!file) return;
  try { const p = await prepareImage(file, { withThumbnail: true }); ch.shot = { blob: p.blob, small: p.thumbnail, url: p.url }; draw('bottom'); }
  catch (e) { toast(e.message || 'เปิดรูปนี้ไม่ได้'); }
}
const mentionsIn = text => ctx.view().members.filter(m => !m.me && text.includes('@' + m.name)).map(m => m.id);
async function send(ta) {
  const text = ta.value.trim();
  if (ch.edit) {
    const m = ch.edit; if (!text && !m.photo) return;
    try { await cloud().rpc('room_chat_edit', { p_msg: m.id, p_body: text }); Object.assign(m, { body: text, edited: true }); cast(); }
    catch (e) { return toast(e.offline ? 'ต่อเน็ตก่อนนะ แล้วลองอีกครั้ง' : e.message || 'แก้ไม่สำเร็จ'); }
    ch.edit = null; ta.value = ''; delete ta.dataset.edit; draw(); return;
  }
  if (!text && !ch.shot) return;
  const msg = { id: 'tmp-' + Date.now().toString(36), by: me(), at: new Date().toISOString(), body: text, photo: ch.shot ? 'local' : null, local: ch.shot?.url,
    shot: ch.shot, reply: ch.reply && { id: ch.reply.id, by: ch.reply.by, body: ch.reply.body, photo: !!ch.reply.photo }, mentions: mentionsIn(text), reactions: [], pending: true, chan: ch.cur };
  ch.msgs.set(ch.cur, [...(ch.msgs.get(ch.cur) || []), msg]);
  ta.value = ''; ch.reply = null; ch.shot = null; ch.stick = true;
  draw('bottom'); ta.focus();
  deliver(msg);
}
async function deliver(msg) {
  msg.failed = false;
  try {
    let photo = null;
    if (msg.shot) { photo = msg.uploaded ||= await cloud().uploadRoomPhoto(ch.room, msg.shot.blob, msg.shot.small); pics.set(photo + '#s', Promise.resolve(msg.local)); pics.set(photo, Promise.resolve(msg.local)); }
    const out = await cloud().rpc('room_chat_send', { p_channel: msg.chan, p_body: msg.body, p_photo: photo, p_reply: msg.reply?.id || null, p_mentions: msg.mentions });
    const list = ch.msgs.get(msg.chan) || [];
    ch.msgs.set(msg.chan, list.some(x => x.id === out?.id) ? list.filter(x => x !== msg) : list.map(x => x === msg ? { ...out, local: msg.local } : x));
    ctx.live()?.cast('chat', { ch: msg.chan });
    const c = ch.chans?.find(x => x.id === msg.chan); if (c) c.last = { by: me(), body: msg.body, photo: !!photo, at: out?.at || msg.at };
  } catch (e) {
    msg.failed = true;
    toast(e.offline ? 'ส่งไม่ได้ — ต่อเน็ตก่อนนะ' : e.message || 'ส่งไม่สำเร็จ');
    if (!e.offline && e.status && e.status < 500) { const list = ch.msgs.get(msg.chan) || []; ch.msgs.set(msg.chan, list.filter(x => x !== msg)); } // ถูกปฏิเสธ (ช่องล็อก/ปิดสิทธิ์) = ไม่ต้องค้าง
  }
  if (ch.open && msg.chan === ch.cur) draw();
}
const retry = m => deliver(m).then(() => draw());

/* ---------------------------------------------------------------- เมนูข้อความ */
function actions(m) {
  if (m.deleted) return;
  const mine = m.by === me(), mod = isMod();
  const pick = e => { closeModal(); const x = (m.reactions || []).find(r => r.e === e); react(m, e, !x?.me); };
  const btn = (label, icon, fn, cls = '') => h('button.list-btn' + cls, { onclick: () => { closeModal(); setTimeout(fn, 280); } }, h('span.lk', h('span.ch-aico', { html: icon === 'copy' ? COPY : ic(icon) }), label));
  openModal({ title: 'ข้อความ', label: 'เมนูข้อความ', body: h('div.ch-acts',
    h('div.ch-quick', QUICK.map(e => h('button', { 'aria-label': 'ส่ง ' + e, 'aria-pressed': String(!!(m.reactions || []).find(r => r.e === e && r.me)), onclick: () => pick(e) }, e))),
    h('p.ch-prev', h('b.rn-' + roleOf(member(m.by)), nameOf(m.by)), h('span', m.body || '📷 รูป')),
    btn('ตอบกลับ', 'back', () => { ch.reply = m; ch.edit = null; draw(); ch.el?.querySelector('#ch-in')?.focus(); }),
    m.body ? btn('คัดลอกข้อความ', 'copy', async () => { try { await navigator.clipboard.writeText(m.body); toast('คัดลอกแล้ว'); } catch { toast('คัดลอกไม่ได้'); } }) : '',
    mine ? btn('แก้ไข', 'edit', () => { ch.edit = m; ch.reply = null; draw(); const ta = ch.el?.querySelector('#ch-in'); if (ta) { ta.value = m.body || ''; ta.dataset.edit = '1'; ta.focus(); ta.oninput(); } }) : '',
    mine || mod ? btn(mine ? 'ลบข้อความ' : 'ลบข้อความ (ผู้ดูแล)', 'trash', () => remove(m), '.danger') : '') });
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

/* ---------------------------------------------------------------- ช่อง */
function chansSheet() {
  const mod = isMod();
  openModal({ title: 'ช่องในห้อง', label: 'เลือกช่อง', body: h('div.ch-chanlist',
    (ch.chans || []).map(c => h('div.ch-chan' + (c.id === ch.cur ? '.on' : '') + (c.unread ? '.new' : ''),
      h('button.ch-cgo', { onclick: () => { closeModal(); if (c.id !== ch.cur) enter(c.id); } },
        h('span.ch-hash', c.locked ? '🔒' : '#'), h('b', c.name),
        c.mention ? h('b.ch-badge.at', '@' + (c.mention > 1 ? c.mention : '')) : c.unread ? h('b.ch-badge', String(Math.min(c.unread, 99))) : ''),
      mod ? h('button.ch-cedit', { 'aria-label': 'แก้ช่อง ' + c.name, html: ic('edit'), onclick: () => { closeModal(); setTimeout(() => chanEdit(c), 300); } }) : '')),
    mod ? h('button.btn.ghost.wide.ch-cadd', { onclick: () => { closeModal(); setTimeout(() => chanEdit(null), 300); } }, h('span', { html: ic('plus') }), 'เพิ่มช่อง')
      : h('p.muted', 'หัวห้องกับผู้ดูแลเพิ่มช่องได้')) });
}
function chanEdit(c) {
  const inp = h('input.field', { id: 'ch-cname', maxlength: 24, value: c?.name || '', placeholder: 'เช่น กีฬาสี', 'aria-label': 'ชื่อช่อง', autocomplete: 'off' });
  const lock = h('input', { type: 'checkbox', id: 'ch-clock', checked: !!c?.locked });
  const go = async () => {
    const name = inp.value.replace(/^#+/, '').trim(); if (!name) return inp.focus();
    try {
      if (c) await cloud().rpc('room_channel_edit', { p_channel: c.id, p_name: name, p_locked: lock.checked });
      else { const id = await cloud().rpc('room_channel_add', { p_room: ch.room, p_name: name, p_locked: lock.checked }); if (id) ch.cur = id; }
      closeModal(); toast(c ? 'แก้ช่องแล้ว' : `เพิ่ม #${name} แล้ว`); cast(); await loadChans(); if (!c) enter(ch.cur);
    } catch (e) { toast(e.offline ? 'ต่อเน็ตก่อนนะ' : e.message || 'ทำไม่สำเร็จ'); }
  };
  inp.onkeydown = e => { if (e.key === 'Enter') go(); };
  openModal({ title: c ? `แก้ #${c.name}` : 'เพิ่มช่อง', body: h('div.ch-cform',
    h('div.ch-cin', h('span', '#'), inp),
    h('label.ch-lock', lock, h('span', h('b', '🔒 ช่องประกาศ'), h('small', 'หัวห้องกับผู้ดูแลโพสต์ได้เท่านั้น · คนอื่นอ่านและกดอีโมจิได้'))),
    c ? h('button.linkbtn.danger', { onclick: async () => {
      closeModal();
      if (!await confirmBox({ title: `ลบ #${c.name}?`, body: 'ข้อความทั้งหมดในช่องนี้จะหายไปด้วย', ok: 'ลบช่อง', danger: true })) return;
      try { await cloud().rpc('room_channel_delete', { p_channel: c.id }); toast('ลบช่องแล้ว'); cast(); if (ch.cur === c.id) ch.cur = null; await loadChans(); if (ch.cur) enter(ch.cur); }
      catch (e) { toast(e.offline ? 'ต่อเน็ตก่อนนะ' : e.message || 'ลบไม่สำเร็จ'); }
    } }, 'ลบช่องนี้') : ''),
    foot: h('button.btn.primary', { id: 'ch-cgo', onclick: go }, c ? 'บันทึก' : 'เพิ่มช่อง') });
  setTimeout(() => inp.focus(), 300);
}
export const chatOpen = () => ch.open;
