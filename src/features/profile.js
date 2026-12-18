// หน้าโปรไฟล์แบบไอจี (0.25) — #/profile (ของฉัน) · #/profile/<id> · #/profile/@ชื่อ
//   หน้าตาจาก mockups/sabaii-room-profile.html (รอบ 5) · คลังโน้ตอยู่ที่นี่ ไม่ทับหน้าฉัน (เจ้าของ: "มันจะบังหน้าระบบต่าง ๆ")
//   เจ้าของเลือก: โน้ตที่แชร์ = เห็นได้ทั้งเพื่อนที่ยอมรับแล้วและคนในห้องเดียวกัน · แอดเพื่อนต้องรออีกฝ่ายยอมรับ · ตั้ง @ชื่อเอง
//   ของฉัน: แท็บ "โน้ต" = โน้ตทุกชิ้นในเครื่อง (รูป · ข้อความ) แตะแล้วเลือกแชร์ลงโปรไฟล์ได้ทีละชิ้น · แท็บ "เก็บไว้" = โน้ตของเพื่อนที่กดเก็บ
//   ของคนอื่น: เห็นเฉพาะที่เขาแชร์ (ถ้ามีสิทธิ์) · ปุ่มเพื่อน: แอดเพื่อน → ส่งคำขอแล้ว → (อีกฝ่าย) ยอมรับ → เพื่อนกัน
//   หลังบ้าน: supabase/migrations/20261201_0007_profiles_social.sql
import { h, ic, put, toast, openModal, closeModal, confirmBox, skeleton, bone, topBusy, pageSkeleton, netFail, onNet, copyText, counter, inlineCheck, floatLabel } from '../ui/kit.js';
/** 0.52 โครงระหว่างรอ: หัวโปรไฟล์ (รูป + ชื่อ + ตัวเลข) แล้วตารางโน้ต · แถวเพื่อน */
const gridBones = n => h('div.ld-grid', Array.from({ length: n }, () => bone('auto', 0)));
const profileSkeleton = () => pageSkeleton('กำลังเปิดโปรไฟล์',
  h('div.ld-row', bone(84, 84, '.c'), h('div.ld-row', { style: { flex: 1, justifyContent: 'space-around' } }, [0, 1, 2].map(() => h('div.ld-col', { style: { flex: 'none', alignItems: 'center' } }, bone(28, 22), bone(44, 12))))),
  bone('46%', 24), bone('30%', 13), h('div.ld-row', bone('50%', 44, '.r'), bone('50%', 44, '.r')), gridBones(6));
const friendBones = () => skeleton('กำลังโหลดรายชื่อเพื่อน', ...[0, 1, 2, 3].map(() => h('div.ld-row', bone(42, 42, '.c'), h('div.ld-col', bone('48%', 15), bone('30%', 12)))));
import { toYMD } from '../domain/dates.js';
import { isLive, streakOf } from '../domain/tasks.js';
import { app, S, today, subj, urlOf } from './shared.js';
import { reportSheet, profileMenu, setBlock, ensureTerms } from './safety.js';
import { roomPeek } from './room.js';

const pf = { cards: new Map(), saved: null, tab: 'notes', root: null, arg: '', busy: new Set() };
const blobs = new Map(); // รูปของเพื่อน: owner/id → object URL
const cloud = () => app.cloud;
const keyOf = arg => arg || 'me';
const onProfile = () => /^#\/?profile(\/|$)/.test(location.hash) && !!pf.root?.isConnected;
let outside = null; // ALT · หน้าฉันใช้ตารางโน้ตชุดเดียวกัน → โหลดเสร็จ/เปลี่ยนแท็บ ให้หน้าฉันวาดใหม่ด้วย
function rerender() { if (onProfile()) profileView(pf.root, pf.arg); else outside?.(); }

async function call(name, body, okMsg) {
  try { const r = await cloud().rpc(name, body); if (okMsg) toast(okMsg); return r ?? true; }
  catch (e) { toast(e.offline ? 'ต่อเน็ตก่อนนะ แล้วลองอีกครั้ง' : e.message || 'ทำไม่สำเร็จ ลองอีกครั้ง'); return null; }
}
async function load(arg, force = false) {
  const k = keyOf(arg), cur = pf.cards.get(k);
  if (pf.busy.has(k) || (!force && cur && Date.now() - cur.at < 20e3)) return;
  pf.busy.add(k);
  const bar = !!cur?.card && onProfile(); // 0.53.69 โชว์ของเดิมอยู่ระหว่างโหลดใหม่ → แถบบางบนจอบอกว่ากำลังอัปเดต
  if (bar) topBusy(true);
  const body = !arg ? {} : arg.startsWith('@') ? { p_username: arg } : { p_user: arg };
  try { pf.cards.set(k, { card: await cloud().rpc('profile_card', body), at: Date.now(), err: '' }); }
  catch (e) { pf.cards.set(k, { card: cur?.card || null, at: Date.now(), off: !!e.offline, retry: !!e.retryable, err: e.offline ? 'ออฟไลน์อยู่ ต่อเน็ตแล้วลองอีกครั้ง' : e.message || 'เปิดโปรไฟล์ไม่ได้' }); }
  finally { if (bar) topBusy(false); pf.busy.delete(k); rerender(); }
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
function friendImg(owner, id, el) {
  const k = owner + '/' + id;
  if (blobs.has(k)) { const u = blobs.get(k); if (u) el.style.backgroundImage = `url("${u}")`; else el.classList.add('missing'); return; }
  blobs.set(k, '');
  cloud().downloadOf(owner, id).then(b => { const u = URL.createObjectURL(b); blobs.set(k, u); el.style.backgroundImage = `url("${u}")`; })
    .catch(() => { el.classList.add('missing'); setTimeout(() => blobs.delete(k), 60e3); });
}
function tile(n, owner, onclick, { shared = false } = {}) {
  if (n.kind === 'text') return h('button.pf-tile.txt', { onclick, 'aria-label': 'โน้ตข้อความ ' + (n.title || '') }, h('span', n.body), shared ? h('i.pf-sh', { html: ic('users') }) : '');
  const el = h('button.pf-tile', { onclick, 'aria-label': 'รูปโน้ต ' + (n.title || '') }, shared ? h('i.pf-sh', { html: ic('users') }) : '');
  if (n.url) el.style.backgroundImage = `url("${n.url}")`; else friendImg(owner, n.attachment_id, el);
  return el;
}

/* ---------------------------------------------------------------- หน้า */
/** ALT · การ์ดโปรไฟล์ของฉัน (ชื่อ @ชื่อ เพื่อน คำขอ) สำหรับหน้าฉัน · null = ยังไม่ได้เข้าสู่ระบบ/ยังโหลดไม่เสร็จ */
export function myCardNow(onChange) {
  outside = onChange;
  if (!cloud()?.user()) return null;
  load('');
  return pf.cards.get('me')?.card || null;
}
/** ALT · ตารางโน้ตของฉัน (ย้ายมาจากหน้าโปรไฟล์ = หน้าฉันคือโปรไฟล์ของฉันเลย) · tab: 'notes' โน้ตในเครื่อง · 'saved' ของเพื่อนที่เก็บไว้ */
export function myNotesGrid(tab, onChange) {
  outside = onChange;
  const user = !!cloud()?.user(), c = user ? pf.cards.get('me')?.card : null;
  const sharedIds = new Map((c?.notes || []).map(n => [n.attachment_id, n]));
  if (tab === 'saved' && user) {
    if (!pf.saved) loadSaved();
    return !pf.saved ? skeleton('กำลังเปิดโน้ตที่เก็บไว้', gridBones(6)) : pf.saved.length
      ? h('div.pf-grid', pf.saved.map(n => tile(n, n.owner.id, () => noteSheet(n, n.owner))))
      : h('div.pf-empty', h('b', 'ยังไม่ได้เก็บโน้ตของใคร'), h('small', 'เปิดโปรไฟล์เพื่อน แตะโน้ตที่แชร์ แล้วกด "เก็บไว้"'));
  }
  const local = myNotes();
  return local.length ? [user ? h('p.pf-hint', 'แตะโน้ตเพื่อแชร์ลงโปรไฟล์ · เพื่อนและคนในห้องเดียวกันจะเห็นเฉพาะชิ้นที่แชร์') : '',
    h('div.pf-grid', local.map(({ a, t }) => tile({ kind: a.kind, body: a.text, url: a.kind === 'image' ? urlOf(a, true) : '', title: t.title }, '',
      () => (user ? mySheet(a, t, sharedIds.get(a.id)) : app.openNotes(t.id)), { shared: sharedIds.has(a.id) })))]
    : h('div.pf-empty', h('b', 'ยังไม่มีโน้ต'), h('small', 'ถ่ายรูปกระดานหรือพิมพ์โน้ตในงาน แล้วจะมาอยู่ตรงนี้'));
}
export const refreshSaved = () => loadSaved(true);
export const myNoteCount = () => myNotes().length;
/** รูปโน้ตล่าสุดของฉัน (ใช้เป็นปกหน้าฉัน) · ไม่มี = '' */
export function myLatestPhoto() { const n = myNotes().find(({ a }) => a.kind === 'image'); return n ? urlOf(n.a) : ''; }
export function profileView(root, arg = '') {
  pf.root = root;
  if (pf.arg !== (arg || '')) { pf.arg = arg || ''; pf.tab = 'notes'; }
  const k = keyOf(pf.arg), st = pf.cards.get(k);
  if (!cloud()?.user()) return put(root, h('div.phead', h('h1', 'โปรไฟล์')), h('p.empty-note', 'ต้องเข้าสู่ระบบก่อน'));
  load(pf.arg);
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
      ? h('div.pf-grid', pf.saved.map(n => tile(n, n.owner.id, () => noteSheet(n, n.owner))))
      : h('div.pf-empty', h('b', 'ยังไม่ได้เก็บโน้ตของใคร'), h('small', 'เปิดโปรไฟล์เพื่อน แตะโน้ตที่แชร์ แล้วกด "เก็บไว้"'));
  } else if (me) {
    grid = local.length ? h('div.pf-grid', local.map(({ a, t }) => tile({ kind: a.kind, body: a.text, url: a.kind === 'image' ? urlOf(a, true) : '', title: t.title }, '', () => mySheet(a, t, sharedIds.get(a.id)), { shared: sharedIds.has(a.id) })))
      : h('div.pf-empty', h('b', 'ยังไม่มีโน้ต'), h('small', 'ถ่ายรูปกระดานหรือพิมพ์โน้ตในงาน แล้วจะมาอยู่ตรงนี้'));
  } else if (c.blocked) {
    grid = h('div.pf-empty', h('span.pf-lock', { html: ic('block') }), h('b', 'คุณบล็อก ' + c.name + ' อยู่'), h('small', 'ไม่เห็นข้อความแชทและโน้ตของกันและกัน · เลิกบล็อกได้ที่ปุ่มด้านบน'));
  } else if (!c.can_view) {
    grid = h('div.pf-empty', h('span.pf-lock', { html: ic('lock') }), h('b', 'โน้ตของ ' + c.name + ' เห็นได้เฉพาะเพื่อน'), h('small', 'เป็นเพื่อนกัน หรืออยู่ห้องเดียวกัน ถึงจะเห็นโน้ตที่แชร์'));
  } else {
    grid = c.notes.length ? h('div.pf-grid', c.notes.map(n => tile(n, c.id, () => noteSheet(n, c))))
      : h('div.pf-empty', h('b', c.name + ' ยังไม่ได้แชร์โน้ต'), h('small', 'โน้ตที่แชร์ลงโปรไฟล์จะขึ้นที่นี่'));
  }

  put(root,
    h('div.phead.pf-head', back, h('h1', c.username ? '@' + c.username : me ? 'โปรไฟล์ของฉัน' : c.name), me ? h('button.iconbtn.pf-addf', { 'aria-label': 'แอดเพื่อน', onclick: friendsSheet, html: ic('users') }, c.incoming ? h('i.pf-badge', String(c.incoming)) : '')
      : h('button.iconbtn.pf-more', { id: 'pf-more', 'aria-label': 'ตัวเลือก รายงาน หรือบล็อก', onclick: () => profileMenu(c, refreshAll), html: ic('more') })),
    st.err ? h('p.rm-err', st.err) : '',
    h('section.pf-top',
      face(c, 84, true), // 0.53.69 เพื่อนก็มีวงขอบรูปแบบเดียวกับโปรไฟล์ของฉัน
      h('div.pf-stats', stats.map(([n, l, go]) => h(go ? 'button.pf-stat' : 'div.pf-stat', go ? { type: 'button', onclick: go, 'aria-label': `${l} ${n ?? ''}` } : {}, h('b', n == null ? '–' : String(n)), h('small', l))))),
    h('div.pf-who', h('b', c.name), peek ? h('small.pf-st' + (peek.on ? '.on' : ''), [peek.status, peek.role].filter(Boolean).join(' · ')) : '', c.bio ? h('p', c.bio) : ''),
    me && !c.username ? h('button.pf-nudge', { onclick: editSheet }, h('span', { html: ic('spark') }), h('span', h('b', 'ตั้ง @ชื่อผู้ใช้'), h('small', 'ให้เพื่อนค้นเจอและแอดคุณได้')), h('i', { html: ic('right') })) : '',
    h('div.pf-btns', me
      ? [h('button.pbtn', { onclick: editSheet }, 'แก้โปรไฟล์'), h('button.pbtn', { onclick: friendsSheet }, c.incoming ? `คำขอเป็นเพื่อน ${c.incoming}` : 'แอดเพื่อน')]
      : c.blocked ? [h('button.pbtn', { id: 'pf-unblock', onclick: async () => { if (await setBlock(c, false)) refreshAll(); } }, 'เลิกบล็อก')] : [...relationButtons(c), shareBtn(c)]),
    peek?.el || '',
    // 0.53.69 สลับแท็บ: เส้นใต้เลื่อนไปแท็บใหม่ · เนื้อหาเลื่อนเข้าจากฝั่งที่กด (เล่นเฉพาะตอนเพิ่งกด ไม่เล่นซ้ำตอนโหลดข้อมูลเสร็จ)
    h('div.pf-tabs' + (me ? '.two' : '') + (swapping ? '.slide' : ''), { role: 'tablist', style: { '--ti': tabIdx(pf.tab), '--tf': tabIdx(pf.tabFrom) } }, (me ? [['notes', 'โน้ต'], ['saved', 'เก็บไว้']] : [['notes', 'โน้ตที่แชร์']]).map(([t, l]) =>
      h('button', { role: 'tab', 'aria-selected': String(pf.tab === t || !me), onclick: () => { if (pf.tab !== t) switchTab(t); } }, l))),
    me && pf.tab === 'notes' && local.length ? h('p.pf-hint', 'แตะโน้ตเพื่อแชร์ลงโปรไฟล์ · เพื่อนและคนในห้องเดียวกันจะเห็นเฉพาะชิ้นที่แชร์') : '',
    !me && !c.blocked && c.can_view && c.notes.length ? h('p.pf-hint', `แตะโน้ตเพื่อดู · กด "เก็บไว้" แล้วจะอยู่ในแท็บเก็บไว้ของคุณ`) : '',
    swapping ? h('div.pf-swap' + (tabIdx(pf.tab) > tabIdx(pf.tabFrom) ? '.fwd' : '.back'), grid) : grid);
}
const tabIdx = t => t === 'saved' ? 1 : 0;
function switchTab(t) { pf.tabFrom = pf.tab; pf.tab = t; pf.tabAt = Date.now(); if (t === 'saved') loadSaved(true); rerender(); pf.tabAt = 0; } // วาดซ้ำตอนโหลดเสร็จ = ไม่เล่นซ้ำ

/** 0.53.69 ปุ่มคู่ที่สองของโปรไฟล์เพื่อน (ให้แถวปุ่มเป็น 2 ปุ่มเหมือนโปรไฟล์ของฉัน): ส่งลิงก์โปรไฟล์ให้คนอื่น */
function shareBtn(c) {
  const url = location.origin + location.pathname + '#/profile/' + (c.username ? '@' + c.username : c.id);
  return h('button.pbtn', { id: 'pf-share', onclick: async e2 => {
    const btn = e2.currentTarget;
    try { if (navigator.share) await navigator.share({ title: c.name, url }); else if (!await copyText(url, btn)) throw new Error('copy'); }
    catch (e) { if (e?.name !== 'AbortError') toast('แชร์ไม่ได้ ลองใหม่อีกที'); }
  } }, h('span', { html: ic('share') }), 'แชร์โปรไฟล์');
}
function relationButtons(c) {
  const act = async (name, body, ok) => { if (await call(name, body, ok)) { refreshAll(); } };
  switch (c.relation) {
    case 'friend': return [h('button.pbtn', { onclick: async () => {
      if (await confirmBox({ title: `เลิกเป็นเพื่อนกับ ${c.name}?`, body: 'ถ้ายังอยู่ห้องเดียวกันจะยังเห็นโน้ตที่แชร์', ok: 'เลิกเป็นเพื่อน', danger: true })) act('friend_remove', { p_user: c.id }, 'เลิกเป็นเพื่อนแล้ว');
    } }, h('span', { html: ic('check') }), 'เพื่อนกัน')];
    case 'sent': return [h('button.pbtn', { onclick: () => act('friend_remove', { p_user: c.id }, 'ยกเลิกคำขอแล้ว') }, 'ส่งคำขอแล้ว · ยกเลิก')];
    case 'incoming': return [h('button.pbtn.p', { onclick: () => act('friend_respond', { p_user: c.id, p_accept: true }, `เป็นเพื่อนกับ ${c.name} แล้ว`) }, 'ยอมรับเป็นเพื่อน'),
      h('button.pbtn', { onclick: () => act('friend_respond', { p_user: c.id, p_accept: false }, 'ไม่รับคำขอแล้ว') }, 'ไม่รับ')];
    default: return [h('button.pbtn.p', { onclick: () => act('friend_request', { p_user: c.id }, `ส่งคำขอถึง ${c.name} แล้ว รอยอมรับ`) }, 'แอดเพื่อน')];
  }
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
    // เปิดอยู่ทาง @ชื่อเดิม → เปลี่ยนชื่อแล้วลิงก์เดิมใช้ไม่ได้ ("ไม่เจอผู้ใช้นี้") · กลับไปที่ #/profile
    if (await call('profile_set', { p_username: user.value, p_bio: bio.value }, 'บันทึกโปรไฟล์แล้ว')) { closeModal(); if (pf.arg) location.hash = '#/profile'; refreshAll(); }
  };
  openModal({ title: 'แก้โปรไฟล์', body: h('div.pf-form', h('label.pf-at', h('span', '@'), floatLabel(user, 'ชื่อผู้ใช้')), userOk.err, counter(user), floatLabel(bio, 'แนะนำตัวสั้น ๆ'), counter(bio)), foot: h('button.btn.primary', { id: 'pf-save', onclick: go }, 'บันทึก') });
  setTimeout(() => user.focus(), 300);
}

export async function friendsSheet() {
  const c = myCard();
  const list = h('div.pf-flist', friendBones());
  const found = h('div.pf-found');
  let t = null;
  const row = (p, extra) => h('div.pf-frow', h('button.pf-fwho', { onclick: () => { closeModal(); location.hash = '#/profile/' + p.id; } }, face(p, 42), h('span', h('b', p.name), h('small', p.username ? '@' + p.username : 'ยังไม่ตั้งชื่อผู้ใช้'))), extra || '');
  const reload = async () => {
    let m; try { m = await cloud().rpc('friends_mine'); } catch (e) { put(list, netFail({ off: !!e.offline, what: 'รายชื่อเพื่อน', msg: e.message, retry: e.retryable ? reload : null, small: true })); return; }
    put(list,
      m.incoming.length ? [h('p.rm-grp', `คำขอเป็นเพื่อน · ${m.incoming.length}`), m.incoming.map(p => row(p, h('span.pf-fact',
        h('button.pbtn.p', { onclick: async () => { if (await call('friend_respond', { p_user: p.id, p_accept: true }, `เป็นเพื่อนกับ ${p.name} แล้ว`)) { reload(); refreshAll(); } } }, 'ยอมรับ'),
        h('button.pbtn', { onclick: async () => { if (await call('friend_respond', { p_user: p.id, p_accept: false })) { reload(); refreshAll(); } } }, 'ไม่รับ'))))] : '',
      h('p.rm-grp', `เพื่อน · ${m.friends.length}`),
      m.friends.length ? m.friends.map(p => row(p)) : h('p.muted', 'ยังไม่มีเพื่อน ส่งชื่อผู้ใช้ของคุณให้เพื่อน หรือค้นชื่อเพื่อนด้านบน'),
      m.sent.length ? [h('p.rm-grp', `รอยอมรับ · ${m.sent.length}`), m.sent.map(p => row(p, h('button.pbtn', { onclick: async () => { if (await call('friend_remove', { p_user: p.id })) reload(); } }, 'ยกเลิก')))] : '');
  };
  const q = h('input.field', { id: 'pf-q', type: 'search', placeholder: 'ค้น @ชื่อผู้ใช้ของเพื่อน', 'aria-label': 'ค้นชื่อผู้ใช้', autocomplete: 'off', autocapitalize: 'none',
    oninput: e => { clearTimeout(t); const v = e.target.value.trim(); if (v.replace('@', '').length < 3) { /* 0.53.68 เซิร์ฟเวอร์ค้นตั้งแต่ 3 ตัวอักษร */ put(found); return; }
      t = setTimeout(async () => {
        let r; try { r = await cloud().rpc('user_find', { p_q: v }); } catch { return; }
        put(found, (r || []).length ? r.map(p => row(p, p.relation === 'self' ? h('small.muted', 'คุณ') : p.relation === 'friend' ? h('small.muted', 'เพื่อนกัน') : p.relation === 'sent' ? h('small.muted', 'ส่งคำขอแล้ว')
          : h('button.pbtn.p', { onclick: async e2 => { const ok = await call('friend_request', { p_user: p.id }, p.relation === 'incoming' ? `เป็นเพื่อนกับ ${p.name} แล้ว` : `ส่งคำขอถึง ${p.name} แล้ว`); if (ok) { e2.target.replaceWith(h('small.muted', ok === 'friend' ? 'เพื่อนกัน' : 'ส่งคำขอแล้ว')); reload(); refreshAll(); } } }, p.relation === 'incoming' ? 'ยอมรับ' : 'แอด')))
          : h('p.muted', 'ไม่เจอชื่อนี้'));
      }, 300); } });
  const link = c?.username ? new URL('/app/#/profile/@' + c.username, location.origin).href : '';
  openModal({ title: 'เพื่อน', body: h('div.pf-friends',
    c?.username ? h('div.pf-mycard', face(c, 56, true), h('span', h('b', '@' + c.username), h('small', 'ส่งชื่อนี้ให้เพื่อน แล้วให้เพื่อนกดแอด')),
      h('a.pbtn.p', { href: 'https://line.me/R/share?text=' + encodeURIComponent(`แอดเป็นเพื่อนใน SABAii นะ @${c.username}\n${link}`), target: '_blank', rel: 'noopener' }, 'ส่ง LINE'))
      : h('button.pf-nudge', { onclick: () => { closeModal(); setTimeout(editSheet, 320); } }, h('span', { html: ic('spark') }), h('span', h('b', 'ตั้ง @ชื่อผู้ใช้ก่อน'), h('small', 'เพื่อนจะค้นเจอคุณ')), h('i', { html: ic('right') })),
    q, found, list) });
  reload();
}

/** โน้ตของฉัน: ดูใหญ่ + เปิด/ปิดแชร์ลงโปรไฟล์ */
function mySheet(a, t, shared) {
  const s = subj(t.subject_id);
  const toggle = async () => {
    closeModal();
    if (shared) { if (await call('note_unshare', { p_attachment: a.id }, 'เลิกแชร์แล้ว')) refreshAll(); return; }
    if (!await ensureTerms()) return;
    try { if (a.kind === 'image') { topBusy(true); try { await cloud().upload(a.id, a.blob); } finally { topBusy(false); } } } /* 0.53.69 แถบบนจอระหว่างอัปโหลดรูป */ catch (e) { toast(e.offline ? 'ต่อเน็ตก่อนนะ แล้วลองอีกครั้ง' : 'อัปโหลดรูปไม่สำเร็จ'); return; }
    if (await call('note_share', { p_attachment: a.id, p_kind: a.kind, p_body: a.kind === 'text' ? a.text : null, p_subject: s.id ? s.name : null, p_title: t.title }, 'แชร์ลงโปรไฟล์แล้ว · เพื่อนและคนในห้องเห็นได้')) refreshAll();
  };
  openModal({ title: t.title, label: 'โน้ตของฉัน', body: h('div.pf-note',
    a.kind === 'image' ? h('img.pf-big', { src: urlOf(a), alt: 'รูปโน้ต' }) : h('p.pf-bigtxt', a.text),
    h('p.muted', [s.id ? s.name : 'ไม่ระบุวิชา', shared ? 'แชร์อยู่' : 'เห็นแค่คุณ'].join(' · ')),
    h('div.rm-sheet-actions',
      h('button.btn' + (shared ? '.ghost' : '.primary'), { id: 'pf-share', onclick: toggle }, shared ? 'เลิกแชร์' : 'แชร์ลงโปรไฟล์'),
      h('button.btn.ghost', { onclick: () => { closeModal(); app.openNotes(t.id); } }, 'เปิดงานนี้'))) });
}
/** โน้ตของเพื่อน: ดูใหญ่ + เก็บไว้ */
function noteSheet(n, owner) {
  const big = n.kind === 'text' ? h('p.pf-bigtxt', n.body) : h('div.pf-big.bg');
  if (n.kind === 'image') friendImg(owner.id, n.attachment_id, big);
  openModal({ title: n.title || 'โน้ตของ ' + owner.name, label: 'โน้ตของ ' + owner.name, body: h('div.pf-note', big,
    h('p.muted', [n.subject || 'ไม่ระบุวิชา', 'ของ ' + owner.name].join(' · ')),
    h('div.rm-sheet-actions', h('button.btn' + (n.saved ? '.ghost' : '.primary'), { id: 'pf-save-note', onclick: async () => {
      closeModal();
      if (await call('note_save', { p_note: n.id, p_on: !n.saved }, n.saved ? 'เอาออกจากที่เก็บไว้แล้ว' : 'เก็บไว้แล้ว · ดูได้ที่โปรไฟล์ของฉัน › เก็บไว้')) { n.saved = !n.saved; pf.saved = null; refreshAll(); }
    } }, n.saved ? 'เก็บไว้แล้ว · เอาออก' : 'เก็บไว้'),
      h('button.linkbtn.danger', { id: 'pf-report-note', onclick: () => { closeModal(); setTimeout(() => reportSheet({ kind: 'note', id: n.id, who: owner, onDone: refreshAll }), 300); } }, 'รายงานโน้ตนี้'))) });
}
