// 0.99.66 Google Classroom → งานเข้าแอปเอง (เจ้าของ: "เอาแค่ classroom พอ มาทำกัน")
//   ฝั่งนี้มีแค่เชื่อม/ยกเลิก · คนดึงงานคือเซิร์ฟเวอร์ (supabase/functions/classroom ทุก 30 นาที แม้ไม่ได้เปิดแอป) → ลงมาทางซิงก์เดิม
//   เชื่อม: สุ่ม state + verifier เก็บในเครื่อง → หน้าเลือกบัญชีของ Google → กลับมา ?code=…&state=gc.… → ส่งให้เซิร์ฟเวอร์แลก
//   ลิงก์กลับที่ไม่ได้เริ่มจากเครื่องนี้ (state ไม่ตรง) = ไม่รับ
import { tr } from '../i18n.js';
import { MONTH_SHORT } from '../domain/dates.js';
import { h, ic, toast, openModal, closeModal, copyText } from '../ui/kit.js';
import { app } from './shared.js';
import { isNative, openSheet, SITE } from '../native.js';

const PENDING = 'sabaii-gc', ON = 'sabaii-gc-on';
const when = iso => { const d = new Date(iso), t = d.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }); return d.toDateString() === new Date().toDateString() ? t : `${d.getDate()} ${MONTH_SHORT[d.getMonth()]} ${t}`; };
const b64 = u8 => btoa(String.fromCharCode(...u8)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const random = n => b64(crypto.getRandomValues(new Uint8Array(n)));
const back = () => location.origin + location.pathname;

/** ลิงก์กลับจาก Google ของการเชื่อม Classroom (ไม่ใช่การเข้าสู่ระบบ) */
export const isClassroomReturn = search => (new URLSearchParams(search).get('state') || '').startsWith('gc.');
export const classroomUrl = t => /^https:\/\/classroom\.google\.com\//.test(t?.gc?.url || '') ? t.gc.url : '';

let status; // undefined = ยังไม่รู้ · null = ไม่ได้เชื่อม
const remember = s => { status = s; try { s && s.state !== 'revoked' ? localStorage.setItem(ON, '1') : localStorage.removeItem(ON); } catch {} return s; };
const linked = () => { try { return localStorage.getItem(ON) === '1'; } catch { return false; } };
const load = async () => remember(await app.cloud.rpc('classroom_status') || null);

/** ค่าท้ายแถวในตั้งค่า · ถามเซิร์ฟเวอร์ครั้งเดียวต่อการเปิดแอป */
let asked = false;
export function classroomLabel() {
  if (!asked && app.cloud?.user() && navigator.onLine) { asked = true; const was = linked(); load().then(() => { if (was !== linked() || status?.state === 'revoked') app.refresh?.(); }, () => {}); }
  return status?.state === 'revoked' ? tr`ต้องเชื่อมใหม่` : linked() ? tr`เชื่อมแล้ว` : null;
}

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
  const st = h('p.wl-st.gc-wait', { role: 'status', 'aria-live': 'polite' }, tr`กำลังดึงงานจาก Classroom…`);
  const api = openModal({ title: 'Google Classroom', body: h('div.wl-box', scene(), st) });
  try {
    const r = await app.cloud.fn('classroom', { action: 'finish', code: q.get('code'), verifier: p.verifier, back: back() });
    await app.sync?.syncNow?.();
    await load().catch(() => {});
    api.close(true); app.refresh?.();
    if (!r.ok) return openClassroom();
    toast(r.added ? tr`เชื่อมแล้ว · ได้งานมา ${r.added} งาน` : tr`เชื่อมแล้ว · ตอนนี้ไม่มีงานค้างใน Classroom`);
  } catch (e) { api.close(true); toast(e.offline ? tr`ต้องต่อเน็ตก่อน` : e.message); }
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
// ประกาศของครูอยู่ข้างหลัง งานใน SABAii วางทับข้างหน้า = เล่าทั้งเรื่องในภาพเดียว
const scene = () => h('div.wl-stage.gc-stage', { 'aria-hidden': 'true' },
  h('div.gc-post', h('small', tr`ครูโพสต์ใน Classroom`), h('b', tr`แบบฝึกหัด 4.3`), h('span', tr`กำหนดส่ง พรุ่งนี้ 16:00`)),
  h('div.wl-widget.gc-task', h('div.wl-row', h('i.wl-ck', { style: { '--c': '#1769D2' } }),
    h('div.wl-tx', h('b', tr`แบบฝึกหัด 4.3`), h('small', h('i.wl-dot', { style: { '--c': '#1769D2' } }), tr`คณิตศาสตร์`)), h('span.wl-due.hot', tr`พรุ่งนี้`))));
const point = (icon, text) => h('li', h('span.wl-ic', { html: ic(icon) }), h('span', text));

/** โรงเรียนต้องอนุญาตก่อน (บัญชีโรงเรียนของนักเรียนอายุต่ำกว่า 18): ข้อความพร้อมส่งให้ครูผู้ดูแลระบบ */
function askSchool(open = false) {
  const msg = tr`ขออนุญาตใช้แอป SABAii (sabaii.app) กับบัญชีโรงเรียน แอปอ่านรายชื่อห้องเรียนและงานของนักเรียนใน Google Classroom อย่างเดียว แก้หรือส่งงานแทนไม่ได้ ผู้ดูแลระบบอนุญาตได้ที่ admin.google.com ในเมนูความปลอดภัย › การควบคุม API › จัดการสิทธิ์เข้าถึงของแอป · รายละเอียด ${SITE}/privacy/`;
  return h('details.wl-how', open ? { open: '' } : {}, h('summary', tr`Google บอกว่าโรงเรียนต้องอนุญาตก่อน?`),
    h('p.gc-ask', tr`ส่งข้อความนี้ให้ครูที่ดูแลระบบของโรงเรียน อนุญาตครั้งเดียวใช้ได้ทั้งโรงเรียน`),
    h('button.btn.ghost.full', { type: 'button', id: 'gc-copy', onclick: async () => toast(await copyText(msg) ? tr`คัดลอกแล้ว` : tr`คัดลอกไม่สำเร็จ`) }, tr`คัดลอกข้อความ`));
}

export async function openClassroom() {
  const box = h('div.wl-box', scene(), h('p.wl-st', { role: 'status' }, tr`กำลังโหลด…`));
  const api = openModal({ title: 'Google Classroom', body: box });
  let err = '';
  try { await load(); } catch (e) { err = e.offline ? tr`ต้องต่อเน็ตก่อน` : tr`ยังเปิดใช้ Classroom ไม่ได้ รออัปเดตอีกนิดนะ`; }
  const st = h('p.wl-st', { role: 'status', 'aria-live': 'polite' }, err);
  const again = status?.state === 'revoked';
  const link = h('button.btn.primary.full.wl-go', { id: 'gc-link', type: 'button', onclick: () => start(link, st) }, again ? tr`เชื่อมอีกครั้ง` : tr`เชื่อม Google Classroom`);
  link.disabled = !!err;
  const pick = h('p.gc-pick', tr`เลือกบัญชี Google ที่ใช้เข้าห้องเรียน ใช้คนละบัญชีกับ SABAii ได้`);
  if (!status) {
    // แอป Android แท้: Google ไม่ส่งกลับเข้าแอปได้โดยตรง → เชื่อมบนเว็บครั้งเดียว งานตามมาทุกเครื่อง
    const go = isNative ? h('button.btn.primary.full.wl-go', { type: 'button', onclick: () => openSheet(SITE + '/app/#/classroom') }, tr`เชื่อมที่ sabaii.app`) : link;
    box.replaceChildren(scene(), h('h3.wl-h', tr`ครูสั่งใน Classroom แอปจดให้`),
      h('ul.wl-pts', point('cal', tr`ได้ชื่องาน วันส่ง และคำสั่งของครู`), point('check', tr`กดส่งใน Classroom แล้ว ในแอปขึ้นว่าส่งแล้ว`), point('lock', tr`อ่านได้อย่างเดียว แก้หรือส่งงานแทนไม่ได้`)),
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
  box.replaceChildren(scene(),
    h('div.gc-acc', h('span.wl-ic', { html: ic('school') }), h('div', h('b', status.email || 'Google Classroom'), h('small', status.synced_at ? tr`ดึงงานล่าสุด ${when(status.synced_at)}` : tr`ยังไม่เคยดึงงาน`))),
    h('p.wl-note' + (status.state === 'ok' ? '' : '.warn'), say),
    again ? link : now, again ? pick : '', st, status.state === 'blocked' ? askSchool(true) : '', off);
  return api;
}
