// บัญชีและซิงก์ (หน้า "ฉัน") — สถานะซิงก์ · ออกจากระบบ · ลบบัญชี · เข้าสู่ระบบอยู่ที่ login.js (ต้องเข้าก่อนใช้แอป)
import { tr, LOCALE } from '../i18n.js';
import { h, ic, put, toast, openModal, closeModal, confirmBox } from '../ui/kit.js';
import { withPhoto } from './avatar.js';
import { app } from './shared.js';
import { showLogin } from './login.js';
import { disable as pushOff } from './notify.js';
import { blockedSheet } from './safety.js';
import { unlinkWidgets } from './widget.js';
import { dropClassroom } from './classroom.js';

const hhmm = iso => new Date(iso).toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' });

/** ข้อความสั้นของสถานะ — ใช้ทั้งในแถวหน้าฉันและในกล่องบัญชี */
export function syncLabel(st = app.sync?.status()) {
  if (!app.cloud?.user()) return tr`ยังไม่เข้าสู่ระบบ`;
  if (!st) return '';
  if (st.state === 'syncing') return st.total >= 3 ? tr`กำลังซิงก์ ${st.sent}/${st.total}` : tr`กำลังซิงก์…`;
  if (st.state === 'offline') return st.pending ? tr`ออฟไลน์ · รอส่ง ${st.pending}` : tr`ออฟไลน์`;
  if (st.state === 'error') return tr`ซิงก์ไม่สำเร็จ`;
  if (st.state === 'signedout') return tr`ต้องเข้าสู่ระบบใหม่`;
  return st.last ? tr`ซิงก์แล้ว ${hhmm(st.last)}` : tr`ซิงก์แล้ว`;
}

export function openAccount() { app.cloud.user() ? accountModal() : showLogin(app.cloud); }

/** หลังเข้าสู่ระบบ: เครื่องนี้เคยเป็นของบัญชีอื่น → ล้างเครื่องก่อน (ไม่ให้งานของคนอื่นปนเข้าบัญชีนี้) · ไม่งั้นซิงก์เลย
    0.99.85 งานเดิมขึ้นบัญชีนั้นครบแล้ว = ไม่มีอะไรหาย → สลับให้เลย ไม่ถาม · ถามเฉพาะตอนมีของค้างส่ง
    SWITCHED = เพิ่งสลับให้บัญชีนี้ไปแล้วแต่เครื่องยังไม่ถูกล้าง (ฐานพัง) → กลับไปถาม ไม่โหลดหน้าวนไม่จบ */
const SWITCHED = 'sabaii-switched';
const switched = v => { try { if (v === undefined) return sessionStorage.getItem(SWITCHED); v ? sessionStorage.setItem(SWITCHED, v) : sessionStorage.removeItem(SWITCHED); } catch {} return null; };
export async function afterSignIn(u) {
  if (await app.sync.ownerConflict(u.id)) {
    // งานของบัญชีเดิมที่ยังไม่ได้ส่งขึ้นบัญชีนั้น จะหายถ้าล้างตอนนี้ — บอกตรง ๆ
    const unsent = await app.sync.pendingCount();
    if (!unsent && switched() !== u.id) { switched(u.id); await pushOff(); await wipeDevice({ stay: true }); return; }
    const body = unsent
      ? tr`ต้องล้างงานในเครื่องก่อนจึงจะใช้บัญชี ${u.email || u.name} ได้ · มีงานของบัญชีเดิม ${unsent} รายการที่ยังไม่ได้ส่งขึ้นบัญชีนั้น ถ้าล้างตอนนี้จะหายถาวร กดยกเลิก แล้วเข้าบัญชีเดิมเพื่อส่งขึ้นก่อน`
      : tr`ต้องล้างงานในเครื่องก่อนจึงจะใช้บัญชี ${u.email || u.name} ได้ (งานของบัญชีเดิมยังอยู่ในบัญชีนั้น)`;
    const ok = await confirmBox({ title: tr`เครื่องนี้มีงานของบัญชีอื่น`, body, ok: unsent ? tr`ล้าง (ทิ้ง ${unsent} รายการ) แล้วใช้บัญชีนี้` : tr`ล้างแล้วใช้บัญชีนี้`, danger: true });
    // 0.53.68 เครื่องนี้ยังรับแจ้งเตือนของบัญชีเดิมอยู่ → ปิดก่อนทั้งตอนล้างและตอนยกเลิก (ไม่งั้นเด็กอีกคนได้แจ้งเตือนงานของเจ้าของเดิม)
    await pushOff();
    if (!ok) { await app.cloud.signOut(); return; }
    await wipeDevice({ stay: true });
    return;
  }
  switched(null);
  toast(tr`เข้าสู่ระบบแล้ว · กำลังซิงก์งาน`);
  await app.sync.syncNow();
  const st = app.sync.status();
  toast(st.state === 'idle' ? tr`ซิงก์งานเรียบร้อย` : st.error || syncLabel(st));
}

function accountModal() {
  const u = app.cloud.user();
  const line = h('p.accsync', { 'aria-live': 'polite' });
  const paint = st => put(line, h('span.dot.' + (st.state === 'idle' ? 'ok' : st.state === 'syncing' ? 'busy' : 'warn')), syncLabel(st),
    st.error && st.state !== 'idle' ? h('small', st.error) : '',
    // 0.52 ส่งงานค้างหลายรายการ (เข้าบัญชีครั้งแรก / ออฟไลน์นาน) = แถบความคืบหน้าจริง
    st.state === 'syncing' && st.total >= 3 ? h('span.ld-prog', { role: 'progressbar', 'aria-label': tr`ส่งงานขึ้นบัญชี`, 'aria-valuemin': '0', 'aria-valuemax': String(st.total), 'aria-valuenow': String(st.sent), style: { '--v': Math.round(st.sent / st.total * 100) + '%' } }, h('i')) : '');
  const off = app.sync.onStatus(paint);
  paint(app.sync.status());

  openModal({ title: tr`บัญชีและซิงก์`, onClose: off, body: h('div',
    h('div.accuser', avatarEl(u), h('div', h('b', u.name || u.email), u.name ? h('small', u.email) : '')),
    line,
    h('button.btn.ghost.full', { id: 'acc-sync', onclick: () => app.sync.syncNow() }, h('span', { html: ic('cloud') }), tr` ซิงก์ตอนนี้`),
    h('div.mlist',
      h('button.list-btn', { id: 'acc-blocks', onclick: () => { closeModal(); setTimeout(blockedSheet, 300); } }, h('span.mi', { html: ic('block') }), h('span.lk', tr`คนที่บล็อก`)),
      h('a.list-btn', { id: 'acc-terms', href: '../terms/', target: '_blank', rel: 'noopener' }, h('span.mi', { html: ic('info') }), h('span.lk', tr`ข้อตกลงการใช้งาน`)),
      h('a.list-btn', { id: 'acc-privacy', href: '../privacy/', target: '_blank', rel: 'noopener' }, h('span.mi', { html: ic('lock') }), h('span.lk', tr`นโยบายความเป็นส่วนตัว`)),
      h('button.list-btn', { id: 'acc-out', onclick: signOut }, h('span.mi', { html: ic('logout') }), h('span.lk', tr`ออกจากระบบ`)),
      h('button.list-btn.dangertext', { id: 'acc-del', onclick: deleteAccount }, h('span.mi', { html: ic('trash') }), h('span.lk', tr`ลบบัญชี`)))) });
}

/** รูปของฉันในแถวบัญชี · โหลดไม่ได้ (ออฟไลน์) → ตัวอักษรแรก */
export function avatarEl(u, cls = 'span.avatar') {
  return withPhoto(h(cls, (u?.name || u?.email || '?').slice(0, 1).toUpperCase()));
}

/** ออกจากระบบ (ใช้ทั้งในกล่องบัญชีและปุ่มท้ายหน้าฉัน): ซิงก์ก่อน → ยืนยัน → ออก → ล้างเครื่อง → หน้าเข้าสู่ระบบ */
export async function signOut() {
  if (!app.cloud?.user()) return;
  await app.sync.syncNow();
  const pending = await app.sync.pendingCount();
  const ok = await confirmBox({ title: tr`ออกจากระบบ?`,
    body: pending ? tr`ยังมี ${pending} รายการที่ยังไม่ได้ขึ้นบัญชี (ไม่มีเน็ต?) ถ้าออกตอนนี้รายการเหล่านี้จะหาย` : tr`งานทั้งหมดอยู่ในบัญชีแล้ว เครื่องนี้จะถูกล้าง พอเข้าสู่ระบบอีกครั้งงานจะกลับมา`,
    ok: tr`ออกจากระบบ`, danger: !!pending });
  if (!ok) return;
  await pushOff(); // เครื่องนี้เลิกรับแจ้งเตือนของบัญชีนี้
  await unlinkWidgets(); // 0.60 วิดเจ็ต Android เลิกเห็นงานของบัญชีนี้
  app.leaving = true; // ออกเอง ไม่ใช่หลุด → ไม่ต้องโชว์ "เข้าสู่ระบบอีกครั้ง" ระหว่างล้างเครื่อง
  await app.cloud.signOut();
  await wipeDevice();
}

async function deleteAccount() {
  const ok = await confirmBox({ hold: true, title: tr`ลบบัญชีถาวร?`, body: tr`บัญชี งาน วิชา โน้ต รูปทั้งหมด และข้อความที่คุยในห้องจะถูกลบและกู้คืนไม่ได้ งานในเครื่องนี้จะถูกล้างด้วย ส่วนการ์ดงานที่เพิ่มให้ห้องยังอยู่แต่ไม่มีชื่อคุณ`, ok: tr`ลบ`, danger: true });
  if (!ok) return;
  app.leaving = true;
  await pushOff();
  await unlinkWidgets(); // 0.60 วิดเจ็ต Android เลิกเห็นงานของบัญชีนี้
  await dropClassroom(); // 0.99.66 คืนสิทธิ์อ่าน Classroom ให้ Google
  try { await app.cloud.deleteAccount(); }
  catch (e) { app.leaving = false; toast(e.offline ? tr`ต้องต่อเน็ตก่อนจึงจะลบบัญชีได้` : tr`ลบบัญชีไม่สำเร็จ: ${e.message}`); return; }
  await wipeDevice();
}

/** ล้างข้อมูลในเครื่องทั้งหมดแล้วเปิดแอปใหม่ (บัญชีบนคลาวด์ไม่ถูกแตะ) · stay = สลับบัญชี: เปิดใหม่ที่หน้าหลักเหมือนเพิ่งเข้าสู่ระบบ */
// 0.53.68 ค่าของเครื่อง (ไม่ใช่ข้อมูลผู้ใช้) ที่ล้างเครื่องแล้วยังเก็บไว้: ขนาดจอ · ลายกระดาษรายการงาน · เคยถามเรื่องแจ้งเตือนแล้ว ·
//   การเข้าสู่ระบบ (ล้างตอนเข้าบัญชีใหม่ = ต้องอยู่ต่อ) · รหัสเข้าห้องจากลิงก์ที่ยังไม่ได้ใช้
const DEVICE_KEYS = new Set(['sabaii.size', 'sabaii.klart', 'sabaii-push-asked', 'sabaii-auth', 'sabaii-pkce', 'sabaii-join', 'sabaii-join-ok', 'sabaii-join-name']);
async function wipeDevice({ stay = false } = {}) {
  closeModal();
  // ลบฐาน = แท็บนี้ถูกสั่งโหลดใหม่ด้วย (db.js onversionchange) → ตั้งปลายทางให้เสร็จก่อนลบ
  if (stay) try { sessionStorage.setItem('sabaii-just-in', '1'); } catch {}
  location.hash = stay ? '#/home' : '#/me';
  // ห้องที่จำไว้ · ห้องอ่านด้วยกัน · โปรไฟล์ที่ส่งแล้ว · ข้อตกลง ฯลฯ ไปกับบัญชี (เดิมลบแค่ sabaii-room-last)
  try { for (const k of Object.keys(localStorage)) if (k.startsWith('sabaii') && !DEVICE_KEYS.has(k)) localStorage.removeItem(k); } catch {}
  try { await caches.delete('room-photos'); await caches.delete('chat-photos'); await caches.delete('chat-bg'); } catch {} // รูปกระดานที่จำไว้ (0.33)
  await app.sync.clearDevice().catch(() => {}); // ล้างข้อมูลก่อน แล้วค่อยลบฐาน (ให้แท็บอื่นโหลดใหม่ตาม)
  await new Promise(res => { const r = indexedDB.deleteDatabase('sabaii'); r.onsuccess = r.onerror = r.onblocked = () => res(); });
  location.reload();
}
