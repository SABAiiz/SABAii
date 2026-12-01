// แท็บ "ห้อง" (0.24 · แทนแท็บสมุด) — กระดานงานของห้องเรียน
//   หน้าตาจาก mockups/sabaii-room-profile.html (รอบ 5 ที่เจ้าของเลือก): แถวหน้าเพื่อน (รูปโปรไฟล์ที่ใช้ล็อกอิน + จุดสถานะ) ·
//   ชื่อคอลัมน์ตัวใหญ่เป็นแท็บ (ต้องทำ / กำลังทำ / เสร็จ — ของใครของมัน) · การ์ดบอกว่าห้องเสร็จแล้วกี่คน และใครกำลังทำ
//   หลังบ้าน: supabase/migrations/20261130_0006_rooms.sql (room_mine · room_create · room_join · room_view · room_card_*)
//   0.24.1 ออนไลน์แบบสด: data/live.js (Supabase Realtime presence) — เปิดแอปอยู่ = จุดเขียวทันที ปิดแอป = เทา · มีคนเพิ่ม/ติ๊กการ์ด = เพื่อนเห็นทันที
//   ต่อช่องสดไม่ได้ → ใช้ "เปิดแอปภายใน 15 นาที" (last_seen_at) แทน · 0.25 หน้าโปรไฟล์ (features/profile.js) · 0.26 อ่านด้วยกัน (features/study.js)
import { h, ic, put, toast, openModal, closeModal, confirmBox, subjIcon } from '../ui/kit.js';
import { createLive } from '../data/live.js';
import { attachStudy, studyChanged, studyCast } from './study.js';
import { daysBetween, relDay } from '../domain/dates.js';
import { app, S, today, visibleSubjects } from './shared.js';

const LANES = [['todo', 'ต้องทำ'], ['doing', 'กำลังทำ'], ['done', 'เสร็จ']];
const ONLINE_MS = 15 * 60e3;
const rm = { rooms: null, cur: null, view: null, lane: 'todo', loading: false, err: '', at: 0, root: null };
let live = null;
const getLive = () => live ||= createLive({ cloud: app.cloud, onPresence: () => { rerender(); studyChanged(); }, onState: () => rerender(), onCards: () => { rm.at = 0; load(true); }, onCast: (e, p) => studyCast(e, p) });
/** เปิดแอป (main.js) → ต่อช่องสดของห้องที่อยู่ เพื่อนเห็นว่าเราออนไลน์แม้ไม่ได้เปิดแท็บห้อง */
export function startLive() { if (cloud()?.user() && !rm.rooms) load(true); }
document.addEventListener('visibilitychange', () => { if (!live) return; document.visibilityState === 'visible' ? live.resume() : live.pause(); });

/* ---------------------------------------------------------------- ข้อมูล */
const cloud = () => app.cloud;
const onRoom = () => /^#\/?room(\/|$)/.test(location.hash) && !!rm.root?.isConnected; // #page ใช้ร่วมกันทุกหน้า → วาดใหม่เฉพาะตอนอยู่หน้าห้อง
function rerender() { if (onRoom()) roomView(rm.root); }
async function load(force = false) {
  if (rm.loading || (!force && Date.now() - rm.at < 20e3)) return;
  if (!cloud()?.user()) { rm.err = 'ต้องเข้าสู่ระบบก่อน'; rerender(); return; }
  rm.loading = true;
  try {
    const mine = await cloud().rpc('room_mine'); rm.rooms = Array.isArray(mine) ? mine : [];
    let id = rm.cur && rm.rooms.some(r => r.id === rm.cur) ? rm.cur : S().prefs.room_id;
    if (!rm.rooms.some(r => r.id === id)) id = rm.rooms[0]?.id || null;
    rm.cur = id;
    getLive().room(id);
    rm.view = id ? await cloud().rpc('room_view', { p_room: id }) : null;
    rm.err = ''; rm.at = Date.now();
    if (rm.view) attachStudy({ live: getLive, view: () => rm.view, me: () => cloud().user()?.id, face,
      setCard: async (c, status) => { if (await call('room_card_set', { p_card: c.id, p_status: status }, status === 'done' ? `เสร็จแล้ว! ห้องเสร็จ ${c.done + 1}/${rm.view.members.length} คน` : null)) load(true); } });
    studyChanged();
  } catch (e) { rm.err = e.offline ? 'ออฟไลน์อยู่ — ต่อเน็ตแล้วห้องจะโหลดเอง' : (e.message || 'โหลดห้องไม่ได้'); }
  finally { rm.loading = false; rerender(); }
}
// กลับมาที่แอป / ทุก 30 วิที่เปิดหน้าห้องอยู่ = โหลดใหม่ (เห็นเพื่อนติ๊กเสร็จโดยไม่ต้องกดอะไร)
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && onRoom()) load(true); });
setInterval(() => { if (document.visibilityState === 'visible' && onRoom()) load(true); }, 30e3);

async function call(name, body, okMsg) {
  try {
    const r = await cloud().rpc(name, body);
    if (okMsg) toast(okMsg);
    if (name.startsWith('room_card_')) live?.cardsChanged(); // เพื่อนในห้องโหลดใหม่ทันที
    return r ?? true;
  }
  catch (e) { toast(e.offline ? 'ต่อเน็ตก่อนนะ แล้วลองอีกครั้ง' : e.message || 'ทำไม่สำเร็จ ลองอีกครั้ง'); return null; }
}
const pickRoom = async id => { rm.cur = id; rm.view = null; rerender(); await app.store.setPref('room_id', id); load(true); };

/* ---------------------------------------------------------------- ชิ้นส่วน */
const online = m => m.me || (live?.connected() ? live.online().has(m.id) : !!m.seen && Date.now() - Date.parse(m.seen) < ONLINE_MS);
const doingIds = () => new Set([...(rm.view?.cards || []).flatMap(c => c.doing || []), ...[...(live?.online() || [])].filter(([, m]) => m?.study).map(([id]) => id)]); // กำลังทำการ์ด หรือนั่งอยู่ในห้องอ่าน
/** รูปโปรไฟล์ที่เพื่อนใช้ล็อกอิน (ไม่มี/รูปเสีย = ตัวอักษรแรกบนสีประจำคน) + จุดสถานะ: ฟ้า กำลังทำ · เขียว ออนไลน์ · เทา ออฟไลน์ */
function face(m, size = 52, dot = true) {
  const hue = [...String(m.id)].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) % 360, 7);
  const el = h('span.rm-face', { style: { '--s': size + 'px', '--hue': hue } }, h('b', (m.name || '?').slice(0, 1).toUpperCase()));
  if (m.avatar) { const img = h('img', { src: m.avatar, alt: '', referrerpolicy: 'no-referrer', loading: 'lazy' }); img.onerror = () => img.remove(); el.append(img); }
  if (dot) el.append(h('i.rm-dot.' + (doingIds().has(m.id) ? 'doing' : online(m) ? 'on' : 'off')));
  if (dot && m.head) el.append(h('i.rm-crown', { title: 'หัวห้อง', 'aria-label': 'หัวห้อง' }, '👑'));
  return el;
}
const memberById = id => rm.view?.members.find(m => m.id === id);
const subjectFor = name => { const n = (name || '').trim(); return n ? visibleSubjects().find(s => s.name === n || s.name.replace(/^ภาษา/, '') === n.replace(/^ภาษา/, '')) : null; };
function dueText(d) {
  if (!d) return { text: 'ไม่มีกำหนดส่ง', hot: false };
  const n = daysBetween(today(), d);
  return { text: n < 0 ? 'เลยกำหนด ' + relDay(d, today()) : n === 0 ? 'ส่งวันนี้' : n === 1 ? 'ส่งพรุ่งนี้' : 'ส่ง ' + relDay(d, today()), hot: n <= 1 };
}
/** วงแหวน "เสร็จแล้ว X / ทั้งห้อง" */
function ring(done, all) {
  const C = 2 * Math.PI * 17, p = all ? done / all : 0;
  return h('span.rm-ring', { role: 'img', 'aria-label': `ห้องเสร็จแล้ว ${done} จาก ${all} คน`,
    html: `<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17"/><circle class="on" cx="20" cy="20" r="17" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - p)).toFixed(1)}"/></svg><b>${done}<small>/${all}</small></b>` });
}

function card(c) {
  const s = subjectFor(c.subject), color = s?.color || '#5E6B85', due = dueText(c.due_date), all = rm.view.members.length;
  const doing = (c.doing || []).map(memberById).filter(m => m && !m.me);
  return h('button.rm-card' + (c.status === 'done' ? '.isdone' : ''), { style: { '--c': color }, onclick: () => cardSheet(c), 'aria-label': `${c.title} · ${c.subject || 'ไม่ระบุวิชา'} · ${due.text}` },
    h('span.rm-ct',
      h('span.rm-due' + (due.hot && c.status !== 'done' ? '.hot' : ''), due.text),
      h('b', c.title),
      h('small', [c.subject || 'ไม่ระบุวิชา', c.mine ? 'ฉันเพิ่ม' : c.by ? c.by + 'เพิ่ม' : ''].filter(Boolean).join(' · ')),
      doing.length ? h('span.rm-doing', h('span.rm-faces', doing.slice(0, 3).map(m => face(m, 20, false))), `${doing.slice(0, 2).map(m => m.name).join('กับ')}${doing.length > 2 ? ` +${doing.length - 2}` : ''}กำลังทำ`) : ''),
    h('span.rm-side', h('span.si-box', { html: subjIcon(s || { name: c.subject || '' }) }), ring(c.done, all)));
}

/* ---------------------------------------------------------------- หน้า */
export function roomView(root) {
  rm.root = root;
  if (!rm.rooms && !rm.err) { put(root, h('div.phead', h('h1', 'ห้อง')), h('p.muted', { role: 'status' }, 'กำลังเปิดห้อง…')); load(true); return; }
  load();
  if (!rm.rooms?.length) return put(root, emptyState());
  const r = rm.view?.room || rm.rooms.find(x => x.id === rm.cur);
  if (!rm.view) return put(root, h('div.phead', h('h1', r?.name || 'ห้อง')), h('p.muted', { role: 'status' }, rm.err || 'กำลังเปิดห้อง…'));
  const v = rm.view;
  const by = Object.fromEntries(LANES.map(([k]) => [k, v.cards.filter(c => c.status === k)]));
  const seenSort = [...v.members].sort((a, b) => (a.me - b.me) || (doingIds().has(b.id) - doingIds().has(a.id)) || (online(b) - online(a))); // เพื่อนก่อน ตัวเองท้ายแถว
  const lane = by[rm.lane];
  put(root,
    h('div.phead.rm-head',
      h('button.rm-title', { onclick: () => (rm.rooms.length > 1 ? roomSwitch() : inviteSheet()), 'aria-label': 'ห้อง ' + v.room.name }, h('h1', v.room.name), rm.rooms.length > 1 ? h('span', { html: ic('down') }) : ''),
      v.room.is_head ? h('span.rm-headtag', '👑 หัวห้อง') : '',
      h('button.iconbtn.rm-invite', { onclick: () => inviteSheet(), 'aria-label': 'ชวนเพื่อนเข้าห้อง', html: ic('users') })),
    rm.err ? h('p.rm-err', rm.err) : '',
    h('div.rm-row', { role: 'list', 'aria-label': `สมาชิก ${v.members.length} คน` },
      seenSort.slice(0, 12).map(m => h('button.rm-who', { role: 'listitem', onclick: () => { location.hash = m.me ? '#/profile' : '#/profile/' + m.id; }, 'aria-label': m.me ? 'ฉัน' : m.name }, face(m), h('span', m.me ? 'ฉัน' : m.name))),
      h('button.rm-who.rm-more', { onclick: membersSheet, 'aria-label': 'ดูสมาชิกทั้งหมด' }, h('span.rm-face', { style: { '--s': '52px' } }, h('b', String(v.members.length))), h('span', 'ทั้งห้อง'))),
    h('div.rm-lanes', { role: 'tablist', 'aria-label': 'คอลัมน์' }, LANES.map(([k, label]) =>
      h('button', { role: 'tab', 'aria-selected': String(rm.lane === k), onclick: () => { rm.lane = k; rerender(); } }, label, h('sup', String(by[k].length))))),
    lane.length ? h('div.rm-cards', lane.map(card))
      : h('div.rm-empty', h('b', rm.lane === 'todo' ? (v.cards.length ? 'ไม่มีงานค้าง เก่งมาก' : 'ยังไม่มีการ์ดของห้อง') : rm.lane === 'doing' ? 'ยังไม่ได้เริ่มทำงานไหน' : 'ยังไม่มีงานที่เสร็จ'),
          h('small', rm.lane === 'todo' && !v.cards.length ? 'ครูสั่งงานอะไร เพิ่มเป็นการ์ดเดียว ทั้งห้องได้เห็นเหมือนกัน' : 'แตะการ์ดแล้วเลือกว่าทำถึงไหนแล้ว')),
    h('button.btn.primary.wide.rm-add', { onclick: addSheet }, h('span', { html: ic('plus') }), 'เพิ่มการ์ดให้ทั้งห้อง'));
}

function emptyState() {
  const demo = [['ม', 205], ['ต', 140], ['น', 260], ['ป', 40], ['จ', 330]];
  return [h('div.phead', h('h1', 'ห้อง')),
    h('section.rm-hello',
      h('div.rm-demo', { 'aria-hidden': 'true' }, demo.map(([l, hue], i) => h('span.rm-face', { style: { '--s': '54px', '--hue': hue, '--i': i } }, h('b', l), h('i.rm-dot.' + (i < 2 ? 'doing' : i < 4 ? 'on' : 'off'))))),
      h('h2', 'ห้องเรียนของคุณ'),
      h('p', 'เพื่อนในห้องเห็นงานชุดเดียวกัน คนเดียวเพิ่มการ์ด ทั้งห้องได้ แต่ละคนติ๊กของตัวเองว่าทำถึงไหน และเห็นว่าห้องเสร็จไปกี่คนแล้ว'),
      rm.err ? h('p.rm-err', rm.err) : '',
      h('div.rm-cta',
        h('button.btn.primary', { onclick: createSheet }, 'สร้างห้อง'),
        h('button.btn.ghost', { onclick: joinSheet }, 'เข้าห้องด้วยรหัส')),
      h('small.rm-note', { html: ic('lock') + 'เห็นกันแค่ชื่อเล่นกับรูปโปรไฟล์ · ไม่มีแชท · งานส่วนตัวของคุณไม่ถูกแชร์' }))];
}

/* ---------------------------------------------------------------- กล่องต่าง ๆ */
function createSheet() {
  const inp = h('input.field', { id: 'rm-name', maxlength: 40, placeholder: 'เช่น ม.4/2', 'aria-label': 'ชื่อห้อง', autocomplete: 'off' });
  const go = async () => {
    if (!inp.value.trim()) { inp.focus(); return; }
    const r = await call('room_create', { p_name: inp.value.trim() });
    if (!r) return;
    closeModal(); rm.lane = 'todo'; await pickRoom(r.id); inviteSheet(r);
  };
  inp.onkeydown = e => { if (e.key === 'Enter') go(); };
  openModal({ title: 'สร้างห้อง', body: h('div', inp, h('p.muted', 'ตั้งชื่อตามห้องเรียนจริง แล้วส่งรหัสให้เพื่อนในกลุ่ม LINE ของห้อง')), foot: h('button.btn.primary', { id: 'rm-create-go', onclick: go }, 'สร้างห้อง') });
  setTimeout(() => inp.focus(), 300);
}
function joinSheet() {
  const inp = h('input.field.rm-code-in', { id: 'rm-code', maxlength: 6, placeholder: 'รหัส 6 ตัว', 'aria-label': 'รหัสห้อง', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false',
    oninput: e => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); } });
  const go = async () => {
    if (inp.value.length !== 6) { toast('รหัสห้องมี 6 ตัว'); inp.focus(); return; }
    const r = await call('room_join', { p_code: inp.value });
    if (!r) return;
    closeModal(); toast(`เข้าห้อง ${r.name} แล้ว`); rm.lane = 'todo'; pickRoom(r.id);
  };
  inp.onkeydown = e => { if (e.key === 'Enter') go(); };
  openModal({ title: 'เข้าห้องด้วยรหัส', body: h('div', inp, h('p.muted', 'ขอรหัสจากเพื่อนที่สร้างห้อง (ดูได้ที่ปุ่มรูปคนมุมขวาบนของห้อง)')), foot: h('button.btn.primary', { id: 'rm-join-go', onclick: go }, 'เข้าห้อง') });
  setTimeout(() => inp.focus(), 300);
}
function inviteSheet(room = rm.view?.room) {
  if (!room?.code) return;
  const msg = `มาเข้าห้อง ${room.name} ใน SABAii กัน ใส่รหัส ${room.code}\n${new URL('/app/', location.origin).href}`;
  openModal({ title: 'ชวนเพื่อนเข้าห้อง', body: h('div.rm-invitebox',
    h('p.muted', `ห้อง ${room.name} · ให้เพื่อนกด "เข้าห้องด้วยรหัส" แล้วใส่`),
    h('div.rm-code', { 'aria-label': 'รหัสห้อง ' + room.code.split('').join(' ') }, room.code.split('').map(ch => h('span', ch))),
    h('div.row2',
      h('a.btn.primary', { href: 'https://line.me/R/share?text=' + encodeURIComponent(msg), target: '_blank', rel: 'noopener' }, 'ส่งทาง LINE'),
      h('button.btn.ghost', { onclick: async () => { try { await navigator.clipboard.writeText(room.code); toast('คัดลอกรหัสแล้ว'); } catch { toast('คัดลอกไม่ได้ จดรหัสไว้แทน'); } } }, 'คัดลอกรหัส')),
    room.is_head ? h('div.rm-manage', h('p.rm-grp', '👑 คุณเป็นหัวห้อง'),
      h('button.list-btn', { onclick: () => { closeModal(); setTimeout(renameSheet, 320); } }, h('span.lk', 'เปลี่ยนชื่อห้อง', h('small', room.name)), h('span.chev', { html: ic('right') })),
      h('button.list-btn', { onclick: resetCode }, h('span.lk', 'เปลี่ยนรหัสเชิญ', h('small', 'รหัสเก่าใช้ไม่ได้ · กันคนนอกเข้าห้อง')), h('span.chev', { html: ic('right') })),
      h('button.list-btn', { onclick: () => { closeModal(); setTimeout(membersSheet, 320); } }, h('span.lk', 'จัดการสมาชิก', h('small', 'เอาออกจากห้อง · ตั้งคนอื่นเป็นหัวห้อง')), h('span.chev', { html: ic('right') }))) : '',
    h('div.rm-more-actions',
      h('button.linkbtn', { onclick: () => { closeModal(); setTimeout(joinSheet, 320); } }, 'เข้าห้องอื่นด้วยรหัส'),
      h('button.linkbtn', { onclick: () => { closeModal(); setTimeout(createSheet, 320); } }, 'สร้างห้องใหม่'),
      h('button.linkbtn.danger', { onclick: leave }, 'ออกจากห้องนี้'))) });
}
function renameSheet() {
  const room = rm.view?.room; if (!room) return;
  const inp = h('input.field', { id: 'rm-rename', maxlength: 40, value: room.name, 'aria-label': 'ชื่อห้อง', autocomplete: 'off' });
  const go = async () => { if (!inp.value.trim()) return inp.focus(); if (await call('room_rename', { p_room: room.id, p_name: inp.value.trim() }, 'เปลี่ยนชื่อห้องแล้ว')) { closeModal(); live?.cardsChanged(); load(true); } };
  inp.onkeydown = e => { if (e.key === 'Enter') go(); };
  openModal({ title: 'เปลี่ยนชื่อห้อง', body: h('div', inp), foot: h('button.btn.primary', { id: 'rm-rename-go', onclick: go }, 'บันทึก') });
  setTimeout(() => inp.select(), 300);
}
async function resetCode() {
  const room = rm.view?.room; if (!room) return;
  closeModal();
  if (!await confirmBox({ title: 'เปลี่ยนรหัสเชิญ?', body: 'รหัสเดิมจะใช้เข้าห้องไม่ได้แล้ว · คนที่อยู่ในห้องยังอยู่เหมือนเดิม', ok: 'เปลี่ยนรหัส' })) return;
  const code = await call('room_code_reset', { p_room: room.id }, 'ได้รหัสใหม่แล้ว');
  if (code) { room.code = code; inviteSheet(room); load(true); }
}
/** หัวห้อง: แตะ ⋯ ที่สมาชิก → ตั้งเป็นหัวห้อง / เอาออกจากห้อง */
function memberActions(m) {
  const room = rm.view?.room; if (!room) return;
  closeModal();
  setTimeout(() => openModal({ title: m.name, label: 'จัดการสมาชิก', body: h('div.rm-sheet-actions',
    h('button.btn.ghost', { onclick: () => { closeModal(); location.hash = '#/profile/' + m.id; } }, 'ดูโปรไฟล์'),
    h('button.btn.ghost', { id: 'rm-make-head', onclick: async () => {
      closeModal();
      if (!await confirmBox({ title: `ให้ ${m.name} เป็นหัวห้อง?`, body: 'คุณจะเป็นสมาชิกธรรมดา · หัวห้องคนใหม่จัดการห้องแทน', ok: 'ตั้งเป็นหัวห้อง' })) return;
      if (await call('room_head_transfer', { p_room: room.id, p_user: m.id }, `${m.name} เป็นหัวห้องแล้ว`)) { live?.cardsChanged(); load(true); }
    } }, '👑 ตั้งเป็นหัวห้อง'),
    h('button.btn.danger', { id: 'rm-kick', onclick: async () => {
      closeModal();
      if (!await confirmBox({ title: `เอา ${m.name} ออกจากห้อง?`, body: 'ถ้าเขายังมีรหัสเชิญ จะเข้าใหม่ได้ · เปลี่ยนรหัสเชิญได้ที่ปุ่มรูปคนมุมขวาบน', ok: 'เอาออก', danger: true })) return;
      if (await call('room_kick', { p_room: room.id, p_user: m.id }, `เอา ${m.name} ออกจากห้องแล้ว`)) { live?.cardsChanged(); load(true); }
    } }, 'เอาออกจากห้อง')) }), 320);
}
async function leave() {
  const room = rm.view?.room; if (!room) return;
  closeModal();
  if (!await confirmBox({ title: `ออกจากห้อง ${room.name}?`, body: 'การ์ดของห้องยังอยู่กับเพื่อน · เข้าใหม่ได้ด้วยรหัสเดิม', ok: 'ออกจากห้อง', danger: true })) return;
  if (await call('room_leave', { p_room: room.id }, `ออกจากห้อง ${room.name} แล้ว`)) { rm.cur = null; rm.view = null; load(true); }
}
function roomSwitch() {
  openModal({ title: 'ห้องของฉัน', body: h('div.rm-switch', rm.rooms.map(r => h('button.list-btn', { 'aria-pressed': String(r.id === rm.cur), onclick: () => { closeModal(); pickRoom(r.id); } },
    h('span.lk', r.name, h('small', `${r.members} คน`)), r.id === rm.cur ? h('span.lv', { html: ic('check') }) : '')),
    h('div.row2', h('button.btn.ghost', { onclick: () => { closeModal(); setTimeout(joinSheet, 320); } }, 'เข้าห้องด้วยรหัส'), h('button.btn.ghost', { onclick: () => { closeModal(); setTimeout(createSheet, 320); } }, 'สร้างห้อง'))) });
}
function membersSheet() {
  const v = rm.view; if (!v) return;
  const doing = doingIds(), cardOf = id => v.cards.find(c => c.doing?.includes(id));
  const groups = [['กำลังทำ', v.members.filter(m => doing.has(m.id))], ['ออนไลน์', v.members.filter(m => !doing.has(m.id) && online(m))], ['ออฟไลน์', v.members.filter(m => !doing.has(m.id) && !online(m))]];
  const ago = m => { if (!m.seen) return 'ยังไม่เคยเปิดแอป'; const min = Math.round((Date.now() - Date.parse(m.seen)) / 60e3); return min < 60 ? `${min} นาทีที่แล้ว` : min < 1440 ? `${Math.round(min / 60)} ชม.ที่แล้ว` : `${Math.round(min / 1440)} วันที่แล้ว`; };
  openModal({ title: `สมาชิก ${v.members.length} คน`, body: h('div.rm-members', groups.filter(([, ms]) => ms.length).map(([label, ms]) => [
    h('p.rm-grp', `${label} · ${ms.length}`),
    ms.map(m => h('div.rm-memrow', h('button.rm-mem' + (label === 'ออฟไลน์' ? '.off' : ''), { onclick: () => { closeModal(); location.hash = m.me ? '#/profile' : '#/profile/' + m.id; } }, face(m, 40), h('span', h('b', m.me ? `${m.name} (ฉัน)` : m.name, m.head ? h('em.rm-headmini', 'หัวห้อง') : ''),
      h('small', doing.has(m.id) ? (live?.online().get(m.id)?.study ? 'นั่งอ่าน · ' + (live.online().get(m.id).study.what || 'อ่านทบทวน') : 'ทำ ' + (cardOf(m.id)?.title || 'งานของห้อง')) : label === 'ออนไลน์' ? 'ออนไลน์' : ago(m)))),
      v.room.is_head && !m.me ? h('button.iconbtn.rm-memmore', { 'aria-label': 'จัดการ ' + m.name, onclick: () => memberActions(m) }, '⋯') : ''))])) });
}

function cardSheet(c) {
  const all = rm.view.members.length, due = dueText(c.due_date), s = subjectFor(c.subject);
  const set = async st => {
    if (st === c.status) return;
    closeModal();
    const before = c.status; c.status = st; // แสดงทันที แล้วค่อยยืนยันกับเซิร์ฟเวอร์
    if (before === 'done') c.done--; if (st === 'done') c.done++;
    rerender();
    if (await call('room_card_set', { p_card: c.id, p_status: st }, st === 'done' ? `เสร็จแล้ว! ห้องเสร็จ ${c.done}/${all} คน` : null)) load(true);
    else { c.status = before; load(true); }
  };
  const mineAlready = S().tasks.some(t => t.draft_key === 'room:' + c.id && !t.deleted_at);
  openModal({ title: c.title, label: 'การ์ดของห้อง', body: h('div.rm-sheet', { style: { '--c': s?.color || '#5E6B85' } },
    h('p.rm-meta', h('span.si-box', { html: subjIcon(s || { name: c.subject || '' }) }), h('span', h('b', c.subject || 'ไม่ระบุวิชา'), h('small', `${due.text} · ${c.mine ? 'ฉันเพิ่ม' : (c.by || 'เพื่อน') + 'เพิ่ม'}`)), ring(c.done, all)),
    h('p.rm-grp', 'ของฉันทำถึงไหนแล้ว'),
    h('div.rm-seg', { role: 'group', 'aria-label': 'สถานะของฉัน' }, LANES.map(([k, label]) => h('button', { 'aria-pressed': String(c.status === k), onclick: () => set(k) }, label))),
    h('div.rm-sheet-actions',
      h('button.btn.ghost', { disabled: mineAlready, onclick: async () => {
        await app.store.addTasks([{ title: c.title, subject_name: c.subject || '', due_date: c.due_date || null, draft_key: 'room:' + c.id }]);
        closeModal(); toast('เพิ่มเข้างานของฉันแล้ว ตั้งเตือนได้ในหน้าโน้ต');
      } }, mineAlready ? 'อยู่ในงานของฉันแล้ว' : 'เพิ่มเข้างานของฉัน'),
      c.mine || rm.view.room.is_head ? h('button.btn.danger', { onclick: async () => {
        closeModal();
        if (!await confirmBox({ title: 'ลบการ์ดนี้ของห้อง?', body: 'เพื่อนทุกคนจะไม่เห็นการ์ดนี้แล้ว', ok: 'ลบการ์ด', danger: true })) return;
        if (await call('room_card_delete', { p_card: c.id }, 'ลบการ์ดแล้ว')) load(true);
      } }, 'ลบการ์ด') : '')) });
}

function addSheet() {
  const room = rm.view?.room; if (!room) return;
  const subs = visibleSubjects();
  let picked = '';
  const title = h('input.field', { id: 'rm-card-title', maxlength: 120, placeholder: 'เช่น แบบฝึกหัด 3.2 ข้อ 1–10', 'aria-label': 'ชื่องาน', autocomplete: 'off' });
  const date = h('input.field', { id: 'rm-card-due', type: 'date', 'aria-label': 'กำหนดส่ง', min: today() });
  const chips = h('div.rm-chips', { role: 'group', 'aria-label': 'วิชา' }, subs.map(s => h('button', { type: 'button', style: { '--c': s.color }, 'aria-pressed': 'false', onclick: e => {
    picked = picked === s.name ? '' : s.name;
    chips.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget && !!picked)));
  } }, s.name.replace(/^ภาษา/, ''))));
  const go = async () => {
    if (!title.value.trim()) { title.focus(); return; }
    const id = await call('room_card_add', { p_room: room.id, p_title: title.value.trim(), p_subject: picked || null, p_due: date.value || null }, `เพิ่มการ์ดให้ ${room.name} แล้ว`);
    if (!id) return;
    closeModal(); rm.lane = 'todo'; load(true);
  };
  title.onkeydown = e => { if (e.key === 'Enter') go(); };
  openModal({ title: 'เพิ่มการ์ดให้ทั้งห้อง', body: h('div.rm-form', title, h('p.rm-grp', 'วิชา'), chips, h('p.rm-grp', 'กำหนดส่ง'), date,
    h('p.muted', `ทุกคนใน ${room.name} จะเห็นการ์ดนี้`)), foot: h('button.btn.primary', { id: 'rm-card-go', onclick: go }, 'เพิ่มการ์ด') });
  setTimeout(() => title.focus(), 300);
}
