// 0.99.66 Google Classroom → งานเข้าแอปเอง (เจ้าของ: "เอาแค่ classroom พอ มาทำกัน")
//   ฝั่งนี้มีแค่เชื่อม/ยกเลิก · คนดึงงานคือเซิร์ฟเวอร์ (supabase/functions/classroom ทุก 30 นาที แม้ไม่ได้เปิดแอป) → ลงมาทางซิงก์เดิม
//   เชื่อม: สุ่ม state + verifier เก็บในเครื่อง → หน้าเลือกบัญชีของ Google → กลับมา ?code=…&state=gc.… → ส่งให้เซิร์ฟเวอร์แลก
//   ลิงก์กลับที่ไม่ได้เริ่มจากเครื่องนี้ (state ไม่ตรง) = ไม่รับ
import { tr } from '../i18n.js';
import { MONTH_SHORT } from '../domain/dates.js';
import { h, ic, toast, openModal, closeModal, copyText, badge } from '../ui/kit.js';
import { app, S, subj, dueInfo } from './shared.js';
import { isNative, openSheet, SITE } from '../native.js';

const PENDING = 'sabaii-gc', ON = 'sabaii-gc-on', CAN = 'sabaii-gc-can', HIDE = 'sabaii-gc-hide';
const flag = k => { try { return localStorage.getItem(k) === '1'; } catch { return false; } };
const setFlag = (k, on) => { try { on ? localStorage.setItem(k, '1') : localStorage.removeItem(k); } catch {} };
const when = iso => { const d = new Date(iso), t = d.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }); return d.toDateString() === new Date().toDateString() ? t : `${d.getDate()} ${MONTH_SHORT[d.getMonth()]} ${t}`; };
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

/** ถามเซิร์ฟเวอร์ครั้งเดียวต่อการเปิดแอป · คำตอบต่างจากที่จำไว้ = วาดหน้าใหม่ */
let asked = false;
function probe() {
  if (asked || !app.cloud?.user() || !navigator.onLine) return;
  asked = true;
  const key = () => [flag(CAN), linked(), broken()].join(), was = key();
  load().catch(e => { if (e.offline) asked = false; }).then(() => { if (key() !== was) app.refresh?.(); });
}
/** ค่าท้ายแถวในตั้งค่า */
export function classroomLabel() { probe(); return broken() ? tr`ต้องเชื่อมใหม่` : linked() ? tr`เชื่อมแล้ว` : null; }
export const classroomReady = () => { probe(); return flag(CAN) || linked(); };
/** งานที่มาจาก Classroom (ไม่นับที่ลบ) */
export const fromClassroom = t => !!t?.gc && !t.deleted_at;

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
    api.close(true); app.refresh?.();
    if (!r.ok) return openClassroom();
    if (r.added) arrived(r.added); else toast(tr`เชื่อมแล้ว · ตอนนี้ไม่มีงานค้างใน Classroom`);
  } catch (e) { api.close(true); toast(e.offline ? tr`ต้องต่อเน็ตก่อน` : e.message); }
}
/** เชื่อมเสร็จ: โชว์งานจริงที่เพิ่งได้มา แตะเข้าไปดูได้เลย */
function arrived(n) {
  const list = newest(4), more = n - list.length;
  const api = openModal({ title: 'Google Classroom', body: h('div.wl-box.gc-box', board({ head: tr`ได้งานมา ${n} งาน`, sub: tr`จากนี้งานใหม่เข้าแอปเอง ไม่ต้องจดซ้ำ` }, list.map((t, i) => taskSlip(t, i))),
    more > 0 ? h('p.gc-pick', tr`และอีก ${more} งาน`) : '', h('button.btn.primary.full.wl-go', { id: 'gc-done', type: 'button', onclick: () => api.close() }, tr`เยี่ยม`)) });
}

/** กลับมาที่แอป = ถามงานใหม่เงียบ ๆ (เซิร์ฟเวอร์ดึงเองทุก 30 นาทีอยู่แล้ว · เว้นอย่างน้อย 10 นาที) */
let last = 0;
export async function freshen() {
  if (!linked() || !app.cloud?.user() || !navigator.onLine || Date.now() - last < 6e5) return;
  last = Date.now();
  try { const r = await app.cloud.fn('classroom', { action: 'sync' }); if (r?.added) await app.sync?.syncNow?.(); } catch {}
}

/** ลบบัญชี: คืนสิทธิ์ให้ Google ด้วย (ล้มก็ไม่เป็นไร แถวในฐานข้อมูลหายตามบัญชี) */
export async function dropClassroom() { try { if (linked()) await app.cloud.fn('classroom', { action: 'off' }); } catch {} }

/* ---------- กล่อง ---------- */
// กระดานเขียวของครู แล้วใบงานหล่นออกมาเป็นงานในแอป = ภาพเดียวกันทุกที่ (หน้าแรก · กล่องเชื่อม · ตอนได้งานมา)
/** ตรากระดานดำ (วาดเอง ไม่ใช่โลโก้ของ Google) */
export const BOARD = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4.5" width="18" height="12.5" rx="2.4"/><path d="m8.6 10.9 2.3 2.3 4.5-4.7"/><path d="M8 20.5h8"/></svg>';
const DEMO = [[tr`แบบฝึกหัด 4.3`, 'คณิตศาสตร์', '#1769D2', tr`ส่งพรุ่งนี้`], [tr`รายงานระบบนิเวศ`, 'ชีววิทยา', '#16B76A', tr`ส่งวันศุกร์`], [tr`ท่องศัพท์ Unit 5`, 'ภาษาอังกฤษ', '#F4A340', tr`ส่งวันจันทร์`]];
const slip = (i, mark, title, due, hot) => [mark, h('span.gc-tx', h('b', title), h('small' + (hot ? '.hot' : ''), due)), h('i.gc-ck')];
const demoSlip = ([title, name, color, due], i) => h('div.gc-slip', { style: { '--k': i } }, slip(i, badge({ id: 'demo', name, color, aliases: [] }), title, due, i === 0));
const ghost = i => h('div.gc-slip.ghost', { style: { '--k': i } }, h('span.badge'), h('span.gc-tx', h('b'), h('small')), h('i.gc-ck'));
const taskSlip = (t, i) => { const d = dueInfo(t); return h('button.gc-slip', { type: 'button', style: { '--k': i }, onclick: () => { closeModal(); setTimeout(() => app.openNotes(t.id), 80); } }, slip(i, badge(subj(t.subject_id)), t.title, d.text, d.urgent)); };
const newest = n => S().tasks.filter(t => fromClassroom(t) && t.status !== 'done').sort((a, b) => (a.due_date || '9').localeCompare(b.due_date || '9')).slice(0, n);
const board = ({ head, sub = '', live = false }, slips = [], demo = false) => h('div.gc-scene' + (slips.length ? '' : '.bare'),
  h('div.gc-board', live ? { role: 'status', 'aria-live': 'polite' } : {}, h('h3', head), sub ? h('p', sub) : ''),
  slips.length ? h('div.gc-slips', demo ? { 'aria-hidden': 'true' } : {}, slips) : '');
const intro = () => board({ head: tr`ครูสั่งใน Classroom แอปจดให้`, sub: tr`เชื่อมครั้งเดียว ไม่ต้องจดซ้ำ` }, DEMO.map(demoSlip), true);

/** หน้าแรก: การ์ดชวนเชื่อม ใต้กล่องจดงาน (= อีกทางที่งานเข้ามา) · เชื่อมแล้ว/กดปิด = หาย · การเชื่อมหลุด = กลับมาเตือน */
export function classroomCard() {
  probe();
  if (!app.cloud?.user() || !flag(CAN) || !broken() && (linked() || flag(HIDE))) return '';
  const off = broken();
  return h('section.gc-card' + (off ? '.off' : ''), { 'aria-label': 'Google Classroom' },
    h('button.gc-open', { type: 'button', id: 'gc-card', onclick: openClassroom },
      h('span.gc-say', h('b', off ? tr`Classroom หลุดการเชื่อมต่อ` : tr`งานใน Classroom เข้าแอปเอง`), h('small', off ? tr`งานใหม่จะยังไม่เข้า` : tr`เชื่อมครั้งเดียว ไม่ต้องจดซ้ำ`), h('span.gc-cta', off ? tr`เชื่อมอีกครั้ง` : tr`เชื่อมเลย`)),
      off ? '' : h('span.gc-fan', { 'aria-hidden': 'true' }, DEMO.map(([title, , color], i) => h('span', { style: { '--k': i, '--c': color } }, h('b', title))))),
    off ? '' : h('button.gc-x', { type: 'button', id: 'gc-hide', 'aria-label': tr`ซ่อนการ์ดนี้`, html: ic('close'), onclick: () => { setFlag(HIDE, true); app.refresh?.(); toast(tr`ซ่อนแล้ว · เชื่อมได้ทุกเมื่อที่ คลัง หรือ ตั้งค่า`); } }));
}
/** คลัง: วงกลม Classroom ข้าง "ของฉัน" · ยังไม่เชื่อม = มี ＋ แตะแล้วเชื่อม · เชื่อมแล้ว = เปิดเฉพาะงานจาก Classroom */
export function classroomDoor(show) {
  probe();
  if (!app.cloud?.user() || !flag(CAN) && !linked()) return '';
  const on = linked() && !broken();
  return h('button.hb-door', { type: 'button', id: 'gc-door', 'aria-label': on ? tr`งานจาก Classroom` : tr`เชื่อม Google Classroom`, onclick: () => on && S().tasks.some(fromClassroom) ? show() : openClassroom() },
    h('span.gc-dwrap', h('span.hb-dic.gc-dic', { html: BOARD }), on ? '' : h('i.gc-badge' + (broken() ? '.warn' : ''), broken() ? '!' : { html: ic('plus') })), h('span', 'Classroom'));
}

/** หน้างาน: ห้องเรียนที่ครูสั่ง + ไฟล์แนบ เปิดต้นฉบับได้ในแตะเดียว */
const safe = u => /^https:\/\/[^\s"'<>]+$/.test(u || '') ? u : '';
const out = u => ({ href: u, target: '_blank', rel: 'noopener noreferrer' });
export function classroomSource(t) {
  const url = classroomUrl(t); if (!url) return '';
  const files = (t.gc.files || []).filter(f => f?.n);
  return h('section.gc-src', h('a.gc-src-h', out(url), h('span.gc-dic', { html: BOARD }), h('span.gc-tx', h('b', t.gc.course || 'Google Classroom'), h('small', tr`ครูสั่งใน Classroom`)), h('span.gc-pill', tr`เปิดดู`)),
    files.length ? h('ul', files.map(f => { const body = [h('span', { html: ic(f.k === 'video' ? 'play' : f.k === 'link' ? 'link' : 'tasks') }), h('b', f.n)]; return h('li', safe(f.u) ? h('a', out(f.u), body, h('i', { html: ic('right') })) : h('div', body)); })) : '');
}
const point = (icon, text) => h('li', h('span.wl-ic', { html: ic(icon) }), h('span', text));

/** โรงเรียนต้องอนุญาตก่อน (บัญชีโรงเรียนของนักเรียนอายุต่ำกว่า 18): ข้อความพร้อมส่งให้ครูผู้ดูแลระบบ */
function askSchool(open = false) {
  const msg = tr`ขออนุญาตใช้แอป SABAii (sabaii.app) กับบัญชีโรงเรียน แอปอ่านรายชื่อห้องเรียนและงานของนักเรียนใน Google Classroom อย่างเดียว แก้หรือส่งงานแทนไม่ได้ ผู้ดูแลระบบอนุญาตได้ที่ admin.google.com ในเมนูความปลอดภัย › การควบคุม API › จัดการสิทธิ์เข้าถึงของแอป · รายละเอียด ${SITE}/privacy/`;
  return h('details.wl-how', open ? { open: '' } : {}, h('summary', tr`Google บอกว่าโรงเรียนต้องอนุญาตก่อน?`),
    h('p.gc-ask', tr`ส่งข้อความนี้ให้ครูที่ดูแลระบบของโรงเรียน อนุญาตครั้งเดียวใช้ได้ทั้งโรงเรียน`),
    h('button.btn.ghost.full', { type: 'button', id: 'gc-copy', onclick: async () => toast(await copyText(msg) ? tr`คัดลอกแล้ว` : tr`คัดลอกไม่สำเร็จ`) }, tr`คัดลอกข้อความ`));
}

export async function openClassroom() {
  const box = h('div.wl-box.gc-box', linked() ? board({ head: tr`กำลังโหลด…`, live: true }) : intro());
  const api = openModal({ title: 'Google Classroom', body: box });
  let err = '';
  try { await load(); } catch (e) { err = e.offline ? tr`ต้องต่อเน็ตก่อน` : tr`ยังเปิดใช้ Classroom ไม่ได้ รออัปเดตอีกนิดนะ`; }
  const st = h('p.wl-st', { role: 'status', 'aria-live': 'polite' }, err);
  const again = broken();
  const link = h('button.btn.primary.full.wl-go', { id: 'gc-link', type: 'button', onclick: () => start(link, st) }, again ? tr`เชื่อมอีกครั้ง` : tr`เชื่อม Google Classroom`);
  link.disabled = !!err;
  const pick = h('p.gc-pick', tr`เลือกบัญชี Google ที่ใช้เข้าห้องเรียน ใช้คนละบัญชีกับ SABAii ได้`);
  if (!status) {
    // แอป Android แท้: Google ไม่ส่งกลับเข้าแอปได้โดยตรง → เชื่อมบนเว็บครั้งเดียว งานตามมาทุกเครื่อง
    const go = isNative ? h('button.btn.primary.full.wl-go', { type: 'button', onclick: () => openSheet(SITE + '/app/#/classroom') }, tr`เชื่อมที่ sabaii.app`) : link;
    box.replaceChildren(box.firstChild.classList.contains('bare') ? intro() : box.firstChild, // ภาพเดิมค้างไว้ ท่าใบงานหล่นไม่เล่นซ้ำ
      h('ul.wl-pts', point('cal', tr`ได้ชื่องาน วันส่ง และคำสั่งของครู`), point('check', tr`ส่งใน Classroom แล้ว แอปติ๊กให้เอง`), point('lock', tr`อ่านได้อย่างเดียว แก้หรือส่งงานแทนไม่ได้`)),
      go, isNative ? h('p.gc-pick', tr`เชื่อมบนเว็บครั้งเดียว งานเข้าแอปนี้ด้วย`) : pick, st, isNative ? '' : askSchool());
    return api;
  }
  const say = again ? tr`Google ตัดการเชื่อมแล้ว งานใหม่จะยังไม่เข้า` : status.state === 'blocked' ? tr`Google ไม่ให้อ่านงานจากบัญชีนี้ โรงเรียนอาจต้องอนุญาตก่อน`
    : status.state === 'retry' ? tr`รอบล่าสุดดึงงานไม่สำเร็จ เดี๋ยวลองใหม่ให้เอง` : tr`งานใหม่เข้าเองทุกครึ่งชั่วโมง แม้ไม่ได้เปิดแอป`;
  const now = h('button.btn.ghost.full', { id: 'gc-now', type: 'button', onclick: async () => {
    now.disabled = true; st.textContent = tr`กำลังดึงงานจาก Classroom…`;
    try {
      const r = await app.cloud.fn('classroom', { action: 'sync' });
      await app.sync?.syncNow?.();
      if (!r.ok) { api.close(true); return void openClassroom(); }
      st.textContent = r.added ? tr`ได้งานใหม่ ${r.added} งาน` : tr`ไม่มีงานใหม่`;
    } catch (e) { st.textContent = e.offline ? tr`ต้องต่อเน็ตก่อน` : e.message; }
    now.disabled = false;
  } }, tr`ดึงงานตอนนี้`);
  const off = h('button.wl-off', { id: 'gc-off', type: 'button', onclick: async () => {
    off.disabled = true;
    try { await app.cloud.fn('classroom', { action: 'off' }); remember(null); closeModal(); app.refresh?.(); toast(tr`เลิกเชื่อม Classroom แล้ว · งานที่ดึงมายังอยู่`); }
    catch (e) { off.disabled = false; toast(e.offline ? tr`ต้องต่อเน็ตก่อน` : tr`เลิกเชื่อมไม่สำเร็จ ลองอีกครั้ง`); }
  } }, tr`เลิกเชื่อม`);
  const got = again ? [] : newest(3);
  box.replaceChildren(board({ head: again ? tr`การเชื่อมหลุดแล้ว` : status.state === 'blocked' ? tr`ยังอ่านงานไม่ได้` : tr`เชื่อมอยู่`, sub: status.email || '' }, got.map((t, i) => taskSlip(t, i))),
    h('p.wl-note' + (status.state === 'ok' ? '' : '.warn'), say, h('small', status.synced_at ? tr`ดึงงานล่าสุด ${when(status.synced_at)}` : tr`ยังไม่เคยดึงงาน`)),
    again ? link : now, again ? pick : '', st, status.state === 'blocked' ? askSchool(true) : '', off);
  return api;
}
