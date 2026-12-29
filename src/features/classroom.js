// 0.99.66 Google Classroom → งานเข้าแอปเอง (เจ้าของ: "เอาแค่ classroom พอ มาทำกัน")
//   ฝั่งนี้มีแค่เชื่อม/ยกเลิก · คนดึงงานคือเซิร์ฟเวอร์ (supabase/functions/classroom ทุก 30 นาที แม้ไม่ได้เปิดแอป) → ลงมาทางซิงก์เดิม
//   เชื่อม: สุ่ม state + verifier เก็บในเครื่อง → หน้าเลือกบัญชีของ Google → กลับมา ?code=…&state=gc.… → ส่งให้เซิร์ฟเวอร์แลก
//   ลิงก์กลับที่ไม่ได้เริ่มจากเครื่องนี้ (state ไม่ตรง) = ไม่รับ
import { tr, trc, isEn } from '../i18n.js';
import { MONTH_SHORT } from '../domain/dates.js';
import { h, ic, toast, openModal, closeModal, confirmBox, copyText, badge } from '../ui/kit.js';
import { app, S, subj, dueInfo, today } from './shared.js';
import { isNative, openSheet, SITE } from '../native.js';
import { notifyOn, notifyModal } from './notify.js';
import { finish } from './home.js';

const PENDING = 'sabaii-gc', ON = 'sabaii-gc-on', CAN = 'sabaii-gc-can', ROOMS = 'sabaii-gc-rooms', HIDE = 'sabaii-gc-hide';
const flag = k => { try { return localStorage.getItem(k) === '1'; } catch { return false; } };
const setFlag = (k, on) => { try { on ? localStorage.setItem(k, '1') : localStorage.removeItem(k); } catch {} };
const when = iso => { const d = new Date(iso), t = d.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }); return d.toDateString() === new Date().toDateString() ? t : `${d.getDate()} ${MONTH_SHORT[d.getMonth()]} ${t}`; };
const shortDay = ymd => { const [, m, d] = ymd.split('-').map(Number); return `${d} ${MONTH_SHORT[m - 1]}`; };
const b64 = u8 => btoa(String.fromCharCode(...u8)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const random = n => b64(crypto.getRandomValues(new Uint8Array(n)));
const back = () => location.origin + location.pathname;

/** ลิงก์กลับจาก Google ของการเชื่อม Classroom (ไม่ใช่การเข้าสู่ระบบ) */
export const isClassroomReturn = search => (new URLSearchParams(search).get('state') || '').startsWith('gc.');
export const classroomUrl = t => /^https:\/\/classroom\.google\.com\//.test(t?.gc?.url || '') ? t.gc.url : '';

let status; // undefined = ยังไม่รู้ · null = ไม่ได้เชื่อม
const remember = s => { status = s; setFlag(ON, s && s.state !== 'revoked'); return s; };
const linked = () => flag(ON);
const broken = () => status?.state === 'revoked';
// CAN = เซิร์ฟเวอร์เปิดระบบนี้แล้ว (มีฟังก์ชัน classroom_status) · ยังไม่ตั้งค่าตาม docs/CLASSROOM.md = ไม่ชวนใครกดปุ่มที่ยังใช้ไม่ได้
const load = async () => {
  try { const s = await app.cloud.rpc('classroom_status') || null; setFlag(CAN, true); return remember(s); }
  catch (e) { if (e.status === 404) setFlag(CAN, false); throw e; }
};

/* 0.99.81 ใครเห็นงานนี้: { id งาน: [ชื่อห้องที่เห็น] } จากเซิร์ฟเวอร์ · null = ยังไม่รู้ ไม่ติดป้าย (ห้ามบอก "ส่วนตัว" ถ้าไม่แน่ใจ) */
let seenBy = (() => { try { return JSON.parse(localStorage.getItem(ROOMS)); } catch { return null; } })();
export async function loadScopes() {
  if (!linked() || !app.cloud?.user()) return;
  try {
    const was = JSON.stringify(seenBy), now = JSON.stringify(await app.cloud.rpc('classroom_rooms') || {});
    if (was !== now) { seenBy = JSON.parse(now); try { localStorage.setItem(ROOMS, now); } catch {} app.refresh?.(); }
  } catch (e) { if (e.status === 404 && seenBy) { seenBy = null; try { localStorage.removeItem(ROOMS); } catch {} app.refresh?.(); } }
}
/** ป้าย: ห้องไหนเห็น / ส่วนตัว */
export function scopeTag(t) {
  if (!seenBy || !fromClassroom(t)) return '';
  const at = seenBy[t.id] || [];
  return h('span.gc-scope' + (at.length ? '.room' : ''), h('span', { 'aria-hidden': 'true', html: ic(at.length ? 'users' : 'lock') }), !at.length ? tr`ส่วนตัว` : at.length > 1 ? tr`${at.length} ห้อง` : isEn || /ห้อง/.test(at[0]) ? at[0] : tr`ห้อง ${at[0]}`);
}
/** ห้องใช้: เชื่อมอยู่ไหม · รายชื่อวิชาล่าสุด */
export const classroomOn = () => linked() && !broken();
export const classroomCourses = async () => (await load())?.courses || [];
/** ดึงงานรอบใหม่ (เพิ่งผูกห้อง) */
export const pullNow = async () => { try { await app.cloud.fn('classroom', { action: 'sync' }); await app.sync?.syncNow?.(); } catch {} await loadScopes(); };

/** ถามเซิร์ฟเวอร์ครั้งเดียวต่อการเปิดแอป · คำตอบต่างจากที่จำไว้ = วาดหน้าใหม่ */
let asked = false;
function probe() {
  if (asked || !app.cloud?.user() || !navigator.onLine) return;
  asked = true;
  const key = () => [flag(CAN), linked(), broken()].join(), was = key();
  load().catch(e => { if (e.offline) asked = false; }).then(() => { if (key() !== was) app.refresh?.(); loadScopes(); });
}
/** ค่าท้ายแถวในตั้งค่า */
export function classroomLabel() { probe(); const n = unseen().length; return broken() ? tr`ต้องเชื่อมใหม่` : !linked() ? null : n ? tr`${n} งานใหม่` : tr`เชื่อมแล้ว`; }
export const classroomReady = () => { probe(); return flag(CAN) || linked(); };
/** งานที่มาจาก Classroom (ไม่นับที่ลบ) */
export const fromClassroom = t => !!t?.gc && !t.deleted_at;
const byDue = (a, b) => (a.due_date || '9').localeCompare(b.due_date || '9') || (a.due_time || '9').localeCompare(b.due_time || '9');
/** งานเดียวกันไหม (ชื่อตรง วันส่งตรง) → กันซ้ำระหว่าง Classroom · การ์ดห้อง · งานที่จดเอง */
const norm = t => String(t || '').toLowerCase().replace(/[\s\-–.,()/:]/g, '');
export const sameWork = (a, b) => !!norm(a.title) && norm(a.title) === norm(b.title) && (a.due_date || '') === (b.due_date || '');
const already = t => S().tasks.some(o => o !== t && !o.gc && !o.deleted_at && o.status !== 'done' && sameWork(o, t));
/** งานที่ยังไม่ได้ตรวจ (เพิ่งเข้า หรือครูเลื่อนวันส่ง) · งานเข้าแอปและเตือนตามปกติแล้ว การตรวจแค่ยืนยันว่าใช่ของเรา → ลืมตรวจ = ไม่ตกหล่น */
const unseen = () => S().tasks.filter(t => fromClassroom(t) && !t.gc.ok && t.status !== 'done').sort(byDue);
const keep = t => app.store.patchTask(t.id, { gc: { ...t.gc, ok: true, was: null } });
// 0.99.79 เปิดดูงานเฉย ๆ ไม่นับว่าตรวจแล้ว: เลขแดงหายเมื่อกดเก็บไว้/รับทราบ/เอาออก หรือทำเสร็จเท่านั้น (เจ้าของ: "ยังไม่กด … แดงๆ ว่างานเข้าหายเลย")
/** ปิดกล่องแล้วไปหน้า Classroom · กล่องถอยประวัติของตัวเองก่อน (popstate) ไม่งั้นหน้าจะเด้งกลับ */
const closeToPage = api => new Promise(done => {
  const go = () => { clearTimeout(t); removeEventListener('popstate', go); requestAnimationFrame(() => { inside = true; location.hash = '#/classroom'; done(); }); };
  const t = setTimeout(go, 400); addEventListener('popstate', go); api.close(true);
});
let inside = false; // มาจากในแอป = ปุ่มกลับถอยประวัติ
export const goClassroom = () => { if (!linked() || broken()) return openClassroom(); inside = true; location.hash = '#/classroom'; };

async function start(btn, st) {
  btn.disabled = true; st.textContent = tr`กำลังไปหน้า Google…`;
  try {
    const verifier = random(48), state = 'gc.' + random(24);
    const challenge = b64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
    const r = await app.cloud.fn('classroom', { action: 'start', state, challenge, back: back() });
    if (!/^https:\/\/accounts\.google\.com\//.test(r?.url || '')) throw new Error(tr`เชื่อมไม่สำเร็จ ลองอีกครั้ง`);
    localStorage.setItem(PENDING, JSON.stringify({ state, verifier }));
    window.top.location.assign(r.url); // บนคอมแอปอยู่ในกรอบ: Google ไม่ยอมเปิดในกรอบ → ไปทั้งหน้าต่าง
  } catch (e) { btn.disabled = false; st.textContent = e.offline ? tr`ต้องต่อเน็ตก่อน` : e.status === 404 ? tr`ยังเปิดใช้ Classroom ไม่ได้ รออัปเดตอีกนิดนะ` : e.message; }
}

/** กลับจาก Google (main.js เรียกหลังเปิดข้อมูลในเครื่องแล้ว) */
export async function finishClassroom(search) {
  const q = new URLSearchParams(search);
  let p = null;
  try { p = JSON.parse(localStorage.getItem(PENDING)); localStorage.removeItem(PENDING); } catch {}
  if (!p || p.state !== q.get('state')) return toast(tr`ลิงก์นี้ไม่ได้เริ่มจากเครื่องนี้ ลองเชื่อมอีกครั้ง`);
  if (!q.get('code')) return toast(q.get('error') === 'access_denied' ? tr`ยังไม่ได้เชื่อม Classroom` : tr`เชื่อมไม่สำเร็จ ลองอีกครั้ง`);
  const api = openModal({ title: 'Google Classroom', body: h('div.wl-box.gc-box', board({ head: tr`กำลังดึงงานจาก Classroom…`, live: true }, [0, 1, 2].map(ghost))) });
  try {
    const r = await app.cloud.fn('classroom', { action: 'finish', code: q.get('code'), verifier: p.verifier, back: back() });
    await app.sync?.syncNow?.();
    await load().catch(() => {});
    app.refresh?.();
    await closeToPage(api); // เชื่อมเสร็จ = พาไปบ้านของมันเลย เห็นงานที่ได้มาและรู้ว่าอยู่ตรงไหน
  } catch (e) { api.close(true); toast(e.offline ? tr`ต้องต่อเน็ตก่อน` : e.message); }
}

/** กลับมาที่แอป = ถามงานใหม่เงียบ ๆ (เซิร์ฟเวอร์ดึงเองทุก 30 นาทีอยู่แล้ว · เว้นอย่างน้อย 10 นาที) */
let last = 0;
export async function freshen() {
  if (!linked() || !app.cloud?.user() || !navigator.onLine || Date.now() - last < 6e5) return;
  last = Date.now();
  try { const r = await app.cloud.fn('classroom', { action: 'sync' }); if (r?.added) await app.sync?.syncNow?.(); await loadScopes(); } catch {}
}

/** ลบบัญชี: คืนสิทธิ์ให้ Google ด้วย (ล้มก็ไม่เป็นไร แถวในฐานข้อมูลหายตามบัญชี) */
export async function dropClassroom() { try { if (linked()) await app.cloud.fn('classroom', { action: 'off' }); } catch {} }

/* ---------- กล่อง ---------- */
// กระดานเขียวของครู แล้วใบงานหล่นออกมาเป็นงานในแอป = ภาพเดียวกันทุกที่ (หน้าแรก · กล่องเชื่อม · ตอนได้งานมา)
/** ตรากระดานดำ (วาดเอง ไม่ใช่โลโก้ของ Google) */
/** 0.99.102 โลโก้ Classroom สีจริง (กระดานเขียว กรอบเหลือง คนสามคน) ใช้ตรงที่ต้องรู้ทันทีว่าคืออะไร */
export const GC_LOGO = '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="2" y="5" width="44" height="38" rx="4" fill="#FBBC04"/><rect x="7" y="10" width="34" height="28" fill="#0F9D58"/><g fill="#8FD3B0"><circle cx="14.6" cy="21.6" r="2.7"/><circle cx="33.4" cy="21.6" r="2.7"/><path d="M9.5 30.4v-1.2c0-2.2 3.4-3.3 5.1-3.3s5.1 1.1 5.1 3.3v1.2zM28.3 30.4v-1.2c0-2.2 3.4-3.3 5.1-3.3s5.1 1.1 5.1 3.3v1.2z"/></g><circle cx="24" cy="19.4" r="3.7" fill="#fff"/><path d="M16.6 30.4v-1.6c0-2.9 4.9-4.3 7.4-4.3s7.4 1.4 7.4 4.3v1.6z" fill="#fff"/><path d="M28 38h9v-1.6a1 1 0 0 0-1-1h-7a1 1 0 0 0-1 1z" fill="#fff"/></svg>';
export const BOARD = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4.5" width="18" height="12.5" rx="2.4"/><path d="m8.6 10.9 2.3 2.3 4.5-4.7"/><path d="M8 20.5h8"/></svg>';
const DEMO = [[tr`แบบฝึกหัด 4.3`, 'คณิตศาสตร์', '#1769D2', tr`ส่งพรุ่งนี้`], [tr`รายงานระบบนิเวศ`, 'ชีววิทยา', '#16B76A', tr`ส่งวันศุกร์`], [tr`ท่องศัพท์ Unit 5`, 'ภาษาอังกฤษ', '#F4A340', tr`ส่งวันจันทร์`]];
const slip = (i, mark, title, due, hot) => [mark, h('span.gc-tx', h('b', title), h('small' + (hot ? '.hot' : ''), due)), h('i.gc-ck')];
const demoSlip = ([title, name, color, due], i) => h('div.gc-slip', { style: { '--k': i } }, slip(i, badge({ id: 'demo', name, color, aliases: [] }), title, due, i === 0));
const ghost = i => h('div.gc-slip.ghost', { style: { '--k': i } }, h('span.badge'), h('span.gc-tx', h('b'), h('small')), h('i.gc-ck'));
const board = ({ head, sub = '', live = false }, slips = [], demo = false) => h('div.gc-scene' + (slips.length ? '' : '.bare'),
  h('div.gc-board', live ? { role: 'status', 'aria-live': 'polite' } : {}, h('h3', head), sub ? h('p', sub) : ''),
  slips.length ? h('div.gc-slips', demo ? { 'aria-hidden': 'true' } : {}, slips) : '');
const intro = () => board({ head: tr`ครูสั่งใน Classroom แอปจดให้` }, DEMO.map(demoSlip), true);

/** หน้าแรก: ไอคอนเล็กข้างรูปโปรไฟล์เท่านั้น (เจ้าของ: "ผมรักหน้าหลักของผมมาก ห้ามอะไรเข้าไป") · ห้ามใส่การ์ดกลับเข้าไปในหน้านี้
 *  มีงานใหม่ = เลข · การเชื่อมหลุด = ! · ไม่ใช้ Classroom = เอาออกได้ในกล่องเชื่อม */
export function classroomIcon() {
  probe();
  if (!app.cloud?.user() || !linked() && !broken() && (!flag(CAN) || flag(HIDE))) return '';
  const off = broken(), n = off ? 0 : unseen().length;
  return h('button.gc-top', { type: 'button', id: 'gc-top', 'aria-label': off ? tr`Classroom หลุดการเชื่อมต่อ` : n ? tr`งานจาก Classroom · ใหม่ ${n}` : linked() ? tr`งานจาก Classroom` : tr`เชื่อม Google Classroom`, onclick: goClassroom },
    h('span', { html: BOARD }), off || n ? h('i.gc-badge' + (off ? '' : '.n'), off ? '!' : n > 9 ? '9+' : String(n)) : '');
}
/** คลัง: วงกลม Classroom ข้าง "ของฉัน" = ที่อยู่ถาวร · ยังไม่เชื่อม = ＋ · มีงานใหม่ = จำนวน */
export function classroomDoor() {
  probe();
  if (!app.cloud?.user() || !flag(CAN) && !linked()) return '';
  const on = linked() && !broken(), n = unseen().length;
  return h('button.hb-door', { type: 'button', id: 'gc-door', 'aria-label': !on ? tr`เชื่อม Google Classroom` : n ? tr`งานจาก Classroom · ใหม่ ${n}` : tr`งานจาก Classroom`, onclick: goClassroom },
    h('span.gc-dwrap', h('span.hb-dic.gc-dic', { html: BOARD }), on && !n ? '' : h('i.gc-badge' + (on ? '.n' : ''), on ? String(n) : broken() ? '!' : { html: ic('plus') })), h('span', 'Classroom'));
}

/* ---------- หน้า #/classroom: บ้านของงานจาก Classroom ----------
   บนสุด = กระดานเขียว + งานใหม่ให้ตรวจ (เก็บไว้ / ไม่ใช่ของฉัน) → งานที่ยังไม่ส่ง → ห้องเรียนที่ดึง (ปิดได้) → การเชื่อม */
/** ส่งเข้าห้องได้: ยังไม่ส่งครู ยังไม่เลยกำหนด และยังไม่ได้อยู่ในห้อง · ไม่มีอะไรขึ้นห้องเองเด็ดขาด นักเรียนกดส่งเองทุกงาน */
export const sendable = t => fromClassroom(t) && t.status !== 'done' && !(t.due_date && t.due_date < today()) && !String(t.draft_key || '').startsWith('room:');
/** ครูเลื่อนวัน และงานนี้เราเป็นคนส่งเข้าห้อง → ถามว่าแก้วันในห้องด้วยไหม */
const roomDue = t => { if (String(t.draft_key || '').startsWith('room:')) import('./room.js').then(m => { const fix = m.dueFix(t); if (fix) toast(tr`การ์ดในห้องยังเป็นวันเดิม`, { label: tr`แก้วันในห้อง`, run: fix }); }).catch(() => {}); };
let busy = false, had = 0;
/* ห้องเรียนเยอะ (ปีเก่าที่ครูไม่ปิดก็ยังอยู่): รายการยาวเกิน MANY = โชว์ PEEK อันก่อน */
const MANY = 6, PEEK = 5;
let wide = {}; // รายการที่กดดูหมด · ออกจากหน้าแล้วเริ่มใหม่
const peek = (key, list) => list.length > MANY && !wide[key] ? list.slice(0, PEEK) : list;
const moreBtn = (key, total, label) => total > MANY ? h('button.gc-all', { type: 'button', id: 'gc-more-' + key, 'aria-expanded': String(!!wide[key]), onclick: () => { wide[key] = !wide[key]; app.refresh?.(); document.getElementById('gc-more-' + key)?.focus({ preventScroll: true }); } }, wide[key] ? tr`แสดงน้อยลง` : label) : '';
export function classroomView(root) {
  probe();
  if (!app.cloud?.user() || !linked() && !broken()) { // ยังไม่เชื่อม (ลิงก์ตรง) → คลัง + กล่องเชื่อม
    history.replaceState(history.state, '', location.pathname + '#/tasks');
    setTimeout(() => { app.refresh(); if (app.cloud?.user()) openClassroom(); }, 0);
    return;
  }
  if (!root.querySelector('.gc-page')) { wide = {}; setTimeout(loadScopes, 0); }
  const off = broken(), bad = off || status?.state === 'blocked', fresh = off ? [] : unseen(), moved = fresh.length > 0 && fresh.every(t => t.gc.was);
  const open = t => { location.hash = '#/task/' + encodeURIComponent(t.id); };
  const leave = (e, way) => { const el = e.currentTarget.closest('.gc-in'); el.classList.add('go', way); return new Promise(r => setTimeout(r, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 220)); };
  const inbox = peek('new', fresh).map((t, i) => { const d = dueInfo(t); return h('li.gc-in', { 'data-fk': 'g' + t.id, style: { '--k': Math.min(i, 5) } },
    h('button.gc-in-t', { type: 'button', onclick: () => open(t) }, badge(subj(t.subject_id)), h('span.gc-tx', h('b', t.title), h('small', t.gc.course), scopeTag(t)),
      h('span.gc-due' + (d.urgent ? '.hot' : ''), t.gc.was ? h('s', shortDay(t.gc.was)) : '', d.text)),
    t.gc.was && !moved ? h('p.gc-moved', tr`ครูเลื่อนวันส่ง`) : !t.gc.was && already(t) ? h('p.gc-moved', tr`มีงานนี้อยู่แล้ว`) : '',
    h('div.gc-in-a' + (t.gc.was ? '.one' : ''), t.gc.was ? '' : h('button.gc-no', { type: 'button', onclick: async e => { await leave(e, 'no'); await app.store.removeTask(t.id); toast(tr`เอาออกแล้ว`, { label: tr`เลิกทำ`, run: () => app.store.restoreTask(t.id) }); } }, already(t) ? tr`เอาออก` : tr`ไม่ใช่ของฉัน`),
      h('button.gc-yes', { type: 'button', onclick: async e => { await leave(e, 'yes'); await keep(t); if (t.gc.was) roomDue(t); } }, h('span', { html: ic('check') }), t.gc.was ? tr`รับทราบ` : trc('keep', 'เก็บไว้')))); });
  const todo = S().tasks.filter(t => fromClassroom(t) && t.status !== 'done' && !fresh.includes(t)).sort(byDue);
  const st = h('p.wl-st', { role: 'status', 'aria-live': 'polite' });
  const now = h('button.gc-now', { id: 'gc-now', type: 'button', disabled: busy, onclick: async () => {
    if (busy) return; busy = now.disabled = true; now.classList.add('spin');
    try {
      const r = await app.cloud.fn('classroom', { action: 'sync' });
      await app.sync?.syncNow?.(); await load().catch(() => {}); loadScopes();
      toast(!r.ok ? tr`ดึงงานไม่สำเร็จ ลองอีกครั้ง` : r.added ? tr`ได้งานใหม่ ${r.added} งาน` : tr`ไม่มีงานใหม่`);
    } catch (e) { toast(e.offline ? tr`ต้องต่อเน็ตก่อน` : e.message); }
    busy = false; app.refresh?.();
  }, html: ic('reset') + `<span>${tr`ดึงงานตอนนี้`}</span>` });
  const cut = h('button.wl-off', { id: 'gc-off', type: 'button', onclick: async () => {
    if (!await confirmBox({ title: tr`เลิกเชื่อม Classroom?`, body: tr`งานที่ดึงมาแล้วยังอยู่`, ok: tr`เลิกเชื่อม` })) return;
    cut.disabled = true;
    try { await app.cloud.fn('classroom', { action: 'off' }); remember(null); inside = false; location.hash = '#/tasks'; toast(tr`เลิกเชื่อมแล้ว`); }
    catch (e) { cut.disabled = false; toast(e.offline ? tr`ต้องต่อเน็ตก่อน` : tr`เลิกเชื่อมไม่สำเร็จ ลองอีกครั้ง`); }
  } }, tr`เลิกเชื่อม`);
  const skip = new Set(status?.skip || []), rooms = status?.courses || [];
  const head = off ? tr`การเชื่อมหลุดแล้ว` : status?.state === 'blocked' ? tr`ยังอ่านงานไม่ได้` : fresh.length ? moved ? tr`ครูเลื่อนวันส่ง ${fresh.length} งาน` : tr`งานใหม่ ${fresh.length} งาน` : tr`ตรวจครบแล้ว`;
  const y = root.scrollTop;
  root.replaceChildren(h('div.gc-page',
    h('header.gc-board' + (fresh.length ? '' : '.bare'), h('div.gc-bar', h('button.gc-back', { type: 'button', 'aria-label': tr`กลับ`, html: ic('back'), onclick: () => { if (inside) { inside = false; history.back(); } else location.hash = '#/tasks'; } }), h('b', 'Classroom'), off ? '' : now),
      h('h1', head), off ? h('button.gc-cta', { type: 'button', id: 'gc-again', onclick: openClassroom }, tr`เชื่อมอีกครั้ง`) : ''),
    fresh.length ? h('section.gc-inbox', { 'aria-label': tr`งานใหม่ให้ตรวจ` }, h('ul', { 'data-fbox': 'gc' }, inbox),
      h('div.gc-acts', moreBtn('new', fresh.length, tr`ดูอีก ${fresh.length - PEEK} งาน`), fresh.length > 1 ? h('button.gc-all', { type: 'button', id: 'gc-all', onclick: async e => { e.currentTarget.disabled = true; for (const t of fresh) await keep(t); toast(tr`เก็บครบ ${fresh.length} งานแล้ว`); } }, fresh.length > MANY ? tr`เก็บไว้ทั้ง ${fresh.length} งาน` : tr`เก็บไว้ทั้งหมด`) : '')) : '',
    status?.state === 'blocked' ? h('div.gc-block', askSchool(true)) : '',
    fresh.length && !todo.length ? '' : [h('div.gc-h', h('h2.msec', tr`ยังไม่ส่ง`), S().tasks.some(sendable) ? h('button', { type: 'button', id: 'gc-room', onclick: () => import('./room.js').then(m => m.classroomToRoom()) }, h('span', { html: ic('users') }), tr`ส่งให้ห้อง`) : ''),
    todo.length ? [h('ul.gc-list', peek('todo', todo).map(t => { const d = dueInfo(t); return h('li.tk', { 'data-fk': 'g' + t.id }, h('button', { type: 'button', onclick: () => open(t) }, badge(subj(t.subject_id)), h('span.gc-tx', h('b', t.title), h('small' + (d.urgent ? '.hot' : ''), d.text), scopeTag(t))),
      h('button.gc-tick', { type: 'button', 'aria-label': tr`ส่ง ${t.title} แล้ว`, onclick: e => { const b = e.currentTarget; b.disabled = true; b.classList.add('on'); setTimeout(() => finish(t.id), matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 320); } }, h('span', { html: ic('check') }))); })), moreBtn('todo', todo.length, tr`ดูอีก ${todo.length - PEEK} งาน`)]
      : h('p.gc-none', tr`ไม่มีงานค้าง`)],
    h('h2.msec', tr`การเชื่อมต่อ`),
    h('ul.gc-list.info', rooms.length ? h('li', h('button', { type: 'button', id: 'gc-rooms', onclick: openRooms }, h('span.gc-ic', { html: ic('book') }), h('b', trc('list', 'ห้องเรียน')), h('small', tr`เปิด ${rooms.filter(c => !skip.has(c.id)).length} จาก ${rooms.length}`), h('i', { html: ic('right') }))) : '',
      h('li', h('button', { type: 'button', id: 'gc-bell', onclick: notifyModal }, h('span.gc-ic', { html: ic('bell') }), h('b', tr`แจ้งเตือนงานใหม่`), h('small', notifyOn() ? tr`เปิด` : tr`ปิดอยู่`), h('i', { html: ic('right') }))),
      h('li', h('div', h('span.gc-ic', { html: ic('school') }), h('span.gc-tx', h('b', status?.email || 'Google Classroom'), h('small', bad ? tr`ยังดึงงานไม่ได้` : status?.synced_at ? tr`ดึงงานล่าสุด ${when(status.synced_at)}` : ''))))),
    cut));
  root.scrollTop = y;
  if (had && !fresh.length) requestAnimationFrame(() => { root.scrollTop = 0; }); // เพิ่งตรวจครบ = กลับขึ้นไปเห็นหัวกระดาน
  had = fresh.length;
}

/** กล่องห้องเรียนที่ดึงงาน: สวิตช์ "ทุกห้อง" + ทีละห้อง · เกิน MANY = แยก มีงาน / ยังไม่มีงาน / ปิดไว้ · ลำดับตรึงไว้ตอนเปิด แถวจะได้ไม่กระโดดหนีนิ้ว */
function openRooms() {
  const rooms = status?.courses || [], many = rooms.length > MANY, off = () => new Set(status?.skip || []);
  const left = c => S().tasks.filter(t => fromClassroom(t) && t.id.startsWith(`t_gc${c.id}_`) && t.status !== 'done');
  const n = new Map(rooms.map(c => [c.id, left(c).length])), was = off(), on = rooms.filter(c => !was.has(c.id));
  const groups = many ? [[trc('list', 'มีงาน'), on.filter(c => n.get(c.id)).sort((a, b) => n.get(b.id) - n.get(a.id))], [tr`ยังไม่มีงาน`, on.filter(c => !n.get(c.id))], [tr`ปิดไว้`, rooms.filter(c => was.has(c.id))]].filter(([, g]) => g.length) : [['', rooms]];
  const box = h('div.gc-rooms');
  const save = async (ids, on) => { // ห้องไหนบันทึกไม่ผ่านคงค่าเดิม
    const res = await Promise.allSettled(ids.map(id => app.cloud.rpc('classroom_skip', { p_course: id, p_skip: !on })));
    const done = ids.filter((_, i) => res[i].status === 'fulfilled'), now = off();
    done.forEach(id => on ? now.delete(id) : now.add(id)); if (status) status.skip = [...now];
    if (done.length < ids.length) toast(res.some(r => r.reason?.offline) ? tr`ต้องต่อเน็ตก่อน` : tr`บันทึกไม่สำเร็จ ลองอีกครั้ง`);
    paint(); app.refresh?.(); return done;
  };
  const drop = async ids => { for (const id of ids) await app.store.removeTask(id); toast(tr`ลบ ${ids.length} งานแล้ว`, { label: tr`เลิกทำ`, run: async () => { for (const id of ids) await app.store.restoreTask(id); } }); };
  const flip = (key, on, name, run) => h('button.rm-sw', { type: 'button', role: 'switch', 'data-c': key, 'aria-checked': String(on), 'aria-label': name, onclick: e => {
    e.currentTarget.setAttribute('aria-checked', String(!on)); box.querySelectorAll('.rm-sw').forEach(b => { b.disabled = true; }); run(!on); } });
  const one = async (c, on) => {
    if (!(await save([c.id], on)).length) return;
    const old = on ? [] : left(c).map(t => t.id);
    toast(on ? tr`เปิดแล้ว` : tr`ปิดแล้ว`, old.length ? { label: tr`ลบงานเดิม ${old.length} งาน`, run: () => drop(old) } : undefined);
  };
  const all = async on => {
    const ids = rooms.filter(c => off().has(c.id) === on).map(c => c.id), done = await save(ids, on);
    if (done.length === ids.length) toast(on ? tr`เปิดทุกห้องแล้ว` : tr`ปิดทุกห้องแล้ว`, { label: tr`เลิกทำ`, run: () => save(done, !on) });
  };
  const paint = () => {
    const skip = off(), full = !rooms.some(c => skip.has(c.id)), at = box.contains(document.activeElement) ? document.activeElement.dataset.c : '';
    const row = c => { const on = !skip.has(c.id); return h('li', h('b' + (on ? '' : '.dim'), c.name), many && on && n.get(c.id) ? h('small', tr`${n.get(c.id)} งาน`) : '', flip(c.id, on, c.name, v => one(c, v))); };
    box.replaceChildren(...[rooms.length > 1 ? h('ul.gc-list.rooms.every', h('li', h('b', tr`ทุกห้อง`), h('small', `${rooms.length - rooms.filter(c => skip.has(c.id)).length}/${rooms.length}`), flip('all', full, tr`ทุกห้อง`, all))) : '',
      groups.map(([name, g]) => [name ? h('h3.gc-sub', name) : '', h('ul.gc-list.rooms.each', g.map(row))])].flat(3).filter(Boolean));
    if (at) box.querySelector(`[data-c="${at}"]`)?.focus({ preventScroll: true });
  };
  paint();
  openModal({ title: trc('list', 'ห้องเรียน'), body: box });
}

/** หน้างาน: ห้องเรียนที่ครูสั่ง เปิดต้นฉบับได้ในแตะเดียว (คำสั่งกับไฟล์แนบอยู่ใน brief.js) */
export function classroomSource(t) {
  const url = classroomUrl(t); if (!url) return '';
  return h('section.gc-src', h('a.gc-src-h', { href: url, target: '_blank', rel: 'noopener noreferrer' }, h('span.gc-dic', { html: BOARD }), h('span.gc-tx', h('b', t.gc.course || 'Google Classroom'), h('small', tr`ครูสั่งใน Classroom`), scopeTag(t)), h('span.gc-pill', tr`เปิดดู`)));
}

/** โรงเรียนต้องอนุญาตก่อน (บัญชีโรงเรียนของนักเรียนอายุต่ำกว่า 18): ข้อความพร้อมส่งให้ครูผู้ดูแลระบบ */
function askSchool(open = false) {
  const msg = tr`ขออนุญาตใช้แอป SABAii (sabaii.app) กับบัญชีโรงเรียน แอปอ่านรายชื่อห้องเรียนและงานของนักเรียนใน Google Classroom อย่างเดียว แก้หรือส่งงานแทนไม่ได้ ผู้ดูแลระบบอนุญาตได้ที่ admin.google.com ในเมนูความปลอดภัย › การควบคุม API › จัดการสิทธิ์เข้าถึงของแอป · รายละเอียด ${SITE}/privacy/`;
  return h('details.wl-how', open ? { open: '' } : {}, h('summary', tr`โรงเรียนยังไม่อนุญาต?`),
    h('p.gc-ask', tr`ส่งข้อความนี้ให้ครูที่ดูแลระบบ`),
    h('button.btn.ghost.full', { type: 'button', id: 'gc-copy', onclick: async () => toast(await copyText(msg) ? tr`คัดลอกแล้ว` : tr`คัดลอกไม่สำเร็จ`) }, tr`คัดลอกข้อความ`));
}

export async function openClassroom() {
  const box = h('div.wl-box.gc-box', intro());
  const api = openModal({ title: 'Google Classroom', body: box });
  let err = '';
  try { await load(); } catch (e) { err = e.offline ? tr`ต้องต่อเน็ตก่อน` : tr`ยังเปิดใช้ Classroom ไม่ได้ รออัปเดตอีกนิดนะ`; }
  const st = h('p.wl-st', { role: 'status', 'aria-live': 'polite' }, err);
  const again = broken();
  const link = h('button.btn.primary.full.wl-go', { id: 'gc-link', type: 'button', onclick: () => start(link, st) }, again ? tr`เชื่อมอีกครั้ง` : tr`เชื่อม Google Classroom`);
  link.disabled = !!err;
  const pick = h('p.gc-pick', tr`ใช้บัญชีที่เข้าห้องเรียน · อ่านได้อย่างเดียว`);
  if (!status) {
    // แอป Android แท้: Google ไม่ส่งกลับเข้าแอปได้โดยตรง → เชื่อมบนเว็บครั้งเดียว งานตามมาทุกเครื่อง
    const go = isNative ? h('button.btn.primary.full.wl-go', { type: 'button', onclick: () => openSheet(SITE + '/app/#/classroom') }, tr`เชื่อมที่ sabaii.app`) : link;
    box.replaceChildren(box.firstChild, // ภาพเดิมค้างไว้ ท่าใบงานหล่นไม่เล่นซ้ำ
      go, pick, st, isNative ? '' : askSchool(),
      flag(HIDE) ? '' : h('button.wl-off', { type: 'button', id: 'gc-hide', onclick: () => { setFlag(HIDE, true); closeModal(); app.refresh?.(); toast(tr`เอาออกแล้ว · ยังเชื่อมได้ที่คลัง`); } }, tr`เอาไอคอนออกจากหน้าแรก`));
    return api;
  }
  if (!again) return void await closeToPage(api); // เชื่อมอยู่แล้ว (เครื่องอื่นเชื่อมไว้) → ไปหน้าของมัน
  box.replaceChildren(board({ head: tr`การเชื่อมหลุดแล้ว`, sub: status.email || '' }), link, pick, st);
  return api;
}
