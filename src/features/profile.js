// หน้าโปรไฟล์แบบไอจี (0.25) — #/profile (ของฉัน) · #/profile/<id> · #/profile/@ชื่อ
//   หน้าตาจาก mockups/sabaii-room-profile.html (รอบ 5) · คลังโน้ตอยู่ที่นี่ ไม่ทับหน้าฉัน (เจ้าของ: "มันจะบังหน้าระบบต่าง ๆ")
//   เจ้าของเลือก: โน้ตที่แชร์ = เห็นได้ทั้งเพื่อนที่ยอมรับแล้วและคนในห้องเดียวกัน · แอดเพื่อนต้องรออีกฝ่ายยอมรับ · ตั้ง @ชื่อเอง
//   ของฉัน: แท็บ "โน้ต" = โน้ตทุกชิ้นในเครื่อง (รูป · ข้อความ) แตะแล้วเลือกแชร์ลงโปรไฟล์ได้ทีละชิ้น · แท็บ "เก็บไว้" = โน้ตของเพื่อนที่กดเก็บ
//   ของคนอื่น: เห็นเฉพาะที่เขาแชร์ (ถ้ามีสิทธิ์) · ปุ่มเพื่อน: แอดเพื่อน → ส่งคำขอแล้ว → (อีกฝ่าย) ยอมรับ → เพื่อนกัน
//   หลังบ้าน: supabase/migrations/20261201_0007_profiles_social.sql
import { h, goTo, ic, put, toast, openModal, closeModal, modalNow, confirmBox, skeleton, bone, topBusy, pageSkeleton, netFail, onNet, copyText, counter, inlineCheck, floatLabel, popMenu, pushBack, dropBack, onBack, calmMotion } from '../ui/kit.js';
import { webBase } from '../native.js';
/** 0.52 โครงระหว่างรอ: หัวโปรไฟล์ (รูป + ชื่อ + ตัวเลข) แล้วตารางโน้ต · แถวเพื่อน */
const gridBones = n => h('div.ld-grid', Array.from({ length: n }, () => bone('auto', 0)));
const profileSkeleton = () => pageSkeleton('กำลังเปิดโปรไฟล์',
  h('div.ld-row', bone(84, 84, '.c'), h('div.ld-row', { style: { flex: 1, justifyContent: 'space-around' } }, [0, 1, 2].map(() => h('div.ld-col', { style: { flex: 'none', alignItems: 'center' } }, bone(28, 22), bone(44, 12))))),
  bone('46%', 24), bone('30%', 13), h('div.ld-row', bone('50%', 44, '.r'), bone('50%', 44, '.r')), gridBones(6));
const friendBones = () => skeleton('กำลังโหลดรายชื่อเพื่อน', ...[0, 1, 2, 3].map(() => h('div.ld-row', bone(42, 42, '.c'), h('div.ld-col', bone('48%', 15), bone('30%', 12)))));
import { toYMD } from '../domain/dates.js';
import { isLive, streakOf } from '../domain/tasks.js';
import { app, S, today, subj, urlOf } from './shared.js';
import { reportSheet, profileMenu, setBlock, ensureTerms, isBlocked } from './safety.js';
import { roomPeek, roomMates } from './room.js';

const pf = { cards: new Map(), saved: null, tab: 'notes', root: null, arg: '', busy: new Set() };
const blobs = new Map(); // รูปของเพื่อน: owner/id → Promise ของ object URL
const cloud = () => app.cloud;
const keyOf = arg => arg || 'me';
const onProfile = () => /^#\/?profile(\/|$)/.test(location.hash) && !!pf.root?.isConnected;
function rerender() { if (onProfile()) profileView(pf.root, pf.arg); }

async function call(name, body, okMsg) {
  try { const r = await cloud().rpc(name, body); if (okMsg) toast(okMsg); return r ?? true; }
  catch (e) { toast(e.offline ? 'ต่อเน็ตก่อนนะ แล้วลองอีกครั้ง' : e.message || 'ทำไม่สำเร็จ ลองอีกครั้ง'); return null; }
}
const again = new Set();
async function load(arg, force = false) {
  const k = keyOf(arg), cur = pf.cards.get(k);
  if (pf.busy.has(k)) { if (force) again.add(k); return; } // สั่งโหลดใหม่ระหว่างที่รอบเก่ายังวิ่ง = โหลดอีกรอบหลังจบ (เดิมทิ้งคำสั่ง ปุ่มแอดเพื่อนเด้งกลับทั้งที่ส่งคำขอแล้ว)
  if (!force && cur && Date.now() - cur.at < 20e3) return;
  pf.busy.add(k);
  const bar = !!cur?.card && onProfile(); // 0.53.69 โชว์ของเดิมอยู่ระหว่างโหลดใหม่ → แถบบางบนจอบอกว่ากำลังอัปเดต
  if (bar) topBusy(true);
  const body = !arg ? {} : arg.startsWith('@') ? { p_username: arg } : { p_user: arg };
  try { pf.cards.set(k, { card: await cloud().rpc('profile_card', body), at: Date.now(), err: '' }); }
  catch (e) { pf.cards.set(k, { card: cur?.card || null, at: Date.now(), off: !!e.offline, retry: !!e.retryable, err: e.offline ? 'ออฟไลน์อยู่ ต่อเน็ตแล้วลองอีกครั้ง' : e.message || 'เปิดโปรไฟล์ไม่ได้' }); }
  finally { if (bar) topBusy(false); pf.busy.delete(k); if (again.delete(k)) load(arg, true); else rerender(); }
}
async function loadSaved(force = false) {
  if (pf.saved && !force) return;
  try { const r = await cloud().rpc('notes_saved'); pf.saved = Array.isArray(r) ? r : []; } catch { pf.saved = pf.saved || []; }
  rerender();
}
const refreshAll = () => { for (const k of pf.cards.keys()) pf.cards.get(k).at = 0; load(pf.arg, true); };
// 0.53.49 เน็ตกลับมาขณะโปรไฟล์โหลดไม่ขึ้น → ลองใหม่เอง
const failedRetryable = () => [...pf.cards.values()].some(c => c.err && c.retry);
onNet(up => { if (up && failedRetryable()) refreshAll(); });
// 0.53.57 (รีวิว) กลับเข้าแอปจากพื้นหลัง: มือถือมักไม่ยิง online ตอนนั้น → ลองใหม่เองตอนกลับมา (เฉพาะที่ค้างอยู่หน้าโปรไฟล์ + ล้มแบบลองใหม่ได้)
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && /^#\/?profile/.test(location.hash) && failedRetryable()) refreshAll();
});

/* ---------------------------------------------------------------- ชิ้นส่วน */
function face(p, size, ring = false) {
  const hue = [...String(p?.id || '?')].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) % 360, 7);
  const el = h('span.rm-face', { style: { '--s': size + 'px', '--hue': hue } }, h('b', (p?.name || '?').slice(0, 1).toUpperCase()));
  if (p?.avatar) { const img = h('img', { src: p.avatar, alt: '', referrerpolicy: 'no-referrer' }); img.onerror = () => img.remove(); el.append(img); }
  return ring ? h('span.pf-ring', el) : el;
}
/** โน้ตในเครื่องของฉัน (รูป · ข้อความ) ใหม่สุดก่อน + งานที่มันอยู่ */
function myNotes() {
  const tasks = new Map(S().tasks.filter(isLive).map(t => [t.id, t]));
  return S().attachments.filter(a => tasks.has(a.task_id) && ((a.kind === 'image' && a.blob) || (a.kind === 'text' && a.text?.trim())))
    .sort((a, b) => b.created_at.localeCompare(a.created_at)).map(a => ({ a, t: tasks.get(a.task_id) }));
}
function friendUrl(owner, id) {
  const k = owner + '/' + id;
  if (!blobs.has(k)) { const p = cloud().downloadOf(owner, id).then(b => URL.createObjectURL(b)); blobs.set(k, p); p.catch(() => setTimeout(() => blobs.delete(k), 60e3)); }
  return blobs.get(k);
}
function friendImg(owner, id, el) { friendUrl(owner, id).then(u => { el.style.backgroundImage = `url("${u}")`; }, () => el.classList.add('missing')); }
function tile(n, owner, onclick, { shared = false } = {}) {
  if (n.kind === 'text') return h('button.pf-tile.txt', { onclick, 'aria-label': 'โน้ตข้อความ ' + (n.title || '') }, h('span', n.body), shared ? h('i.pf-sh', { html: ic('users') }) : '');
  const el = h('button.pf-tile', { onclick, 'aria-label': 'รูปโน้ต ' + (n.title || '') }, shared ? h('i.pf-sh', { html: ic('users') }) : '');
  if (n.url) el.style.backgroundImage = `url("${n.url}")`; else friendImg(owner, n.attachment_id, el);
  return el;
}

/* ---------------------------------------------------------------- หน้า */
export function profileView(root, arg = '') {
  pf.root = root;
  if (pf.arg !== (arg || '')) { pf.arg = arg || ''; pf.tab = 'notes'; pf.feed = null; }
  const k = keyOf(pf.arg), st = pf.cards.get(k);
  if (!cloud()?.user()) return put(root, h('div.phead', h('h1', 'โปรไฟล์')), h('p.empty-note', 'ต้องเข้าสู่ระบบก่อน'));
  load(pf.arg);
  if (pf.feed) { if (!root.contains(pf.feed)) put(root, pf.feed); return; } // กำลังเลื่อนดูโน้ตอยู่ = ไม่วาดทับ (รูปไม่กะพริบ ที่เลื่อนค้างไว้ไม่หาย)
  const back = h('button.iconbtn', { 'aria-label': 'กลับ', html: ic('back'), onclick: () => (history.length > 1 ? history.back() : (location.hash = pf.arg ? '#/room' : '#/me')) });
  // 0.50 การ์ดที่ไม่มีชื่อ = ยังโหลดไม่ครบ/เซิร์ฟเวอร์ตอบไม่ครบ → ถือว่ายังเปิดไม่ได้ (เดิมขึ้นคำว่า "undefined" ทั้งชื่อและตัวเลข)
  if (!st?.card || !st.card.name) return put(root, h('div.phead.pf-head', back, h('h1', 'โปรไฟล์')), st?.err ? netFail({ off: st.off, what: 'โปรไฟล์', msg: st.err, retry: st.retry ? () => load(pf.arg, true) : null }) : profileSkeleton());
  const c = st.card, me = c.relation === 'self';
  const sharedIds = new Map((me ? c.notes : []).map(n => [n.attachment_id, n]));
  const local = me ? myNotes() : [];
  const doneDays = new Set(S().tasks.filter(t => isLive(t) && t.status === 'done' && t.completed_at).map(t => toYMD(new Date(t.completed_at))));
  // 0.53.69 เจ้าของ: "กดอันไหนไปที่สิ่งนั้น" → โน้ต = แท็บโน้ต · เพื่อน = รายชื่อเพื่อน · วันติดกัน = หน้าฉัน (กล่องวันติดกัน)
  const toNotes = () => { if (pf.tab !== 'notes') switchTab('notes'); requestAnimationFrame(() => root.querySelector('.pf-tabs')?.scrollIntoView({ behavior: 'smooth', block: 'start' })); };
  const toStreak = () => { location.hash = '#/me'; setTimeout(() => { const el = document.querySelector('.mh2-streak'); if (!el) return; el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.classList.remove('pf-flash'); void el.offsetWidth; el.classList.add('pf-flash'); }, 380); };
  const stats = me ? [[local.length, 'โน้ต', toNotes], [c.friends, 'เพื่อน', friendsSheet], [streakOf(doneDays, today()), 'วันติดกัน', toStreak]]
    : [[c.shared, 'โน้ตที่แชร์', c.can_view && !c.blocked ? toNotes : null], [c.friends, 'เพื่อน', null]];

  const peek = me || c.blocked ? null : roomPeek(c.id); // 0.57.32 อยู่ห้องเดียวกัน = เห็นสถานะและเรื่องงานในห้อง
  const swapping = me && Date.now() - (pf.tabAt || 0) < 350;
  let grid;
  if (me && pf.tab === 'saved') {
    if (!pf.saved) loadSaved();
    grid = !pf.saved ? skeleton('กำลังเปิดโน้ตที่เก็บไว้', gridBones(6)) : pf.saved.length
      ? h('div.pf-grid', pf.saved.map((n, i) => tile(n, n.owner.id, e => openFeed(pf.saved.map(x => postOf(x, x.owner)), i, e.currentTarget, 'เก็บไว้'))))
      : h('div.pf-empty', h('b', 'ยังไม่ได้เก็บโน้ตของใคร'), h('small', 'เปิดโปรไฟล์เพื่อน แตะโน้ตที่แชร์ แล้วกด "เก็บไว้"'));
  } else if (me) {
    grid = local.length ? h('div.pf-grid', local.map(({ a, t }, i) => tile({ kind: a.kind, body: a.text, url: a.kind === 'image' ? urlOf(a, true) : '', title: t.title }, '', e => openFeed(local.map(x => myPost(x, c)), i, e.currentTarget, 'โน้ต'), { shared: sharedIds.has(a.id) })))
      : h('div.pf-empty', h('b', 'ยังไม่มีโน้ต'), h('small', 'ถ่ายรูปกระดานหรือพิมพ์โน้ตในงาน แล้วจะมาอยู่ตรงนี้'));
  } else if (c.blocked) {
    grid = h('div.pf-empty', h('span.pf-lock', { html: ic('block') }), h('b', 'คุณบล็อก ' + c.name + ' อยู่'), h('small', 'ไม่เห็นข้อความแชทและโน้ตของกันและกัน เลิกบล็อกได้ที่ปุ่มด้านบน'));
  } else if (!c.can_view) {
    grid = h('div.pf-empty', h('span.pf-lock', { html: ic('lock') }), h('b', 'โน้ตของ ' + c.name + ' เห็นได้เฉพาะเพื่อน'), h('small', 'เป็นเพื่อนกัน หรืออยู่ห้องเดียวกัน ถึงจะเห็นโน้ตที่แชร์'));
  } else {
    grid = c.notes.length ? h('div.pf-grid', c.notes.map((n, i) => tile(n, c.id, e => openFeed(c.notes.map(x => postOf(x, c)), i, e.currentTarget, 'โน้ตของ ' + c.name))))
      : h('div.pf-empty', h('b', c.name + ' ยังไม่ได้แชร์โน้ต'), h('small', 'โน้ตที่แชร์ลงโปรไฟล์จะขึ้นที่นี่'));
  }

  put(root,
    h('div.phead.pf-head', back, h('h1', c.username ? '@' + c.username : me ? 'โปรไฟล์ของฉัน' : c.name), me ? h('button.iconbtn.pf-addf', { 'aria-label': 'ค้นหาเพื่อนและคำขอ', onclick: friendsSheet, html: ic('userplus') }, c.incoming ? h('i.pf-badge', String(c.incoming)) : '')
      : h('button.iconbtn.pf-more', { id: 'pf-more', 'aria-label': 'ตัวเลือก รายงาน หรือบล็อก', onclick: () => profileMenu(c, refreshAll), html: ic('more') })),
    st.err ? h('p.rm-err', st.err) : '',
    h('section.pf-top',
      face(c, 84, true), // 0.53.69 เพื่อนก็มีวงขอบรูปแบบเดียวกับโปรไฟล์ของฉัน
      h('div.pf-stats', stats.map(([n, l, go]) => h(go ? 'button.pf-stat' : 'div.pf-stat', go ? { type: 'button', onclick: go, 'aria-label': `${l} ${n ?? ''}` } : {}, h('b', n == null ? '–' : String(n)), h('small', l))))),
    h('div.pf-who', h('b', c.name), peek ? h('small.pf-st' + (peek.on ? '.on' : ''), [peek.status, peek.role].filter(Boolean).join(' · ')) : '', c.bio ? h('p', c.bio) : ''),
    me && !c.username ? h('button.pf-nudge', { onclick: editSheet }, h('span', { html: ic('at') }), h('span', h('b', 'ตั้ง @ชื่อผู้ใช้'), h('small', 'ให้เพื่อนค้นเจอและแอดคุณได้')), h('i', { html: ic('right') })) : '',
    me && c.incoming ? h('button.pf-nudge.req', { onclick: friendsSheet }, h('span', { html: ic('userplus') }), h('span', h('b', `คำขอเป็นเพื่อน ${c.incoming}`), h('small', 'แตะเพื่อยอมรับหรือลบ')), h('i', { html: ic('right') })) : '',
    h('div.pf-btns', me
      ? [h('button.pbtn', { onclick: editSheet }, 'แก้โปรไฟล์'), shareBtn(c)] // 0.57.39 เจ้าของ: "บัญชีตัวเองไม่ต้องมีคำว่าแอดเพื่อน"
      : c.blocked ? [h('button.pbtn', { id: 'pf-unblock', onclick: async () => { if (await setBlock(c, false)) refreshAll(); } }, 'เลิกบล็อก')] : [friendBtn(c, refreshAll), shareBtn(c)]),
    peek?.el || '',
    // 0.53.69 สลับแท็บ: เส้นใต้เลื่อนไปแท็บใหม่ · เนื้อหาเลื่อนเข้าจากฝั่งที่กด (เล่นเฉพาะตอนเพิ่งกด ไม่เล่นซ้ำตอนโหลดข้อมูลเสร็จ)
    h('div.pf-tabs' + (me ? '.two' : '') + (swapping ? '.slide' : ''), { role: 'tablist', style: { '--ti': tabIdx(pf.tab), '--tf': tabIdx(pf.tabFrom) } }, (me ? [['notes', 'โน้ต'], ['saved', 'เก็บไว้']] : [['notes', 'โน้ตที่แชร์']]).map(([t, l]) =>
      h('button', { role: 'tab', 'aria-selected': String(pf.tab === t || !me), onclick: () => { if (pf.tab !== t) switchTab(t); } }, l))),
    me && pf.tab === 'notes' && local.length ? h('p.pf-hint', 'เพื่อนและคนในห้องเห็นเฉพาะชิ้นที่คุณแชร์') : '',
    !me && !c.blocked && c.can_view && c.notes.length ? h('p.pf-hint', `ชิ้นที่กด "เก็บไว้" จะไปอยู่ในแท็บเก็บไว้ของคุณ`) : '',
    h('div.pf-pane' + (swapping ? '.pf-swap' + (tabIdx(pf.tab) > tabIdx(pf.tabFrom) ? '.fwd' : '.back') : ''), me ? swipeTabs() : {}, grid));
}
const tabIdx = t => t === 'saved' ? 1 : 0;
function switchTab(t) { pf.tabFrom = pf.tab; pf.tab = t; pf.tabAt = Date.now(); if (t === 'saved') loadSaved(true); rerender(); pf.tabAt = 0; } // วาดซ้ำตอนโหลดเสร็จ = ไม่เล่นซ้ำ

/** ปัดซ้าย/ขวาบนตาราง = สลับแท็บ โน้ต ↔ เก็บไว้ */
function swipeTabs() {
  let s = null;
  return { ontouchstart: e => { const t = e.touches[0]; s = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null; },
    ontouchend: e => { if (!s) return; const t = e.changedTouches[0], dx = t.clientX - s.x, dy = t.clientY - s.y; s = null;
      if (Math.abs(dx) < 60 || Math.abs(dy) > Math.abs(dx) * .6) return; const to = dx < 0 ? 'saved' : 'notes'; if (to !== pf.tab) switchTab(to); } };
}

/** 0.53.69 ปุ่มคู่ที่สองของโปรไฟล์เพื่อน (ให้แถวปุ่มเป็น 2 ปุ่มเหมือนโปรไฟล์ของฉัน): ส่งลิงก์โปรไฟล์ให้คนอื่น */
function shareBtn(c) {
  const url = webBase() + '#/profile/' + (c.username ? '@' + c.username : c.id);
  return h('button.pbtn', { id: 'pf-link', onclick: async e2 => {
    const btn = e2.currentTarget;
    try { if (navigator.share) await navigator.share({ title: c.name, url }); else if (!await copyText(url, btn)) throw new Error('copy'); }
    catch (e) { if (e?.name !== 'AbortError') toast('แชร์ไม่ได้ ลองใหม่อีกที'); }
  } }, h('span', { html: ic('share') }), 'แชร์โปรไฟล์');
}
/** 0.57.39 ปุ่มเพื่อนแบบไอจี (เจ้าของ: "ทำระบบแอดเพื่อนด้วย กดแอดแล้วเหมือนไอจี") · ปุ่มเดียวใช้ทุกที่ (โปรไฟล์ · ค้นหา · รายชื่อ)
 *  แอดเพื่อน → ขอแล้ว → (อีกฝ่ายยอมรับ) เพื่อนกัน · เปลี่ยนทันทีที่กด ไม่รอเซิร์ฟเวอร์ · ส่งไม่ผ่าน = กลับเป็นเหมือนเดิม */
const REL = { none: ['แอดเพื่อน', 'userplus', '.p'], sent: ['ขอแล้ว', 'clock', ''], friend: ['เพื่อนกัน', 'check', ''], incoming: ['ยอมรับ', 'check', '.p'] };
function friendBtn(p, onDone) {
  const box = h('span.pf-fb', { 'aria-live': 'polite' });
  let busy = false;
  const go = async (to, name, body) => {
    if (busy) return; busy = true;
    const was = p.relation; p.relation = to; paint(true);
    const r = await call(name, { p_user: p.id, ...body }); busy = false;
    const now = r === null ? was : REL[r] ? r : to; // เซิร์ฟเวอร์ตอบสถานะจริงกลับมา (อีกฝ่ายขอมาก่อน = เพื่อนกันเลย)
    if (now !== p.relation) { p.relation = now; paint(true); }
    if (r !== null) onDone?.();
  };
  const tap = async e => {
    const at = e.currentTarget;
    if (p.relation === 'sent') return popMenu({ at, title: p.name, items: [['close', 'ยกเลิกคำขอ', () => go('none', 'friend_remove'), '.danger']] });
    if (p.relation === 'friend') return popMenu({ at, title: p.name, items: [['close', 'เลิกเป็นเพื่อน', async () => {
      if (await confirmBox({ title: `เลิกเป็นเพื่อนกับ ${p.name}?`, body: 'ถ้ายังอยู่ห้องเดียวกันจะยังเห็นโน้ตที่แชร์', ok: 'เลิกเป็นเพื่อน', danger: true })) go('none', 'friend_remove');
    }, '.danger']] });
    if (p.relation === 'incoming') return go('friend', 'friend_respond', { p_accept: true });
    go('sent', 'friend_request');
  };
  function paint(pop = false) {
    const focus = box.contains(document.activeElement), [label, icon, cls] = REL[p.relation] || REL.none;
    box.dataset.rel = p.relation;
    put(box, h('button.pbtn' + cls + (pop ? '.pop' : ''), { type: 'button', onclick: tap, 'aria-label': `${label} · ${p.name}` }, h('span', { html: ic(icon) }), label),
      p.relation === 'incoming' ? h('button.pbtn', { type: 'button', onclick: () => go('none', 'friend_respond', { p_accept: false }), 'aria-label': 'ลบคำขอของ ' + p.name }, 'ลบ') : '');
    if (focus) box.firstChild.focus({ preventScroll: true });
  }
  paint(); return box;
}

/* ---------------------------------------------------------------- เลื่อนดูโน้ตทีละชิ้นแบบไอจี (0.57.39) */
/* แตะโน้ตในตาราง → หน้าเดียวเรียงลงมาทุกชิ้น เปิดตรงชิ้นที่แตะ · กลับ = ตารางที่เดิม (เดิมเป็นกล่องทีละชิ้น ต้องปิดแล้วแตะใหม่) */
const pageEl = () => document.getElementById('page');
const myPost = ({ a, t }, who) => { const s = subj(t.subject_id); return { who, kind: a.kind, body: a.text, url: a.kind === 'image' ? urlOf(a) : '', title: t.title, subject: s.id ? s.name : '', at: a.created_at, a, t }; };
const postOf = (n, who) => ({ who, kind: n.kind, body: n.body, att: n.attachment_id, title: n.title, subject: n.subject, at: n.created_at, n });
const dayOf = at => at ? new Date(at).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' }) : '';
const isShared = id => (myCard()?.notes || []).some(n => n.attachment_id === id);
function openFeed(posts, i, from, title) {
  const sc = pageEl(), at = sc.scrollTop, r = from.getBoundingClientRect();
  const items = posts.map(postView);
  const el = h('div.pf-feed', h('div.phead.pf-head', h('button.iconbtn', { 'aria-label': 'กลับไปที่ตาราง', html: ic('back'), onclick: () => closeFeed() }), h('h1', title), h('span.pf-hsp')), items);
  pf.feed = el; pf.feedAt = at; pushBack({ feed: 1 }); rerender();
  // รูปก่อนหน้ายังโหลดไม่เสร็จ = ความสูงยังเปลี่ยน → ตรึงชิ้นที่แตะไว้จนกว่าจะเริ่มเลื่อนเอง
  let held = true;
  const pin = () => { if (held && el.isConnected) sc.scrollTop = i ? sc.scrollTop + items[0].getBoundingClientRect().top + items[i].offsetTop - items[0].offsetTop - el.firstChild.getBoundingClientRect().bottom - 4 : 0; }; // วัดจากชิ้นแรก (ชิ้นที่แตะกำลังเล่นท่าขยาย ตำแหน่งจึงยังไม่จริง)
  const free = () => { held = false; for (const n of ['wheel', 'touchmove', 'keydown', 'pointerdown']) removeEventListener(n, free, true); };
  for (const n of ['wheel', 'touchmove', 'keydown', 'pointerdown']) addEventListener(n, free, { capture: true, passive: true });
  el.addEventListener('load', pin, true); sc.scrollTop = 0; pin();
  if (!calmMotion()) { const b = items[i].getBoundingClientRect(); items[i].animate([{ opacity: .3, transform: `translate(${r.left + r.width / 2 - b.left - b.width / 2}px, ${r.top - b.top}px) scale(${Math.min(1, r.width / b.width)})`, transformOrigin: '50% 0' }, { opacity: 1, transform: 'none', transformOrigin: '50% 0' }], { duration: 320, easing: 'cubic-bezier(.2,.85,.25,1)' }); }
  el.querySelector('button').focus({ preventScroll: true });
}
function closeFeed(fromPop = false) {
  if (!pf.feed) return; pf.feed = null; if (!fromPop) dropBack('feed');
  rerender(); pageEl().scrollTop = pf.feedAt || 0;
}
onBack(() => { if (!pf.feed || !onProfile() || document.querySelector('.modal, .confirm')) return false; closeFeed(true); return true; }, 'feed');
addEventListener('hashchange', () => { if (!onProfile()) pf.feed = null; });
function postView(p) {
  const other = p.n && p.who.relation !== 'self', btn = h('button.pbtn.pf-do', { type: 'button' });
  let pic = '';
  if (p.kind === 'text') pic = h('p.pf-bigtxt', p.body);
  else {
    const img = h('img', { alt: 'รูปโน้ต ' + (p.title || ''), decoding: 'async' }); pic = h('div.pf-pic', img);
    if (p.url) img.src = p.url; else friendUrl(p.who.id, p.att).then(u => { img.src = u; }, () => pic.classList.add('missing'));
  }
  const paint = () => {
    const on = p.a ? isShared(p.a.id) : p.n.saved;
    btn.classList.toggle('p', !on); put(btn, h('span', { html: ic(on ? 'check' : p.a ? 'share' : 'plus') }), p.a ? (on ? 'แชร์อยู่' : 'แชร์ลงโปรไฟล์') : on ? 'เก็บไว้แล้ว' : 'เก็บไว้');
    btn.setAttribute('aria-pressed', String(!!on)); state.textContent = p.a ? (on ? 'เพื่อนเห็น' : 'เห็นแค่คุณ') : '';
  };
  const state = h('small.pf-seen');
  btn.onclick = async () => {
    if (btn.disabled) return; btn.disabled = true;
    try {
      if (p.a) { const on = isShared(p.a.id); if (await shareNote(p.a, p.t, !on)) { const c = myCard(); if (c) c.notes = on ? c.notes.filter(n => n.attachment_id !== p.a.id) : [...c.notes, { attachment_id: p.a.id }]; refreshAll(); } }
      else if (await call('note_save', { p_note: p.n.id, p_on: !p.n.saved }, p.n.saved ? 'เอาออกจากที่เก็บไว้แล้ว' : 'เก็บไว้แล้ว · ดูได้ที่โปรไฟล์ของฉัน › เก็บไว้')) { p.n.saved = !p.n.saved; pf.saved = null; refreshAll(); }
    } finally { btn.disabled = false; paint(); }
  };
  paint();
  const head = [face(p.who, 36), h('span.pf-pw', h('b', p.who.name), h('small', [p.subject || 'ไม่ระบุวิชา', dayOf(p.at)].filter(Boolean).join(' · ')))];
  return h('article.pf-post',
    h('div.pf-ph', other && p.who.id !== pf.cards.get(keyOf(pf.arg))?.card?.id ? h('button.pf-pby', { type: 'button', 'aria-label': 'ดูโปรไฟล์ ' + p.who.name, onclick: () => leaveFeed(() => { location.hash = '#/profile/' + p.who.id; }) }, head) : h('div.pf-pby', head), state),
    pic,
    p.title ? h('b.pf-pt', p.title) : '',
    h('div.pf-pa', btn, p.a ? h('button.pbtn', { type: 'button', onclick: () => leaveFeed(() => app.openNotes(p.t.id)) }, 'เปิดงานนี้')
      : h('button.linkbtn.danger.pf-rep', { type: 'button', onclick: () => reportSheet({ kind: 'note', id: p.n.id, who: p.who, onDone: refreshAll }) }, 'รายงาน')));
}
const leaveFeed = go => { closeFeed(); setTimeout(go, 120); }; // ให้ประวัติถอยเสร็จก่อนค่อยไปหน้าใหม่
/** เปิด/ปิดแชร์โน้ตของฉันลงโปรไฟล์ · คืน true = สำเร็จ */
async function shareNote(a, t, on) {
  if (!on) return !!await call('note_unshare', { p_attachment: a.id }, 'เลิกแชร์แล้ว');
  if (!await ensureTerms()) return false;
  if (a.kind === 'image') { topBusy(true); try { await cloud().upload(a.id, a.blob); } catch (e) { toast(e.offline ? 'ต่อเน็ตก่อนนะ แล้วลองอีกครั้ง' : 'อัปโหลดรูปไม่สำเร็จ'); return false; } finally { topBusy(false); } }
  const s = subj(t.subject_id);
  return !!await call('note_share', { p_attachment: a.id, p_kind: a.kind, p_body: a.kind === 'text' ? a.text : null, p_subject: s.id ? s.name : null, p_title: t.title }, 'แชร์ลงโปรไฟล์แล้ว · เพื่อนและคนในห้องเห็นได้');
}

/* ---------------------------------------------------------------- กล่อง */
// โปรไฟล์ของตัวเองเปิดได้หลายทาง (#/profile · #/profile/<id ตัวเอง> · #/profile/@ชื่อตัวเอง) → ใช้การ์ดที่กำลังดูอยู่
const myCard = () => (pf.cards.get(keyOf(pf.arg)) || pf.cards.get('me'))?.card;
export function editSheet() {
  const c = myCard(); if (!c) return;
  const user = h('input.field', { id: 'pf-user', value: c.username || '', maxlength: 20, placeholder: 'เช่น minnie.m4', 'aria-label': 'ชื่อผู้ใช้', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false',
    oninput: e => { e.target.value = e.target.value.toLowerCase().replace(/[^a-z0-9._]/g, ''); } });
  const bio = h('input.field', { id: 'pf-bio', value: c.bio || '', maxlength: 80, placeholder: 'เช่น ม.4/2 · สายวิทย์', 'aria-label': 'แนะนำตัวสั้น ๆ', autocomplete: 'off' });
  const userOk = inlineCheck(user, v => v.length < 3 ? 'ชื่อผู้ใช้ต้องยาว 3 ตัวขึ้นไป' : '');
  const go = async () => {
    if (!userOk.ok()) return;
    const sheet = modalNow();
    // เปิดอยู่ทาง @ชื่อเดิม → เปลี่ยนชื่อแล้วลิงก์เดิมใช้ไม่ได้ ("ไม่เจอผู้ใช้นี้") · กลับไปที่ #/profile
    if (await call('profile_set', { p_username: user.value, p_bio: bio.value }, 'บันทึกโปรไฟล์แล้ว')) { sheet?.close(true); if (pf.arg) goTo('#/profile'); refreshAll(); }
  };
  openModal({ title: 'แก้โปรไฟล์', body: h('div.pf-form', h('label.pf-at', h('span', '@'), floatLabel(user, 'ชื่อผู้ใช้')), userOk.err, counter(user), floatLabel(bio, 'แนะนำตัวสั้น ๆ'), counter(bio)), foot: h('button.btn.primary', { id: 'pf-save', onclick: go }, 'บันทึก') });
  setTimeout(() => user.focus(), 300);
}

export async function friendsSheet() {
  const c = myCard();
  const list = h('div.pf-flist', friendBones());
  const found = h('div.pf-found');
  let t = null;
  const row = (p, extra) => h('div.pf-frow', h('button.pf-fwho', { onclick: () => { closeModal(); goTo('#/profile/' + p.id); } }, face(p, 42), h('span', h('b', p.name), h('small', p.username ? '@' + p.username : 'ยังไม่ตั้งชื่อผู้ใช้'))), extra || '');
  const reload = async () => {
    let m; try { m = await cloud().rpc('friends_mine'); } catch (e) { put(list, netFail({ off: !!e.offline, what: 'รายชื่อเพื่อน', msg: e.message, retry: e.retryable ? reload : null, small: true })); return; }
    const as = (rel, l) => l.map(p => row(p, friendBtn({ ...p, relation: rel }, refreshAll))), known = new Set([...m.friends, ...m.incoming, ...m.sent].map(p => p.id));
    const near = roomMates().filter(p => !known.has(p.id) && !isBlocked(p.id)); // คนในห้องที่ยังไม่ได้แอด = ไม่ต้องรู้ @ชื่อ ก็แอดได้
    put(list,
      m.incoming.length ? [h('p.rm-grp', `คำขอเป็นเพื่อน · ${m.incoming.length}`), as('incoming', m.incoming)] : '',
      near.length ? [h('p.rm-grp', 'อยู่ห้องเดียวกับคุณ'), as('none', near)] : '',
      h('p.rm-grp', `เพื่อน · ${m.friends.length}`),
      m.friends.length ? as('friend', m.friends) : h('p.muted', 'ยังไม่มีเพื่อน ค้น @ชื่อ ด้านบน หรือแอดคนในห้องได้เลย'),
      m.sent.length ? [h('p.rm-grp', `ขอแล้ว · รออีกฝ่ายยอมรับ ${m.sent.length}`), as('sent', m.sent)] : '');
  };
  const q = h('input.field', { id: 'pf-q', type: 'search', placeholder: 'ค้น @ชื่อผู้ใช้ของเพื่อน', 'aria-label': 'ค้นชื่อผู้ใช้', autocomplete: 'off', autocapitalize: 'none',
    oninput: e => { clearTimeout(t); const v = e.target.value.trim(); if (v.replace('@', '').length < 3) { /* 0.53.68 เซิร์ฟเวอร์ค้นตั้งแต่ 3 ตัวอักษร */ put(found); return; }
      t = setTimeout(async () => {
        const here = () => q.value.trim() === v; // คำค้นเปลี่ยนไปแล้ว = ผลรอบเก่าไม่ใช้
        let r; try { r = await cloud().rpc('user_find', { p_q: v }); } catch (e) { if (here()) put(found, h('p.muted', e.offline ? 'ออฟไลน์อยู่ ต่อเน็ตแล้วค้นอีกครั้ง' : 'ค้นไม่สำเร็จ ลองอีกครั้ง')); return; }
        if (!here()) return;
        put(found, (r || []).length ? r.map(p => row(p, p.relation === 'self' ? h('small.muted', 'คุณ') : friendBtn(p, refreshAll)))
          : h('p.muted', 'ไม่เจอชื่อนี้'));
      }, 300); } });
  const link = c?.username ? new URL('/app/#/profile/@' + c.username, webBase()).href : '';
  openModal({ title: 'เพื่อน', body: h('div.pf-friends',
    c?.username ? h('div.pf-mycard', face(c, 56, true), h('span', h('b', '@' + c.username), h('small', 'ส่งชื่อนี้ให้เพื่อน แล้วให้เพื่อนกดแอด')),
      h('a.pbtn.p', { href: 'https://line.me/R/share?text=' + encodeURIComponent(`แอดเป็นเพื่อนใน SABAii นะ @${c.username}\n${link}`), target: '_blank', rel: 'noopener' }, 'ส่ง LINE'))
      : h('button.pf-nudge', { onclick: () => { closeModal(); setTimeout(editSheet, 320); } }, h('span', { html: ic('at') }), h('span', h('b', 'ตั้ง @ชื่อผู้ใช้ก่อน'), h('small', 'เพื่อนจะค้นเจอคุณ')), h('i', { html: ic('right') })),
    q, found, list) });
  reload();
}
