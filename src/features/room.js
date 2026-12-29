// แท็บ "ห้อง" (0.24 · แทนแท็บสมุด) — กระดานงานของห้องเรียน
//   หน้าตาจาก mockups/sabaii-room-profile.html (รอบ 5 ที่เจ้าของเลือก): แถวหน้าเพื่อน (รูปโปรไฟล์ที่ใช้ล็อกอิน + จุดสถานะ) ·
//   ชื่อคอลัมน์ตัวใหญ่เป็นแท็บ (ต้องทำ / กำลังทำ / เสร็จ — ของใครของมัน) · การ์ดบอกว่าห้องเสร็จแล้วกี่คน และใครกำลังทำ
//   หลังบ้าน: supabase/migrations/20261130_0006_rooms.sql (room_mine · room_create · room_join · room_view · room_card_*)
//   0.24.1 ออนไลน์แบบสด: data/live.js (Supabase Realtime presence) — เปิดแอปอยู่ = จุดเขียวทันที ปิดแอป = เทา · มีคนเพิ่ม/ติ๊กการ์ด = เพื่อนเห็นทันที
//   ต่อช่องสดไม่ได้ → ใช้ "เปิดแอปภายใน 15 นาที" (last_seen_at) แทน · 0.25 หน้าโปรไฟล์ (features/profile.js) · 0.26 อ่านด้วยกัน (features/study.js)
import { tr, trc, low, sp, isEn, LOCALE } from '../i18n.js';
import { h, ic, icon, put, patch, toast, openModal, closeModal, confirmBox, subjIcon, skeleton, bone, topBusy, dots, pageSkeleton, netFail, onNet, counter, inlineCheck, floatLabel, glide, odo, tapKeys, subjText } from '../ui/kit.js';
import { createLive } from '../data/live.js';
import { smallPhoto } from '../data/cloud.js';
// 0.66 ไม่มีอ่านด้วยกัน (ห้องนั่งด้วยกัน) แล้ว — เจ้าของ: "ลบหน้านั่งด้วยกันออก" · features/study.js ไม่ได้ต่อเข้าห้องแล้ว (เก็บไฟล์ไว้)
import { attachChat, chatCast, chatInfo, openChat, talkLine, openCardTalk, cardTalk, redrawChat, chatOpen, dropChat } from './chat.js';
import { pickImage, prepareImage, squareImage } from './images.js';
import { dateField, timeField } from './pickers.js';
import { coverProps, themeSheet, qrSheet, themeOf, roomLogo, lookOf } from './roomtheme.js';
import { daysBetween, relDay } from '../domain/dates.js';
import { dueBeforeJoin, examPassed, isExamCard, offFeed } from '../domain/room-card.js';
import { splitTitle } from '../domain/tasks.js';
import { app, S, subj, today, visibleSubjects } from './shared.js';
import { BOARD, GC_LOGO, sameWork, sendable, classroomOn, classroomReady, classroomCourses, openClassroom, loadScopes, pullNow } from './classroom.js';
import { teacherCover, coverGone, fileCards } from './brief.js';
import { myPic } from './avatar.js';
import { aiAuto } from './ai.js';
import { viewPhoto } from './add.js';
import { reportSheet, ensureTerms } from './safety.js';

const LANES = [['todo', tr`ต้องทำ`], ['doing', tr`กำลังทำ`], ['done', tr`เสร็จ`]];
// 0.28 ยศแบบ Discord (supabase/migrations/20261201_0009_room_roles.sql) — การ์ดของหัวห้อง/ผู้ดูแล/คนจด ขึ้นทันที · ของสมาชิกรอเพื่อนยืนยัน 2 คน
const ROLES = { head: ['crown', tr`หัวห้อง`], mod: ['shield', tr`ผู้ดูแล`], scribe: ['edit', tr`คนจด`], member: ['', trc('role', 'สมาชิก')] }; // [0] = ชื่อไอคอนใน kit.js (0.50 เดิมเป็นอีโมจิ)
const ROLE_TIPS = { head: tr`ตั้งยศ · เปลี่ยนชื่อ/รหัสห้อง · เอาคนออก · ซ่อน/ลบการ์ดได้ทันที`, mod: tr`ตั้งคนจด · ซ่อน/ลบการ์ด · ปิดสิทธิ์เพิ่มการ์ด · เอาสมาชิกออก`, scribe: tr`การ์ดที่เพิ่มขึ้นให้ทั้งห้องทันที ไม่ต้องรอยืนยัน`, member: tr`เพิ่มการ์ดได้ (รอเพื่อนยืนยัน 2 คน) · ยืนยัน/แจ้งการ์ดของคนอื่น` };
const SRC = { board: tr`กระดาน`, teacher: tr`ครูพูดในห้อง`, online: tr`Classroom/LINE ครู` };
// 0.32 ประเภทห้อง (supabase/migrations/20261201_0011_rooms_many.sql) — หน้าตาเดียวกัน เปลี่ยนคำกับกติกา
const KINDS = {
  class: { icon: 'school', label: tr`ห้องเรียน`, bg: '#FFE6B8', tip: tr`งานที่ครูสั่ง`, ph: tr`เช่น ม.4/2` },
  club: { icon: 'music', label: tr`ชมรม`, bg: '#E7DDFF', tip: tr`งานและวันนัด`, ph: tr`เช่น ชมรมดนตรี` },
  group: { icon: 'users', label: tr`กลุ่ม / โปรเจกต์`, bg: '#D9F3E6', tip: tr`แบ่งงานกันทำ`, ph: tr`เช่น โปรเจกต์ฟิสิกส์` },
};
const ROLE_BY_KIND = { class: {}, club: { head: tr`ประธาน`, mod: tr`ทีมงาน` }, group: { head: tr`หัวหน้ากลุ่ม` } };
const ROLE_BASE = Object.fromEntries(Object.entries(ROLES).map(([k, v]) => [k, v[1]]));
const kindOf = (r = rm.view?.room) => KINDS[r?.kind] ? r.kind : 'class';
/** ชื่อยศตามประเภทห้อง (ชมรม: ประธาน/ทีมงาน · กลุ่ม: หัวหน้ากลุ่ม) */
function applyKind() { const k = kindOf(); for (const r of Object.keys(ROLES)) ROLES[r][1] = ROLE_BY_KIND[k][r] || ROLE_BASE[r]; }
const yesWord = () => kindOf() === 'class' ? tr`✓ ครูสั่งจริง` : tr`✓ ยืนยัน`;
const noWord = () => kindOf() === 'class' ? tr`ไม่มีงานนี้` : tr`ไม่มีอันนี้`;
const isEvent = c => c.kind === 'event';
/** คอลัมน์ของการ์ด: งาน = สถานะของฉัน · นัด = ต้องทำจนเลยวันนัด แล้วไปอยู่ "เสร็จ" */
const laneOf = c => isEvent(c) ? (c.due_date && daysBetween(today(), c.due_date) < 0 ? 'done' : 'todo') : gcTask(c)?.status === 'done' ? 'done' : c.status;
const roleOf = m => m?.role || (m?.head ? 'head' : 'member');
const myRole = () => rm.view?.room.my_role || (rm.view?.room.is_head ? 'head' : 'member');
const isMod = () => ['head', 'mod'].includes(myRole());
const isHead = () => myRole() === 'head'; // ตกแต่งห้อง (โลโก้ · พื้นหลัง) ได้เฉพาะหัวห้อง
const canManage = m => !m.me && (myRole() === 'head' || (myRole() === 'mod' && ['scribe', 'member'].includes(roleOf(m))));
const stateOf = c => c.state || 'live';
const ONLINE_MS = 15 * 60e3;
const rm = { rooms: null, cur: null, view: null, lane: 'todo', tab: (() => { try { return sessionStorage.getItem('sabaii.rmtab') || 'feed'; } catch { return 'feed'; } })(), loading: false, err: '', at: 0, root: null, seen: null };
let live = null;
const getLive = () => live ||= createLive({ cloud: app.cloud, onPresence: () => rerender(), onState: () => rerender(), onCards: () => { rm.at = 0; load(true, true); }, onCast: (e, p) => chatCast(e, p) });
/** เปิดแอป (main.js) → ต่อช่องสดของห้องที่อยู่ เพื่อนเห็นว่าเราออนไลน์แม้ไม่ได้เปิดแท็บห้อง */
/* ---------------------------------------------------------------- 0.38 จดครั้งเดียว ได้ทั้งของฉันและของห้อง (features/share.js)
   จดงานแบบไหนก็ได้ (พิมพ์ · พูด · แนบรูป · ถ่ายรูป) → เลือก "บันทึกไปที่ ฉัน / ห้อง" → งานส่วนตัว + การ์ดของห้อง ผูกกันด้วย draft_key room:<การ์ด> */
/** ห้องที่ส่งได้ (โหลดจากที่เก็บในเครื่องได้ทันที) */
export function shareRooms() { restore(); return (rm.rooms || []).map(r => ({ id: r.id, name: r.name, kind: kindOf(r), cur: r.id === rm.cur })); }
/* 0.70 คลัง = ศูนย์กลาง: คลังอ่านห้องที่จำไว้ในเครื่อง (ไม่โหลดเพิ่มเอง นอกจากยังไม่เคยโหลดเลย) · ประตูห้อง + แถวรูปของแต่ละห้อง */
/** ห้องของฉัน + การ์ดล่าสุดของแต่ละห้อง (ใหม่สุดก่อน) · ห้องที่มีของใหม่ล่าสุดขึ้นก่อน */
export function hubRooms() {
  restore();
  if (!rm.at && !rm.loading && cloud()?.user()) load();
  const stamp = c => Date.parse(c.created_at || '') || 0;
  return (rm.rooms || []).map(r => {
    const v = seenViews.get(r.id), cards = (v?.cards || []).filter(c => stateOf(c) === 'live' && !isEvent(c)).sort((a, b) => stamp(b) - stamp(a));
    return { id: r.id, name: r.name, room: v?.room || r, cards, at: cards.length ? stamp(cards[0]) : 0 };
  }).sort((a, b) => b.at - a.at);
}
/** โลโก้ห้องสำหรับประตูในคลัง */
// 0.80.2 รูปโลโก้ห้องยังไม่เคยโหลด (ยังไม่ได้เปิดหน้าห้องนั้น) = โหลดเอง แล้วสลับเป็นรูปในประตูเดิม (เดิมค้างเป็นไอคอนสำรอง)
export function hubLogo(room, tag) {
  const el = roomLogo(room, themePhoto, tag), logo = lookOf(room).logo;
  if (!logo || themePhoto(logo)) return el;
  warmPhoto(logo).finally(() => { let n = 0; const tick = () => { if (!el.isConnected) return; if (themePhoto(logo)) return el.replaceWith(roomLogo(room, themePhoto, tag)); if (++n < 40 && photoWait.has(logo + '#s')) setTimeout(tick, 250); }; tick(); });
  return el;
}
/** รูปย่อของการ์ดห้องลงกล่อง (โหลดเสร็จทีหลัง = ใส่ให้เอง ไม่ต้องวาดหน้าคลังใหม่) */
export function hubPhoto(el, path) {
  if (!path) return el;
  const key = path + '#s', set = () => { const u = photos.get(key); if (u) { el.style.backgroundImage = `url("${u}")`; el.classList.remove('ld-img'); return true; } return false; };
  if (set()) return el;
  el.classList.add('ld-img');
  warmPhoto(path).finally(() => { let n = 0; const tick = () => { if (set() || ++n > 40 || !el.isConnected) { if (n > 40) el.classList.remove('ld-img'); return; } setTimeout(tick, 250); }; tick(); });
  return el;
}
const unsure = new Set(); // 0.91 การ์ดที่ส่งแล้วไม่ได้คำตอบ (เน็ตหลุดพอดี อาจถึงห้องแล้ว) → ส่งใหม่ต้องดูในห้องก่อน จะได้ไม่ซ้ำ
const normT = t => String(t || '').toLowerCase().replace(/[\s\-–.,()/:]/g, '');
/** ส่งงานเป็นการ์ดของห้อง · items: [{ title, subject, due, photo: { blob, small } | null, taskId }] → จำนวนที่เพิ่ม/ซ้ำ */
export async function addCardsToRoom(roomId, items) {
  const r = rm.rooms?.find(x => x.id === roomId); if (!r) { toast(tr`ไม่เจอห้องนี้แล้ว เลือกห้องใหม่อีกครั้ง`); return null; }
  const here = roomId === rm.cur && rm.view?.room.id === roomId ? rm.view : null;
  if (here?.room.muted_until) { toast(tr`ถูกปิดสิทธิ์เพิ่มการ์ดในห้องนี้อยู่`); return null; }
  if (!await ensureTerms()) return null;
  let added = 0, dup = 0, lastId = null;
  for (const raw of items) {
    const [title, more] = splitTitle(raw.title, 120), it = { ...raw, title, note: [more, raw.note].filter(Boolean).join('\n') }; // 0.91 ชื่อบนการ์ดได้ 120 ตัว ส่วนที่เกินไปอยู่ในรายละเอียด
    const twin = c => stateOf(c) !== 'hidden' && normT(c.title) && normT(c.title) === normT(it.title) && (c.due_date || '') === (it.due || '');
    const key = [roomId, normT(it.title), it.due || ''].join('|');
    if (unsure.has(key)) {
      const v = await call('room_view', { p_room: roomId }); if (!v) break;
      unsure.delete(key);
      const mine = v.cards?.find(c => c.mine && twin(c));
      if (mine) { added++; lastId = mine.id; if (it.note) await saveNote(mine.id, it.note); if (it.taskId) await app.store.patchTask(it.taskId, { draft_key: 'room:' + mine.id }).catch(() => {}); continue; }
    }
    const same = here?.cards.find(twin);
    if (same) { // ห้องมีงานนี้แล้ว → ไม่เพิ่มซ้ำ · ผูกกับงานของฉัน · ยังรอยืนยัน = นับว่าเรายืนยันด้วย
      dup++;
      if (it.taskId) await app.store.patchTask(it.taskId, { draft_key: 'room:' + same.id }).catch(() => {});
      if (stateOf(same) === 'pending' && !same.mine && same.my_vote !== 'yes') await cloud().rpc('room_card_vote', { p_card: same.id, p_vote: 'yes' }).catch(() => {});
      continue;
    }
    let photo = null, tint = null;
    if (it.photo) {
      try { [photo, tint] = await Promise.all([cloud().uploadRoomPhoto(roomId, it.photo.blob, it.photo.small), tintOf(it.photo.blob)]); photos.set(photo, URL.createObjectURL(it.photo.blob)); }
      catch (e) {
        if (!it.taskId) { toast(e.offline ? tr`ต่อเน็ตก่อนนะ แล้วลองอีกครั้ง` : tr`อัปโหลดรูปไม่สำเร็จ ลองส่งอีกครั้ง`); break; } // 0.91 ไม่มีรูปนี้ในงานฉัน → ส่งต่อแบบไม่มีรูป = รูปหาย
        toast(e.offline ? tr`ต่อเน็ตก่อนนะ แล้วส่งให้ห้องอีกครั้ง` : tr`อัปโหลดรูปไม่สำเร็จ · ส่งการ์ดแบบไม่มีรูป`);
      }
    }
    const id = await call('room_card_add', { p_room: roomId, p_title: it.title, p_subject: it.subject || null, p_due: it.due || null,
      p_source: kindOf(r) === 'class' ? (it.photo ? 'board' : it.src || 'teacher') : null, p_photo: photo, p_tint: tint });
    if (!id) { unsure.add(key); break; }
    added++; lastId = id;
    if (it.note) await saveNote(id, it.note);
    if (it.taskId) await app.store.patchTask(it.taskId, { draft_key: 'room:' + id }).catch(() => {});
  }
  if (roomId === rm.cur) { rm.lane = 'todo'; load(true); } else { r.fresh = r.fresh || 0; rm.at = 0; }
  // 0.53.68 ยศของห้องปลายทาง (เดิมดูเฉพาะห้องที่เปิดอยู่ → ส่งไปห้องอื่นไม่บอก "รอยืนยัน") · ไม่มีกระดานในเครื่อง = ดูธงหัวห้องจาก room_mine
  const sv = here?.room || seenViews.get(roomId)?.room, role = sv?.my_role || (sv?.is_head || r.head ? 'head' : 'member');
  const pend = role === 'member' && kindOf(r) !== 'group';
  return { added, dup, sent: added + dup, name: r.name, pend, reach: lastId && !pend ? await reachText(lastId) : '' };
}
/** 0.45 หลังเพิ่มการ์ด: บอกคนเพิ่มว่าแจ้งเตือนถึงเพื่อนกี่คน · ใครยังไม่เปิดแจ้งเตือน (room_card_reach) · ล้ม/ยังรอยืนยัน = ไม่บอก */
export async function reachText(cardId) {
  const r = await cloud()?.rpc('room_card_reach', { p_card: cardId }).catch(() => null);
  return r ? reachLine(r) : '';
}
export function reachLine(r) {
  const off = Array.isArray(r.off) ? r.off : [], now = Number(r.now) || 0, quiet = Number(r.quiet) || 0;
  const names = off.length > 2 ? tr`${off.slice(0, 2).join(', ')} และอีก ${off.length - 2} คน` : off.join(', ');
  return [now ? tr`เด้งบอกเพื่อน ${now} คน` : '', quiet ? tr`${quiet} คนพักแจ้งเตือนอยู่` : '',
    off.length ? tr`${names} ยังไม่เปิดแจ้งเตือน` : ''].filter(Boolean).join(' · ');
}
/** ข้อความสรุปหลังส่ง */
export function shareText(res) {
  if (!res) return '';
  return [res.added ? tr`ส่งให้ ${res.name} ${res.added} งาน${res.pend ? tr` · รอเพื่อนยืนยัน 2 คน` : ''}` : '', res.reach || '', res.dup ? tr`${res.dup} งานห้องมีอยู่แล้ว ไม่ส่งซ้ำ` : ''].filter(Boolean).join(' · ');
}
/** 0.38 ปุ่ม "เพิ่มการ์ด" ในห้อง → จดได้ 4 แบบเหมือนหน้าแรก (ส่งเข้าห้องนี้ + ใส่งานฉันด้วย) · แบบละเอียด (นัด · ใครทำ · รู้มาจากไหน) ยังอยู่ */
function addPick() {
  const room = rm.view?.room; if (!room) return;
  const go = kind => async () => { closeModal(); const { addTask } = await import('./add.js'); setTimeout(() => addTask(kind, '', { room: room.id }), 300); };
  const tile = (cls, icon, label, sub, fn) => h('button.rm-pk' + cls, { onclick: fn }, h('span.rm-pki', { html: ic(icon) }), h('b', label), h('small', sub));
  openModal({ title: tr`เพิ่มงานให้ ${room.name}`, body: h('div.rm-pick',
    h('div.rm-pkgrid',
      tile('.pk-cam', 'camera', kindOf() === 'class' ? tr`ถ่ายรูปกระดาน` : tr`ถ่ายรูป`, tr`เร็วที่สุด`, go('camera')),
      tile('.pk-mic', 'mic', tr`พูด`, tr`พูดเอง หรือฟังครู`, go('voice')),
      tile('.pk-txt', 'text', tr`พิมพ์`, tr`เช่น "คณิต ใบงาน 7 ส่งศ."`, go('text')),
      tile('.pk-img', 'img', tr`แนบรูป`, tr`จากอัลบั้ม · แชท`, go('photo'))),
    classroomLeft(rm.view).length ? h('button.rm-pkgc', { type: 'button', id: 'rm-gc-pick', onclick: () => { closeModal(); setTimeout(() => classroomToRoom(room.id), 320); } }, h('span.gc-dic', { html: BOARD }), h('span', h('b', tr`จาก Classroom`), h('small', tr`${classroomLeft(rm.view).length} งาน`)), h('i', { html: ic('right') })) : '',
    h('button.linkbtn.rm-pkmore', { id: 'rm-add-detail', onclick: () => { closeModal(); setTimeout(addSheet, 320); } },
      kindOf() === 'class' ? tr`แบบละเอียด` : kindOf() === 'club' ? tr`เพิ่มนัด · แบบละเอียด` : tr`แบ่งว่าใครทำ · แบบละเอียด`)) });
}

/* ---- 0.99.66 Classroom → ห้อง: งาน Classroom เป็นของคนที่เชื่อมคนเดียว จนกว่าจะเลือกส่งเอง
 *  คนเดียวในห้องเชื่อม = ทั้งห้องได้งาน · จำว่าห้องนี้เคยส่งจากห้องเรียนไหน → คราวหน้าติ๊กไว้ให้ และแถบเตือนนับเฉพาะห้องเรียนนั้น (วิชาเลือก/ชมรมไม่กวน) */
const GCR = 'sabaii-gc-room';
const gcRooms = () => { try { return JSON.parse(localStorage.getItem(GCR) || '{}'); } catch { return {}; } };
const courseOf = t => String(t.id).match(/^t_gc(\d+)_/)?.[1] || '';
/** งาน Classroom ของฉันที่ห้องนี้ยังไม่มี */
const classroomLeft = v => !v || v.room.muted_until ? [] : S().tasks.filter(t => sendable(t) && !v.cards.some(c => stateOf(c) !== 'hidden' && (sameWork(c, t) || 't_gc' + c.gc === t.id))).sort((a, b) => (a.due_date || '9').localeCompare(b.due_date || '9'));
/** แถบเดียวบนแท็บงานของห้อง (เห็นคนเดียว) */
function classroomBar(v) {
  const known = gcRooms()[v.room.id], auto = (v.room.classroom || []).map(x => x.id); // วิชาที่ผูกไว้ขึ้นเอง ไม่ต้องชวนส่ง
  const n = classroomLeft(v).filter(t => !auto.includes(courseOf(t)) && (!known || known.includes(courseOf(t)))).length;
  return n ? h('button.rm-gcbar', { type: 'button', id: 'rm-gcbar', onclick: () => classroomToRoom(v.room.id) }, h('span.gc-dic', { html: BOARD }), h('b', tr`ใน Classroom มีอีก ${n} งาน`), h('span.gc-pill', tr`ส่งให้ห้อง`)) : '';
}
export async function classroomToRoom(roomId = null) {
  restore();
  if (!roomId) {
    const rooms = shareRooms();
    if (!rooms.length) return toast(tr`ยังไม่มีห้อง · สร้างหรือเข้าห้องได้ที่แท็บห้อง`);
    if (rooms.length > 1) return void openModal({ title: tr`ส่งให้ห้องไหน`, body: h('div.sh-pick', rooms.map(r => h('button.list-btn', { type: 'button', onclick: () => { closeModal(); setTimeout(() => classroomToRoom(r.id), 320); } }, h('span.lk', r.name)))) });
    roomId = rooms[0].id;
  }
  const v = rm.view?.room.id === roomId ? rm.view : await call('room_view', { p_room: roomId }); if (!v?.room) return;
  const list = classroomLeft(v); if (!list.length) return toast(tr`ห้องนี้มีครบแล้ว`);
  const known = gcRooms()[roomId] || [], pick = new Set(list.filter(t => known.includes(courseOf(t))).map(t => t.id));
  const go = h('button.btn.primary.full', { type: 'button', id: 'rm-gc-go' });
  const labels = []; // ปุ่มเลือกหมดของแต่ละห้องเรียน
  const paint = () => { labels.forEach(f => f()); go.disabled = !pick.size; go.textContent = pick.size ? tr`ส่ง ${pick.size} งานให้ห้อง` : tr`เลือกงานที่จะส่ง`; };
  go.onclick = async () => {
    const ts = list.filter(t => pick.has(t.id)); go.disabled = true; go.textContent = tr`กำลังส่ง…`;
    const res = await addCardsToRoom(roomId, ts.map(t => ({ title: t.title, subject: subj(t.subject_id)?.name || t.gc.course, due: t.due_date || null, note: (t.description || '').trim() || null, taskId: t.id, src: 'teacher' })));
    if (!res?.sent) return paint();
    try { localStorage.setItem(GCR, JSON.stringify({ ...gcRooms(), [roomId]: [...new Set([...known, ...ts.slice(0, res.sent).map(courseOf)])] })); } catch {}
    closeModal(true); toast(shareText(res)); app.refresh?.(); loadScopes();
  };
  // งานเยอะหลายห้องเรียน = แยกตามห้องเรียน (ห้องที่เคยส่งเข้าห้องนี้ขึ้นก่อน) เลือกทั้งห้องได้ในแตะเดียว
  const row = (t, small) => h('label.rm-offrow', h('input', { type: 'checkbox', checked: pick.has(t.id), onchange: e => { e.target.checked ? pick.add(t.id) : pick.delete(t.id); paint(); } }), h('span', h('b', t.title), h('small', small)));
  const due = t => dueText(t.due_date, t.title).text, ids = [...new Set(list.map(courseOf))].sort((a, b) => known.includes(b) - known.includes(a));
  const rows = list.length > 6 && ids.length > 1 ? ids.map(id => { const ts = list.filter(t => courseOf(t) === id), box = h('div.rm-offgrp', ts.map(t => row(t, due(t))));
    const all = () => ts.every(t => pick.has(t.id)), btn = h('button', { type: 'button', onclick: () => { const off = all(); ts.forEach(t => off ? pick.delete(t.id) : pick.add(t.id)); box.querySelectorAll('input').forEach(i => { i.checked = !off; }); paint(); } });
    labels.push(() => { btn.textContent = all() ? tr`ไม่เลือก` : tr`เลือกหมด`; });
    return [h('div.rm-offh', h('b', ts[0].gc.course), ts.length > 1 ? btn : ''), box]; })
    : list.map(t => row(t, [t.gc.course, due(t)].filter(Boolean).join(' · ')));
  paint();
  openModal({ title: tr`ส่งให้ ${v.room.name}`, label: tr`งานจาก Classroom`, body: h('div.rm-offer', 
    h('div.rm-offlist', rows)), foot: go });
}
/* ---- 0.99.81 ผูกห้องกับ Classroom: เลือกวิชาครั้งเดียว งานที่ครูสั่งทั้งห้องขึ้นห้องเอง (เซิร์ฟเวอร์ทำ: 0039_room_classroom)
 *  เพื่อนเห็นชื่องาน คำสั่ง วันส่ง · ไม่เห็นว่าเราส่งครูแล้วหรือยัง → งานฉันกับการ์ดไม่ผูกสถานะกัน (gcTask ไม่ใช่ mineTask) */
const courseShort = n => String(n || '').replace(/^\s*[ก-ฮ]\s?\d{5}\s+(?=\S)/, '').replace(/\s*(ชั้น)?\s*(มัธยมศึกษาปีที่|ม\.?)\s*[1-6](\s*\/\s*\d+)?\s*$/, '') || n;
/** 0.99.102 วง Classroom ต่อจาก "ชวนเพื่อน" (เดิมเป็นแถบยาวใต้ปุ่ม): โลโก้ที่ทุกคนรู้จัก ขนาดเท่าวงอื่น · แตะ = เลือกวิชาที่ผูก · ยังไม่ผูก = มีเครื่องหมายบวก */
function classroomRing(v) {
  const on = v.room.classroom; if (!on) return ''; // เซิร์ฟเวอร์ยังไม่มีระบบนี้
  if (!on.length ? !(classroomOn() && kindOf() === 'class' && !v.room.muted_until && myRole() !== 'member') : !classroomOn() && !isMod()) return '';
  return h('button.sy-ring.sy-link', { type: 'button', id: 'rm-gclink', onclick: () => coursesSheet(), 'aria-label': on.length ? tr`ผูกกับ Classroom แล้ว: ${on.map(c => courseShort(c.name)).join(', ')} · แก้วิชา` : tr`ผูกห้องกับ Classroom` },
    h('span.sy-r', h('span.sy-in.sy-gc', { html: GC_LOGO }), on.length ? '' : h('i.sy-plus', { html: ic('plus') })), h('small', 'Classroom'));
}
async function coursesSheet() {
  const v = rm.view, room = v?.room; if (!room) return;
  const now = room.classroom || [], mod = isMod();
  if (!classroomOn() && !(mod && now.length)) return void openClassroom();
  let mine = [];
  if (classroomOn()) try { mine = await classroomCourses(); } catch (e) { if (!now.length || !mod) return toast(e.offline ? tr`ต้องต่อเน็ตก่อน` : tr`โหลดวิชาไม่ได้ ลองอีกครั้ง`); }
  const by = new Map(now.map(c => [c.id, c])), rows = [...mine, ...now.filter(c => !mine.some(m => m.id === c.id))].map(c => ({ id: c.id, name: c.name, had: by.get(c.id), own: mine.some(m => m.id === c.id) }));
  if (!rows.length) return toast(tr`ยังไม่มีวิชาใน Classroom`);
  const pick = new Set(now.map(c => c.id)), go = h('button.btn.primary.full', { type: 'button', id: 'rm-gcl-go' });
  const changed = () => rows.some(r => pick.has(r.id) !== !!r.had), added = () => rows.filter(r => pick.has(r.id) && !r.had).length;
  const paint = () => { go.disabled = !changed(); go.textContent = !pick.size && now.length ? tr`เลิกผูกกับห้องนี้` : added() || !now.length ? tr`ผูก ${pick.size} วิชากับห้องนี้` : tr`บันทึก`; };
  go.onclick = async () => {
    if (added() && !await ensureTerms()) return;
    go.disabled = true; go.textContent = tr`กำลังบันทึก…`;
    // ของฉัน = ที่ฉันผูกอยู่ (ยังเปิด) + ที่เพิ่งเปิด · วิชาที่เพื่อนผูก ปิดได้เฉพาะหัวห้อง/ผู้ดูแล
    const keep = rows.filter(r => pick.has(r.id) && (r.had ? r.had.mine : r.own)).map(r => r.id), drop = rows.filter(r => !pick.has(r.id) && r.had?.by);
    try {
      for (const r of drop) await cloud().rpc('room_classroom_remove', { p_room: room.id, p_course: r.id });
      const n = classroomOn() ? await cloud().rpc('room_classroom_set', { p_room: room.id, p_courses: keep }) : 0;
      closeModal(true);
      toast(!pick.size ? tr`เลิกผูกแล้ว · การ์ดเดิมยังอยู่` : n ? tr`ผูกแล้ว · ขึ้นห้อง ${n} งาน` : tr`บันทึกแล้ว`);
      load(true);
      if (keep.length) pullNow().then(() => load(true, true)); else loadScopes();
    } catch (e) { toast(e.offline ? tr`ต้องต่อเน็ตก่อน` : e.message || tr`บันทึกไม่สำเร็จ ลองอีกครั้ง`); paint(); }
  };
  const list = h('ul.gc-list.rooms.each', rows.map(r => {
    const lock = !!r.had?.by && !r.had.mine && !mod;
    return h('li', h('b', r.name), r.had?.by ? h('small', tr`${r.had.by}ผูก`) : '', h('button.rm-sw', { type: 'button', role: 'switch', 'data-c': r.id, 'aria-checked': String(pick.has(r.id)), 'aria-label': r.name, disabled: lock,
      onclick: e => { pick.has(r.id) ? pick.delete(r.id) : pick.add(r.id); e.currentTarget.setAttribute('aria-checked', String(pick.has(r.id))); paint(); } }));
  }));
  paint();
  openModal({ title: tr`เลือกวิชาของ ${room.name}`, label: tr`เปิดวิชาไหน งานวิชานั้นเข้าห้องนี้`, body: h('div.gc-rooms', list),
    foot: h('div.rm-gcl-foot', h('p', tr`เพื่อนเห็นชื่องาน คำสั่ง และวันส่ง ไม่เห็นว่าเราส่งครูแล้วหรือยัง`, kindOf() !== 'group' && myRole() === 'member' ? [h('br'), tr`การ์ดขึ้นหลังเพื่อนกดยืนยัน`] : '',
      h('br'), tr`กดผูก = ยอมรับ`, ' ', h('a', { href: 'https://sabaii.app/privacy/', target: '_blank', rel: 'noopener' }, tr`นโยบายความเป็นส่วนตัว`)), go) });
}
/** ครูเลื่อนวันใน Classroom → แก้วันบนการ์ดที่ฉันส่งไว้ (null = ไม่ใช่การ์ดของฉัน หรือวันตรงแล้ว) */
export function dueFix(t) {
  restore();
  const id = String(t.draft_key).slice(5), c = [rm.view, ...seenViews.values()].flatMap(v => v?.cards || []).find(x => x.id === id);
  if (!c?.mine || (c.due_date || null) === (t.due_date || null)) return null;
  return async () => { if (await call('room_card_edit', { p_card: c.id, p_title: c.title, p_subject: c.subject || null, p_due: t.due_date || null, p_time: null, p_place: null }, tr`แก้วันในห้องแล้ว`) !== null) load(true); };
}
/** การ์ดห้อง → งานฉัน · มีงานเดียวกันจาก Classroom อยู่แล้ว = ผูกกับงานนั้น ไม่สร้างซ้ำ */
export async function takeCards(cs) {
  const fresh = [];
  for (const c of cs) {
    const t = S().tasks.find(t => t.gc && !t.deleted_at && !String(t.draft_key || '').startsWith('room:') && sameWork(t, c));
    if (t) await app.store.patchTask(t.id, { draft_key: 'room:' + c.id }); else fresh.push(c);
  }
  if (fresh.length) await app.store.addTasks(fresh.map(c => ({ ...(c.gc ? { source: 'classroom' } : {}), title: c.title, subject_name: c.subject || '', due_date: c.due_date || null, description: c.note || '', draft_key: 'room:' + c.id })));
}

/** 0.52 ดึงลงเพื่อโหลดใหม่ (main.js) */
export function refreshRoom() { return load(true); }
/** 0.52 โครงหน้าห้องระหว่างรอ: ปกห้อง + แถวเพื่อน + การ์ดงาน (รูปทรงเดียวกับหน้าจริง) */
const roomSkeleton = () => pageSkeleton(tr`กำลังเปิดห้อง`,
  h('div.ld-row', bone(64, 64, '.r'), h('div.ld-col', bone('55%', 22), bone('35%', 13))),
  h('div.ld-row', bone('50%', 40, '.p'), bone('50%', 40, '.p')),
  h('div.ld-row', [0, 1, 2, 3, 4].map(() => bone(52, 52, '.c'))),
  bone('100%', 150, '.r'), bone('100%', 88, '.r'), bone('100%', 88, '.r'));
const roomFail = () => netFail({ off: rm.off, what: tr`ห้อง`, msg: rm.err, retry: rm.retry ? () => load(true) : null });
// 0.53.49 เน็ตกลับมา / กลับมาที่แอป ขณะหน้าห้องโหลดไม่ขึ้น → ลองใหม่เอง
onNet(up => { if (up && rm.err && rm.retry && cloud()?.user()) load(true); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && rm.err && rm.off && cloud()?.user()) load(true); });
export function startLive() { if (cloud()?.user() && !rm.at) { restore(); load(true); } }
document.addEventListener('visibilitychange', () => { if (!live) return; document.visibilityState === 'visible' ? live.resume() : live.pause(); });

/* ---------------------------------------------------------------- ข้อมูล */
const cloud = () => app.cloud;
const onRoom = () => /^#\/?room(\/|$)/.test(location.hash) && !!rm.root?.isConnected; // #page ใช้ร่วมกันทุกหน้า → วาดใหม่เฉพาะตอนอยู่หน้าห้อง
// 0.72.5 เจ้าของ: "ทำไมมันกระตุกตอนที่เปลี่ยนห้อง" → ระหว่างท่าลอยขึ้นของห้องใหม่ (rm-swap) ไม่วาดหน้าใหม่ทับ
//   (วาดใหม่ = ชิ้นใหม่ทั้งหมดเริ่มท่าจากโปร่งใสอีกรอบ = หน้ากระพริบ) · จดไว้ แล้ววาดครั้งเดียวตอนท่าจบ
/* 0.99.26 เจ้าของ: "หน้าห้องพอผมกดมันชอบ reset หลายครั้ง" — เดิมทุกเหตุการณ์ (เพื่อนออนไลน์ · รูปมาทีละใบ · โหลดเองทุก 30 วิ) ลบแล้วสร้างใหม่ทั้งหน้า
 *   1) paint: หน้าเดิมห้องเดิม = แก้เฉพาะชิ้นที่เปลี่ยน (patch) · 2) นิ้วยังแตะอยู่ = รอยกนิ้วก่อน (ปุ่มใต้นิ้วไม่ถูกเปลี่ยน แตะแล้วติด)
 *   3) adopt: ของใหม่จากเซิร์ฟเวอร์ลงในการ์ดชิ้นเดิม ปุ่มที่ยังอยู่บนจอจึงถือข้อมูลล่าสุดเสมอ */
const PATCH_IN = '.rm-cover, .rm2-ph, .rm-cv-id, .rm-cv-txt, .rm-bn-sub, .rm2-feed, .rx-list, .rm-cards, .rm-group, .rx, .rx-main, .rp-acts, .rm-find';
function paint(root, what, ...kids) {
  const same = rm.shown === what && root.firstElementChild?.matches('.rm-cover, .rs-hd') && !root.querySelector('.ld-skel');
  rm.shown = what;
  return same ? patch(root, PATCH_IN, ...kids) : put(root, ...kids);
}
function adopt(was, v) {
  if (!was?.room || !v?.room || was === v || was.room.id !== v.room.id) return v;
  const into = (o, n) => { if (!o || o === n) return n; for (const k of Object.keys(o)) if (!(k in n)) delete o[k]; return Object.assign(o, n); };
  const list = (a, b) => { const m = new Map((a || []).map(x => [x.id, x])); return b?.map(x => into(m.get(x.id), x)); };
  return { ...v, room: into(was.room, v.room), members: list(was.members, v.members), cards: list(was.cards, v.cards) };
}
let heldAt = 0, heldDirty = false;
const holding = () => heldAt && Date.now() - heldAt < 1500; // กันค้าง: เกินนี้วาดได้เลย
const letGo = () => { heldAt = 0; if (heldDirty) setTimeout(() => { if (heldDirty && !holding()) { heldDirty = false; rerender(); } }, 30); }; // หลัง click ของการแตะนี้
document.addEventListener('pointerdown', e => { if (rm.root?.contains(e.target)) { heldAt = Date.now(); setTimeout(() => { if (heldDirty && !holding()) { heldDirty = false; rerender(); } }, 1550); } }, true);
for (const ev of ['pointerup', 'pointercancel']) document.addEventListener(ev, letGo, true);
function rerender() {
  if (onRoom()) {
    if (rm.root.classList.contains('rm-swap') && !rm.root.querySelector('.ld-skel')) rm.swapDirty = true;
    else glide(rm.root, () => roomView(rm.root));
  }
  redrawChat();
}
// 0.33 จำทุกห้องที่เคยเปิดไว้ในเครื่อง → แตะแท็บห้อง/สลับชิปห้องแล้วเห็นกระดานทันที แล้วค่อยอัปเดตจากเซิร์ฟเวอร์เบื้องหลัง (แยกตามบัญชี)
const KEEP = 'sabaii-room-last';
const seenViews = new Map(); // id ห้อง → กระดานล่าสุดที่โหลดได้
function restore() {
  if (rm.rooms) return;
  try {
    const k = JSON.parse(localStorage.getItem(KEEP) || 'null');
    if (!k || k.user !== cloud()?.user()?.id || !Array.isArray(k.rooms)) return;
    for (const [id, v] of Object.entries(k.views || {})) if (v?.room?.id === id) seenViews.set(id, v);
    const pref = S().prefs.room_id, cur = k.rooms.some(r => r.id === pref) ? pref : k.cur; // ห้องที่เลือกล่าสุด (บันทึกทันทีตอนแตะชิป)
    rm.rooms = k.rooms; rm.cur = cur; rm.view = seenViews.get(cur) || null;
    applyKind();
  } catch {}
}
function keep() {
  for (const id of seenViews.keys()) if (!rm.rooms.some(r => r.id === id)) seenViews.delete(id); // ออกจากห้องแล้ว ไม่ต้องจำ
  try { localStorage.setItem(KEEP, JSON.stringify({ user: cloud()?.user()?.id, rooms: rm.rooms, cur: rm.cur, views: Object.fromEntries(seenViews) })); } catch {}
  prunePhotos();
}
/** ห้องอื่นที่ยังไม่เคยเปิดในเครื่องนี้ → โหลดกระดาน + รูปเตรียมไว้เบื้องหลัง (ทีละห้อง) แตะชิปครั้งแรกก็ขึ้นทันที */
let warming = false;
async function warmOthers() {
  if (warming) return; warming = true;
  try {
    for (const r of rm.rooms || []) {
      if (seenViews.has(r.id) || r.id === rm.cur) continue;
      const v = await cloud().rpc('room_view', { p_room: r.id }).catch(() => null);
      if (v?.room?.id !== r.id || seenViews.has(r.id)) continue;
      seenViews.set(r.id, v); keep();
      for (const c of v.cards || []) if (c.photo) warmPhoto(c.photo);
    }
  } finally { warming = false; }
}
/** สลับไปห้องอื่น: ใช้กระดานที่จำไว้ทันที (ไม่มี = "กำลังเปิดห้อง…") แล้วโหลดของใหม่ */
function showRoom(id) { rm.cur = id; rm.view = seenViews.get(id) || null; if (rm.view) applyKind(); }
/** 0.99.71 ห้องที่เคยอยู่หายไปจากรายชื่อโดยเราไม่ได้กดออก (โดนเอาออก · ห้องถูกลบ · ออกจากอีกเครื่อง) → บอก ไม่ใช่หายเฉย ๆ */
function noteLost(had, mine) {
  const inNow = id => mine.some(r => r.id === id);
  rm.lost = (rm.lost || []).filter(r => !inNow(r.id));
  if (rm.quit && !(had || []).some(r => r.id === rm.quit)) rm.quit = null; // ออกเองเสร็จไปแล้ว · เข้าใหม่แล้วโดนเอาออก = ต้องบอก
  for (const r of had || []) {
    if (inNow(r.id) || r.id === rm.quit) continue;
    rm.lost.push({ id: r.id, name: r.name });
    if (r.id === rm.cur && onRoom()) { if (chatOpen()) dropChat(); closeModal(); exitSettings(); } // แชท/กล่อง/ตั้งค่าของห้องที่ไม่ได้อยู่แล้ว
  }
}
/** บอกตอนเปิดหน้าห้องเท่านั้น (อยู่หน้าอื่น = รอไว้) */
function sayLost() {
  if (!rm.lost?.length || !onRoom()) return;
  const names = rm.lost.map(r => r.name).join(', '); rm.lost = [];
  toast(tr`คุณไม่ได้อยู่ในห้อง ${names} แล้ว · งานที่ใส่ในงานฉันยังอยู่`);
}
async function load(force = false, quiet = false) { // quiet = โหลดเองเบื้องหลัง ไม่ขึ้นแถบบนสุด
  // กำลังโหลดอยู่ + มีคนสั่งโหลดใหม่ (เช่น แตะชิปห้องอื่น) → โหลดอีกรอบทันทีที่รอบนี้จบ ไม่ทิ้งคำสั่ง
  if (rm.loading) { if (force) rm.again = true; return; }
  // 0.53.49 โหลดล้ม (ออฟไลน์) ก็นับเวลาด้วย · เดิมนับเฉพาะตอนสำเร็จ → วาดหน้าใหม่ = โหลดซ้ำทันที ล้มแล้ววาดใหม่วนไม่หยุด (เครื่องค้าง/กินแบต)
  if (!force && Date.now() - Math.max(rm.at, rm.failAt || 0) < 20e3) return;
  // 0.53.56 (รีวิว) บอกครั้งเดียวพอ — เดิมวาดใหม่ทุกครั้ง: วาด → load → วาด … วนจนสแต็กล้น
  if (!cloud()?.user()) { const need = tr`ต้องเข้าสู่ระบบก่อน`; if (rm.err !== need) { rm.err = need; rm.off = rm.retry = false; rerender(); } return; }
  rm.loading = true; rm.again = rm.redo = false;
  const wrote = rm.wrote, bar = !quiet && !!rm.view && onRoom(); // 0.52 หน้าห้องโชว์ของเดิมอยู่ → แถบบางบนสุดบอกว่ากำลังโหลดของใหม่
  if (bar) topBusy(true);
  try {
    // รู้ห้องที่จะเปิดอยู่แล้ว → ขอรายชื่อห้องกับกระดานพร้อมกัน (รอเซิร์ฟเวอร์รอบเดียว แทนสองรอบต่อกัน)
    const want = rm.cur || S().prefs.room_id;
    const [mine, early, chatUn] = await Promise.all([cloud().rpc('room_mine'), want ? cloud().rpc('room_view', { p_room: want }).catch(() => null) : null,
      cloud().rpc('room_chat_unread').catch(() => null)]); // 0.35 แชทที่ยังไม่อ่านของทุกห้อง (เลขบนชิปห้อง)
    if (chatUn && typeof chatUn === 'object') rm.chatUn = chatUn;
    if (Array.isArray(mine)) noteLost(rm.rooms, mine);
    rm.rooms = Array.isArray(mine) ? mine : [];
    let id = rm.cur && rm.rooms.some(r => r.id === rm.cur) ? rm.cur : S().prefs.room_id; // rm.cur ณ ตอนนี้ = ห้องที่ผู้ใช้เลือกล่าสุด
    if (!rm.rooms.some(r => r.id === id)) id = rm.rooms[0]?.id || null;
    if (id !== rm.cur) showRoom(id);
    getLive().room(id);
    const got = !id ? null : early?.room?.id === id ? early : await cloud().rpc('room_view', { p_room: id });
    // 0.99.26 ระหว่างรอ ผู้ใช้เพิ่งกดอะไรไป (ส่งแล้ว · โหวต) → คำตอบนี้อาจเก่ากว่าที่กด ไม่เอามาทับ (เดิมติ๊กแล้วเด้งกลับ) โหลดใหม่แทน
    if (rm.view && rm.view.room?.id === id && rm.cur === id && (rm.writing || rm.wrote !== wrote)) { rm.at = Date.now(); if (rm.writing) rm.redo = true; else rm.again = true; return; }
    const v = adopt(seenViews.get(id), got);
    if (id) seenViews.set(id, v);
    if (rm.cur !== id) { rm.again = true; return; } // ระหว่างรอ ผู้ใช้สลับไปห้องอื่นแล้ว → ไม่ทับ โหลดห้องใหม่ต่อ
    rm.view = v;
    rm.err = ''; rm.off = false; rm.at = Date.now();
    applyKind(); markSeen(); keep();
    // เตรียมรูปของห้องนี้ไว้ก่อน (เปิดแอป = โหลดตั้งแต่ยังไม่แตะแท็บห้อง) → แตะแล้วรูปขึ้นพร้อมกระดาน
    Promise.all((v?.cards || []).filter(c => c.photo).map(c => warmPhoto(c.photo))).then(got => got.some(Boolean) && rerender());
    fillMinePhotos(v);
    syncMine(v);
    fillSubjects(v);
    warmOthers();
    if (rm.view) attachChat({ cloud: () => app.cloud, live: getLive, view: () => rm.view, face, myRole, roles: ROLES, dueText, cardIcon: c => c.photo ? photoInto(h('span.rm-th.ch-cic'), c.photo) : h('span.si-box.ch-cic', { html: subjIcon(subjectFor(c.subject) || { name: c.subject || '' }) }),
      since, gcFace: c => c.gc_auto ? gcFace() : null, cardFiles: c => fileCards(gcTask(c)), subject: c => c.subject ? subjName(c, subjectFor(c.subject)) : '',
      cardPic: (c, ready) => { const k = c.photo + '#s'; if (!c.photo) return ''; if (photos.get(k) === undefined) warmPhoto(c.photo, false).then(ok => ok && ready()); return photos.get(k) || photos.get(c.photo) || ''; }, // 0.99.101 รูปย่อของงานที่ขึ้นในแชท
      ownLogo: () => { const l = lookOf(rm.view.room); return !!(l.logo || l.emoji); },
      cardPhoto: c => postImg(c), // 0.67.2 รูปเต็มไม่ครอปบนหน้าโพสต์ (แตะ = ดูเต็มจอ ซูมได้)
      postActs: (c, n) => postActs(c, n), doneFaces: c => (c.done_by || []).map(memberById).filter(Boolean), more: c => cardSheet(c),
      logo: tag => roomLogo(rm.view.room, themePhoto, tag), // 0.53.14 รูปห้องบนหัวแชท + หน้าแนะนำตอนยังไม่มีใครคุย
      openProfile, profile: () => groupSheet(), // 0.53.23 แตะหัวแชท = โปรไฟล์กลุ่ม (แบบแอปแชท)
      setDone: async c => { const ok = await call('room_card_set', { p_card: c.id, p_status: 'done' }, tr`เสร็จแล้ว! ห้องเสร็จ ${c.done + 1}/${rm.view.members.length} คน`); if (ok) load(true); return ok; }, online: m => online(m) || doingIds().has(m.id), rerender, notify: notifySheet, bell: chatBell });
  } catch (e) { rm.failAt = Date.now(); rm.off = !!e.offline; rm.retry = !!e.retryable; rm.err = e.offline ? (e.message.startsWith(tr`เน็ตช้า`) ? tr`เน็ตช้ามาก โหลดห้องใหม่ไม่ทัน` : tr`ออฟไลน์อยู่ ต่อเน็ตแล้วห้องจะโหลดเอง`) : (e.message || tr`โหลดห้องไม่ได้`); }
  finally {
    if (bar) topBusy(false);
    rm.loading = false;
    if (rm.again) { rm.again = false; load(true); }
    else endSwitch();
    rerender(); navDot(); app.onRoomData?.();
    if (rm.rooms && onRoom()) joinPending();
    sayLost();
    if (rm.offer && rm.view?.room.id === rm.offer && !rm.loading) { rm.offer = null; setTimeout(offerUpcoming, 500); }
  }
}
/** 0.32 เปิดห้องอยู่ = เห็นของใหม่ของห้องนั้นแล้ว (เลขแดงบนชิปห้องหาย) */
/** แชทที่ยังไม่อ่านของห้องนั้น (0.35) */
const chatN = r => rm.chatUn?.[r.id]?.n || 0;
function markSeen() {
  const r = rm.rooms?.find(x => x.id === rm.cur);
  if (!r || !onRoom() || (!r.fresh && rm.seen === r.id)) return;
  r.fresh = 0; rm.seen = r.id;
  cloud().rpc('room_seen', { p_room: r.id }).catch(() => {});
}
/** จุดแดงที่แท็บ "ห้อง" = มีของใหม่ในห้องไหนก็ได้ (ไม่นับห้องที่เปิดดูอยู่) */
function navDot() {
  const n = (rm.rooms || []).reduce((a, r) => a + (onRoom() && r.id === rm.cur ? 0 : (r.fresh || 0) + chatN(r)), 0);
  // 0.57.13 จุดแดง → เลขของใหม่ (เกิน 99 = 99+) · เด้งเฉพาะตอนเลขเพิ่ม
  const a = document.querySelector('#nav a[data-r="room"]'); if (!a) return;
  const was = +a.dataset.n || 0;
  a.classList.toggle('has-dot', n > 0);
  if (n) { a.dataset.n = n; a.dataset.badge = n > 99 ? '99+' : n; a.setAttribute('aria-label', tr`ห้อง · ของใหม่ ${n}`); }
  else { delete a.dataset.n; delete a.dataset.badge; a.removeAttribute('aria-label'); }
  if (n > was) { a.classList.remove('n-up'); void a.offsetWidth; a.classList.add('n-up'); }
}
window.addEventListener('hashchange', () => { if (onRoom()) { markSeen(); navDot(); } });
// 0.41.3 ทำแบบสอบถามครั้งแรกเสร็จ/ข้าม → ถ้ามีรหัสจากลิงก์ชวนค้างอยู่ ให้กล่องเข้าห้องขึ้นตอนนี้
window.addEventListener('sabaii:onboarded', () => setTimeout(() => { if (rm.rooms && onRoom()) joinPending(); }, 350));
// กลับมาที่แอป / ทุก 30 วิที่เปิดหน้าห้องอยู่ = โหลดใหม่ (เห็นเพื่อนติ๊กเสร็จโดยไม่ต้องกดอะไร)
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && cloud()?.user()) (onRoom() ? load(true) : load()); });
setInterval(() => { if (document.visibilityState === 'visible' && onRoom()) load(true, true); }, 30e3);

async function call(name, body, okMsg) {
  rm.writing = (rm.writing || 0) + 1;
  try {
    const r = await cloud().rpc(name, body); // 0.53.69 ปุ่มที่แตะหมุน/ล็อกระหว่างรอ: ทำที่ cloud.rpc ให้ทั้งแอปแล้ว
    if (okMsg) toast(okMsg);
    if (name.startsWith('room_card_')) live?.cardsChanged(); // เพื่อนในห้องโหลดใหม่ทันที
    return r ?? true;
  }
  catch (e) { toast(e.offline ? tr`ต่อเน็ตก่อนนะ แล้วลองอีกครั้ง` : e.message || tr`ทำไม่สำเร็จ ลองอีกครั้ง`); return null; }
  finally { rm.writing--; rm.wrote = (rm.wrote || 0) + 1; if (!rm.writing && rm.redo) setTimeout(() => { if (rm.redo) load(true, true); }); }
}
// 0.53.69 เจ้าของ: "ระหว่างเปลี่ยนปุ่มทำให้มีการโหลด จะได้ไม่ค้าง" → เริ่มโหลดทันที (เดิมรอบันทึกค่าก่อน) · ชิปหมุน + กระดานเดิมจางและกดไม่ได้จนของใหม่มา
const pickRoom = async id => { rm.switching = id; showRoom(id); rerender(); load(true); await app.store.setPref('room_id', id); };
/** 0.57.9 เจ้าของ: "ทำให้ตอนเปลี่ยนมันสมูดกว่านี้" → หน้าห้องใหม่ลอยขึ้นมาทีละชิ้นระหว่างแผ่นสลับห้องเลื่อนลง
 *  (ไม่ใช้ View Transitions: ภาพหน้าห้องจะไปทับแผ่นที่กำลังปิด แผ่นกระพริบอยู่ข้างหลัง) */
function swapRoom(id) {
  pickRoom(id);
  const r = rm.root; if (!r || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  r.classList.remove('rm-swap'); void r.offsetWidth; r.classList.add('rm-swap'); rm.swapDirty = false;
  clearTimeout(swapRoom.t); swapRoom.t = setTimeout(() => { r.classList.remove('rm-swap'); if (rm.swapDirty) { rm.swapDirty = false; rerender(); } }, 520);
}
/** กำลังสลับห้อง (กระดานบนจอเป็นของที่จำไว้ ยังไม่ใช่ของล่าสุด) */
const switching = () => !!rm.switching && rm.switching === rm.cur;
function endSwitch() { if (!rm.switching) return; rm.switching = null; rm.root?.classList.remove('rm-stale'); rerender(); }

/* ---------------------------------------------------------------- ชิ้นส่วน */
const online = m => m.me || (live?.connected() ? live.online().has(m.id) : !!m.seen && Date.now() - Date.parse(m.seen) < ONLINE_MS);
const doingIds = () => new Set([...(rm.view?.cards || []).flatMap(c => c.doing || []), ...[...(live?.online() || [])].filter(([, m]) => m?.study).map(([id]) => id)]); // กำลังทำการ์ด หรือนั่งอยู่ในห้องอ่าน
/** รูปโปรไฟล์ที่เพื่อนใช้ล็อกอิน (ไม่มี/รูปเสีย = ตัวอักษรแรกบนสีประจำคน) + จุดสถานะ: ฟ้า กำลังทำ · เขียว ออนไลน์ · เทา ออฟไลน์ */
function face(m, size = 52, dot = true) {
  const hue = [...String(m.id)].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) % 360, 7);
  const el = h('span.rm-face', { style: { '--s': size + 'px', '--hue': hue } }, h('b', (m.name || '?').slice(0, 1).toUpperCase()));
  const pic = m.me ? myPic(m.avatar) : m.avatar; // 0.93 รูปของฉันที่เพิ่งเปลี่ยน ขึ้นทันที ไม่ต้องรอส่ง
  if (pic) { const img = h('img', { src: pic, alt: '', referrerpolicy: 'no-referrer', decoding: 'async' }); img.onerror = () => img.remove(); el.append(img); }
  if (dot) el.append(h('i.rm-dot.' + (doingIds().has(m.id) ? 'doing' : online(m) ? 'on' : 'off')));
  const r = roleOf(m);
  if (dot && r === 'head') el.append(h('i.rm-crown', { title: tr`หัวห้อง`, 'aria-label': tr`หัวห้อง`, html: ic('crown') }));
  else if (dot && r !== 'member') el.append(h('i.rm-badge', { title: ROLES[r][1], 'aria-label': ROLES[r][1], html: ic(ROLES[r][0]) }));
  return el;
}
const memberById = id => rm.view?.members.find(m => m.id === id);
// 0.72.2 เพื่อนพิมพ์ชื่อย่อ ("คณิต", "ชีวะ") = วิชาเดียวกับของเรา (เทียบชื่อเล่นของวิชาด้วย) → โชว์ชื่อวิชาของเรา สีของเรา
const subjectFor = name => {
  const n = (name || '').trim().toLowerCase().replace(/^ภาษา/, ''); if (!n) return null;
  return visibleSubjects().find(s => s.name.toLowerCase().replace(/^ภาษา/, '') === n || (isEn && subjText(s.name).toLowerCase() === n) || (s.aliases || []).some(a => String(a).toLowerCase() === n)) || null;
};
const subjName = (c, s = subjectFor(c.subject)) => subjText(s ? s.name : c.subject || '').replace(/^ภาษา/, '');
// 0.72.2 การ์ดห้องไม่มีประเภทงาน → ชื่อการ์ดเป็นงานสอบ (สอบย่อย, quiz…) = เขียน "สอบ" ไม่ใช่ "ส่ง" (ใช้คำชุดเดียวกับตอนจดงาน)
const gcFace = () => h('span.gc-dic.rx-gc', { 'aria-hidden': 'true', html: BOARD });
const addedBy = c => c.gc_auto ? tr`จาก Classroom` : c.mine ? tr`ฉันเพิ่ม` : tr`${c.by || tr`เพื่อน`}เพิ่ม`;
function dueText(d, title = '') {
  if (!d) return { text: tr`ไม่มีกำหนดส่ง`, hot: false };
  const n = daysBetween(today(), d), exam = isExamCard(title);
  if (exam) return { text: n < 0 ? tr`สอบไปแล้ว ` + low(relDay(d, today())) : n <= 1 ? tr`สอบ` + sp + low(relDay(d, today())) : tr`สอบ ` + relDay(d, today()), hot: n >= 0 && n <= 1 };
  return { text: n < 0 ? tr`เลยกำหนด ` + low(relDay(d, today())) : n === 0 ? tr`ส่งวันนี้` : n === 1 ? tr`ส่งพรุ่งนี้` : tr`ส่ง ` + relDay(d, today()), hot: n <= 1 };
}
/** 0.53.37 ความคืบหน้าที่วาดล่าสุดของแต่ละการ์ด → วงแหวน/แถบเติมจากค่าเดิม (เห็นครั้งแรก = เติมจาก 0 · เพื่อนติ๊กเสร็จ = เติมต่อจากเดิม · วาดใหม่ค่าเดิม = นิ่ง) */
const shownP = new Map();
const motionOK = () => !matchMedia('(prefers-reduced-motion: reduce)').matches;
const GROW_MS = 700;
/** { f: ค่าเริ่มเติม, age: เล่นไปแล้วกี่ ms } · หน้าห้องวาดใหม่บ่อย (คนออนไลน์ · โหลดใหม่) → วาดใหม่กลางทาง = เติมต่อจากจุดเดิม */
const fromOf = (k, p) => {
  const now = Date.now(), st = shownP.get(k);
  if (!st || st.p !== p) { shownP.set(k, { p, f: st ? st.p : 0, t0: now }); return motionOK() ? { f: st ? st.p : 0, age: 0 } : { f: p, age: 0 }; }
  const age = now - st.t0; return age < GROW_MS && motionOK() ? { f: st.f, age } : { f: p, age: 0 };
};
/** วงแหวน "เสร็จแล้ว X / ทั้งห้อง" */
function ring(done, all, key) {
  const C = 2 * Math.PI * 17, p = all ? done / all : 0, g = key == null ? { f: p, age: 0 } : fromOf('r' + key, p), grow = g.f !== p;
  return h('span.rm-ring' + (grow ? '.grow' : ''), { role: 'img', 'aria-label': tr`ห้องเสร็จแล้ว ${done} จาก ${all} คน`, style: grow ? { '--off-from': (C * (1 - g.f)).toFixed(1), '--grow-d': -g.age + 'ms' } : null,
    html: `<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17"/><circle class="on" cx="20" cy="20" r="17" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - p)).toFixed(1)}"/></svg><b>${done}<small>/${all}</small></b>` });
}

function voteRow(c) {
  if (c.mine) return h('small.rm-wait', tr`รอเพื่อนยืนยัน`);
  const b = (v, label) => h('button.rm-vbtn.' + v, { type: 'button', 'aria-pressed': String(c.my_vote === v), onclick: e => { e.stopPropagation(); vote(c, v); } }, label);
  return h('span.rm-vote', b('yes', yesWord()), b('no', noWord()));
}
async function vote(c, v, force = false) { // force: "คืนการ์ด" ต้องส่ง yes เสมอ แม้เคยยืนยันไว้แล้ว (ไม่ใช่ถอนโหวต)
  const nv = !force && c.my_vote === v ? null : v, yes = (c.yes || []).length;
  const st = await call('room_card_vote', { p_card: c.id, p_vote: nv });
  if (st == null) return;
  toast(nv === 'yes' ? (st === 'live' ? tr`ยืนยันครบ ขึ้นให้ทั้งห้องแล้ว` : tr`ยืนยันแล้ว ${Math.min(2, yes + 1)}/2`) : nv === 'no' ? (st === 'hidden' ? tr`ซ่อนการ์ดนี้แล้ว` : tr`บอกเพื่อนแล้วว่าไม่มีงานนี้`) : tr`ถอนโหวตแล้ว`);
  load(true);
}
/** 0.53.35 ต้องทำ / กำลังทำ / เสร็จ = ปุ่มสลับเต็มความกว้าง เม็ดฟ้าเลื่อนไปช่องที่เลือก (แบบเดียวกับปุ่มสลับอื่นของแอป)
 *  หน้าห้องถูกวาดใหม่ทุกครั้ง → จำช่องเดิมกับเวลาที่เปลี่ยนไว้ เม็ดเลื่อนจากช่องเดิม · วาดใหม่กลางทาง = เลื่อนต่อจากจุดเดิม */
const LANE_MS = 450;
/** แถบความคืบหน้าบนการ์ดใหญ่: เติมจากค่าเดิม (ดู ring) */
function heroBar(id, p) {
  const g = fromOf('b' + id, p), grow = g.f !== p && p > 0;
  return h('div.rh-bar', h('i' + (grow ? '.grow' : ''), { style: { width: Math.round(p * 100) + '%', '--from': grow ? (g.f / p).toFixed(3) : null, '--grow-d': grow ? -g.age + 'ms' : null } }));
}
function laneSwap() {
  if (rm.laneShown !== rm.lane) { rm.laneFrom = rm.laneShown; rm.laneShown = rm.lane; rm.laneAt = rm.laneFrom == null ? 0 : Date.now(); }
  const age = Date.now() - (rm.laneAt || 0);
  return age < LANE_MS && !matchMedia('(prefers-reduced-motion: reduce)').matches ? { cls: '.swap', style: { '--lane-d': -age + 'ms' }, age } : { cls: '', style: null };
}
/** 0.99.18 แถวเดียว: แถบสถานะเม็ดเล็ก + ปุ่มแว่นขยาย (กด = ช่องค้นหากับชิปวิชากางใต้แถว · กดปิด = ล้างตัวกรอง) */
const finding = () => !!(rm.find || rm.q || rm.subj);
function laneBar(lanes, by, v) {
  const sw = laneSwap(), from = lanes.findIndex(([k]) => k === rm.laneFrom);
  const nOf = k => by[k].filter(c => !beforeMe(c) && !passed(c)).length; // 0.99.48 แถวที่พับไว้บอกว่า "ไม่นับเป็นงานค้าง" → เลขก็ไม่นับ
  const on = finding(), bar = h('div.rm-lanes.seg3.slim' + (sw.cls && from >= 0 ? '.slide' : ''), { role: 'tablist', 'aria-label': tr`สถานะงาน`, style: sw.style && from >= 0 ? { ...sw.style, '--lane-from': from } : null },
    lanes.map(([k, label]) => h('button', { role: 'tab', 'aria-selected': String(rm.lane === k), onclick: () => { if (rm.lane !== k) { rm.lane = k; rerender(); } } }, label, nOf(k) ? h('sup', odo(`ln-${rm.view.room.id}-${k}`, nOf(k))) : '')));
  return h('div.rm-bar', bar, canFind(v) ? h('button.rm-findbtn', { type: 'button', 'aria-expanded': String(on), 'aria-label': on ? tr`ปิดค้นหาและแสดงงานทุกวิชา` : tr`ค้นหางานหรือเลือกวิชา`, html: ic(on ? 'close' : 'search'),
    onclick: () => { clearTimeout(findT); rm.find = !on; if (on) rm.q = rm.subj = ''; rerender(); } }) : '');
}
/** ต้องทำ/กำลังทำ: แบ่งตามวันส่ง (รอยืนยัน · เลยกำหนด · วันนี้ · พรุ่งนี้ · 7 วันนี้ · หลังจากนั้น · ไม่มีกำหนด · ซ่อนแล้ว) อ่านไล่ลงมาแล้วรู้เลยว่าอะไรด่วน */
function grouped(list) {
  const key = c => { const st = stateOf(c); if (st !== 'live') return st; if (!c.due_date) return 'none'; const n = daysBetween(today(), c.due_date); return n < 0 ? 'late' : n === 0 ? 'today' : n === 1 ? 'tmr' : n <= 7 ? 'week' : 'later'; };
  const NAMES = { pending: tr`รอยืนยัน`, late: tr`เลยกำหนด`, today: tr`ส่งวันนี้`, tmr: tr`ส่งพรุ่งนี้`, week: tr`7 วันนี้`, later: tr`อีกเกิน 7 วัน`, none: tr`ไม่มีกำหนดส่ง`, hidden: tr`ซ่อนแล้ว` };
  const DATED = new Set(['pending', 'late', 'week', 'later', 'hidden']); // หัวข้อที่ยังไม่บอกวัน → การ์ดบอกวันเอง
  // 0.37 รอยืนยัน: บอกสั้น ๆ ว่าทำไมต้องกด (คนใหม่ไม่รู้)
  const tip = k => k === 'pending' ? h('p.rm-ptip', kindOf() === 'class' ? tr`ถ้าครูสั่งจริง ช่วยกด ✓` : tr`ช่วยกด ✓ ยืนยัน`) : '';
  // 0.46 คนเพิ่งเข้าห้อง: งานที่เลยกำหนดไปแล้วตั้งแต่ก่อนฉันเข้า ไม่ใช่งานที่ฉันค้าง → พับเป็นแถวเดียวไว้ท้ายสุด (เดิมขึ้นแดงเป็นกองบนสุด คนใหม่ตกใจ)
  // 0.99.48 สอบที่ผ่านไปแล้วก็ไม่ใช่งานค้าง → พับท้ายสุดแบบเดียวกัน (เดิมอยู่ใต้หัวข้อแดง "เลยกำหนด" ปนกับการบ้าน)
  const old = list.filter(beforeMe), past = list.filter(c => !beforeMe(c) && passed(c)), rest = list.filter(c => !beforeMe(c) && !passed(c));
  const groups = Object.keys(NAMES).map(k => { const cs = rest.filter(c => key(c) === k); return cs.length ? [h('p.rm-sec.rs-' + k, h('b', NAMES[k])), tip(k), k === 'pending' || k === 'hidden' ? cs.map(c => card(c, true)) : h('div.rm-group', cs.map(c => card(c, DATED.has(k))))] : ''; });
  return [...groups,
    past.length ? foldRow('past', past.sort((a, b) => b.due_date.localeCompare(a.due_date)), tr`สอบที่ผ่านไปแล้ว · ${past.length}`, tr`ไม่มีอะไรต้องส่ง ไม่นับเป็นงานค้าง`) : '',
    old.length ? foldRow('old', old, tr`งานก่อนคุณเข้าห้อง · ${old.length}`, tr`เลยกำหนดไปก่อนคุณเข้าห้อง ไม่นับเป็นงานค้าง`) : ''];
}
/** แถวพับท้ายแท็บงาน (k = old · past) · กำลังค้นหา = กางให้เลย ไม่งั้นเจอแล้วแต่มองไม่เห็น */
function foldRow(k, cards, title, sub) {
  // 0.53.72 เจ้าของ: "ตอนกดให้สมูดกว่านี้ กับลบขอบสีส้ม" → กาง/พับในที่ (ไม่วาดหน้าใหม่ทั้งหน้า) ความสูงเลื่อนลื่น การ์ดไล่ลงทีละใบ
  //   การ์ดในนี้ไม่มีกรอบแดง "เลยกำหนด" (ไม่ใช่งานค้างของฉัน) · กล่องหัวไม่มีกรอบแดงตอนกาง
  const folds = rm.folds ||= {}, id = 'rm-' + k, open = !!(folds[k] || rm.q || rm.subj);
  const inner = h('div.rm-oldin', h('div.rm-group', cards.map((c, i) => { const el = card(c, true); el.classList.add('rm-oldc'); el.style.setProperty('--i', i); return el; })));
  const box = h('div.rm-oldlist' + (open ? '.open' : ''), { id: id + 'list', hidden: !open }, inner);
  const btn = h('button.rm-old', { type: 'button', id, 'aria-expanded': String(open), 'aria-controls': id + 'list', onclick: () => {
    const btn = document.getElementById(id), box = document.getElementById(id + 'list'); if (!btn || !box) return; // กล่องอาจถูกเปลี่ยนชิ้นแล้ว (patch) ปุ่มยังชิ้นเดิม
    const on = folds[k] = btn.getAttribute('aria-expanded') !== 'true'; btn.setAttribute('aria-expanded', String(on));
    if (on) { box.hidden = false; void box.offsetHeight; box.classList.add('open'); }
    else { box.classList.remove('open'); setTimeout(() => { if (!box.classList.contains('open')) box.hidden = true; }, 340); }
  } }, h('span', h('b', title), h('small', sub)), h('i', { 'aria-hidden': 'true', html: ic('down') }));
  return [btn, box];
}
/** สอบของห้องที่พ้นวันสอบแล้ว และฉันยังไม่ได้ติ๊ก (ติ๊กแล้ว = อยู่ใน "เสร็จ" ตามเดิม) */
const passed = c => stateOf(c) === 'live' && c.status !== 'done' && examPassed(c, today());
/** เลยวันแล้ว ไม่ต้องขึ้นฟีด/สตอรี่/เลขแดง (ยังอยู่ในแท็บงาน) */
const gone = c => offFeed(c, today(), c.status === 'doing' || myTask(c)?.status === 'doing');
/** การ์ดที่เลยกำหนดไปแล้ว และเพิ่มก่อนฉันเข้าห้อง (ไม่ใช่งานค้างของฉัน) */
function beforeMe(c) {
  // มีในงานฉันอยู่แล้ว (เช่น มาจาก Classroom ของฉัน) = งานของฉัน ไม่พับ
  return stateOf(c) === 'live' && !isEvent(c) && c.status !== 'done' && !myTask(c) && dueBeforeJoin(c, today(), rm.view?.room.joined_at);
}
const isNew = c => !c.mine && c.created_at && Date.now() - Date.parse(c.created_at) < 24 * 3600e3;
const inMine = c => !!myTask(c);
/** 0.61 รายละเอียดของการ์ด (room_card_note) · เซิร์ฟเวอร์รุ่นเก่ายังไม่มี = เงียบไว้ การ์ดยังเพิ่มได้ */
async function saveNote(cardId, note) {
  try { await cloud().rpc('room_card_note', { p_card: cardId, p_note: String(note || '').slice(0, 2000) }); return true; }
  catch (e) { if (e.status !== 404) toast(e.message || tr`บันทึกรายละเอียดไม่สำเร็จ`); return false; }
}
/** 0.61 รายละเอียดบนแผ่นการ์ด: บรรทัด • เป็นข้อ · ☐/☑ เป็นช่องติ๊ก (ดูอย่างเดียว ติ๊กจริงได้ในงานฉัน) */
function noteBlock(text) {
  const t = String(text || '').trim(); if (!t) return '';
  return h('div.rm-cnote', h('p.rm-grp', tr`รายละเอียด`), h('div.rm-notebody', t.split('\n').map(l => {
    const m = l.match(/^(☐|☑)\s?/);
    return m ? h('div.rm-nck' + (m[1] === '☑' ? '.on' : ''), h('i', { 'aria-hidden': 'true' }), l.slice(m[0].length)) : h('div', l.trim() ? l : '\u00a0');
  })));
}
/** 0.99.27 การ์ดที่อยู่ในงานฉันแล้ว ห้องไม่ส่ง "พรุ่งนี้ส่ง" ให้อีก (กันเด้งซ้ำ) → ตั้งเตือนที่งานของฉันแทน ไม่งั้นไม่มีใครเตือนเลย */
const remindMine = cs => import('./notify.js').then(m => m.remindDue(cs.map(c => mineTask(c)?.id).filter(Boolean))).catch(() => {});
async function addToMine(c) {
  if (inMine(c)) return toast(tr`อยู่ในงานของฉันแล้ว`);
  await takeCards([c]);
  remindMine([c]);
  toast(tr`ใส่ในงานฉันแล้ว ดูได้ที่คลัง`); rerender();
  if (c.photo) copyPhoto(c).then(ok => ok === false && toast(tr`เพิ่มงานแล้ว · รูปกระดานยังโหลดไม่ได้ จะใส่ให้เองตอนต่อเน็ต`));
}
/* ---- 0.34.1 รูปกระดานตามไปในงานของฉัน (เพื่อน: "เพิ่มในงานแล้วไม่ขึ้นภาพในโน้ต") ----
 *  ก๊อปรูปเต็ม + รูปย่อเป็นโน้ตรูปของงานนั้น (ดู/ซูมได้แม้ออฟไลน์) · งานที่เพิ่มไปก่อนรุ่นนี้ = เติมให้ตอนเปิดห้อง
 *  จำว่าการ์ดไหนก๊อปแล้ว (ในเครื่อง) — ผู้ใช้ลบรูปออกเองจะไม่ใส่กลับ */
const COPIED = 'sabaii-room-photo-copied';
const copied = () => { try { return new Set(JSON.parse(localStorage.getItem(COPIED) || '[]')); } catch { return new Set(); } };
const copying = new Set();
async function copyPhoto(c) {
  const t = S().tasks.find(t => t.draft_key === 'room:' + c.id && !t.deleted_at);
  if (!t || !c.photo || copying.has(c.id) || copied().has(c.id)) return null;
  if (app.store.attachmentsOf(t.id).some(a => a.kind === 'image')) return null;
  copying.add(c.id);
  try {
    const blob = await photoBlob(c.photo, true);
    let thumbnail = null;
    try { const s = await photoBlob(c.photo); if (s.size < blob.size) thumbnail = s; } catch {}
    await app.store.addAttachment(t.id, { kind: 'image', blob, thumbnail, size: blob.size, mime_type: blob.type || 'image/jpeg' });
    const done = copied(); done.add(c.id);
    try { localStorage.setItem(COPIED, JSON.stringify([...done].slice(-300))); } catch {}
    return true;
  } catch { return false; }
  finally { copying.delete(c.id); }
}
const fillMinePhotos = v => { for (const c of v?.cards || []) if (c.photo && inMine(c)) copyPhoto(c); };
/** แตะรูปกระดาน = เต็มจอ ซูมได้ (โชว์รูปย่อก่อน รูปเต็มมาแล้วสลับให้) */
function openPhoto(path) {
  const u = photos.get(path) || photos.get(path + '#s');
  if (!u) { warmPhoto(path, true).then(ok => ok && rerender()); return toast(tr`กำลังโหลดรูป ลองแตะอีกครั้ง`); }
  const img = viewPhoto(u, tr`รูปกระดาน`);
  if (!photos.get(path)) warmPhoto(path, true).then(() => { const f = photos.get(path); if (f && img.isConnected) img.src = f; });
}
const photoBtn = (path, label) => photoInto(h('button.rm-photo', { type: 'button', 'aria-label': label + tr` · แตะเพื่อดูเต็มจอและซูม`, onclick: () => openPhoto(path) },
  h('span.nexp', { 'aria-hidden': 'true', html: ic('expand') })), path, true);
/* ---- 0.31 รูปกระดานของการ์ด (บัคเก็ต room-photos) ---- */
const photos = new Map(), photoWait = new Set(); // photoWait = กำลังโหลดอยู่จริง (แยกจาก '' ที่แปลว่าโหลดไม่ได้ด้วย)
// key → object URL ('' = กำลังโหลด/โหลดไม่ได้) · key = path (รูปเต็ม) หรือ path + '#s' (รูปย่อ)
/** full = รูปเต็ม (การ์ดที่เปิดดู) · ปกติ = รูปย่อ 640px (กระดาน/การ์ดพระเอก) — ระหว่างรอรูปเต็มโชว์รูปย่อไปก่อน */
function photoInto(el, path, full = false) {
  if (!path) return el;
  const key = full ? path : path + '#s';
  const u = photos.get(key) || (full && photos.get(path + '#s'));
  if (u) el.style.backgroundImage = `url("${u}")`;
  else if (photoWait.has(key) || photos.get(key) === undefined) el.classList.add('ld-img'); // 0.52 รูปกำลังมา = กล่องวิบวับ (โหลดไม่ได้ = ไม่วิบวับหลอก)
  if (photos.get(key) === undefined) warmPhoto(path, full).then(ok => ok && rerender());
  return el;
}
/** โหลดรูปเข้าหน่วยความจำ (จากเครื่องก่อน ไม่มีค่อยโหลดจากเซิร์ฟเวอร์) · true = เพิ่งได้รูปใหม่ */
function warmPhoto(path, full = false) {
  const key = full ? path : path + '#s';
  if (photos.has(key)) return Promise.resolve(false);
  photos.set(key, ''); photoWait.add(key);
  return photoBlob(path, full).then(b => { photoWait.delete(key); photos.set(key, URL.createObjectURL(b)); return true; },
    () => { photoWait.delete(key); setTimeout(() => photos.delete(key), 60e3); if (onRoom()) rerender(); return false; });
}
// 0.33 รูปกระดานเก็บในเครื่อง (ชื่อไฟล์ไม่ซ้ำ ไม่เปลี่ยน) → เปิดแอปใหม่ไม่ต้องโหลดซ้ำ · ล้างตอนออกจากระบบ (account.js)
const PHOTO_CACHE = 'room-photos';
const photoKey = p => new URL('/__room-photo/' + p, location.origin).href;
async function photoBlob(path, full = false) {
  const name = full ? path : smallPhoto(path);
  try { const hit = await (await caches.open(PHOTO_CACHE)).match(photoKey(name)); if (hit) return await hit.blob(); } catch {}
  let b;
  try { b = await cloud().downloadRoomPhoto(name); }
  catch (e) {
    if (full || e.offline) throw e;
    b = await photoBlob(path, true); // รูปจากก่อน 0.33 ไม่มีรูปย่อ → ใช้รูปเต็ม
  }
  try { await (await caches.open(PHOTO_CACHE)).put(photoKey(name), new Response(b, { headers: { 'content-type': b.type || 'image/jpeg' } })); } catch {}
  return b;
}
/** ลบรูปที่ไม่มีการ์ดไหนใช้แล้ว (การ์ดถูกลบ/ออกจากห้อง) */
async function prunePhotos() {
  try {
    const used = new Set([...seenViews.values()].flatMap(v => [...(v?.cards || []), { photo: v?.room?.theme?.photo }, { photo: v?.room?.theme?.logo }]).flatMap(c => c.photo ? [photoKey(c.photo), photoKey(smallPhoto(c.photo))] : [])); // 0.42 + รูปของห้อง
    const c = await caches.open(PHOTO_CACHE);
    for (const req of await c.keys()) if (!used.has(req.url)) c.delete(req);
  } catch {}
}
/** สีพื้นจากรูป (ครึ่งล่าง) ทำให้เข้มพอให้ตัวหนังสือขาวอ่านได้ — ภาษาเดียวกับธีมโน้ต "ภาพ" */
async function tintOf(blob) {
  try {
    const bmp = await createImageBitmap(blob), c = document.createElement('canvas'); c.width = 24; c.height = 24;
    const x = c.getContext('2d'); x.drawImage(bmp, 0, bmp.height * .55, bmp.width, bmp.height * .45, 0, 0, 24, 24);
    const d = x.getImageData(0, 0, 24, 24).data; let r = 0, g = 0, b = 0;
    for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
    const n = d.length / 4; [r, g, b] = [r / n, g / n, b / n];
    const mx = Math.max(r, g, b) || 1, k = 74 / mx; // ความสว่างสูงสุด ~74/255
    return '#' + [r, g, b].map(v => Math.round(Math.min(255, v * k + 8)).toString(16).padStart(2, '0')).join('');
  } catch { return null; }
}

/** วันส่งแบบสั้น ใช้ในการ์ดเฉพาะหัวข้อที่ยังไม่บอกวัน (7 วันนี้ · หลังจากนั้น · เลยกำหนด · กำลังทำ) */
function dueShort(d) {
  if (!d) return '';
  const n = daysBetween(today(), d);
  return n < 0 ? tr`เลย ${-n} วัน` : n === 0 ? tr`วันนี้` : n === 1 ? tr`พรุ่งนี้` : relDay(d, today());
}
/** การ์ด 0.30: ไอคอนวิชาซ้าย → ชื่องานตัวใหญ่ → บรรทัดเดียว (วิชา · วันส่งถ้าหัวข้อยังไม่บอก · ใครกำลังทำ) → ความคืบหน้าขวา
    ไม่มี "ใครเพิ่ม" / ป้ายวันส่งซ้ำหัวข้อ / ปุ่มย่อย บนการ์ด — ดูได้ในการ์ดที่เปิด */
/** 0.53.69 สีตามเวลาที่เหลือ (0.99.11 แท็บงานไม่มีกรอบสีแล้ว สีอยู่ที่หัวข้อกลุ่ม) · เสร็จแล้ว/ไม่มีวันส่ง = ไม่มีสี */
function dueTone(c) {
  if (!c.due_date || c.status === 'done' || isEvent(c)) return '';
  const n = daysBetween(today(), c.due_date);
  if (n < 0 && isExamCard(c.title)) return ''; // 0.72.2 สอบไปแล้ว ≠ งานค้าง (ไม่แดง)
  return n < 0 ? 'late' : n === 0 ? 'today' : n <= 2 ? 'soon' : n <= 7 ? 'week' : 'later';
}
/** 0.57.23 กุญแจการ์ด (รวมแท็บ: เปลี่ยนแท็บ = คนละชุด) → การ์ดย้าย/เพิ่ม/หายแบบไหล */
function card(c, showDate = true) { const el = cardEl(c, showDate); el.dataset.fk = `c${rm.lane}${c.id}`; return el; }
function cardEl(c, showDate = true) {
  const s = subjectFor(c.subject), color = s?.color || '#5E6B85', st = stateOf(c);
  const doing = (c.doing || []).map(memberById).filter(m => m && !m.me);
  const sjEl = h('span.rm-sj', c.subject ? subjName(c, s) : tr`ไม่ระบุวิชา`);
  const over = passed(c), dt = !showDate || !c.due_date ? '' : over ? relDay(c.due_date, today()) : dueShort(c.due_date);
  const late = c.due_date && daysBetween(today(), c.due_date) < 0 && c.status !== 'done' && !over;
  const sep = () => h('i.rm-dotsep');
  // 0.99.8 แตะตรงไหนของการ์ดก็เปิดเหมือนเดิม แต่ตัวที่เป็น "ปุ่ม" คือชื่องาน (เดิมทั้งการ์ดเป็นปุ่ม แล้วมีปุ่มติ๊ก/ยืนยันซ้อนข้างใน โปรแกรมอ่านจออ่านไม่ถึง)
  const open = { style: { '--c': color }, onclick: () => cardSheet(c) };
  const name = (label, ...kids) => h('b.rm-tap', { role: 'button', tabindex: '0', 'aria-label': label, onkeydown: tapKeys(() => cardSheet(c)) }, kids);
  const icon = c.photo ? photoInto(h('span.rm-th'), c.photo) : isEvent(c) ? h('span.rm-evic', { 'aria-hidden': 'true', html: ic('cal') })
    : kindOf() !== 'class' && !s ? h('span.rm-evic.task', { 'aria-hidden': 'true', html: ic('tasks') }) : h('span.si-box', { html: subjIcon(s || { name: c.subject || '' }) });
  if (st === 'live' && isEvent(c)) return h('div.rm-card.event' + (laneOf(c) === 'done' ? '.isdone' : ''), open,
    icon, h('span.rm-ct', name(tr`นัด · ${c.title} · ${eventWhen(c, true)}`, c.title, isNew(c) ? h('i.rm-ndot', { title: tr`ใหม่`, 'aria-label': tr`ใหม่` }) : ''), h('span.rm-m', h('span', eventWhen(c, true)))),
    h('span.rm-going' + (c.status === 'going' ? '.me' : c.status === 'cant' ? '.no' : ''), c.status === 'cant' ? tr`ไม่ไป` : tr`ไป ${(c.going || []).length}`));
  const owners = (c.owners || []).map(memberById).filter(Boolean);
  if (kindOf() !== 'class') sjEl.textContent = c.subject ? sjEl.textContent : '';
  if (st !== 'live') return h('div.rm-card.' + st, open,
    icon,
    h('span.rm-ct', name(`${st === 'pending' ? tr`รอยืนยัน` : tr`ซ่อนแล้ว`} · ${c.title}`, c.title),
      h('span.rm-m', sjEl, dt ? [sep(), h('span', dt)] : '', sep(), h('span', addedBy(c)))),
    st === 'pending' ? h('span.rm-ptag', tr`ยืนยัน ${(c.yes || []).length}/2`) : h('span.rm-ptag.hid', tr`ซ่อนแล้ว`),
    st === 'pending' ? voteRow(c) : '');
  const talk = talkLine(c); // 0.35 คุยใต้การ์ดงาน: มีคนถาม/คุยอยู่ = บรรทัดใต้การ์ด
  // 0.99.14 แถวงาน: วงติ๊ก → ชื่องาน + วิชา · วัน → รูปกระดานถ้ามี (ไม่มีรูป = ไม่ใส่ไอคอนวิชาแทน) · ส่งแล้วกี่คน / ใส่งานฉัน อยู่ในหน้างานที่แตะเปิด
  const old = beforeMe(c) || over, el = h('div.rm-card.row' + (c.status === 'done' ? '.isdone' : '') + (old ? '.notick' : ''), { ...open, 'data-due': dueTone(c) || null },
    old ? '' : h('button.rm-tick' + (myDone(c) ? '.on' : ''), { type: 'button', 'aria-pressed': String(myDone(c)), 'aria-label': myDone(c) ? tr`${c.title} · ส่งแล้ว แตะเพื่อยกเลิก` : tr`${c.title} · ฉันส่งแล้ว`,
      onclick: e => { e.stopPropagation(); toggleDone(c); }, html: ic('check') }),
    h('span.rm-ct', name(`${c.title} · ${subjText(c.subject) || tr`ไม่ระบุวิชา`}${c.due_date ? ' · ' + dueText(c.due_date, c.title).text : ''}`, c.title, isNew(c) ? h('i.rm-ndot', { title: tr`ใหม่`, 'aria-label': tr`ใหม่` }) : ''),
      h('span.rm-m', sjEl.textContent ? sjEl : '', dt ? [sjEl.textContent ? sep() : '', h('span' + (late ? '.late' : ''), dt)] : '',
        owners.length ? h('span.rm-own', owners.map(m => m.me ? tr`ฉัน` : m.name).join(' · ')) : '',
        doing.length ? [sep(), h('span.rm-doing', h('span.rm-faces', doing.slice(0, 3).map(m => face(m, 18, false))), tr`${doing.length} กำลังทำ`)] : ''),
      myChip(c)),
    c.photo ? icon : '');
  return talk ? h('div.rm-cwrap', el, talk) : el;
}

/** ฉันส่งงานนี้แล้ว (การ์ดของห้อง หรืองานในงานฉันที่ผูกไว้) */
const myDone = c => c.status === 'done' || myTask(c)?.status === 'done';
/** 0.55 "ของฉัน" บนการ์ด: กำลังทำ · ส่งแล้ว/ยังไม่ส่ง ดูที่วงติ๊ก · "ใส่งานฉัน" อยู่ในหน้างาน (0.99.14) */
const myChip = c => !beforeMe(c) && !myDone(c) && (c.status === 'doing' || myTask(c)?.status === 'doing') ? h('span.rm-my.doing', h('i', tr`ของฉัน`), tr`กำลังทำ`) : '';
/* ---- 0.32 การ์ดนัด (ชมรม): วัน เวลา ที่ไหน + ไปแน่ / ไปไม่ได้ ---- */
const DOW = [tr`อา.`, tr`จ.`, tr`อ.`, tr`พ.`, tr`พฤ.`, tr`ศ.`, tr`ส.`];
function eventWhen(c, long = false) {
  if (!c.due_date) return '';
  const n = daysBetween(today(), c.due_date), d = new Date(c.due_date + 'T00:00:00');
  const day = n === 0 ? tr`วันนี้` : n === 1 ? tr`พรุ่งนี้` : n > 1 && n < 7 ? DOW[d.getDay()] : d.toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' });
  return [day + (c.at_time ? ' ' + c.at_time : ''), long && c.place ? c.place : ''].filter(Boolean).join(' · ');
}
async function rsvp(c, st) {
  // 0.57.13 เปลี่ยนให้เห็นทันที (ปุ่ม + จำนวนคนไป) ส่งไม่ได้ = ย้อนกลับเอง แล้วโหลดของจริงจากเซิร์ฟเวอร์
  const nv = c.status === st ? 'todo' : st, mine = cloud().user()?.id, was = { status: c.status, going: c.going, cant: c.cant };
  c.going = (c.going || []).filter(id => id !== mine).concat(nv === 'going' ? [mine] : []);
  c.cant = Math.max(0, (c.cant || 0) - (was.status === 'cant' ? 1 : 0) + (nv === 'cant' ? 1 : 0));
  c.status = nv; rerender();
  document.querySelectorAll('.rm-sheet .rm-rsvp button, .sy-rsvp button').forEach(b => b.setAttribute('aria-pressed', String(b.classList.contains(nv === 'going' ? 'go' : nv === 'cant' ? 'no' : 'none')))); // แผ่นนัดที่เปิดค้างอยู่
  if (!await call('room_card_set', { p_card: c.id, p_status: nv }, nv === 'going' ? tr`ไปแน่ บอกเพื่อนแล้ว` : nv === 'cant' ? tr`บอกแล้วว่าไปไม่ได้` : tr`ยังไม่ตอบ`)) {
    Object.assign(c, was); rerender();
    document.querySelectorAll('.rm-sheet .rm-rsvp button, .sy-rsvp button').forEach(b => b.setAttribute('aria-pressed', String(b.classList.contains(was.status === 'going' ? 'go' : was.status === 'cant' ? 'no' : 'none'))));
  }
  load(true);
}
const rsvpBtns = (c, cls = 'rm-rsvp') => h('div.' + cls,
  h('button.go', { type: 'button', 'aria-pressed': String(c.status === 'going'), onclick: e => { e.stopPropagation(); rsvp(c, 'going'); } }, tr`✓ ไปแน่`),
  h('button.no', { type: 'button', 'aria-pressed': String(c.status === 'cant'), onclick: e => { e.stopPropagation(); rsvp(c, 'cant'); } }, tr`ไปไม่ได้`));
/** 0.66 สตอรี่งานใหม่ (แตะวงของเพื่อนใต้ชื่อห้อง) — ทีละชิ้นเต็มจอ: รูปกระดานตามจริง · ส่งแล้ว / ใส่งานฉัน / ถามคนโพสต์
 *  แตะครึ่งขวา = ชิ้นต่อไป · ครึ่งซ้าย = ย้อน · ดูแล้วนับว่าเห็นแล้ว (วงเป็นสีเทา) · ชิ้นสุดท้ายแตะต่อ = ปิด */
const since = t => { const min = Math.max(1, Math.round((Date.now() - Date.parse(t)) / 60e3)); return min < 60 ? tr`${min} นาที` : min < 1440 ? tr`${Math.round(min / 60)} ชม.` : tr`${Math.round(min / 1440)} วัน`; };
/* 0.67 แถบเวลาแบบ IG: แต่ละชิ้นค้างไว้ไม่กี่วินาทีแล้วไปต่อเอง (เส้นบนสุดค่อย ๆ เต็ม) · จบคนนี้ = ไปวงของเพื่อนคนถัดไป
 *  แตะค้าง = หยุด (ปล่อย = ไปต่อ) · หยุดเองตอนรูปยังโหลด / กำลังบันทึก / สลับแอป · รูปกระดาน 7 วิ · โน้ตยาวขึ้นตามความยาว */
const storyMs = c => c.photo ? 7000 : Math.max(5000, Math.min(9000, 4000 + `${c.title || ''}${c.note || ''}`.length * 45));
function storyViewer(cards, room, start = 0, next = null) {
  const user = cloud()?.user()?.id;
  let index = Math.max(0, Math.min(start, cards.length - 1)), saving = false, closed = false;
  let elapsed = 0, last = 0, raf = 0, held = false, downAt = 0, longHold = false;
  const body = h('div.sy-v');
  const modal = openModal({ title: room.name, label: tr`งานใหม่ของเพื่อน`, body, onClose: () => { closed = true; cancelAnimationFrame(raf); rerender(); } });
  modal.box.classList.add('rm-story-modal');
  const current = id => rm.view?.room.id === room.id && cloud()?.user()?.id === user ? rm.view.cards.find(c => c.id === id && stateOf(c) === 'live') : null;
  const go = n => {
    if (saving || closed) return;
    if (n >= cards.length) { const nx = next?.(); if (!nx) return modal.close(true); cards = nx.cs; next = nx.next; n = nx.start; }
    index = Math.max(0, n); elapsed = 0; render();
  };
  const loading = () => { const ph = body.querySelector('.sy-ph'); return !!ph && ph.classList.contains('ld-img') && !ph.style.backgroundImage; };
  const tick = t => {
    if (closed) return;
    const dt = last ? Math.min(t - last, 100) : 0; last = t;
    const on = !held && !saving && !document.hidden && !loading() && document.body.contains(body) && !document.querySelector('.confirm');
    if (on) elapsed += dt;
    const dur = storyMs(cards[index]), fill = body.querySelector('.sy-bars i.cur > b');
    if (fill) fill.style.transform = `scaleX(${Math.min(1, elapsed / dur)})`;
    body.classList.toggle('paused', !on); body.classList.toggle('held', held && Date.now() - downAt > 300); // แตะค้าง = ซ่อนปุ่มให้เห็นรูปเต็ม ๆ แบบ IG
    if (elapsed >= dur) go(index + 1);
    raf = requestAnimationFrame(tick);
  };
  // แตะค้างบนรูป = หยุดดู · ค้างเกิน 0.3 วิ ไม่นับเป็นการแตะเลื่อน
  body.addEventListener('pointerdown', e => { if (!e.target.closest('.sy-stage')) return; held = true; downAt = Date.now(); longHold = false; });
  const up = () => { if (!held) return; held = false; longHold = Date.now() - downAt > 300; };
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) body.addEventListener(ev, up);
  body.addEventListener('contextmenu', e => { if (e.target.closest('.sy-stage')) e.preventDefault(); });
  const tap = n => () => { if (longHold) { longHold = false; return; } go(n); };
  async function markDone(c) {
    if (saving || myDone(c)) return;
    saving = true; render();
    const ok = await call('room_card_set', { p_card: c.id, p_status: 'done' }, tr`ส่งแล้ว เพื่อนเห็นว่าคุณส่งแล้ว`);
    saving = false;
    if (ok) { const u = current(c.id); if (u && u.status !== 'done') { u.status = 'done'; u.done = (u.done || 0) + 1; u.done_by = [...(u.done_by || []), user]; } load(true); }
    if (!closed) render();
  }
  function render() {
    const c = current(cards[index].id) || cards[index], gone = !current(cards[index].id);
    markNewSeen(room.id, [c.id]);
    const by = c.by_id && !c.gc_auto ? memberById(c.by_id) : null, s = subjectFor(c.subject), due = c.due_date ? dueText(c.due_date, c.title) : null;
    const done = myDone(c), mine = inMine(c), who = c.gc_auto ? tr`จาก Classroom` : c.mine ? tr`ฉัน` : c.by || tr`เพื่อน`;
    let ph = '';
    if (c.photo) { ph = photoInto(h('span.sy-ph'), c.photo, true); if (!photos.get(c.photo)) warmPhoto(c.photo, true).then(() => { if (ph.isConnected) photoInto(ph, c.photo, true); if (!photoWait.has(c.photo)) ph.classList.remove('ld-img'); }); }
    put(body,
      h('div.sy-bars', { 'aria-hidden': 'true' }, cards.map((_, k) => h('i' + (k < index ? '.on' : k === index ? '.cur' : ''), h('b', { style: k === index ? { transform: `scaleX(${Math.min(1, elapsed / storyMs(cards[index]))})` } : {} })))),
      h('div.sy-top', c.gc_auto ? gcFace() : by ? face(by, 34, false) : '', h('span.sy-who', h('b', who), h('small', [c.created_at ? since(c.created_at) : '', room.name].filter(Boolean).join(' · '))),
        h('span.sy-count', { role: 'status' }, `${index + 1}/${cards.length}`),
        h('button.sy-x', { type: 'button', 'aria-label': tr`ปิด`, html: ic('close'), onclick: () => modal.close(true) })),
      h('div.sy-stage' + (c.photo ? '' : '.txt'),
        c.photo ? ph : h('div.sy-note', h('b', c.title), c.note ? h('p', c.note) : ''),
        h('button.sy-prev', { type: 'button', 'aria-label': tr`งานก่อนหน้า`, onclick: () => { if (longHold) { longHold = false; return; } if (index) go(index - 1); else { elapsed = 0; render(); } } }),
        h('button.sy-next', { type: 'button', 'aria-label': index + 1 === cards.length && !next ? tr`ปิด` : tr`งานถัดไป`, onclick: tap(index + 1) })),
      h('div.sy-info',
        h('div.sy-chips', c.subject ? h('span.sy-sj', { style: { '--c': s?.color || '#6B8CFF' } }, subjName(c, s)) : '', due ? h('span.sy-due' + (due.hot ? '.hot' : ''), due.text) : ''),
        c.photo ? h('h3.sy-title', c.title) : '',
        h('small.sy-sent', gone ? tr`งานนี้ไม่อยู่ในห้องแล้ว` : c.done ? tr`ส่งแล้ว ${c.done} คน` : tr`ยังไม่มีใครส่ง`)),
      gone ? '' : h('div.sy-acts',
        isEvent(c) ? rsvpBtns(c, 'sy-rsvp') : h('button.sy-done' + (done ? '.on' : ''), { type: 'button', disabled: done || saving, onclick: () => markDone(c) }, done ? tr`✓ ส่งแล้ว` : saving ? tr`กำลังบันทึก…` : tr`ส่งแล้ว`),
        h('button.sy-mine' + (mine ? '.on' : ''), { type: 'button', disabled: mine, onclick: async () => { await addToMine(c); if (!closed) render(); } }, mine ? tr`✓ อยู่ในงานฉัน` : tr`+ ใส่งานฉัน`)),
      gone ? '' : h('button.sy-ask', { type: 'button', onclick: () => { modal.close(true); setTimeout(() => { const f = current(c.id); if (f) openCardTalk(f); }, 300); } },
        by && !by.me ? tr`ถาม${by.name}เรื่องงานนี้` : tr`คุยเรื่องงานนี้`));
  }
  render();
  body.querySelector('.sy-x')?.focus({ preventScroll: true });
  raf = requestAnimationFrame(tick);
}

/** 0.66 วงสตอรี่ใต้ชื่อห้อง (แทนแถบ "งานใหม่ N ชิ้น ▶ ดู"): หนึ่งวงต่อเพื่อนหนึ่งคนที่โพสต์งานใน 7 วัน
 *  วงสีรุ้ง + ตัวเลข = ยังไม่ได้ดู · วงเทา = ดูแล้ว · ต่อด้วย ชวนเพื่อนเข้าห้อง และวง Classroom (มีวงเดียวเสมอ: งานใหม่ยังไม่ดู = วงสตอรี่ · ดูครบแล้ว = วงเลือกวิชา) */
function storyRings(v) {
  const seen = new Set(newSeen()[v.room.id] || []);
  const groups = new Map();
  for (const c of recentCards(v)) { const k = c.gc_auto ? 'gc' : c.by_id || c.by || '?'; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(c); }
  const link = classroomRing(v), gcNew = (groups.get('gc') || []).some(c => !seen.has(c.id));
  if (link && !gcNew) groups.delete('gc');
  const list = [...groups.values()].map(cs => ({ cs, un: cs.filter(c => !seen.has(c.id)).length, at: cs.at(-1).created_at }))
    .sort((a, b) => (!!b.un - !!a.un) || String(b.at).localeCompare(String(a.at))).slice(0, 12);
  const startOf = cs => Math.max(0, cs.findIndex(x => !seen.has(x.id)));
  const from = i => i < list.length ? { cs: list[i].cs, start: startOf(list[i].cs), next: () => from(i + 1) } : null; // ดูจบคนนี้ → คนถัดไปทางขวา
  const ring1 = ({ cs, un }, i) => {
    const c = cs.at(-1), m = c.by_id && !c.gc_auto ? memberById(c.by_id) : null, name = c.gc_auto ? 'Classroom' : m?.name || c.by || tr`เพื่อน`;
    const inner = c.photo ? photoInto(h('span.sy-in.ph'), c.photo) : c.gc_auto ? h('span.sy-in.sy-gc', { html: GC_LOGO }) : m ? face(m, 56, false) : h('span.sy-in', name.slice(0, 1));
    return h('button.sy-ring', { type: 'button', 'data-by': c.gc_auto ? 'gc' : c.by_id || '', 'data-ids': cs.map(x => x.id).join(' '), onclick: () => storyViewer(cs, v.room, startOf(cs), () => from(i + 1)),
      'aria-label': tr`${name} โพสต์งาน ${cs.length} ชิ้น${un ? tr` · ยังไม่ได้ดู ${un}` : ''}` },
      h('span.sy-r' + (un ? '.new' : ''), inner), h('small', name)); // 0.67 เจ้าของ: ไม่ต้องมีตัวเลขมุมวง (วงสีบอกอยู่แล้ว)
  };
  return h('div.rm-sto', list.map(ring1),
    h('button.sy-ring.sy-inv', { type: 'button', onclick: () => inviteSheet(), 'aria-label': tr`ชวนเพื่อนเข้าห้อง` }, h('span.sy-r', h('span.sy-in', { html: ic('plus') })), h('small', tr`ชวนเพื่อน`)),
    gcNew ? '' : link);
}

/** 0.53.69 งานด่วนถัดจากการ์ดรีบที่สุด (ส่งใน 7 วัน ยังไม่เสร็จ) — แบบกล่อง "ใกล้ถึงกำหนด" ของ Classroom: การ์ดใหญ่ 1 + แถวสั้นอีก 2 */
function urgentOf(v) {
  return v.cards.filter(c => stateOf(c) === 'live' && !isEvent(c) && !myDone(c) && c.due_date && !beforeMe(c) && !gone(c) && daysBetween(today(), c.due_date) <= 7)
    .sort((a, b) => a.due_date.localeCompare(b.due_date));
}

/* ---------------------------------------------------------------- หน้า */
export function roomView(root, arg) {
  rm.root = root;
  if (!arg && holding() && rm.shown && root.firstElementChild?.matches('.rm-cover, .rs-hd')) { heldDirty = true; return; }
  if (inSettings()) { restore(); if (!rm.view) load(true); return settingsView(root); } // 0.51 หน้าตั้งค่าห้อง
  // 0.32 #/room/<id ห้อง> (แตะแจ้งเตือนของห้อง) → เปิดห้องนั้น แล้วกลับเป็น #/room
  // 0.40 แตะแจ้งเตือนแชท: #/room/<ห้อง>/chat/<ช่อง> · #/room/<ห้อง>/talk/<การ์ด> → เปิดห้อง แล้วเปิดแชทช่องนั้นต่อ
  if (arg) {
    const [rid, what, id] = arg.split('/');
    history.replaceState(history.state, '', '#/room');
    if (what === 'chat' || what === 'talk') rm.after = { room: rid, what, id: id || null };
    if (rid !== rm.cur) { showRoom(rid); app.store.setPref('room_id', rid); load(true); }
  }
  document.body.dataset.rv = S().prefs.room_style || 'a'; document.body.dataset.rc = S().prefs.room_card || 'card'; // 0.30 หน้าตาห้อง (ก เรียบตามแอป · ข สีสดแบบหน้าแรก · ค มืดแบบ Discord) — เลือกได้ในกล่องชวนเพื่อน
  restore();
  if (!rm.rooms && !rm.err) { put(root, roomSkeleton()); load(true); return; }
  if (rm.lost?.length) setTimeout(sayLost, 0);
  load();
  // 0.53.49 โหลดรายชื่อห้องไม่ขึ้น (ออฟไลน์/เน็ตช้า) ≠ ยังไม่มีห้อง → บอกเหตุผล + ปุ่มลองใหม่ (เดิมตกไปหน้า "สร้างห้อง")
  if (!rm.rooms && rm.err) return put(root, h('div.phead', h('h1', tr`ห้อง`)), roomFail());
  if (!rm.rooms?.length) return put(root, emptyState());
  const r = rm.view?.room || rm.rooms.find(x => x.id === rm.cur);
  if (!rm.view) return rm.err ? put(root, h('div.phead', h('h1', r?.name || tr`ห้อง`)), roomFail()) : put(root, roomSkeleton());
  const v = rm.view;
  root.classList.remove('rm-stale'); // 0.72.5 ไม่จางหน้าห้องระหว่างโหลดของใหม่แล้ว (จาง 50% แล้วเด้งกลับ = กระตุก) · แถบบางบนสุดบอกว่ากำลังโหลดพอ
  markSeen(); navDot();
  const cb = history.state?.chatBack; // กลับจากโปรไฟล์ที่เปิดจากแชท → แชทเดิมเปิดต่อ
  if (cb && onRoom()) { const { chatBack, ...rest } = history.state; history.replaceState(rest, ''); if (cb.room === v.room.id) rm.after = { room: cb.room, what: cb.card ? 'talk' : 'chat', id: cb.card || cb.chan, now: true }; }
  if (rm.after && rm.after.room === v.room.id && (!rm.loading || rm.after.now)) { // ห้องจากแจ้งเตือนโหลดเสร็จแล้ว → เปิดแชทต่อ
    const go = rm.after; rm.after = null;
    setTimeout(() => {
      if (go.what === 'talk') { const c = v.cards.find(x => x.id === go.id); if (c) return openCardTalk(c); }
      openChat(go.what === 'chat' ? go.id : null);
    }, 60);
  }
  const fil = rm.tab === 'tasks' && (rm.q || rm.subj), hit = c => (!rm.subj || subjName(c) === rm.subj) && (!rm.q || `${c.title} ${c.subject || ''} ${c.by || ''}`.toLowerCase().includes(rm.q.toLowerCase()));
  const by = Object.fromEntries(LANES.map(([k]) => [k, v.cards.filter(c => stateOf(c) === 'live' && laneOf(c) === k && (!fil || hit(c)))]));
  by.todo = [...v.cards.filter(c => stateOf(c) === 'pending'), ...by.todo, ...v.cards.filter(c => stateOf(c) === 'hidden')]; // รอยืนยันอยู่บนสุดของ "ต้องทำ" ให้เพื่อนเห็นแล้วช่วยกดยืนยัน
  const seenSort = [...v.members].sort((a, b) => (a.me - b.me) || (doingIds().has(b.id) - doingIds().has(a.id)) || (online(b) - online(a))); // เพื่อนก่อน ตัวเองท้ายแถว
  const lane = by[rm.lane];
  // 0.29 แบนเนอร์ห้อง (สีประจำห้อง) + ตัวเลขที่ใช้ตัดสินใจ: ส่งวันนี้ · 7 วันนี้ · รอยืนยัน · ห้องเสร็จกี่ %
  const live = v.cards.filter(c => stateOf(c) === 'live' && !isEvent(c)), nOn = v.members.filter(m => online(m) || doingIds().has(m.id)).length;
  const dueIn = c => c.due_date ? daysBetween(today(), c.due_date) : null;
  const todayN = live.filter(c => c.status !== 'done' && dueIn(c) !== null && dueIn(c) <= 0).length, weekN = live.filter(c => c.status !== 'done' && dueIn(c) !== null && dueIn(c) >= 0 && dueIn(c) <= 7).length;
  const pct = live.length ? Math.round(live.reduce((a, c) => a + c.done, 0) / (live.length * v.members.length) * 100) : 0;
  const hue = [...String(v.room.id)].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) % 360, 211);
  // 0.42 แถบบนเต็มจอ (ปกของห้อง ไม่ใช่การ์ด): ชิปห้อง + ปุ่ม → โลโก้ + ชื่อห้อง → หน้าเพื่อน · สี/รูป/โลโก้ตาม rooms.theme
  const lk = lookOf(v.room);
  for (const [p, full] of [[lk.photo, false], [lk.photo, true], [lk.logo, false]]) if (p && photos.get(full ? p : p + '#s') === undefined) warmPhoto(p, full).then(ok => ok && rerender());
  const cp = coverProps(v.room, lk.photo ? (photos.get(lk.photo) || photos.get(lk.photo + '#s') || '') : '');
  const mineOpen = live.filter(c => !myDone(c) && !beforeMe(c) && !gone(c)).length;
  const cover = lk.photo ? (photos.get(lk.photo) || photos.get(lk.photo + '#s') || '') : '';
  const TABS = [['feed', tr`ฟีด`], ['tasks', trc('tab', 'งาน'), mineOpen], ['people', tr`คน`], ['files', tr`ไฟล์`]];
  const tab = TABS.some(([k]) => k === rm.tab) ? rm.tab : 'feed';
  // 0.54 หน้าห้องแบบ 2A (mockups/sabaii-room-main.html ที่เจ้าของเลือก): ปกเป็นรูปจริง (ไม่ทับสี) + ปุ่มวงกลม QR/⚙ บนปก →
  //   โลโก้ทับขอบปก + ชื่อห้อง ⌄ (สลับห้อง) → แชท · อ่านด้วยกัน · ＋โพสต์ → แถบงานใหม่ ▶ ดู → แท็บ ฟีด / งาน / คน / ไฟล์
  paint(root, 'room ' + v.room.id,
    h('header.rm-cover.rm2' + cp.cls, { style: cp.style },
      h('div.rm2-ph' + (cover ? '.has' : ''), cover ? h('img', { src: cover, alt: '', decoding: 'async' }) : h('div.rm-cv-bg', { 'aria-hidden': 'true' }),
        h('div.rm2-cir',
          h('button.rm2-c.rm-invite', { type: 'button', onclick: () => inviteSheet(), 'aria-label': tr`แชร์ QR ชวนเพื่อนเข้าห้อง`, html: ic('qr') }),
          h('button.rm2-c.rm-set', { type: 'button', onclick: () => settingsSheet(), 'aria-label': tr`ตั้งค่าห้อง`, html: ic('gear') }))),
      h('div.rm-cv-id',
        h('button.rm-logo-btn', { type: 'button', onclick: () => groupSheet(), 'aria-label': tr`โปรไฟล์กลุ่ม` + (isHead() ? tr` · เปลี่ยนรูปและชื่อ` : '') }, roomLogo(v.room, themePhoto, 'span.rlogo.rm-logo'), isHead() ? h('i.rm-logo-cam', { 'aria-hidden': 'true', html: ic('camera') }) : ''), // 0.53.23 โลโก้ = ปุ่มเปิดโปรไฟล์กลุ่ม
        h('div.rm-cv-txt',
          // 0.53.69 ชื่อห้อง ⌄ = แผ่นสลับห้อง · จุดแดงบอกว่าห้องอื่นมีของใหม่
          h('button.rm-title.rm-switch-open', { onclick: switchSheet, 'aria-haspopup': 'dialog', 'aria-label': tr`${KINDS[kindOf()].label} ${v.room.name} · สลับห้อง${otherNews() ? tr` · ห้องอื่นมีของใหม่ ${otherNews()}` : ''}` },
            h('h1', kindOf() !== 'class' || isEn || /ห้อง/.test(v.room.name) ? '' : h('span.rm-pre', tr`ห้อง`), v.room.name),
            h('span.rm-dd', { 'aria-hidden': 'true', html: ic('down') }, otherNews() ? h('b.rm-ddn', String(Math.min(otherNews(), 99))) : '')),
          h('div.rm-bn-sub', h('button.rm-livedot.rm-online', { type: 'button', onclick: membersSheet, 'aria-label': tr`ออนไลน์ ${nOn} จาก ${v.members.length} คน · ดูสมาชิกทั้งหมด` },
            tr`${KINDS[kindOf()].label.split(' ')[0]} · ${v.members.length} คน · `, h('span.on', tr`ออนไลน์ ${nOn}`)))))),
    rm.err ? h('p.rm-err', rm.err) : '',
    storyRings(v),
    quickRow(cp.style['--tdeep']),
    h('nav.rm2-tabs', { role: 'tablist', 'aria-label': tr`ในห้อง` },
      TABS.map(([k, label, n]) => h('button', { type: 'button', role: 'tab', 'data-tab': k, 'aria-selected': String(tab === k), onclick: () => setTab(k) },
        label, n ? h('b.rm2-tn', { 'aria-label': tr`ยังไม่เสร็จ ${n}` }, String(Math.min(n, 99))) : ''))),
    tab === 'feed' ? feedTab(v)
      : tab === 'people' ? peopleTab(v)
      : tab === 'files' ? filesTab(v)
      : [laneBar(LANES, by, v),
        rm.lane === 'todo' && kindOf() === 'class' ? classroomBar(v) : '',
        finding() ? findBar(v) : '',
        lane.length ? h('div.rm-cards' + laneSwap().cls, { style: laneSwap().style }, rm.lane === 'done' ? h('div.rm-group', lane.map(c => card(c, false))) : grouped(lane))
          : fil ? h('div.rm-empty', h('b', tr`ไม่เจองานที่ค้นหา`), h('small', tr`ลองคำอื่น หรือแตะ "ทุกวิชา"`))
          : h('div.rm-empty', h('b', rm.lane === 'todo' ? (v.cards.length ? tr`ไม่มีงานค้างแล้ว` : tr`ยังไม่มีการ์ดของห้อง`) : rm.lane === 'doing' ? tr`ยังไม่ได้เริ่มทำงานไหน` : tr`ยังไม่มีงานที่เสร็จ`),
            rm.lane === 'todo' && !v.cards.length ? h('small', EMPTY_TIP[kindOf()]) : '')],
    v.room.muted_until ? h('p.rm-err', tr`ถูกปิดสิทธิ์โพสต์ (การ์ด + แชท) ถึง ${new Date(v.room.muted_until).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' })} · ยังยืนยันการ์ดของเพื่อนได้`)
      : '');
}

/** 0.36 แถวทางลัดของห้อง — 3 ปุ่มมีคำกำกับ ใช้บ่อยที่สุด อยู่ที่เดียว: แชท · อ่านด้วยกัน · เพิ่มการ์ด
    (เดิม: แชทเป็นแถวยาว · อ่านด้วยกันลอยทับการ์ด · ปุ่มเพิ่มการ์ดอยู่ล่างสุดต้องเลื่อนหา) */
const EMPTY_TIP = { class: tr`เพิ่มครั้งเดียว ทั้งห้องเห็น`, club: tr`เพิ่มงานหรือนัดให้ทุกคนเห็น`, group: tr`แบ่งงาน แล้วเลือกว่าใครทำ` };
/** 0.55 ช่องค้นหา + ชิปวิชา (เฉพาะวิชาที่มีการ์ดในห้องนี้) · มีการ์ดน้อยกว่า 4 ใบไม่ต้องโชว์ (ไม่รก) */
let findT = 0;
const findable = v => v.cards.filter(c => stateOf(c) === 'live' && !isEvent(c));
const canFind = v => findable(v).length >= 4 || !!(rm.q || rm.subj);
function findBar(v) {
  const live = findable(v);
  if (!canFind(v)) return '';
  const subs = [...new Set(live.map(c => c.subject ? subjName(c) : '').filter(Boolean))]; // 0.72.3 ชื่อวิชาของเรา (คณิต = คณิตศาสตร์ รวมเป็นชิปเดียว)
  if (rm.subj && !subs.includes(rm.subj)) rm.subj = '';
  const inp = h('input', { id: 'rm-q', type: 'search', value: rm.q || '', placeholder: tr`ค้นหางานในห้อง`, 'aria-label': tr`ค้นหางานในห้อง`, enterkeyhint: 'search', autocomplete: 'off',
    oninput: e => { const val = e.target.value; clearTimeout(findT); findT = setTimeout(() => { rm.q = val.trim(); rerender(); const n = document.getElementById('rm-q'); if (n) { n.focus(); n.selectionStart = n.selectionEnd = n.value.length; } }, 180); } });
  const chip = (val, label) => h('button.rm-fchip', { type: 'button', 'aria-pressed': String((rm.subj || '') === val), onclick: () => { rm.subj = val; rerender(); } }, label);
  return h('div.rm-find',
    h('label.rm-search', h('span', { 'aria-hidden': 'true', html: ic('search') }), inp,
      rm.q ? h('button', { type: 'button', 'aria-label': tr`ล้างคำค้น`, html: ic('close'), onclick: () => { rm.q = ''; rerender(); } }) : ''),
    subs.length > 1 ? h('div.rm-fchips', { role: 'group', 'aria-label': tr`เลือกวิชา` }, chip('', tr`ทุกวิชา`), subs.map(x => chip(x, x))) : '');
}
function setTab(k) {
  if (rm.tab === k) return;
  rm.tab = k; try { sessionStorage.setItem('sabaii.rmtab', k); } catch {}
  rerender();
}

/* ---- 0.66 แท็บ ฟีด (mockups/sabaii-room-goal2.html ที่เจ้าของเลือก): โพสต์รูปเป็นหลักแบบ IG
 *  หัวโพสต์ (ใครโพสต์ · กี่นาที · วิชา) → รูปกระดานเต็มกว้าง + ป้ายวันส่งบนรูป (งานไม่มีรูป = การ์ดโน้ตขาว) →
 *  แถวปุ่ม คุย · ส่งแล้ว · ส่ง LINE · ใส่งานฉัน → ชื่องาน → ใครส่งแล้ว → คอมเมนต์ล่าสุด · ท้ายฟีด "ตามทันห้องแล้ว" ---- */
function feedTab(v) {
  const pend = v.cards.filter(c => stateOf(c) === 'pending');
  // 0.56.4 เจ้าของ: "ฟีดที่เคยทำแล้วไม่ต้องแสดง" → งานที่ฉันส่งแล้วไม่อยู่ในฟีด (ยังดูได้ในแท็บ งาน › เสร็จ)
  const posts = v.cards.filter(c => stateOf(c) === 'live' && !beforeMe(c) && !gone(c) && !(!isEvent(c) && myDone(c)))
    .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
  // 0.99.48 การบ้านที่เลยกำหนดเกิน 24 ชม. ออกจากฟีดแล้ว แต่ยังไม่ได้ส่ง → อย่าบอกว่าส่งครบ บอกว่าไปอยู่ไหน
  const lateN = v.cards.filter(c => stateOf(c) === 'live' && !isEvent(c) && !myDone(c) && !beforeMe(c) && !passed(c) && gone(c)).length;
  const where = lateN ? h('small', tr`เลยกำหนด ${lateN} งาน อยู่ในแท็บ งาน`) : '';
  if (!pend.length && !posts.length) return v.cards.some(c => stateOf(c) === 'live')
    ? h('div.rm-empty', h('b', lateN ? tr`ไม่มีงานใหม่ในฟีด` : v.cards.some(passed) ? tr`ไม่มีงานค้างแล้ว` : tr`ส่งครบทุกงานแล้ว`), where)
    : h('div.rm-empty', h('b', tr`ยังไม่มีการ์ดของห้อง`), h('small', EMPTY_TIP[kindOf()]));
  return h('div.rm2-feed',
    pend.length ? h('div.rm-cards', pend.map(c => card(c))) : '',
    posts.length ? h('div.rx-list', posts.map(c => post(c, v))) : '',
    posts.length ? h('div.rp-end', h('span.rp-endic', { 'aria-hidden': 'true', html: ic('check') }), h('b', tr`ตามทันห้องแล้ว`), where) : '');
}
/** ฉันส่งแล้ว / ยังไม่ส่ง จากปุ่มบนโพสต์ (แสดงทันที แล้วยืนยันกับเซิร์ฟเวอร์) */
async function toggleDone(c) {
  const g = gcTask(c), on = myDone(c);
  if (g) { // งานจาก Classroom ของฉันเอง: งานฉันเปลี่ยนตามที่กดในห้อง
    await app.store.patchTask(g.id, { status: on ? 'todo' : 'done' });
    if (on && c.status !== 'done') { toast(tr`ยังไม่ส่ง`); return rerender(); } // ห้องไม่เคยรู้ว่าเสร็จ = ไม่ต้องบอกห้อง
  }
  const all = rm.view.members.length, before = c.status, was = { status: before, done: c.done, done_by: c.done_by }, st = before === 'done' ? 'todo' : 'done', me = cloud()?.user()?.id;
  c.status = st; c.done = Math.max(0, (c.done || 0) + (st === 'done' ? 1 : -1));
  c.done_by = st === 'done' ? [...(c.done_by || []), me] : (c.done_by || []).filter(x => x !== me);
  rerender();
  if (await call('room_card_set', { p_card: c.id, p_status: st }, st === 'done' ? tr`ส่งแล้ว! ห้องส่ง ${c.done}/${all} คน` : tr`ยังไม่ส่ง`)) load(true);
  else { Object.assign(c, was); rerender(); load(true); } // 0.99.27 ส่งไม่ได้ (ออฟไลน์) = จำนวนคนส่งกลับค่าเดิมด้วย
}
/* ---- หัวใจบนโพสต์: เปลี่ยนบนจอทันที แล้วค่อยส่ง · กดรัว ๆ = ส่งทีละครั้ง จบที่ค่าล่าสุด · เซิร์ฟเวอร์ยังไม่มี (c.likes ว่าง) = ไม่แสดงปุ่ม ---- */
const HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 20s-7.5-4.6-9.2-9.3A4.8 4.8 0 0112 6.6a4.8 4.8 0 019.2 4.1C19.5 15.4 12 20 12 20z"/></svg>';
const likeWant = new Map(); let likedNow = null; // การ์ด → ค่าที่กำลังส่ง · likedNow = เพิ่งกด (เล่นเด้งครั้งเดียว วาดใหม่กลางทางเล่นต่อ)
const likeOf = c => { const on = likeWant.get(c.id) ?? !!c.liked; return { on, n: Math.max(0, (c.likes || 0) + on - !!c.liked) }; };
async function toggleLike(c) {
  const on = !likeOf(c).on, busy = likeWant.has(c.id);
  likeWant.set(c.id, on); likedNow = on ? { id: c.id, t: Date.now() } : null;
  if (on) navigator.vibrate?.(8);
  rerender();
  if (busy) return; // รอบที่ส่งอยู่จะเห็นค่าใหม่แล้วส่งต่อเอง
  try {
    for (let sent; sent !== likeWant.get(c.id);) { sent = likeWant.get(c.id); await cloud().rpc('room_card_like', { p_card: c.id, p_on: sent }); }
    const now = likeWant.get(c.id);
    for (const x of new Set([c, ...(rm.view?.cards || []).filter(x => x.id === c.id)])) if (!!x.liked !== now) { x.likes = Math.max(0, (x.likes || 0) + (now ? 1 : -1)); x.liked = now; }
  } catch (e) { toast(e.offline ? tr`ต่อเน็ตก่อนนะ แล้วลองอีกครั้ง` : e.message || tr`กดหัวใจไม่สำเร็จ ลองอีกครั้ง`); }
  likeWant.delete(c.id); rerender();
}
function likeBtn(c) {
  if (c.likes == null) return '';
  const { on, n } = likeOf(c), age = on && likedNow?.id === c.id ? Date.now() - likedNow.t : 1e4, pop = age < 700;
  return h('button.rp-b.heart' + (on ? '.on' : '') + (pop ? '.pop' : ''), { type: 'button', onclick: () => toggleLike(c), 'aria-pressed': String(on), 'aria-label': tr`ถูกใจ${n ? tr` · ${n} คน` : ''}`, style: pop ? { '--hb-d': -age + 'ms' } : null },
    h('span', { html: on ? HEART : ic('heart') }, pop ? Array.from({ length: 7 }, (_, i) => h('i', { 'aria-hidden': 'true', style: { '--r': i * 360 / 7 + 'deg' } })) : ''), n ? h('b', String(n)) : '');
}
const lineShare = c => 'https://line.me/R/share?text=' + encodeURIComponent(tr`${c.title}${c.subject ? ' · ' + subjText(c.subject) : ''}${c.due_date ? ' · ' + dueText(c.due_date, c.title).text : ''}\nดูในห้อง ${rm.view.room.name} ใน SABAii\n${joinLink(rm.view.room.code)}`);
/** 0.67.2 แตะโพสต์ = เปิดหน้าโพสต์แบบ X (โพสต์เต็ม + คำตอบ + ช่องตอบ) · ออฟไลน์ = แผ่นรายละเอียดเดิม */
function openPost(c) { if (navigator.onLine === false) return cardSheet(c); markNewSeen(rm.view.room.id, [c.id]); openCardTalk(c); }
function postImg(c) {
  if (!c.photo) return '';
  const u = photos.get(c.photo) || photos.get(c.photo + '#s');
  if (photos.get(c.photo) === undefined) warmPhoto(c.photo, true).then(ok => ok && rerender());
  return h('button.chx-img', { type: 'button', onclick: () => openPhoto(c.photo), 'aria-label': c.title + tr` · แตะเพื่อดูเต็มจอและซูม` }, u ? h('img', { src: u, alt: '' }) : h('span.chx-imgld.ld-img'));
}
function postActs(c, nTalk = 0) {
  const done = myDone(c), mine = inMine(c), all = rm.view.members.length, nDone = (c.done_by || []).length || c.done || 0;
  const btn = (cls, attrs, icn, n) => h('button.rp-b' + cls, { type: 'button', ...attrs }, h('span', { html: icn }), n !== '' && n != null ? h('b', String(n)) : '');
  return h('div.chx-acts2.rp-acts',
    btn('.talk', { onclick: () => document.getElementById('ch-in')?.focus(), 'aria-label': tr`ตอบกลับ · ${nTalk} คำตอบ` }, ic('chat'), nTalk),
    likeBtn(c),
    isEvent(c) ? h('span.rp-going', tr`ไปแน่ ${(c.going || []).length}`) : btn('.done' + (done ? '.on' : ''), { onclick: () => toggleDone(c), 'aria-pressed': String(done), 'aria-label': tr`${done ? tr`ส่งแล้ว · แตะเพื่อยกเลิก` : tr`ฉันส่งแล้ว`} · ทั้งห้องส่ง ${nDone} จาก ${all} คน` }, ic('check'), `${nDone}/${all}`),
    h('a.rp-b.line', { href: lineShare(c), target: '_blank', rel: 'noopener', 'aria-label': tr`ส่งงานนี้ใน LINE` }, h('span', { html: ic('share') })),
    isEvent(c) ? rsvpBtns(c, 'rp-rsvp') : h('button.rp-mine' + (mine ? '.on' : ''), { type: 'button', disabled: mine, onclick: () => addToMine(c) }, mine ? tr`✓ งานฉัน` : tr`+ งานฉัน`));
}
/* 0.67.1 โพสต์แบบไทม์ไลน์ X (เจ้าของส่งวิดีโอ X เป็นตัวอย่างที่ดี): ไม่มีการ์ดแยกใบ · หนึ่งโพสต์ต่อแถว คั่นด้วยเส้นบาง ·
 *  รูปโปรไฟล์คอลัมน์ซ้าย → ชื่อ · วิชา · เวลา บรรทัดเดียว → ป้ายวันส่ง + ชื่องานเป็นตัวหนังสือ (ไม่มีรูป = ตัวหนังสืออย่างเดียว ไม่มีกล่อง) →
 *  รูปมุมมนในคอลัมน์เดียวกัน → แถวไอคอนพร้อมตัวเลข: คุย · ส่งแล้ว x/ห้อง · ส่ง LINE · + งานฉัน */
function post(c, v) {
  const all = v.members.length, s = subjectFor(c.subject), due = c.due_date ? dueText(c.due_date, c.title) : null;
  const late = c.due_date && daysBetween(today(), c.due_date) < 0 && c.status !== 'done' && !isExamCard(c.title);
  const by = c.by_id ? memberById(c.by_id) : null, who = c.gc_auto ? tr`จาก Classroom` : c.mine ? tr`ฉัน` : c.by || tr`เพื่อน`;
  const done = myDone(c), mine = inMine(c), nDone = (c.done_by || []).length || c.done || 0;
  const open = { role: 'button', tabindex: '0', onclick: () => openPost(c), onkeydown: tapKeys(() => openPost(c)) };
  const sj = c.subject ? subjName(c, s) : '', art = c.photo ? null : teacherCover(gcTask(c)); // 0.99.83 รูปเดียวกับในงานฉัน (มาจาก Classroom ของฉันเอง ไม่ได้ส่งผ่านห้อง)
  const talk = cardTalk(c.id), nTalk = talk?.unread || 0;
  const btn = (cls, attrs, icn, n) => h('button.rp-b' + cls, { type: 'button', ...attrs }, h('span', { html: icn }), n ? h('b', String(n)) : '');
  const dueTag = isEvent(c) ? [eventWhen(c), c.place].filter(Boolean).join(' · ') : due ? (late ? tr`เลยกำหนด` : due.text) : '';
  const fresh = isNew(c) && !newSeen()[v.room.id]?.includes(c.id);
  return h('article.rm2-post.rp.rx' + (c.photo || art ? '' : '.txt') + (fresh ? '.new' : ''), { 'data-card': c.id, style: { '--c': s?.color || '#6B8CFF' } },
    h('div.rx-av', c.gc_auto ? gcFace() : by ? face(by, 40, false) : h('span.rp-av', { 'aria-hidden': 'true', html: isEvent(c) ? ic('cal') : subjIcon(s || { name: c.subject || '' }) })),
    h('div.rx-main',
      h('header.rp-hd', h('span.rp-who', h('b', who), h('small', [sj, c.created_at ? since(c.created_at) : ''].filter(Boolean).join(' · '))),
        fresh ? h('i.rx-dot', { title: tr`ใหม่`, 'aria-label': tr`ใหม่` }) : ''),
      h('div.rx-txt', { ...open, 'aria-label': c.title + tr` · ดูงาน` },
        dueTag ? h('span.rp-ndue' + (late || due?.hot ? '.late' : ''), dueTag) : '',
        h('b.rx-title', c.title), c.note ? h('p', c.note) : ''),
      c.photo ? h('div.rm2-pimg.rp-img', { ...open, 'aria-label': c.title + tr` · ดูโพสต์` }, photoInto(h('span.rm2-pi'), c.photo)) : art ? h('div.rm2-pimg.rp-img', { ...open, 'aria-label': c.title + tr` · ดูโพสต์` }, h('span.rm2-pi', h('img', { src: art.src, alt: '', decoding: 'async', loading: 'lazy', referrerpolicy: 'no-referrer', onerror: () => coverGone(art) }))) : '',
      h('div.rp-acts',
        btn('.talk' + (nTalk ? '.on' : ''), { onclick: () => openCardTalk(c), 'aria-label': tr`คุยใต้งานนี้${nTalk ? tr` · ใหม่ ${nTalk}` : ''}` }, ic('chat'), nTalk),
        likeBtn(c),
        isEvent(c) ? h('span.rp-going', tr`ไปแน่ ${(c.going || []).length}`) : btn('.done' + (done ? '.on' : ''), { onclick: () => toggleDone(c), 'aria-pressed': String(done), 'aria-label': tr`${done ? tr`ส่งแล้ว · แตะเพื่อยกเลิก` : tr`ฉันส่งแล้ว`} · ทั้งห้องส่ง ${nDone} จาก ${all} คน` }, ic('check'), `${nDone}/${all}`),
        h('a.rp-b.line', { href: lineShare(c), target: '_blank', rel: 'noopener', 'aria-label': tr`ส่งงานนี้ใน LINE` }, h('span', { html: ic('share') })),
        isEvent(c) ? rsvpBtns(c, 'rp-rsvp')
          : h('button.rp-mine' + (mine ? '.on' : ''), { type: 'button', disabled: mine, onclick: () => addToMine(c) }, mine ? tr`✓ งานฉัน` : tr`+ งานฉัน`)),
      talk?.ask ? talkLine(c) : '')); // คำถามที่รอคำตอบยังโชว์ใต้โพสต์ · คุยธรรมดาดูที่ตัวเลขบนไอคอน
}

/* ---- 0.66 แท็บ คน: รายชื่อธรรมดาแบบแอปทั่วไป · แถวแรก = ชวนเพื่อนเข้าห้อง · หัวห้องและทีม / สมาชิก ---- */
function peopleTab(v) {
  return h('div.rm2-people',
    h('button.rm-invrow', { type: 'button', onclick: () => inviteSheet() }, h('span.rm-invic', { html: ic('plus') }),
      h('span', h('b', tr`ชวนเพื่อนเข้าห้อง`)), h('span.rm-invgo', { 'aria-hidden': 'true', html: ic('right') })),
    memberList(v, false));
}
/* ---- 0.66 แท็บ ไฟล์: รูปทุกรูปของห้อง เป็นตารางสี่เหลี่ยมชิดกันแบบอัลบั้ม แยกเดือน · ไม่มีป้ายทับรูป · แตะ = ดูเต็มจอ ---- */
function filesTab(v) {
  const ph = v.cards.filter(c => c.photo && stateOf(c) !== 'hidden').sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
  if (!ph.length) return h('div.rm-empty', h('b', tr`ยังไม่มีรูปในห้อง`), h('small', tr`รูปจากการ์ดจะมารวมที่นี่`));
  const month = c => c.created_at ? new Date(c.created_at).toLocaleDateString(LOCALE, { month: 'long', year: 'numeric' }) : tr`ไม่ระบุวัน`;
  const groups = [];
  for (const c of ph) { const m = month(c); if (groups.at(-1)?.[0] !== m) groups.push([m, []]); groups.at(-1)[1].push(c); }
  return h('div.rm2-files', groups.map(([m, cs]) => [h('p.rm-fmon', m, h('span', String(cs.length))),
    h('div.rm-fgrid', cs.map(c => photoInto(h('button.rm-fph', { type: 'button', 'data-card': c.id, 'aria-label': c.title + tr` · ดูเต็มจอ`, onclick: () => openPhoto(c.photo) }), c.photo)))]));
}

/* ---- 0.54 งานใหม่ที่ฉันยังไม่ได้ดู (เพื่อนเพิ่มใน 7 วัน) → ▶ ดูทีละชิ้น ---- */
const NEWSEEN = 'sabaii.rmnew';
const newSeen = () => { try { return JSON.parse(localStorage.getItem(NEWSEEN) || '{}'); } catch { return {}; } };
/** งานที่เพื่อนโพสต์ใน 7 วัน ที่ฉันยังไม่ส่ง (เก่า → ใหม่) = เนื้อของวงสตอรี่ */
function recentCards(v) {
  return v.cards.filter(c => stateOf(c) === 'live' && !c.mine && c.status !== 'done' && !beforeMe(c) && !gone(c)
    && c.created_at && Date.now() - Date.parse(c.created_at) < 7 * 864e5)
    .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
}
function markNewSeen(room, ids) {
  const all = newSeen(), keep = new Set(rm.view?.cards.map(c => c.id) || []);
  all[room] = [...new Set([...(all[room] || []).filter(id => keep.has(id)), ...ids])];
  try { localStorage.setItem(NEWSEEN, JSON.stringify(all)); } catch {}
}

/** 0.66 ปุ่มหลักของห้องปุ่มเดียว: ＋ โพสต์งานให้ห้อง (ไม่มีอ่านด้วยกันแล้ว · ไม่มีแชทตั้งแต่ 0.55) */
function quickRow(deep) {
  const muted = !!rm.view.room.muted_until;
  const info = chatInfo(), n = info?.unread || 0; // 0.68 แชทของห้องเปิดได้จากหน้าห้อง (เจ้าของ: "ให้มีหน้าแชทด้วยสิ")
  return h('div.rm-quick.rm2-acts.two', { style: deep ? { '--tdeep': deep } : {} },
    h('button.rm-q.chat' + (n ? '.new' : ''), { type: 'button', id: 'ch-open', onclick: () => openChat(), 'aria-label': tr`แชทของห้อง${n ? tr` · ยังไม่อ่าน ${n}` : ''}` },
      h('span.rm-qi', { html: ic('chat') }), h('b', tr`แชท`), n ? h('b.ch-badge' + (info?.at ? '.at' : ''), { 'aria-hidden': 'true' }, n > 99 ? '99+' : String(n)) : ''),
    h('button.rm-q.rm-add' + (muted ? '.off' : ''), { type: 'button', onclick: () => muted ? toast(tr`ถูกปิดสิทธิ์เพิ่มการ์ดอยู่`) : addPick(), 'aria-label': kindOf() === 'club' ? tr`เพิ่มงานหรือนัด` : tr`โพสต์งาน · เพิ่มการ์ด` },
      h('span.rm-qi', { html: ic('plus') }), h('b', kindOf() === 'club' ? tr`โพสต์งานหรือนัด` : tr`โพสต์งานให้ห้อง`)));
}
const CHAT_IC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4A2.5 2.5 0 0 1 4 13.5z"/><path d="M8.5 8.5h7M8.5 11.5h4.5"/></svg>';

/** 0.66.1 ยังไม่มีห้อง = รูปงานจริง 3 ใบซ้อนกัน + หัวข้อ + สแกน/รหัส หรือสร้างห้อง · ไม่มีคำอธิบายเล็ก (เจ้าของ: "ยังดูai … ลดคำอธิบายเล็กๆ") (เจ้าของ: "หน้านี้ตอนเริ่มไม่มีห้อง … สวยกว่า")
 *  รูปตัวอย่างไม่แต่งสี · ลิงก์ชวนจาก LINE เข้าห้องเองอยู่แล้ว (join link) */
function emptyState() {
  const pic = n => h('img', { src: `assets/room/${n}.webp`, alt: '', loading: 'eager', decoding: 'async' });
  return [h('section.rm-join0',
    h('div.rm-j0pics', { 'aria-hidden': 'true' }, h('span.l', pic('sheet')), h('span.r', pic('math')), h('span.c', pic('chalk'))),
    h('h2', tr`คนเดียวจด`, h('br'), tr`ทั้งห้องได้งาน`),
    rm.err ? h('p.rm-err', rm.err) : '',
    h('div.rm-j0btns', h('button.btn.rm-j0go', { type: 'button', id: 'rm-join0', onclick: () => joinSheet() }, tr`เข้าห้อง`),
    h('button.btn.rm-j0new', { type: 'button', id: 'rm-create0', onclick: createSheet }, tr`สร้างห้องใหม่`)))]; // rm-j0btns = ทัวร์ส่องสองปุ่มนี้
}

/* ---------------------------------------------------------------- กล่องต่าง ๆ */
function createSheet() {
  let kind = 'class';
  const inp = h('input.field', { id: 'rm-name', maxlength: 40, placeholder: KINDS.class.ph, 'aria-label': tr`ชื่อห้อง`, autocomplete: 'off' });
  const types = h('div.rm-types', { role: 'radiogroup', 'aria-label': tr`ห้องนี้ใช้ทำอะไร` }, Object.entries(KINDS).map(([k, t]) =>
    h('button.rm-type', { type: 'button', role: 'radio', 'data-kind': k, 'aria-checked': String(k === kind), onclick: e => {
      kind = k; inp.placeholder = t.ph;
      types.querySelectorAll('button').forEach(b => b.setAttribute('aria-checked', String(b === e.currentTarget)));
    } }, h('i.ci', { style: { '--c': t.bg }, html: ic(t.icon) }), h('span', h('b', t.label), h('small', t.tip)))));
  const nameOk = inlineCheck(inp, v => v.trim() ? '' : tr`ตั้งชื่อห้องก่อน`);
  const go = async () => {
    if (!nameOk.ok()) return;
    const r = await call('room_create', { p_name: inp.value.trim(), p_kind: kind });
    if (!r) return;
    closeModal(); await exitSettings(); rm.lane = 'todo'; await pickRoom(r.id); await toRoomPage(); inviteSheet(r);
  };
  inp.onkeydown = e => { if (e.key === 'Enter') go(); };
  openModal({ title: tr`สร้างห้อง`, body: h('div', h('p.rm-grp', tr`ห้องนี้ใช้ทำอะไร`), types, floatLabel(inp, tr`ชื่อห้อง`), nameOk.err, counter(inp)), foot: h('button.btn.primary', { id: 'rm-create-go', onclick: go }, tr`สร้างห้อง`) });
}
async function joinRoom(code) {
  const r = await call('room_join', { p_code: code });
  if (!r) return false;
  closeModal(); await exitSettings(); toast(tr`เข้าห้อง ${r.name} แล้ว`); rm.lane = 'todo'; rm.offer = r.id; pickRoom(r.id); toRoomPage();
  return true;
}
function joinSheet(pre = '') {
  const inp = h('input.field.rm-code-in', { id: 'rm-code', value: pre, maxlength: 6, placeholder: tr`รหัส 6 ตัว`, 'aria-label': tr`รหัสห้อง`, autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false',
    oninput: e => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); } });
  const codeOk = inlineCheck(inp, v => v.length === 6 ? '' : tr`รหัสห้องมี 6 ตัว ตอนนี้ใส่ ${v.length} ตัว`);
  const go = () => { if (codeOk.ok()) joinRoom(inp.value); };
  inp.onkeydown = e => { if (e.key === 'Enter') go(); };
  openModal({ title: pre ? tr`เข้าห้องที่เพื่อนชวน` : tr`เข้าห้องด้วยรหัส`, body: h('div', floatLabel(inp, tr`รหัส 6 ตัว`, 'mid'), codeOk.err, pre ? '' : h('p.muted', tr`ขอรหัสจากเพื่อนในห้อง หรือสแกนคิวอาร์`)), foot: h('button.btn.primary', { id: 'rm-join-go', onclick: go }, tr`เข้าห้อง`) });
  if (!pre) setTimeout(() => inp.focus(), 300);
}
function inviteSheet(room = rm.view?.room) {
  if (!room?.code) return;
  // 0.36 คิวอาร์ของห้อง: เพื่อนเปิดกล้องมือถือสแกน → เปิดแอปพร้อมกล่อง "เข้าห้อง" (ยังไม่ได้เข้าระบบ = เข้าระบบก่อน แล้วกล่องขึ้นต่อเอง)
  // 0.42 เต็มจอแบบการ์ดโปรไฟล์: สีคิวอาร์ + พื้นตามธีมห้อง · ไอคอนห้องกลางคิวอาร์ · แชร์เป็นรูปได้
  const link = joinLink(room.code, room.name), msg = tr`การบ้านกับวันสอบของ ${room.name} จดรวมไว้ที่นี่ กดลิงก์นี้เข้าห้องได้เลย\n${link}\n(หรือใส่รหัส ${room.code})`;
  const here = rm.view?.room.id === room.id;
  return qrSheet(here ? rm.view.room : room, { plain: true, link, qr: joinLink(room.code), msg, photoUrl: themePhoto, warm: p => warmPhoto(p), members: here ? rm.view.members.length : room.members || 1,
    canEdit: here && isHead(), decorate: () => decorSheet() });
}
const themePhoto = p => photos.get(p + '#s') || photos.get(p) || '';
/** 0.42 ตกแต่งห้อง (หัวห้องเท่านั้น) — แถบบนของห้อง + สีคิวอาร์ */
const uploadRoomPic = async (room, blob, small) => { const p = await cloud().uploadRoomPhoto(room.id, blob, small); const u = URL.createObjectURL(blob); photos.set(p, u); photos.set(p + '#s', u); return p; };
/** บันทึกหน้าตาห้อง (โลโก้ · พื้นหลัง · อีโมจิ) แล้วทุกหน้าที่โชว์ห้องนี้เปลี่ยนตาม */
async function saveTheme(room, { preset, photo, logo, emoji }) {
  const t = await call('room_set_theme', { p_room: room.id, p_preset: preset, p_photo: photo, p_logo: logo, p_emoji: emoji });
  if (!t) return false;
  const th = typeof t === 'object' ? t : { p: preset, photo, logo, emoji };
  if (rm.view?.room.id === room.id) rm.view.room.theme = th;
  const mine = rm.rooms?.find(r => r.id === room.id); if (mine) mine.theme = th;
  rerender(); load(true); return true;
}
function decorSheet(room = rm.view?.room) {
  if (!room || !isHead()) return;
  themeSheet(room, { photoUrl: themePhoto, warm: p => warmPhoto(p),
    faces: rm.view?.room.id === room.id ? rm.view.members.slice(0, 5).map(m => m.avatar || '') : [],
    upload: (blob, small) => uploadRoomPic(room, blob, small),
    save: st => saveTheme(room, st) });
}
/** 0.53.23 โปรไฟล์กลุ่ม (เจ้าของ: "ให้โลโก้เป็นปุ่ม และสร้างที่เปลี่ยนโปรไฟล์กลุ่มได้") — แบบหน้ารายละเอียดกลุ่มในแอปแชท
 *  รูปกลุ่มใหญ่ · ชื่อ · ประเภท/จำนวนคน · หัวห้องแตะรูปเพื่อเปลี่ยน / เปลี่ยนชื่อ / ตกแต่งแถบบน · ทุกคน: แชท คิวอาร์ สมาชิก ตั้งค่า
 *  เปิดได้จากโลโก้ในหน้าห้อง และจากหัวแชท */
function groupSheet() {
  const v = rm.view; if (!v) return;
  const room = v.room, head = isHead(), lk = lookOf(room), then = fn => () => { closeModal(); setTimeout(fn, 320); };
  const av = h('div.gp-av');
  const paintAv = (busyNow = false) => put(av,
    roomLogo(room, themePhoto, 'span.rlogo.gp-logo'),
    head ? h('i.gp-cam', { 'aria-hidden': 'true', html: ic('camera') }) : '',
    busyNow ? h('span.gp-busy', { 'aria-hidden': 'true' }, dots()) : '');
  const changePhoto = async () => {
    const file = await pickImage(); if (!file) return;
    // 0.53.71 ปรับรูปก่อนใช้ (ลาก ซูม หมุน) แบบตั้งรูปโปรไฟล์ · ยกเลิก = ไม่เปลี่ยน
    let pic; try { pic = await (await import('./crop.js')).cropSquare(file, { title: tr`ปรับรูปกลุ่ม` }); } catch (e) { return toast(e.message || tr`เปิดรูปนี้ไม่ได้`); }
    if (!pic) return;
    paintAv(true); avBtn.disabled = true;
    try {
      const path = await uploadRoomPic(room, pic.blob, pic.small);
      if (await saveTheme(room, { preset: lk.id, photo: lk.photo || null, logo: path, emoji: room.theme?.emoji || null })) toast(tr`เปลี่ยนรูปกลุ่มแล้ว · ทุกคนในห้องเห็น`);
    } catch (e) { toast(e.offline ? tr`ต่อเน็ตก่อนนะ` : e.message || tr`อัปโหลดรูปไม่สำเร็จ`); }
    avBtn.disabled = false; paintAv();
  };
  const removePhoto = async () => { if (await saveTheme(room, { preset: lk.id, photo: lk.photo || null, logo: null, emoji: room.theme?.emoji || null })) { toast(tr`เอารูปกลุ่มออกแล้ว`); closeModal(); } };
  const avBtn = head ? h('button.gp-avbtn', { type: 'button', 'aria-label': tr`เปลี่ยนรูปกลุ่ม`, onclick: changePhoto }, av) : h('div.gp-avbtn', av);
  paintAv();
  const act = (icon, label, fn) => h('button.gp-act', { type: 'button', onclick: fn }, h('span', { html: ic(icon) }), h('small', label));
  openModal({ title: tr`โปรไฟล์กลุ่ม`, label: tr`โปรไฟล์กลุ่ม ` + room.name, body: h('div.gp',
    avBtn,
    head ? h('div.gp-photo', h('button.linkbtn', { type: 'button', onclick: changePhoto }, lk.logo ? tr`เปลี่ยนรูปกลุ่ม` : tr`ใส่รูปกลุ่ม`), lk.logo ? h('button.linkbtn.gp-rm', { type: 'button', onclick: removePhoto }, tr`เอารูปออก`) : '') : '',
    h('div.gp-name', h('h2', room.name), head ? h('button.gp-edit', { type: 'button', 'aria-label': tr`เปลี่ยนชื่อกลุ่ม`, onclick: then(renameSheet), html: ic('edit') }) : ''),
    h('p.gp-sub', icon(KINDS[kindOf(room)].icon), tr` ${KINDS[kindOf(room)].label} · ${v.members.length} คน`),
    h('div.gp-acts',
      act('qr', tr`คิวอาร์`, then(() => inviteSheet())),
      act('users', tr`สมาชิก`, then(membersSheet)),
      head ? act('palette', tr`ตกแต่ง`, then(() => decorSheet())) : act('gear', tr`ตั้งค่า`, then(() => settingsSheet()))),
    h('button.gp-members', { type: 'button', onclick: then(membersSheet) },
      h('span.gp-faces', { 'aria-hidden': 'true' }, v.members.slice(0, 6).map(m => face(m, 34, false))),
      h('span', tr`ดูสมาชิกทั้ง ${v.members.length} คน`), h('span.chev', { html: ic('right') }))) });
}
// แอปจริงอยู่ที่ /app/ · 0.41.3 ?openExternalBrowser=1 = กดจากแชท LINE แล้วเปิดใน Chrome/Safari (ในหน้าของ LINE เข้าด้วย Google ไม่ได้) · แอปลบ ?… ออกเอง
// 0.99.94 &room=ชื่อห้อง = หน้าเข้าสู่ระบบบอกเพื่อนได้ว่าชวนเข้าห้องไหน · ชื่อยาวเกินไม่ใส่ · คิวอาร์ใช้ลิงก์ไม่มีชื่อ (ไม่งั้นถี่จนสแกนยาก)
const joinLink = (code, name = '') => { const n = encodeURIComponent(name.trim()); return location.origin + location.pathname + '?openExternalBrowser=1' + (n && n.length <= 72 ? '&room=' + n : '') + '#/join/' + code; };
/** 0.36 เปิดจากคิวอาร์/ลิงก์ชวน (main.js เก็บรหัสไว้ตั้งแต่ก่อนเข้าระบบ) → อยู่ห้องนั้นแล้ว = เปิดห้อง · ยังไม่อยู่ = กล่องเข้าห้องที่ใส่รหัสให้แล้ว */
function joinPending() {
  // 0.41.3 เพื่อนใหม่ยังทำแบบสอบถามครั้งแรกอยู่ → ยังไม่หยิบรหัส (เดิมกล่องเปิดซ่อนใต้แบบสอบถาม แล้วหายตอนทำจบ = ไม่ได้เข้าห้อง)
  //   0.41 แบบสอบถามขึ้นช้าได้ (รอดูว่าบัญชีเคยทำแล้วไหม) → ยังไม่ onboarded = รอ (main.js/onboard.js ส่ง sabaii:onboarded มาเรียกใหม่)
  if (!S().prefs.onboarded || document.querySelector('#onboard:not(.out)')) return;
  let code = null, agreed = false; try { code = localStorage.getItem('sabaii-join'); agreed = !!code && localStorage.getItem('sabaii-join-ok') === code; for (const k of ['sabaii-join', 'sabaii-join-ok', 'sabaii-join-name']) localStorage.removeItem(k); } catch {}
  if (!code || !/^[A-Z0-9]{6}$/.test(code)) return;
  const have = rm.rooms?.find(r => r.code === code);
  if (have) { toast(tr`อยู่ในห้อง ${have.name} แล้ว`); if (have.id !== rm.cur) pickRoom(have.id); return; }
  if (agreed) return void joinRoom(code).then(ok => ok || joinSheet(code)); // กดเข้าสู่ระบบจากหน้าที่บอกว่าเพื่อนชวน = ตกลงแล้ว · เข้าไม่ได้ (เน็ตหลุด รหัสเปลี่ยน) = กล่องเดิมให้ลองใหม่
  setTimeout(() => joinSheet(code), 200);
}
/** 0.36 ตั้งค่าห้อง · 0.51 เป็นหน้าเต็ม #/room/set (เจ้าของเลือกแบบ A, 6 ธ.ค.: "ตั้งค่าห้องยังใช้งานยากอยู่มากๆ")
 *  เดิมแผ่นเดียวยาว แจ้งเตือนกินครึ่งบน ของหัวห้องอยู่ล่าง แตะแล้วปิด-เปิดแผ่นใหม่ซ้อน · ตอนนี้: หัวห้อง (โลโก้ ชื่อ) → ปุ่มลัด 4 ปุ่ม
 *  → ของฉัน (แจ้งเตือนแถวเดียว · พักห้อง) → ห้อง (เฉพาะหัวห้อง: ชื่อ ประเภท รหัส) → ห้องอื่น → ออกจากห้อง · ย้อนกลับ = กลับห้อง */
function settingsSheet() { if (!rm.view?.room) return; history.pushState({ rmset: 1 }, '', '#/room/set'); dispatchEvent(new HashChangeEvent('hashchange')); }
const inSettings = () => /^#\/?room\/set$/.test(location.hash);
/** ออกจากหน้าตั้งค่ากลับห้อง · รอกล่องที่เพิ่งปิดถอยประวัติของมันก่อน (ไม่งั้นถอยซ้อนกันมั่ว) แล้วรอจนกลับถึงห้องจริง */
async function exitSettings() {
  if (!inSettings()) return;
  for (let i = 0; i < 10 && history.state?.modal; i++) await new Promise(r => setTimeout(r, 50));
  if (!inSettings()) return;
  const got = new Promise(r => { addEventListener('hashchange', r, { once: true }); setTimeout(r, 600); });
  if (history.state?.rmset) history.back(); else location.hash = '#/room';
  await got;
}
const NOTIFY_SHORT = { all: tr`ทุกอย่าง`, near: tr`ใกล้ส่ง`, off: trc('off', 'ปิด') }, CHAT_SHORT = { all: tr`ทุกข้อความ`, mention: tr`เรียกฉัน`, off: trc('off', 'ปิด') };
function settingsView(root) {
  const v = rm.view, room = v?.room;
  const back = exitSettings;
  if (!room) return put(root, h('div.phead', h('button.rs-back', { 'aria-label': tr`กลับ`, onclick: back, html: ic('left') }), h('h1', tr`ตั้งค่าห้อง`)), h('p.muted', { role: 'status' }, rm.err || tr`กำลังเปิดห้อง…`));
  const head = isHead(), cp = coverProps(room, ''), role = myRole();
  const snoozed = room.my_snooze && new Date(room.my_snooze) > new Date();
  const row = (name, title, sub, val, on, attrs = {}) => h('button.rs-it', { type: 'button', onclick: on, ...attrs },
    h('span.rs-i', { 'aria-hidden': 'true', html: ic(name) }), h('span.rs-tx', h('b', title), sub ? h('small', sub) : ''), val ?? h('span.rs-v'));
  const tile = (name, label, on, id) => h('button.rs-tile', { type: 'button', onclick: on, id }, h('i', { 'aria-hidden': 'true', html: ic(name) }), label);
  const snooze = async e => {
    const min = snoozed ? 0 : untilMorning();
    // 0.53.63 เลื่อนปุ่มสลับก่อน (ปุ่มเดิมยังอยู่ = เห็นอนิเมชัน) · รอให้เลื่อนจบก่อนวาดหน้าใหม่ · ส่งไม่ผ่าน = เลื่อนกลับ
    const btn = e?.currentTarget, sw = btn?.querySelector('.rs-sw');
    const flip = on => { sw?.classList.toggle('on', on); btn?.setAttribute('aria-checked', String(on)); };
    flip(!snoozed);
    const settle = new Promise(r => setTimeout(r, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 320));
    const until = await call('room_snooze', { p_room: room.id, p_minutes: min }, min ? null : tr`เปิดแจ้งเตือนห้องนี้แล้ว`);
    await settle;
    if (until === null) return flip(!!snoozed);
    room.my_snooze = min ? until : null; if (min) toast(tr`พักห้องนี้ถึง ${hhmm(until)} · ไม่เด้งอะไรเลย`);
    rerender();
  };
  paint(root, 'set ' + room.id,
    h('header.rs-hd' + cp.cls, { style: cp.style },
      h('div.rs-bar', h('button.rs-back', { type: 'button', 'aria-label': tr`กลับไปห้อง`, onclick: back, html: ic('left') }), h('h1', tr`ตั้งค่าห้อง`)),
      h('div.rs-logo', roomLogo(room, themePhoto, 'button.rlogo.rs-lg', { type: 'button', onclick: () => head ? decorSheet() : inviteSheet(), 'aria-label': head ? tr`เปลี่ยนโลโก้ห้อง` : tr`คิวอาร์ของห้อง` }),
        head ? h('span.rs-pen', { 'aria-hidden': 'true', html: ic('edit') }) : ''),
      head ? h('button.rs-name', { type: 'button', onclick: renameSheet, 'aria-label': tr`เปลี่ยนชื่อห้อง ` + room.name }, room.name) : h('h2.rs-name', room.name),
      h('p.rs-sub', icon(KINDS[kindOf()].icon), tr` ${KINDS[kindOf()].label} · ${v.members.length} คน`, role !== 'member' ? h('span.rm-headtag.rt-' + role, icon(ROLES[role][0]), ' ' + ROLES[role][1]) : '')),
    h('div.rs-tiles' + (head ? '' : '.three'),
      tile('bell', tr`แจ้งเตือน`, notifySheet, 'rs-t-notify'),
      tile('users', tr`สมาชิก`, membersSheet, 'rs-t-members'),
      head ? tile('palette', tr`ตกแต่ง`, () => decorSheet(), 'rm-decor') : '',
      tile('qr', tr`แชร์ QR`, () => inviteSheet(), 'rs-t-qr')),
    h('p.rs-grp', tr`ของฉัน`),
    h('div.rs-list',
      row('bell', tr`แจ้งเตือนห้องนี้`, tr`งาน: ${NOTIFY_SHORT[room.my_notify || 'all']} · แชท: ${CHAT_SHORT[room.my_chat_notify || 'mention']}`, null, notifySheet, { id: 'rs-notify' }),
      row('moon', tr`พักห้องนี้`, snoozed ? tr`ไม่เด้งอะไรเลยถึง ${hhmm(room.my_snooze)}` : tr`ไม่เด้งอะไรเลยถึง 7 โมงเช้า`, h('span.rs-sw' + (snoozed ? '.on' : '')), snooze,
        { id: 'rs-snooze', role: 'switch', 'aria-checked': String(!!snoozed) }),
      room.classroom && (room.classroom.length || kindOf() === 'class') && classroomReady() ? row('school', tr`ผูกห้องกับ Classroom`, tr`ครูสั่งงาน การ์ดขึ้นห้องเอง`, room.classroom.length ? h('span.rs-v', tr`${room.classroom.length} วิชา`) : null, coursesSheet, { id: 'rs-gc' }) : ''),
    head ? [h('p.rs-grp', tr`ห้อง · เฉพาะหัวห้อง`), h('div.rs-list',
      row('edit', tr`ชื่อห้อง`, null, h('span.rs-v', room.name), renameSheet, { id: 'rs-rename' }),
      row('grid', tr`ประเภท`, null, h('span.rs-v', KINDS[kindOf()].label), kindSheet, { id: 'rs-kind' }),
      row('lock', tr`รหัสเชิญ`, tr`แตะเพื่อเปลี่ยน`, h('span.rs-code', { 'aria-label': tr`รหัส ` + room.code.split('').join(' ') }, room.code.split('').map(c => h('span', c))), resetCode, { id: 'rs-code' }))]
      : role === 'mod' ? [h('p.rs-grp', tr`ดูแลห้อง`), h('div.rs-list', row('shield', tr`สมาชิกและยศ`, null, null, membersSheet))] : '',
    h('p.rs-grp', tr`ห้องอื่น`),
    h('div.rs-list', row('plus', tr`เข้าห้องอื่น / สร้างห้องใหม่`, tr`${rm.rooms?.length || 1}/10 ห้อง`, null, addRoomSheet, { id: 'rs-add' })),
    h('div.rs-list.rs-out', row('logout', h('span.danger', tr`ออกจากห้องนี้`), null, '', leave, { id: 'rs-leave' })));
}
/** 0.32 แจ้งเตือนของห้องนี้ (ของฉันคนเดียว) · 0.40 + แชท · พักห้องนี้ · บอกว่ากันปั่นยังไง (เจ้าของ: "กลัวคนมาปั่น ต้องปิดได้") */
const NOTIFY = [['all', tr`ทุกอย่าง`], ['near', tr`ใกล้ส่ง`], ['off', trc('off', 'ปิด')]];
const NOTIFY_TIP = { all: tr`งานใหม่ · งานที่ให้คุณ · คืนก่อนส่ง`, near: tr`คืนก่อนส่ง เฉพาะงานที่ยังไม่เสร็จ`, off: tr`ไม่เตือนเรื่องงาน` };
const CHAT_NOTIFY = [['all', tr`ทุกข้อความ`], ['mention', tr`เรียกฉัน`], ['off', trc('off', 'ปิด')]];
const CHAT_TIP = { all: tr`ไม่เกิน 1 ครั้ง / 10 นาที`, mention: tr`มีคน @ ตอบเรา หรือมีประกาศ`, off: tr`ไม่เด้ง · ยังเห็นเลขแดงในแอป` };
const hhmm = t => new Date(t).toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' });
/** นาทีจากตอนนี้ถึง 07:00 เช้าวันถัดไป (หลังเที่ยงคืนแล้ว = 07:00 วันนี้) */
const untilMorning = (now = new Date()) => { const t = new Date(now); t.setHours(7, 0, 0, 0); if (t <= now) t.setDate(t.getDate() + 1); return Math.ceil((t - now) / 60e3); };
function segOf(cls, opts, cur, label, pick) {
  // 0.53.34 เม็ดเลื่อนไปปุ่มใหม่ทันทีที่แตะ (ไม่ต้องรอเซิร์ฟเวอร์) · บันทึกไม่สำเร็จ = เลื่อนกลับที่เดิม
  const set = b => seg.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  const seg = h('div.rm-seg.' + cls, { role: 'group', 'aria-label': label }, opts.map(([k, txt]) => h('button', { 'data-n': k, 'aria-pressed': String(cur === k), onclick: async e => {
    const btn = e.currentTarget; if (btn.getAttribute('aria-pressed') === 'true') return;
    const prev = seg.querySelector('button[aria-pressed="true"]');
    set(btn);
    if (!await pick(k)) set(prev);
  } }, txt)));
  return seg;
}
function notifyBox(room) {
  const r = rm.view.room, box = h('div.rm-nbox.enter');
  setTimeout(() => box.classList.remove('enter'), 900); // 0.53.34 เปิดกล่องครั้งแรก = ทยอยโผล่ทีละแถว (วาดใหม่ทีหลังไม่เล่นซ้ำ)
  const swapTip = (el, text) => { el.textContent = text; el.classList.remove('tip-in'); void el.offsetWidth; el.classList.add('tip-in'); };
  const sync = (k, v) => { r[k] = v; };
  const paint = () => {
    const tip = h('p.rm-tip', NOTIFY_TIP[r.my_notify || 'all']), ctip = h('p.rm-tip', CHAT_TIP[r.my_chat_notify || 'mention']);
    const snoozed = r.my_snooze && new Date(r.my_snooze) > new Date();
    const snooze = async min => {
      const until = await call('room_snooze', { p_room: room.id, p_minutes: min }, min ? null : tr`เปิดแจ้งเตือนห้องนี้แล้ว`);
      if (until === null) return;
      sync('my_snooze', min ? until : null); if (min) toast(tr`พักเตือนถึง ${hhmm(until)}`);
      paint(); bellSync();
    };
    put(box,
      deviceOff ? h('div.rm-noff', h('span', tr`เครื่องนี้ยังไม่ได้เปิดแจ้งเตือน`), h('button.btn.primary.sm', { id: 'rm-noff', onclick: async () => {
        try { const m = await import('./notify.js'); await m.enable(); deviceOff = false; toast(tr`เปิดการแจ้งเตือนแล้ว`); paint(); }
        catch (e) { toast(e.offline ? tr`ต้องต่อเน็ตก่อนจึงจะเปิดได้` : e.message); }
      } }, trc('act', 'เปิด'))) : '',
      snoozed ? h('div.rm-snz.on', h('span', tr`พักเตือนถึง ${hhmm(r.my_snooze)}`), h('button.linkbtn', { id: 'rm-unsnooze', onclick: () => snooze(0) }, tr`เลิกพัก`)) : '',
      h('p.rm-grp', tr`เตือนงาน`),
      segOf('rm-notify', NOTIFY, r.my_notify || 'all', tr`แจ้งเตือนงานของห้องนี้`, async k => {
        if (!await call('room_notify_set', { p_room: room.id, p_level: k })) return false;
        sync('my_notify', k); const x = rm.rooms?.find(x => x.id === room.id); if (x) x.notify = k; swapTip(tip, NOTIFY_TIP[k]); return true;
      }), tip,
      h('p.rm-grp', tr`เตือนแชท`),
      segOf('rm-cnotify', CHAT_NOTIFY, r.my_chat_notify || 'mention', tr`แจ้งเตือนแชทของห้องนี้`, async k => {
        if (!await call('room_chat_notify_set', { p_room: room.id, p_level: k })) return false;
        sync('my_chat_notify', k); swapTip(ctip, CHAT_TIP[k]); bellSync(); return true;
      }), ctip,
      snoozed ? '' : h('div.rm-snz', h('span', tr`พักเตือน`),
        h('button.rm-snzb', { id: 'rm-snz1', onclick: () => snooze(60) }, tr`1 ชม.`),
        h('button.rm-snzb', { id: 'rm-snz2', onclick: () => snooze(untilMorning()) }, tr`ถึงเช้า`)),
      h('details.rm-safe', h('summary', tr`กันคนมาปั่นยังไง`), h('ul',
        h('li', tr`แจ้งเตือนไม่โชว์ข้อความแชท บอกแค่ใครเรียก`),
        h('li', tr`ห้องละไม่เกิน 1 เด้ง / 10 นาที`),
        h('li', tr`22:00–07:00 ไม่เด้ง`),
        h('li', tr`ถ้าลบภายใน 1 นาทีจะไม่เด้ง`),
        h('li', tr`@ ได้ไม่เกิน 10 คนต่อข้อความ`))));
  };
  let deviceOff = false;
  import('./notify.js').then(m => { if (!m.notifyOn() && m.support() === 'ok') { deviceOff = true; paint(); } }).catch(() => {});
  paint();
  return box;
}
function bellSync() {
  const b = document.getElementById('ch-bell'); if (!b) return;
  const st = chatBell(), was = b.classList.contains('off'); b.innerHTML = ic('bell'); b.classList.toggle('off', st !== 'on');
  if (was !== (st !== 'on')) { b.classList.remove('swap'); void b.offsetWidth; b.classList.add('swap'); } // 0.53.37 เปลี่ยนสถานะ = ไอคอนจางเข้าใหม่
}
/** 0.40 กระดิ่งในแชท → ตั้งแจ้งเตือนของห้องนี้ตรงนั้นเลย */
export function notifySheet() {
  const room = rm.view?.room; if (!room) return;
  openModal({ title: tr`แจ้งเตือนของห้องนี้`, body: h('div.rm-invitebox', h('p.muted', icon(KINDS[kindOf(room)].icon), tr` ${room.name} · ตั้งของคุณคนเดียว`), notifyBox(room)), onClose: () => setTimeout(rerender, 0) });
}
/** สถานะกระดิ่งของห้องนี้ (ไว้โชว์ในหัวแชท) */
export function chatBell() {
  const r = rm.view?.room; if (!r) return 'on';
  if (r.my_snooze && new Date(r.my_snooze) > new Date()) return 'snooze';
  return r.my_chat_notify === 'off' ? 'off' : 'on';
}
function kindSheet() {
  const room = rm.view?.room; if (!room) return;
  openModal({ title: tr`ประเภทห้อง`, body: h('div.rm-types', Object.entries(KINDS).map(([k, t]) => h('button.rm-type', { type: 'button', role: 'radio', 'aria-checked': String(k === kindOf()), onclick: async () => {
    closeModal(); if (k === kindOf()) return;
    if (await call('room_set_kind', { p_room: room.id, p_kind: k }, tr`เปลี่ยนเป็น${t.label}แล้ว`)) { live?.cardsChanged(); rm.at = 0; load(true); }
  } }, h('i.ci', { style: { '--c': t.bg }, html: ic(t.icon) }), h('span', h('b', t.label), h('small', t.tip))))) });
}
function renameSheet() {
  const room = rm.view?.room; if (!room) return;
  const inp = h('input.field', { id: 'rm-rename', maxlength: 40, value: room.name, 'aria-label': tr`ชื่อห้อง`, autocomplete: 'off' });
  const nameOk = inlineCheck(inp, v => v.trim() ? '' : tr`ต้องมีชื่อห้อง`);
  const go = async () => { if (!nameOk.ok()) return; if (await call('room_rename', { p_room: room.id, p_name: inp.value.trim() }, tr`เปลี่ยนชื่อห้องแล้ว`)) { closeModal(); live?.cardsChanged(); load(true); } };
  inp.onkeydown = e => { if (e.key === 'Enter') go(); };
  openModal({ title: tr`เปลี่ยนชื่อห้อง`, body: h('div', floatLabel(inp, tr`ชื่อห้อง`), nameOk.err, counter(inp)), foot: h('button.btn.primary', { id: 'rm-rename-go', onclick: go }, tr`บันทึก`) });
  setTimeout(() => inp.select(), 300);
}
async function resetCode() {
  const room = rm.view?.room; if (!room) return;
  closeModal();
  if (!await confirmBox({ title: tr`เปลี่ยนรหัสเชิญ?`, body: tr`รหัสเดิมจะใช้เข้าห้องไม่ได้แล้ว แต่คนที่อยู่ในห้องยังอยู่เหมือนเดิม`, ok: tr`เปลี่ยนรหัส` })) return;
  const code = await call('room_code_reset', { p_room: room.id }, tr`ได้รหัสใหม่แล้ว`);
  if (code) { room.code = code; inviteSheet(room); load(true); }
}
/** หัวห้อง/ผู้ดูแล: แตะ ⋯ ที่สมาชิก → ยศ · ปิดสิทธิ์เพิ่มการ์ด · เอาออก · (หัวห้อง) ตั้งเป็นหัวห้อง */
function memberActions(m) {
  const room = rm.view?.room; if (!room) return;
  const head = myRole() === 'head', after = () => { live?.cardsChanged(); load(true); };
  const roles = (head ? ['mod', 'scribe', 'member'] : ['scribe', 'member']);
  const setRole = async r => { closeModal(); if (await call('room_set_role', { p_room: room.id, p_user: m.id, p_role: r }, r === 'member' ? tr`${m.name} เป็นสมาชิกแล้ว` : tr`${m.name} เป็น${ROLES[r][1]}แล้ว`)) after(); };
  const mute = async d => { closeModal(); if (await call('room_mute', { p_room: room.id, p_user: m.id, p_days: d }, d ? tr`ปิดสิทธิ์โพสต์ของ ${m.name} ${d} วัน (การ์ด + แชท)` : tr`เปิดสิทธิ์ให้ ${m.name} แล้ว`)) after(); };
  closeModal();
  setTimeout(() => openModal({ title: m.name, label: tr`จัดการสมาชิก`, body: h('div.rm-act',
    h('p.rm-meta', face(m, 44, false), h('span', h('b.rn-' + roleOf(m), m.name), h('small', [ROLES[roleOf(m)][1], m.username ? '@' + m.username : '', m.muted ? tr`ปิดสิทธิ์อยู่` : ''].filter(Boolean).join(' · ')))),
    h('p.rm-grp', tr`ยศ`),
    h('div.rm-seg.rm-roles', { role: 'group', 'aria-label': tr`ยศ` }, roles.map(r => h('button', { id: 'rm-role-' + r, 'aria-pressed': String(roleOf(m) === r), onclick: () => roleOf(m) !== r && setRole(r) }, icon(ROLES[r][0]), (ROLES[r][0] ? ' ' : '') + ROLES[r][1]))),
    h('p.rm-tip', ROLE_TIPS[roleOf(m) === 'head' ? 'head' : roleOf(m)]),
    ['scribe', 'member'].includes(roleOf(m)) ? [h('p.rm-grp', tr`ปิดสิทธิ์โพสต์ (การ์ด + แชท)`), m.muted
      ? h('button.btn.ghost', { id: 'rm-unmute', onclick: () => mute(0) }, tr`เปิดสิทธิ์คืน`)
      : h('div.row2', h('button.btn.ghost', { id: 'rm-mute-1', onclick: () => mute(1) }, tr`1 วัน`), h('button.btn.ghost', { id: 'rm-mute-7', onclick: () => mute(7) }, tr`7 วัน`))] : '',
    h('div.rm-sheet-actions',
      head ? h('button.btn.ghost', { id: 'rm-make-head', onclick: async () => {
        closeModal();
        if (!await confirmBox({ title: tr`ให้ ${m.name} เป็นหัวห้อง?`, body: tr`คุณจะเป็นสมาชิกธรรมดา · หัวห้องคนใหม่จัดการห้องแทน`, ok: tr`ตั้งเป็นหัวห้อง` })) return;
        if (await call('room_head_transfer', { p_room: room.id, p_user: m.id }, tr`${m.name} เป็นหัวห้องแล้ว`)) after();
      } }, tr`ตั้งเป็นหัวห้อง`) : '',
      h('button.btn.danger', { id: 'rm-kick', onclick: async () => {
        closeModal();
        if (!await confirmBox({ title: tr`เอา ${m.name} ออกจากห้อง?`, body: tr`ถ้าเขายังมีรหัสเชิญจะเข้าใหม่ได้ ไม่อยากให้เข้าก็เปลี่ยนรหัสที่ ตั้งค่าห้อง`, ok: tr`เอาออก`, danger: true })) return;
        if (await call('room_kick', { p_room: room.id, p_user: m.id }, tr`เอา ${m.name} ออกจากห้องแล้ว`)) after();
      } }, tr`เอาออกจากห้อง`))) }), 320);
}
async function leave() {
  const room = rm.view?.room; if (!room) return;
  closeModal();
  if (!await confirmBox({ title: tr`ออกจากห้อง ${room.name}?`, body: tr`การ์ดของห้องยังอยู่กับเพื่อน · เข้าใหม่ได้ด้วยรหัสเดิม`, ok: tr`ออกจากห้อง`, danger: true })) return;
  rm.quit = room.id; // ออกเอง ไม่ต้องบอกว่าห้องหายไป
  if (!await call('room_leave', { p_room: room.id }, tr`ออกจากห้อง ${room.name} แล้ว`)) rm.quit = null;
  else { rm.cur = null; rm.view = null; await exitSettings(); load(true); rerender(); }
}
/** 0.53.69 ของใหม่ในห้องอื่นรวมกัน (การ์ดใหม่ + แชทที่ยังไม่อ่าน) */
const otherNews = () => (rm.rooms || []).reduce((a, r) => a + (r.id === rm.cur ? 0 : (r.fresh || 0) + chatN(r)), 0);
/** 0.53.69 แผ่นสลับห้อง: แต่ละห้องมีแค่โลโก้ ชื่อ และเรื่องเดียวที่สำคัญ (ไม่มีปก ไม่มีฟีด = ไม่ซ้ำกับหน้าห้อง)
    ห้องที่มีของใหม่ขึ้นก่อน · ห้องที่อยู่ตอนนี้มีขีดถูก · ท้ายสุด = สร้างห้อง / เข้าด้วยรหัส */
function switchSheet() {
  const news = r => (r.fresh || 0) + chatN(r);
  const list = [...(rm.rooms || [])].sort((a, b) => (b.id === rm.cur) - (a.id === rm.cur) || news(b) - news(a));
  const line = r => r.id === rm.cur ? h('span.rsw-st.cur', tr`อยู่ห้องนี้`)
    : r.fresh ? h('span.rsw-st.b', tr`งานใหม่ ${r.fresh}`) : chatN(r) ? h('span.rsw-st.b', tr`ข้อความใหม่ ${chatN(r)}`)
    : h('span.rsw-st', tr`${KINDS[kindOf(r)].label} · ${r.members || 1} คน`);
  const row = r => h('button.rsw-row' + (r.id === rm.cur ? '.cur' : ''), { 'data-room': r.id, 'aria-current': r.id === rm.cur ? 'true' : null,
    // 0.57.9 แตะ = ติ๊กย้ายมาที่ห้องที่เลือกก่อน (เห็นว่ากดโดน) แล้วแผ่นค่อยปิด หน้าห้องเปลี่ยนแบบไหลต่อกัน
    onclick: e => {
      if (r.id === rm.cur) return closeModal();
      const b = e.currentTarget, box = b.closest('.rsw'); if (box.classList.contains('busy')) return;
      box.classList.add('busy'); rm.lane = 'todo'; if (rm.chatUn) delete rm.chatUn[r.id];
      box.querySelectorAll('.rsw-row').forEach(x => x.classList.toggle('pick', x === b));
      b.lastElementChild.replaceWith(h('span.rsw-ck.pop', { 'aria-hidden': 'true', html: ic('check') }));
      setTimeout(() => { closeModal(); swapRoom(r.id); }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 190);
    } },
    r.theme ? roomLogo(r, themePhoto, 'span.rlogo.rsw-logo') : h('span.rsw-logo.rsw-ic', { style: { '--c': KINDS[kindOf(r)].bg }, html: ic(KINDS[kindOf(r)].icon) }),
    h('span.rsw-tx', h('b', r.name), line(r)),
    r.id === rm.cur ? h('span.rsw-ck', { 'aria-hidden': 'true', html: ic('check') }) : news(r) ? h('b.rsw-n', String(Math.min(news(r), 99))) : h('span.rsw-go', { 'aria-hidden': 'true', html: ic('right') }));
  openModal({ title: tr`สลับห้อง`, label: tr`สลับห้อง`, body: h('div.rsw',
    h('p.rsw-sub', tr`${list.length}/10 ห้อง`),
    h('div.rsw-list', list.map(row)),
    h('div.rsw-add',
      h('button.btn.ghost', { onclick: () => { closeModal(); setTimeout(joinSheet, 320); } }, tr`เข้าห้องด้วยรหัส`),
      h('button.btn.primary', { onclick: () => { closeModal(); setTimeout(createSheet, 320); } }, tr`+ สร้างห้อง`))) });
}
/** 0.99.67 หน้ารวมทุกห้อง #/rooms (เปิดจากวงกลม "ดูทั้งหมด" ในคลัง) · ห้องที่มีของใหม่ขึ้นก่อน · แตะ = เข้าห้อง */
export function roomsView(root) {
  const news = r => (r.fresh || 0) + chatN(r), ids = hubRooms().map(r => r.id);
  const list = ids.map(id => rm.rooms.find(r => r.id === id)).sort((a, b) => news(b) - news(a));
  const head = h('div.phead.me3-sethead', h('button.iconbtn', { type: 'button', 'aria-label': tr`กลับ`, html: ic('back'), onclick: () => { location.hash = '#/tasks'; } }), h('h1', tr`ห้องทั้งหมด`));
  if (!rm.rooms) return put(root, head, rm.err ? roomFail() : roomSkeleton());
  if (!list.length) return put(root, head, emptyState());
  const line = r => r.fresh ? h('span.rsw-st.b', tr`งานใหม่ ${r.fresh}`) : chatN(r) ? h('span.rsw-st.b', tr`ข้อความใหม่ ${chatN(r)}`)
    : h('span.rsw-st', tr`${KINDS[kindOf(r)].label} · ${r.members || 1} คน`);
  put(root, head, h('div.rl-page',
    h('p.rsw-sub', tr`${list.length}/10 ห้อง`),
    h('div.rl-card', list.map(r => h('button.rsw-row', { type: 'button', 'data-room': r.id, onclick: () => { location.hash = '#/room/' + r.id; } },
      r.theme ? hubLogo(r, 'span.rlogo.rsw-logo') : h('span.rsw-logo.rsw-ic', { style: { '--c': KINDS[kindOf(r)].bg }, html: ic(KINDS[kindOf(r)].icon) }),
      h('span.rsw-tx', h('b', r.name), line(r)),
      news(r) ? h('b.rsw-n', String(Math.min(news(r), 99))) : h('span.rsw-go', { 'aria-hidden': 'true', html: ic('right') })))),
    h('div.rsw-add', h('button.btn.ghost', { type: 'button', onclick: () => joinSheet() }, tr`เข้าห้องด้วยรหัส`), h('button.btn.primary', { type: 'button', onclick: createSheet }, tr`+ สร้างห้อง`))));
}
/** สร้าง/เข้าห้องจากหน้าอื่น (คลัง · หน้ารวม) → พาไปหน้าห้อง หลังกล่องคืนประวัติของมันแล้ว */
async function toRoomPage() {
  if (onRoom()) return;
  for (let i = 0; i < 10 && history.state?.modal; i++) await new Promise(r => setTimeout(r, 50));
  location.hash = '#/room';
}
export function addRoomSheet() {
  openModal({ title: tr`เพิ่มห้อง`, body: h('div.rm-switch',
    h('p.muted', tr`${rm.rooms?.length || 0}/10 ห้อง`),
    h('div.row2', h('button.btn.ghost', { onclick: () => { closeModal(); setTimeout(joinSheet, 320); } }, tr`เข้าห้องด้วยรหัส`), h('button.btn.primary', { onclick: () => { closeModal(); setTimeout(createSheet, 320); } }, tr`สร้างห้อง`))) });
}
/** รายชื่อสมาชิกแบบ Discord: ออนไลน์แยกตามยศ (หัวห้อง · ผู้ดูแล · คนจด · สมาชิก) แล้วต่อด้วยออฟไลน์ */
/** 0.57.32 เปิดโปรไฟล์ของเพื่อน (เจ้าของ: "ให้มันเปิดไปดูโปรไฟล์คนอื่นได้ด้วย") · back = มาจากแชท → กดกลับแล้วแชทเดิมเปิดต่อ (จำไว้ในประวัติของหน้าห้อง) */
function openProfile(id, back = null) {
  if (back && onRoom()) history.replaceState({ ...history.state, chatBack: { room: rm.view?.room.id, ...back } }, '');
  location.hash = id === cloud()?.user()?.id ? '#/me' : '#/profile/' + id;
}
/** 0.57.34 งานที่มาจากการ์ดห้อง → ทั้งห้องส่งไปกี่คนแล้ว (ใช้ในแผ่นรายละเอียดงาน) · อ่านจากกระดานที่เก็บไว้ ไม่ยิงเน็ต */
app.roomCard = t => {
  const id = String(t?.draft_key || '').match(/^room:(.+)$/)?.[1]; if (!id) return null;
  restore();
  const v = [rm.view, ...seenViews.values()].find(x => x?.cards?.some(c => c.id === id)), c = v?.cards.find(x => x.id === id); if (!c) return null;
  const who = (c.done_by || []).map(u => v.members.find(m => m.id === u)).filter(Boolean).map(m => m.me ? tr`ฉัน` : m.name);
  return { name: v.room.name, done: c.done || 0, all: v.members.length, who: who.length ? who.slice(0, 3).join(', ') + (who.length > 3 ? tr` และอีก ${who.length - 3} คน` : '') : tr`ยังไม่มีใครส่ง`,
    open: v.room.id === rm.view?.room.id ? () => (isEvent(c) ? eventSheet(c) : cardSheet(c)) : null };
};
/** เพื่อนร่วมห้องทุกห้องที่เปิดไว้แล้ว (ไม่รวมฉัน ไม่ซ้ำ) → แนะนำให้แอดเป็นเพื่อน */
export function roomMates() {
  restore(); const all = new Map();
  for (const v of [rm.view, ...seenViews.values()]) for (const m of v?.members || []) if (!m.me && m.id) all.set(m.id, m);
  return [...all.values()];
}
function seenLine(m) {
  if (doingIds().has(m.id)) return trc('now', 'กำลังทำ');
  if (m.me) { const r = myRole(); return r !== 'member' ? ROLES[r][1] : tr`ออนไลน์`; }
  if (online(m)) return tr`ออนไลน์`;
  if (!m.seen) return tr`ยังไม่เข้า`;
  const min = Math.round((Date.now() - Date.parse(m.seen)) / 60e3);
  return min < 60 ? tr`${Math.max(1, min)} นาที` : min < 1440 ? tr`${Math.round(min / 60)} ชม.` : min < 2880 ? tr`เมื่อวาน` : tr`${Math.round(min / 1440)} วัน`;
}
/** เรื่องของเพื่อนคนนี้ในห้องที่เปิดอยู่ (ใช้ในหน้าโปรไฟล์ · เดิมเป็นการ์ดเล็กแยก 0.54.1) · ไม่ได้อยู่ห้องเดียวกัน = null */
export function roomPeek(id) {
  const v = rm.view, m = v?.members.find(x => x.id === id); if (!m || m.me) return null;
  const open = v.cards.filter(c => stateOf(c) === 'live' && !isEvent(c));
  const sent = open.filter(c => (c.done_by || []).includes(m.id)).length, posted = v.cards.filter(c => c.by_id === m.id).length;
  const cur = v.cards.find(c => c.doing?.includes(m.id)), study = live?.online().get(m.id)?.study, on = online(m) || doingIds().has(m.id);
  const status = cur ? tr`กำลังทำงาน` : study ? tr`นั่งอ่าน · ` + (study.what || tr`อ่านทบทวน`) : on ? tr`ออนไลน์` : !m.seen ? tr`ยังไม่เคยเข้าแอป` : tr`ออนไลน์ล่าสุด ${seenLine(m)}${/[0-9]/.test(seenLine(m)) ? tr`ที่แล้ว` : ''}`;
  return { on, status, role: roleOf(m) !== 'member' ? ROLES[roleOf(m)][1] : '', el: h('section.pf-room', h('p.rm-grp', /^ห้อง/.test(v.room.name) ? tr`ใน${v.room.name}` : tr`ในห้อง ${v.room.name}`),
    cur ? h('button.rmc-now', { id: 'rmc-now', type: 'button', onclick: () => cardSheet(cur) }, h('span.si-box', { html: subjIcon(subjectFor(cur.subject) || { name: cur.subject || '' }) }),
      h('span', h('b', trc('on', 'กำลังทำ') + ' ' + cur.title), h('small', dueText(cur.due_date, cur.title).text + (cur.status === 'done' ? tr` · คุณส่งแล้ว` : tr` · คุณก็ยังไม่ส่ง`)))) : '',
    h('div.rmc-nums', h('span', h('b', String(sent)), tr`ส่งแล้ว`), h('span', h('b', String(Math.max(0, open.length - sent))), tr`ยังไม่ส่ง`), h('span', h('b', String(posted)), tr`การ์ดที่เพิ่ม`)),
    cur || canManage(m) ? h('div.rmc-acts',
      cur ? h('button.btn.ghost', { id: 'rmc-at', onclick: () => mentionInCard(cur, m.name) }, tr`@ ถามใต้งานนี้`) : '',
      canManage(m) ? h('button.btn.ghost', { id: 'rmc-manage', onclick: () => memberActions(m) }, tr`จัดการสมาชิก`) : '') : '') };
}
/** @ชื่อเพื่อน ในช่องตอบใต้การ์ดงาน */
async function mentionInCard(c, name) {
  if (!chatOpen()) await openCardTalk(c);
  setTimeout(() => { const ta = document.querySelector('#ch-in'); if (!ta) return; const at = '@' + name + ' '; if (!ta.value.includes(at)) ta.value = (ta.value ? ta.value.replace(/\s*$/, ' ') : '') + at; ta.focus(); ta.selectionStart = ta.selectionEnd = ta.value.length; ta.oninput?.(); }, 380);
}
function membersSheet() {
  const v = rm.view; if (!v) return;
  openModal({ title: tr`สมาชิก ${v.members.length} คน`, body: memberList(v, true) });
}
/** 0.66 รายชื่อสมาชิก (แท็บ "คน" และแผ่นสมาชิก) แบบรายชื่อธรรมดา: หัวห้องและทีม / สมาชิก · ออนไลน์ขึ้นก่อน
 *  ใต้ชื่อ = ออนไลน์ หรือเข้าล่าสุดเมื่อไร · ยศเป็นตัวหนังสือเทาทางขวา · ไม่มีการ์ดเพื่อนแล้ว (เจ้าของ: "ไร้ประโยชน์") · หัวห้อง/ผู้ดูแลมี ⋯ จัดการ */
function memberList(v, sheet) {
  const doing = doingIds(), cardOf = id => v.cards.find(c => c.doing?.includes(id));
  const ago = m => { if (!m.seen) return tr`ยังไม่เคยเปิดแอป`; const min = Math.round((Date.now() - Date.parse(m.seen)) / 60e3); return min < 1 ? tr`เมื่อกี้` : min < 60 ? tr`${min} นาทีที่แล้ว` : min < 1440 ? tr`${Math.round(min / 60)} ชม.ที่แล้ว` : min < 2880 ? tr`เมื่อวาน` : tr`${Math.round(min / 1440)} วันที่แล้ว`; };
  const isOn = m => doing.has(m.id) || online(m);
  const status = m => doing.has(m.id) && cardOf(m.id) ? tr`ทำ ` + cardOf(m.id).title : isOn(m) ? tr`ออนไลน์` : ago(m);
  const order = (a, b) => (isOn(b) - isOn(a)) || (a.me - b.me) || String(a.name).localeCompare(String(b.name), 'th');
  const team = v.members.filter(m => roleOf(m) !== 'member').sort((a, b) => ['head', 'mod', 'scribe'].indexOf(roleOf(a)) - ['head', 'mod', 'scribe'].indexOf(roleOf(b)) || order(a, b));
  const rest = v.members.filter(m => roleOf(m) === 'member').sort(order);
  const row = m => h('div.rm-memrow' + (isOn(m) ? '' : '.off'), h('button.rm-memgo', { type: 'button', 'data-m': m.id, 'aria-label': tr`ดูโปรไฟล์ ` + (m.me ? tr`ของฉัน` : m.name), onclick: () => go(m) }, face(m, 42),
    h('span.rm-mtx', h('b', m.me ? tr`${m.name} (ฉัน)` : m.name), h('small' + (isOn(m) ? '.on' : ''), status(m) + (m.muted ? tr` · ปิดสิทธิ์เพิ่มการ์ด` : '')))),
    roleOf(m) !== 'member' ? h('span.rm-mrole', ROLES[roleOf(m)][1]) : '',
    canManage(m) ? h('button.iconbtn.rm-memmore', { 'aria-label': tr`จัดการ ` + m.name, onclick: () => memberActions(m) }, '⋯') : '');
  const group = (label, ms) => ms.length ? [h('p.rm-grp', `${label} · ${ms.length}`), h('div.rm-mlist', ms.map(row))] : '';
  const go = m => { if (sheet) { closeModal(); setTimeout(() => openProfile(m.id), 320); } else openProfile(m.id); };
  return h('div.rm-members',
    group(kindOf() === 'class' ? tr`หัวห้องและทีม` : tr`ทีม`, team),
    group(tr`สมาชิก`, rest),
    h('button.linkbtn.rm-rolehelp', { onclick: () => { if (sheet) closeModal(); setTimeout(rolesInfo, sheet ? 320 : 0); } }, tr`ยศแต่ละแบบทำอะไรได้บ้าง`));
}
function rolesInfo() {
  openModal({ title: tr`ยศในห้อง`, body: h('div.rm-rolesinfo', ['head', 'mod', 'scribe', 'member'].map(r => h('div', h('b.rn-' + r, icon(ROLES[r][0]), (ROLES[r][0] ? ' ' : '') + ROLES[r][1]), h('small', ROLE_TIPS[r]))),
    h('p.muted', tr`การ์ดของสมาชิก: ยืนยัน 2 คน = ขึ้นให้ทั้งห้อง · "ไม่มีงานนี้" 3 คน = ซ่อน · รอเกิน 2 วัน = หายเอง`)) });
}

function cardSheet(c) {
  const all = rm.view.members.length, due = dueText(c.due_date, c.title), s = subjectFor(c.subject);
  if (stateOf(c) !== 'live') return pendingSheet(c, s, due);
  if (isEvent(c)) return eventSheet(c);
  const set = async st => {
    if (st === c.status) return;
    closeModal();
    const g = gcTask(c); if (g) await app.store.patchTask(g.id, { status: st });
    const before = c.status, was = { status: before, done: c.done }; c.status = st; // แสดงทันที แล้วค่อยยืนยันกับเซิร์ฟเวอร์
    if (before === 'done') c.done--; if (st === 'done') c.done++;
    rerender();
    if (await call('room_card_set', { p_card: c.id, p_status: st }, st === 'done' ? tr`เสร็จแล้ว! ห้องเสร็จ ${c.done}/${all} คน` : null)) load(true);
    else { Object.assign(c, was); rerender(); load(true); }
  };
  const mineAlready = inMine(c);
  openModal({ title: c.title, label: tr`การ์ดของห้อง`, body: h('div.rm-sheet', { style: { '--c': s?.color || '#5E6B85' } },
    c.photo ? photoBtn(c.photo, tr`รูปกระดาน`) : '',
    h('p.rm-meta', h('span.si-box', { html: subjIcon(s || { name: c.subject || '' }) }), h('span', h('b', subjText(c.subject) || (kindOf() === 'class' ? tr`ไม่ระบุวิชา` : tr`งาน`)), h('small', `${due.text} · ${addedBy(c)}${c.edited_at ? tr` · แก้แล้ว` : ''}`))),
    // 0.66 ใครส่งแล้ว: หน้าเพื่อน + แถบ x/ทั้งห้อง (แทนวงแหวน)
    h('div.rm-sentbar', h('span.rm-faces', (c.done_by || []).map(memberById).filter(Boolean).slice(0, 5).map(m => face(m, 22, false))),
      h('span.rm-sbar', h('i', { style: { width: Math.round((c.done || 0) / Math.max(1, all) * 100) + '%' } })), h('b', tr`${c.done || 0}/${all} ส่งแล้ว`)),
    noteBlock(c.note), fileCards(gcTask(c)),
    kindOf() === 'group' || (c.owners || []).length ? ownersRow(c) : '',
    h('p.rm-grp', tr`ของฉันทำถึงไหนแล้ว`),
    h('div.rm-seg', { role: 'group', 'aria-label': tr`สถานะของฉัน` }, LANES.map(([k, label]) => h('button', { 'aria-pressed': String(c.status === k), onclick: () => set(k) }, label))),
    h('button.btn.primary.wide.rm-talk', { id: 'rm-talk', onclick: () => { closeModal(); setTimeout(() => openCardTalk(c), 300); } }, h('span', { html: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4H6.5A2.5 2.5 0 0 1 4 13.5z"/></svg>' }), tr`ถาม/คุยเรื่องงานนี้`),
    h('div.rm-sheet-actions',
      // 0.57.28 อยู่ในงานฉันแล้ว = บอกสถานะสีเขียว ไม่ใช่ปุ่มจาง ๆ ที่กดไม่ได้ (เจ้าของ: "ให้มันชัดขึ้นหน่อย")
      mineAlready ? h('p.rm-inmine', h('span', { 'aria-hidden': 'true', html: ic('check') }), tr`อยู่ในงานฉันแล้ว`)
        : h('button.btn.ghost', { onclick: async () => { closeModal(); await addToMine(c); } }, h('span', { html: ic('plus') }), tr`ใส่งานฉัน`),
      editBtn(c),
      c.mine || isMod() ? h('button.btn.danger', { onclick: async () => {
        closeModal();
        if (!await confirmBox({ title: tr`ลบการ์ดนี้ของห้อง?`, body: keepNote(c), ok: tr`ลบการ์ด`, danger: true })) return;
        if (await call('room_card_delete', { p_card: c.id }, tr`ลบการ์ดแล้ว`)) load(true);
      } }, h('span', { html: ic('trash') }), tr`ลบการ์ด`) : '', reportBtn(c))) });
}

/** 0.32 กลุ่ม: ใครรับผิดชอบการ์ดนี้ + "ฉันทำส่วนนี้" / ถอนตัว */
function ownersRow(c) {
  const ms = (c.owners || []).map(memberById).filter(Boolean), mine = ms.some(m => m.me);
  return h('div.rm-owners', h('p.rm-grp', tr`ใครทำส่วนนี้`),
    h('div.rm-ownrow', ms.length ? ms.map(m => h(m.me ? 'span.rm-ownchip' : 'button.rm-ownchip', m.me ? {} : { type: 'button', 'aria-label': tr`ดูโปรไฟล์ ` + m.name, onclick: () => { closeModal(); setTimeout(() => openProfile(m.id), 320); } }, face(m, 22, false), m.me ? tr`ฉัน` : m.name)) : h('span.rm-noown', h('span', { 'aria-hidden': 'true', html: ic('users') }), tr`ยังไม่มีใครรับ`),
      h('button.btn.ghost.rm-ownme', { id: 'rm-own', onclick: async () => { closeModal(); if (await call('room_card_own', { p_card: c.id, p_on: !mine }, mine ? tr`ถอนตัวแล้ว` : tr`รับส่วนนี้แล้ว`)) load(true); } }, mine ? tr`ถอนตัว` : tr`ฉันทำส่วนนี้`)));
}
/** 0.32 การ์ดนัด: วัน เวลา ที่ไหน · ใครไปบ้าง · ไปแน่ / ไปไม่ได้ */
function eventSheet(c) {
  const going = (c.going || []).map(memberById).filter(Boolean);
  openModal({ title: c.title, label: tr`นัดของห้อง`, body: h('div.rm-sheet',
    c.photo ? photoBtn(c.photo, tr`รูปประกอบ`) : '',
    h('p.rm-meta', h('span.rm-evic', { 'aria-hidden': 'true', html: ic('cal') }), h('span', h('b', eventWhen(c) || tr`ยังไม่บอกวัน`), h('small', [c.place, c.mine ? tr`ฉันนัด` : tr`${c.by || tr`เพื่อน`}นัด`].filter(Boolean).join(' · ')))),
    noteBlock(c.note),
    h('p.rm-grp', tr`ไปไหม`), rsvpBtns(c),
    h('div.rm-yes', going.length ? h('span.rm-faces', going.slice(0, 6).map(m => face(m, 24, false))) : '', h('small', tr`ไปแน่ ${going.length} · ไปไม่ได้ ${c.cant || 0} · ยังไม่ตอบ ${Math.max(0, rm.view.members.length - going.length - (c.cant || 0))}`)),
    h('div.rm-sheet-actions', editBtn(c), delBtn(c), reportBtn(c))) });
}
/** 0.41 รายงานการ์ดของคนอื่น (ครบ 3 คน = ซ่อนเอง) */
function reportBtn(c) {
  return c.mine ? '' : h('button.linkbtn.danger.rm-report', { onclick: () => { closeModal(); setTimeout(() => reportSheet({ kind: 'card', id: c.id, who: c.by_id ? { id: c.by_id, name: c.by } : null, onDone: () => load(true) }), 300); } }, tr`รายงานการ์ดนี้`);
}
/** 0.55 ลบการ์ดของห้อง = ลบแค่ของห้อง · งานฉันที่ผูกไว้ของทุกคนยังอยู่ (บอกให้ชัดก่อนกดลบ) */
const keepNote = c => h('span', tr`เพื่อนทุกคนจะไม่เห็นการ์ด "${c.title}" ในห้องแล้ว`, h('span.rm-keep', tr`คนที่ใส่งานนี้ไว้ใน "งานฉัน" แล้ว งานยังอยู่`));
function delBtn(c) {
  return c.mine || isMod() ? h('button.btn.danger', { onclick: async () => {
    closeModal();
    if (!await confirmBox({ title: tr`ลบการ์ดนี้ของห้อง?`, body: keepNote(c), ok: tr`ลบการ์ด`, danger: true })) return;
    if (await call('room_card_delete', { p_card: c.id }, tr`ลบการ์ดแล้ว`)) load(true);
  } }, h('span', { html: ic('trash') }), tr`ลบการ์ด`) : '';
}
/* ---- 0.46 แก้การ์ดของห้อง (คนเพิ่ม · หัวห้อง/ผู้ดูแล) แทน "ลบแล้วเพิ่มใหม่" — งานของฉันที่ผูกกับการ์ดตามไปเอง (syncMine) ---- */
const canEdit = c => (c.mine || isMod()) && !(rm.view?.room.muted_until && !isMod());
function editBtn(c) {
  return canEdit(c) ? h('button.btn.ghost.rm-edit', { id: 'rm-edit', onclick: () => { closeModal(); setTimeout(() => editSheet(c), 300); } }, h('span', { html: ic('edit') }), tr`แก้ไข`) : '';
}
function editSheet(c) {
  const ev = isEvent(c), kind = kindOf();
  let picked = c.subject || '';
  const title = h('input.field', { id: 'rm-edit-title', value: c.title, maxlength: 120, 'aria-label': ev ? tr`ชื่อนัด` : tr`ชื่องาน`, autocomplete: 'off' });
  const titleOk = inlineCheck(title, v => v.trim() ? '' : ev ? tr`ต้องมีชื่อนัด` : tr`ต้องมีชื่องาน`);
  const date = dateField({ id: 'rm-edit-due', value: c.due_date || '', label: ev ? tr`วันนัด` : tr`กำหนดส่ง` }); // 0.53.72 ปฏิทิน/นาฬิกาของแอปเอง
  const timeIn = timeField({ id: 'rm-edit-time', value: c.at_time || '', label: tr`เวลา` });
  const placeIn = h('input.field', { id: 'rm-edit-place', value: c.place || '', maxlength: 60, placeholder: tr`ที่ไหน`, 'aria-label': tr`ที่ไหน`, autocomplete: 'off' });
  const noteIn = h('textarea.field.rm-notein', { id: 'rm-edit-note', maxlength: 2000, rows: 4, placeholder: tr`รายละเอียด`, 'aria-label': tr`รายละเอียด` }); noteIn.value = c.note || '';
  // 0.53.64 การ์ดที่เพื่อนยืนยันแล้ว: สมาชิกธรรมดาเปลี่ยนชื่อ/วันส่งไม่ได้ (เซิร์ฟเวอร์ปฏิเสธ — room_card_edit ใน 0027) → ล็อกช่องไว้ บอกเหตุผล แก้วิชา/เวลา/ที่ไหนได้ตามเดิม
  const locked = stateOf(c) === 'live' && !['head', 'mod', 'scribe'].includes(myRole()) && kind !== 'group';
  if (locked) { title.readOnly = true; date.disabled = true; }
  const subs = visibleSubjects();
  if (picked && !subs.some(s => s.name === picked)) subs.push({ name: picked, color: '#5E6B85' }); // วิชาที่เพื่อนตั้ง แต่เครื่องเราไม่มี
  const chips = h('div.rm-chips', { role: 'group', 'aria-label': tr`วิชา` }, subs.map(s => h('button', { type: 'button', style: { '--c': s.color }, 'aria-pressed': String(s.name === picked), onclick: e => {
    picked = picked === s.name ? '' : s.name;
    chips.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget && !!picked)));
  } }, subjText(s.name).replace(/^ภาษา/, ''))));
  const noteDirty = () => noteIn.value.trim() !== (c.note || '').trim();
  const mainDirty = () => title.value.trim() !== c.title || (date.value || '') !== (c.due_date || '') || picked !== (c.subject || '')
    || (ev && ((timeIn.value || '') !== (c.at_time || '') || placeIn.value.trim() !== (c.place || '')));
  const dirty = () => mainDirty() || noteDirty();
  const go = async () => {
    const t = title.value.trim();
    if (!titleOk.ok()) return;
    if (ev && !date.value) { toast(tr`นัดต้องมีวัน`); date.focus(); return; }
    if (!dirty()) { closeModal(true); return; }
    if (mainDirty()) {
      const ok = await call('room_card_edit', { p_card: c.id, p_title: t, p_subject: picked || null, p_due: date.value || null,
        p_time: ev ? timeIn.value || null : null, p_place: ev ? placeIn.value.trim() || null : null });
      if (!ok) return;
    }
    if (noteDirty()) { if (!await saveNote(c.id, noteIn.value.trim())) return; c.note = noteIn.value.trim() || null; }
    Object.assign(c, { title: t, subject: picked || null, due_date: date.value || null, edited_at: new Date().toISOString() });
    closeModal(true);
    const synced = await syncCard(c);
    toast(synced ? tr`แก้การ์ดแล้ว · งานในงานฉันเปลี่ยนตามด้วย` : tr`แก้การ์ดแล้ว เพื่อนเห็นของใหม่ทันที`);
    load(true);
  };
  title.onkeydown = e => { if (e.key === 'Enter') go(); };
  const pendNote = stateOf(c) === 'pending' && !isMod() && (c.yes || []).length ? h('p.rm-tip', tr`แก้ชื่อหรือวันส่ง เพื่อนต้องยืนยันใหม่`) : '';
  openModal({ title: ev ? tr`แก้นัด` : tr`แก้การ์ด`, isDirty: dirty, body: h('div.rm-form',
    floatLabel(title, ev ? tr`ชื่อนัด` : tr`ชื่องาน`), titleOk.err, counter(title),
    kind === 'class' && !ev ? [h('p.rm-grp', tr`วิชา`), chips] : '',
    floatLabel(date, ev ? tr`วันนัด` : tr`กำหนดส่ง`),
    ev ? h('div.row2', floatLabel(timeIn, tr`เวลา`), floatLabel(placeIn, tr`ที่ไหน`)) : '',
    h('p.rm-grp', tr`รายละเอียด`), noteIn, counter(noteIn),
    pendNote,
    locked ? h('p.rm-tip', tr`ยืนยันแล้ว · แก้ชื่อหรือวันส่งได้เฉพาะหัวห้อง ผู้ดูแล คนจด`) : '',
    c.mine ? '' : h('p.rm-tip', tr`การ์ดของ${c.by || tr`เพื่อน`} · จะบอกว่าแก้แล้ว`)),
    foot: h('button.btn.primary', { id: 'rm-edit-go', onclick: go }, tr`บันทึก`) });
  if (!locked) setTimeout(() => title.focus(), 300);
}
/** การ์ดถูกแก้ → งานของฉันที่ใส่จากการ์ดนี้เปลี่ยนตาม (ชื่อ · วันส่ง · วิชา) · จำว่าตามการ์ดรุ่นไหนแล้ว (room_edit) จะได้ไม่ทับซ้ำ */
/** 0.65.1 การ์ดห้องเรียนที่ยัง "ไม่ระบุวิชา" (ของฉัน · หรือฉันเป็นหัวห้อง/ผู้ดูแล) → AI อ่านชื่อ + รายละเอียด แล้วใส่วิชาให้เงียบ ๆ
 *  การ์ดละครั้ง (จำในเครื่อง) · รอบละ ≤ 3 ใบ · AI ไม่แน่ใจ = ปล่อยว่าง · เปลี่ยนแค่วิชา = ไม่ล้างโหวตยืนยัน */
const SUBJ_TRIED = 'sabaii_subj_ai';
let subjRun = false;
async function fillSubjects(v) {
  if (subjRun || !v?.room || kindOf(v.room) !== 'class') return;
  const { aiReady, aiDrafts } = await import('./ai.js');
  if (!aiReady()) return;
  let tried; try { tried = new Set(JSON.parse(localStorage.getItem(SUBJ_TRIED) || '[]')); } catch { tried = new Set(); }
  const todo = (v.cards || []).filter(c => !c.subject && !isEvent(c) && !c.gc && canEdit(c) && !tried.has(c.id) && (c.title || '').trim()
    && !S().tasks.some(t => t.gc && t.title === c.title)).slice(0, 3); // 0.99.66 การ์ดที่มาจากงาน Classroom ของฉัน ไม่ส่งให้ AI
  if (!todo.length) return;
  subjRun = true; let got = 0;
  try {
    for (let c of todo) {
      const id = c.id; tried.add(id);
      let name = '';
      try {
        const d = (await aiDrafts({ text: [c.title, c.note].filter(Boolean).join('\n') })).drafts[0];
        name = (d && (visibleSubjects().find(s => s.id === d.subject_id)?.name || d.subject_guess) || '').trim().slice(0, 40);
      } catch { tried.delete(c.id); break; } // AI ล้ม/โควตาหมด = ลองใหม่รอบหน้า
      if (!name) continue;
      // 0.99.27 ห้องโหลดใหม่ระหว่าง AI คิด = ใช้การ์ดใบเดิมในชุดใหม่ (เดิมข้าม แล้วการ์ดนั้นไม่มีวันได้วิชาอีก)
      c = v.cards.includes(c) && rm.view === v ? c : rm.view?.room.id === v.room.id ? rm.view.cards.find(x => x.id === c.id) : null;
      if (!c) { tried.delete(id); continue; }
      if (c.subject) continue;
      try {
        await cloud().rpc('room_card_edit', { p_card: c.id, p_title: c.title, p_subject: name, p_due: c.due_date || null, p_time: null, p_place: null });
        Object.assign(c, { subject: name, edited_at: new Date().toISOString() }); got++;
        syncCard(c);
      } catch { /* ไม่มีสิทธิ์แล้ว/ออฟไลน์ = ข้าม */ }
    }
  } finally {
    localStorage.setItem(SUBJ_TRIED, JSON.stringify([...tried].slice(-300)));
    subjRun = false;
    if (got) { live?.cardsChanged(); rerender(); }
  }
}

async function syncCard(c) {
  const t = S().tasks.find(t => t.draft_key === 'room:' + c.id && !t.deleted_at);
  if (!t || !c.edited_at || t.room_edit === c.edited_at) return false;
  const patch = { room_edit: c.edited_at };
  if (c.title && c.title !== t.title) patch.title = c.title;
  if ((c.due_date || null) !== (t.due_date || null)) patch.due_date = c.due_date || null;
  const s = subjectFor(c.subject); if (s && s.id && s.id !== t.subject_id) patch.subject_id = s.id;
  if (c.note && !(t.description || '').trim()) patch.description = c.note; // รายละเอียดของห้อง → งานฉันที่ยังว่าง (ไม่ทับที่จดเอง)
  await app.store.patchTask(t.id, patch);
  return Object.keys(patch).length > 1;
}
/* ---- 0.55 สถานะของฉัน = อันเดียวกันทั้งในห้องและใน "งานฉัน"
 *  เดิมติ๊กเสร็จในงานฉัน แต่ในห้องยังขึ้นว่ายังไม่ส่ง (สองที่ไม่รู้จักกัน) → ฝั่งไหนเปลี่ยน อีกฝั่งเปลี่ยนตาม
 *  จำคู่สถานะล่าสุดที่เห็นไว้ในเครื่อง เพื่อรู้ว่าฝั่งไหนเป็นคนเปลี่ยน (ไม่งั้นกดยกเลิกเสร็จในงานฉัน ห้องจะดึงกลับเป็นเสร็จ)
 *  ของเพื่อนไม่เกี่ยว: room_card_set เปลี่ยนแค่สถานะของฉันในการ์ดนั้น */
const PAIR = 'sabaii.rmpair', ST3 = new Set(['todo', 'doing', 'done']);
const pairs = () => { try { return JSON.parse(localStorage.getItem(PAIR) || '{}'); } catch { return {}; } };
export const mineTask = c => S().tasks.find(t => t.draft_key === 'room:' + c.id && !t.deleted_at) || null;
/** 0.99.81 งานเดียวกันใน Classroom ของฉัน: รู้ว่ามีแล้ว/เสร็จแล้ว แต่ไม่ส่งสถานะขึ้นห้องเอง */
const gcTask = c => c.gc && !mineTask(c) ? S().tasks.find(t => t.id === 't_gc' + c.gc && !t.deleted_at) || null : null;
const myTask = c => mineTask(c) || gcTask(c);
let statusBusy = false, statusMore = false, statusT = 0, statusSub = false;
/** ติ๊กงานฉันที่หน้าไหนก็ได้ (หน้าแรก · คลัง) → ส่งขึ้นห้องเลย ไม่ต้องรอเปิดห้อง */
function watchMine() {
  if (statusSub || !app.store?.subscribe) return;
  statusSub = true;
  app.store.subscribe(() => { clearTimeout(statusT); statusT = setTimeout(() => { if (rm.view && cloud()?.user()) syncStatus(rm.view).then(m => m && load(true)).catch(() => {}); }, 500); });
}
async function syncStatus(v) {
  if (!v) return false;
  if (statusBusy) { statusMore = true; return false; } // ติ๊กเพิ่มระหว่างส่ง = ทำต่ออีกรอบ (เดิมทิ้ง)
  statusBusy = true;
  try {
    let moved = false;
    do { statusMore = false; moved = await syncStatusNow(rm.view || v) || moved; } while (statusMore);
    return moved;
  } finally { statusBusy = false; }
}
async function syncStatusNow(v) {
  const all = pairs(), seen = new Set(); let moved = false;
  for (const c of v.cards || []) {
    if (stateOf(c) !== 'live' || isEvent(c) || !ST3.has(c.status)) continue;
    const t = mineTask(c); if (!t) continue;
    seen.add(c.id);
    const r = c.status, k = ST3.has(t.status) ? t.status : 'todo', was = all[c.id];
    let toRoom = null, toMine = null;
    if (!was) { if (k === 'done' && r !== 'done') toRoom = 'done'; else if (r === 'done' && k !== 'done') toMine = 'done'; }
    else if (r !== was.r && k === was.t) toMine = r;
    else if (k !== was.t && r === was.r) toRoom = k;
    else if (r !== was.r && r !== k) { if (k === 'done') toRoom = k; else toMine = r; } // 0.99.27 เปลี่ยนทั้งสองฝั่งไม่ตรงกัน: "ส่งแล้ว" ชนะ (เดิมจำคู่ที่ไม่ตรงไว้ ค้างไม่ตรงกันตลอด)
    try {
      if (toRoom) { await cloud().rpc('room_card_set', { p_card: c.id, p_status: toRoom }); moved = true; }
      if (toMine) await app.store.patchTask(t.id, { status: toMine });
      all[c.id] = { r: toRoom || r, t: toMine || k };
    } catch { /* ออฟไลน์ = ลองใหม่รอบหน้า (ยังไม่จำคู่ใหม่) */ }
  }
  for (const id of Object.keys(all)) if (!seen.has(id) && v.cards?.some(c => c.id === id)) delete all[id];
  try { localStorage.setItem(PAIR, JSON.stringify(all)); } catch {}
  return moved;
}
async function syncMine(v) {
  watchMine();
  syncStatus(v).then(moved => moved && load(true)).catch(() => {});
  const changed = [];
  for (const c of v?.cards || []) if (c.edited_at && !c.mine) try { if (await syncCard(c)) changed.push(c); } catch {}
  for (const c of v?.cards || []) if (c.edited_at && c.mine) try { await syncCard(c); } catch {}
  if (changed.length) toast(changed.length === 1 ? tr`เพื่อนแก้ "${changed[0].title}" · งานของฉันเปลี่ยนตามแล้ว` : tr`เพื่อนแก้การ์ด ${changed.length} ใบ · งานของฉันเปลี่ยนตามแล้ว`);
}
/* ---- 0.46 เพิ่งเข้าห้อง → ถามครั้งเดียว: ใส่งานที่ยังไม่ถึงกำหนดเข้างานฉันเลยไหม (เดิมแท็บงานว่าง ต้องกดใส่ทีละใบ) ---- */
function offerUpcoming() {
  const v = rm.view; if (!v || document.querySelector('.modal.show')) return;
  const list = v.cards.filter(c => stateOf(c) === 'live' && !isEvent(c) && c.status !== 'done' && c.due_date && daysBetween(today(), c.due_date) >= 0 && !inMine(c))
    .sort((a, b) => a.due_date.localeCompare(b.due_date)).slice(0, 20);
  if (!list.length) return;
  const pick = new Set(list.map(c => c.id));
  const goBtn = h('button.btn.primary', { id: 'rm-offer-go' });
  const paint = () => { goBtn.textContent = pick.size ? tr`ใส่ ${pick.size} งานเข้างานฉัน` : tr`ไม่ใส่ตอนนี้`; };
  const rows = list.map(c => h('label.rm-offrow',
    h('input', { type: 'checkbox', checked: true, onchange: e => { e.target.checked ? pick.add(c.id) : pick.delete(c.id); paint(); } }),
    h('span', h('b', c.title), h('small', [subjText(c.subject), dueText(c.due_date, c.title).text].filter(Boolean).join(' · ')))));
  goBtn.onclick = async () => {
    const cs = list.filter(c => pick.has(c.id));
    closeModal(true);
    if (!cs.length) return toast(tr`ไว้ใส่ทีหลังได้ · แตะการ์ดแล้วกด "+ ใส่งานฉัน"`);
    await takeCards(cs);
    remindMine(cs);
    toast(tr`ใส่ ${cs.length} งานแล้ว ดูได้ที่คลัง`); rerender();
    for (const c of cs) if (c.photo) copyPhoto(c);
  };
  paint();
  openModal({ title: tr`ใส่งานของห้องเข้างานฉันไหม`, label: tr`งานของห้องที่ยังไม่ถึงกำหนด`, body: h('div.rm-offer',
    h('p', tr`${v.room.name} มี ${list.length} งานที่ยังไม่ถึงกำหนด`),
    h('div.rm-offlist', rows)),
    foot: goBtn });
}
/** การ์ดรอยืนยัน / ซ่อนแล้ว: ใครเพิ่ม · ที่มา · ใครยืนยัน · ปุ่มโหวต (หัวห้อง/ผู้ดูแลกดครั้งเดียวมีผลเลย) */
function pendingSheet(c, s, due) {
  const st = stateOf(c), yes = (c.yes || []).map(memberById).filter(Boolean);
  openModal({ title: c.title, label: st === 'pending' ? tr`การ์ดรอยืนยัน` : tr`การ์ดที่ซ่อนแล้ว`, body: h('div.rm-sheet', { style: { '--c': s?.color || '#5E6B85' } },
    c.photo ? photoBtn(c.photo, tr`รูปกระดาน`) : '',
    h('p.rm-meta', h('span.si-box', { html: subjIcon(s || { name: c.subject || '' }) }), h('span', h('b', subjText(c.subject) || (isEvent(c) ? tr`นัด` : kindOf() === 'class' ? tr`ไม่ระบุวิชา` : tr`งาน`)), h('small', [isEvent(c) ? eventWhen(c, true) : due.text, addedBy(c), kindOf() === 'class' ? (c.source ? SRC[c.source] : tr`ไม่บอกที่มา`) : ''].filter(Boolean).join(' · ')))),
    h('div.rm-pstat', st === 'pending' ? h('span.rm-ptag', tr`รอยืนยัน ${yes.length}/2`) : h('span.rm-ptag.hid', tr`ซ่อนแล้ว`), h('small', `${noWord()} ${c.no || 0}/3`)),
    yes.length ? h('div.rm-yes', h('span.rm-faces', yes.slice(0, 5).map(m => face(m, 24, false))), h('small', yes.map(m => m.name).join(', ') + tr` ยืนยันแล้ว`)) : '',
    isMod() ? h('p.rm-tip', tr`คุณกดครั้งเดียวมีผลเลย`) : '',
    c.mine ? h('p.muted', tr`ยืนยันการ์ดตัวเองไม่ได้`)
      : h('div.row2', h('button.btn' + (c.my_vote === 'yes' ? '.primary' : '.ghost'), { id: 'rm-vote-yes', onclick: () => { closeModal(); vote(c, 'yes', st === 'hidden'); } }, st === 'hidden' ? tr`คืนการ์ด` : yesWord()),
          st === 'pending' ? h('button.btn' + (c.my_vote === 'no' ? '.danger' : '.ghost'), { id: 'rm-vote-no', onclick: () => { closeModal(); vote(c, 'no'); } }, noWord()) : ''),
    h('div.rm-sheet-actions', editBtn(c), delBtn(c), reportBtn(c))) });
}

function addSheet() {
  const room = rm.view?.room; if (!room) return;
  const subs = visibleSubjects();
  let picked = '';
  const title = h('input.field', { id: 'rm-card-title', maxlength: 120, 'aria-label': tr`ชื่องาน`, autocomplete: 'off' });
  const titleOk = inlineCheck(title, v => v.trim() ? '' : tr`ใส่ชื่อก่อน เพื่อนจะได้รู้ว่างานอะไร`);
  const date = dateField({ id: 'rm-card-due', label: tr`กำหนดส่ง`, min: today() });
  const noteIn = h('textarea.field.rm-notein', { id: 'rm-card-note', maxlength: 2000, rows: 3, placeholder: tr`รายละเอียด`, 'aria-label': tr`รายละเอียด` });
  const noteCnt = counter(noteIn);
  // 0.65 AI เติมให้เงียบ ๆ จากชื่องาน (หรือรูปกระดานถ้ายังไม่พิมพ์ชื่อ): วิชา · วันส่ง · เวลานัด · รายละเอียด — ช่องที่แตะเองแล้ว AI ไม่ยุ่ง
  const touched = new Set();
  const markChips = () => chips.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(!!picked && b.dataset.s === picked)));
  const chipOf = s => h('button', { type: 'button', 'data-s': s.name, style: { '--c': s.color }, 'aria-pressed': 'false', onclick: () => {
    picked = picked === s.name ? '' : s.name; touched.add('subject'); markChips();
  } }, subjText(s.name).replace(/^ภาษา/, ''));
  const chips = h('div.rm-chips', { role: 'group', 'aria-label': tr`วิชา` }, subs.map(chipOf));
  const kind = kindOf();
  let src = 'teacher', forced = false, ckind = 'task';
  const owners = new Set();
  const timeIn = timeField({ id: 'rm-card-time', label: tr`เวลา` });
  const placeIn = h('input.field', { id: 'rm-card-place', maxlength: 60, 'aria-label': tr`ที่ไหน`, autocomplete: 'off' });
  const evBox = h('div.rm-evbox', { hidden: true }, h('div.row2', floatLabel(timeIn, tr`เวลา`), floatLabel(placeIn, tr`ที่ไหน`)));
  const dueBox = floatLabel(date, tr`กำหนดส่ง`), titleBox = floatLabel(title, tr`ชื่องาน`);
  const ckinds = h('div.rm-seg.rm-ckind', { role: 'group', 'aria-label': tr`การ์ดแบบไหน` }, [['task', tr`งานที่ต้องส่ง`], ['event', tr`นัด`]].map(([k, label]) => h('button', { type: 'button', 'data-ck': k, 'aria-pressed': String(k === ckind), onclick: e => {
    ckind = k; ckinds.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
    evBox.hidden = k !== 'event'; dueBox.setLabel(k === 'event' ? tr`วันนัด` : tr`กำหนดส่ง`); titleBox.setLabel(k === 'event' ? tr`ชื่อนัด` : tr`ชื่องาน`);
    title.placeholder = k === 'event' ? tr`เช่น ซ้อมใหญ่ก่อนงานกีฬาสี` : tr`เช่น ส่งคลิปซ้อมเพลงที่ 2`;
  } }, label)));
  const ownChips = h('div.rm-chips.rm-owners-pick', { role: 'group', 'aria-label': tr`ใครทำ` }, (rm.view.members || []).map(m => h('button', { type: 'button', 'aria-pressed': 'false', onclick: e => {
    owners.has(m.id) ? owners.delete(m.id) : owners.add(m.id); e.currentTarget.setAttribute('aria-pressed', String(owners.has(m.id)));
  } }, face(m, 20, false), m.me ? tr`ฉัน` : m.name)));
  if (kind === 'club') title.placeholder = tr`เช่น ส่งคลิปซ้อมเพลงที่ 2`;
  if (kind === 'group') title.placeholder = tr`เช่น เขียนบทนำ`;
  const srcs = h('div.rm-chips.rm-srcs', { role: 'group', 'aria-label': tr`รู้มาจากไหน` }, Object.entries(SRC).map(([k, label]) => h('button', { type: 'button', 'data-src': k, 'aria-pressed': String(k === src), onclick: e => {
    src = k; srcs.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
  } }, label)));
  const dupBox = h('div.rm-dup', { hidden: true });
  let shot = null; // { blob, url }
  const shotBox = h('div.rm-shot');
  const paintShot = () => put(shotBox, shot
    ? [h('span.rm-shot-img', { style: { backgroundImage: `url("${shot.url}")` } }), h('span', h('b', tr`มีรูปกระดานแล้ว`), h('small', tr`ทั้งห้องเห็นรูปนี้`)), h('button.linkbtn', { type: 'button', onclick: () => { shot = null; paintShot(); } }, tr`เอาออก`)]
    : h('button.rm-shot-btn', { type: 'button', id: 'rm-card-photo', onclick: async () => {
        const file = await (await import('./camera.js')).liveCamera(); if (!file) return;
        try { const p = await prepareImage(file, { withThumbnail: true }); shot = { blob: p.blob, small: p.thumbnail, url: p.url }; paintShot();
          if (src !== 'board') srcs.querySelector('[data-src="board"]')?.click();
          if (!title.value.trim()) ai.sched(aiIn(), 0); } // ยังไม่พิมพ์ชื่อ = ให้ AI อ่านรูปกระดาน
        catch (e) { toast(e.message || tr`เปิดรูปไม่ได้`); }
      } }, h('span', { html: ic('camera') }), h('span', h('b', kind === 'class' ? tr`ถ่ายรูปกระดาน` : tr`ใส่รูป`), h('small', tr`ไม่ใส่ก็ได้ · ทั้งห้องเห็น`))));
  paintShot();
  const norm = t => String(t || '').toLowerCase().replace(/[\s\-–.,()/:]/g, '');
  const findDup = t => rm.view.cards.find(c => stateOf(c) !== 'hidden' && (c.subject || '') === (picked || '') && (c.due_date || '') === (date.value || '') && norm(c.title) && (norm(c.title).includes(norm(t)) || norm(t).includes(norm(c.title))));
  let busy = false; // รูปกระดานอัปโหลดนาน → กดซ้ำระหว่างรอ = การ์ดซ้ำหลายใบ · กันไว้จนกว่าจะเสร็จ
  const goBtn = h('button.btn.primary', { id: 'rm-card-go', onclick: () => go() }, tr`เพิ่มการ์ด`);
  let posting = false; // กำลังส่งการ์ดจริง = ผล AI ที่มาช้าห้ามแก้ช่องแล้ว
  const setBusy = on => { busy = on; posting = on; goBtn.disabled = on; goBtn.textContent = on ? tr`กำลังเพิ่ม…` : tr`เพิ่มการ์ด`; };
  const go = async () => {
    if (busy) return;
    if (title.value.trim() || shot) { busy = true; goBtn.disabled = true; await ai.flush(aiIn(), 2000); busy = false; goBtn.disabled = false; } // AI ยังคิดอยู่ = รอแป๊บ
    const t = title.value.trim();
    if (!titleOk.ok()) return;
    const dup = !forced && findDup(t);
    if (dup) {
      put(dupBox, h('p', tr`มีการ์ดคล้ายกันแล้ว: `, h('b', `“${dup.title}”`), tr` ${subjText(dup.subject)} ${dueText(dup.due_date, dup.title).text} (${dup.mine ? trc('by', 'ฉัน') : dup.by || tr`เพื่อน`}เพิ่ม${stateOf(dup) === 'pending' ? tr` · ยืนยันแล้ว ${(dup.yes || []).length}/2` : ''})`),
        h('div.row2', stateOf(dup) === 'pending' && !dup.mine && dup.my_vote !== 'yes'
          ? h('button.btn.primary', { id: 'rm-dup-confirm', onclick: () => { closeModal(); vote(dup, 'yes'); } }, tr`ยืนยันอันนั้นแทน`)
          : h('button.btn.primary', { id: 'rm-dup-confirm', onclick: () => { closeModal(); toast(tr`ใช้การ์ดเดิม ไม่เพิ่มซ้ำ`); } }, tr`ใช้อันเดิม`),
          h('button.btn.ghost', { id: 'rm-dup-add', onclick: () => { forced = true; go(); } }, tr`คนละงาน · เพิ่มต่อ`)));
      dupBox.hidden = false; return;
    }
    if (ckind === 'event' && !date.value) { toast(tr`นัดต้องมีวัน`); date.focus(); return; }
    const pend = myRole() === 'member' && kind !== 'group';
    if (!await ensureTerms()) return; // 0.41 ยังไม่ยอมรับข้อตกลง = ยังโพสต์ไม่ได้
    setBusy(true);
    try {
    let photo = null, tint = null;
    if (shot) {
      try { [photo, tint] = await Promise.all([cloud().uploadRoomPhoto(room.id, shot.blob, shot.small), tintOf(shot.blob)]); photos.set(photo, shot.url); photos.set(photo + '#s', shot.url); }
      catch (e) { toast(e.offline ? tr`ต่อเน็ตก่อนนะ แล้วลองอีกครั้ง` : tr`อัปโหลดรูปไม่สำเร็จ ลองอีกครั้ง`); return; }
    }
    const body = { p_room: room.id, p_title: t, p_subject: picked || null, p_due: date.value || null, p_source: kind === 'class' ? src : null, p_photo: photo, p_tint: tint };
    if (ckind === 'event') Object.assign(body, { p_kind: 'event', p_time: timeIn.value || null, p_place: placeIn.value.trim() || null });
    if (owners.size) body.p_owners = [...owners];
    const id = await call('room_card_add', body, pend ? tr`เพิ่มแล้ว · รอเพื่อนยืนยัน 2 คน` : null);
    if (!id) return;
    if (noteIn.value.trim()) await saveNote(id, noteIn.value.trim());
    closeModal(); rm.lane = 'todo'; load(true);
    if (!pend) { const done = tr`เพิ่ม${ckind === 'event' ? tr`นัด` : tr`การ์ด`}ให้ ${room.name} แล้ว`, rt = await reachText(id); toast(rt ? `${done} · ${rt}` : done); }
    } finally { setBusy(false); }
  };
  title.onkeydown = e => { if (e.key === 'Enter') go(); };
  const aiIn = () => ({ text: title.value, image: !title.value.trim() && shot ? { blob: shot.blob, thumb: shot.small } : null });
  const ai = aiAuto({ onResult: (k, r) => {
    const d = r.drafts[0]; if (!d || k !== ai.keyOf(aiIn()) || posting || !title.isConnected) return;
    if (!title.value.trim() && d.title) title.value = d.title; // รูปกระดานอย่างเดียว = ชื่องานจากรูป
    // 0.65.1 วิชาที่ไม่มีในชิป (เช่น นาฏศิลป์) ก็ใส่ให้ + เพิ่มชิปของวิชานั้น (เจ้าของ: "มันไม่ระบุวิชา ใช้ AI คิดหน่อยดิ")
    const sn = kind === 'class' && (subs.find(x => x.id === d.subject_id)?.name || d.subject_guess);
    if (sn && !touched.has('subject')) {
      if (![...chips.children].some(b => b.dataset.s === sn)) chips.append(chipOf({ name: sn, color: '#5E6B85' }));
      picked = sn; markChips();
    }
    if (d.due_date && d.due_date >= today() && !touched.has('date')) date.value = d.due_date;
    if (ckind === 'event' && d.due_time && !touched.has('time')) timeIn.value = d.due_time;
    if (d.description && !touched.has('note')) { noteIn.value = d.description; noteCnt.paint(); }
  } });
  title.addEventListener('input', () => ai.sched(aiIn()));
  date.addEventListener('change', () => touched.add('date'));
  timeIn.addEventListener('change', () => touched.add('time'));
  noteIn.addEventListener('input', () => touched.add('note'));
  const tip = kind === 'group' ? tr`คนที่เลือกจะได้แจ้งเตือน`
    : myRole() === 'member' ? tr`เพื่อนยืนยัน 2 คน แล้วขึ้นให้ทั้งห้อง` : tr`ขึ้นให้ทั้งห้องทันที`;
  openModal({ title: kind === 'class' ? tr`เพิ่มการ์ดให้ทั้งห้อง` : kind === 'club' ? tr`เพิ่มงานหรือนัด` : tr`เพิ่มงานของกลุ่ม`, body: h('div.rm-form',
    kind === 'club' ? ckinds : '', titleBox, titleOk.err, counter(title),
    kind === 'class' ? [h('p.rm-grp', tr`วิชา`), chips] : '', dueBox, evBox,
    h('p.rm-grp', tr`รายละเอียด`), noteIn, noteCnt,
    kind === 'group' ? [h('p.rm-grp', tr`ใครทำ (ไม่เลือกก็ได้)`), ownChips] : '',
    shotBox, kind === 'class' ? [h('p.rm-grp', tr`รู้มาจากไหน`), srcs] : '', dupBox,
    h('p.rm-tip', tip)),
    foot: goBtn, onClose: () => ai.stop() });
  setTimeout(() => title.focus(), 300);
}
