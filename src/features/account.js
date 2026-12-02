// บัญชีและซิงก์ (หน้า "ฉัน") — สถานะซิงก์ · ออกจากระบบ · ลบบัญชี · เข้าสู่ระบบอยู่ที่ login.js (ต้องเข้าก่อนใช้แอป)
import { h, ic, put, toast, openModal, closeModal, confirmBox } from '../ui/kit.js';
import { app } from './shared.js';
import { showLogin } from './login.js';
import { disable as pushOff } from './notify.js';

const hhmm = iso => new Date(iso).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });

/** ข้อความสั้นของสถานะ — ใช้ทั้งในแถวหน้าฉันและในกล่องบัญชี */
export function syncLabel(st = app.sync?.status()) {
  if (!app.cloud?.user()) return 'ยังไม่เข้าสู่ระบบ';
  if (!st) return '';
  if (st.state === 'syncing') return 'กำลังซิงก์…';
  if (st.state === 'offline') return st.pending ? `ออฟไลน์ · รอส่ง ${st.pending}` : 'ออฟไลน์';
  if (st.state === 'error') return 'ซิงก์ไม่สำเร็จ';
  if (st.state === 'signedout') return 'ต้องเข้าสู่ระบบใหม่';
  return st.last ? `ซิงก์แล้ว ${hhmm(st.last)}` : 'ซิงก์แล้ว';
}

export function openAccount() { app.cloud.user() ? accountModal() : showLogin(app.cloud); }

/** หลังเข้าสู่ระบบ: เครื่องนี้เคยเป็นของบัญชีอื่น → ล้างเครื่องก่อน (ไม่ให้งานของคนอื่นปนเข้าบัญชีนี้) · ไม่งั้นซิงก์เลย */
export async function afterSignIn(u) {
  if (await app.sync.ownerConflict(u.id)) {
    const keepUnsynced = async () => {
      if (!(await app.sync.pendingCount())) return false;
      const signingOut = app.cloud.signOut();
      showLogin(app.cloud, { error: 'เครื่องนี้มีข้อมูลที่ยังไม่ซิงก์ กรุณาเข้าบัญชีเดิมเพื่อซิงก์ก่อนเปลี่ยนบัญชี' });
      await signingOut;
      return true;
    };
    if (await keepUnsynced()) return;
    const ok = await confirmBox({ title: 'เครื่องนี้มีงานของบัญชีอื่น', body: `ต้องล้างงานในเครื่องก่อนจึงจะใช้บัญชี ${u.email || u.name} ได้ (งานของบัญชีเดิมยังอยู่ในบัญชีนั้น)`, ok: 'ล้างแล้วใช้บัญชีนี้', danger: true });
    if (app.cloud.user()?.id !== u.id) return;
    if (!ok) { await app.cloud.signOut(); return; }
    if (await keepUnsynced()) return;
    await wipeDevice();
    return;
  }
  toast(`เข้าสู่ระบบแล้ว · กำลังซิงก์งาน`);
  await app.sync.syncNow();
  const st = app.sync.status();
  toast(st.state === 'idle' ? 'ซิงก์งานเรียบร้อย' : st.error || syncLabel(st));
}

function accountModal() {
  const u = app.cloud.user();
  const line = h('p.accsync', { 'aria-live': 'polite' });
  const paint = st => put(line, h('span.dot.' + (st.state === 'idle' ? 'ok' : st.state === 'syncing' ? 'busy' : 'warn')), syncLabel(st),
    st.error && st.state !== 'idle' ? h('small', st.error) : '');
  const off = app.sync.onStatus(paint);
  paint(app.sync.status());

  openModal({ title: 'บัญชีและซิงก์', onClose: off, body: h('div',
    h('div.accuser', avatarEl(u), h('div', h('b', u.name || u.email), u.name ? h('small', u.email) : '', h('small', 'งานและสมุดซิงก์ทุกเครื่องที่เข้าบัญชีนี้'))),
    line,
    h('button.btn.ghost.full', { id: 'acc-sync', onclick: () => app.sync.syncNow() }, h('span', { html: ic('cloud') }), ' ซิงก์ตอนนี้'),
    h('div.mlist',
    h('button.list-btn', { id: 'acc-out', onclick: signOut }, h('span.mi', { html: ic('logout') }), h('span.lk', 'ออกจากระบบ', h('small', 'เก็บงานที่ยังไม่ได้ซิงก์ไว้ให้บัญชีนี้'))),
      h('button.list-btn.dangertext', { id: 'acc-del', onclick: deleteAccount }, h('span.mi', { html: ic('trash') }), h('span.lk', 'ลบบัญชี', h('small', 'ลบบัญชี งาน และรูปบนคลาวด์ถาวร'))))) });
}

/** รูปโปรไฟล์ Google · โหลดไม่ได้ (ออฟไลน์) → ตัวอักษรแรก */
export function avatarEl(u, cls = 'span.avatar') {
  return withPhoto(h(cls, (u?.name || u?.email || '?').slice(0, 1).toUpperCase()), u);
}

/** ใส่รูปโปรไฟล์ Google ทับตัวอักษรใน el (ถ้ามี) · รูปเสีย → เหลือตัวอักษรเดิม */
export function withPhoto(el, u = app.cloud?.user()) {
  if (u?.avatar) { const img = h('img', { src: u.avatar, alt: '', referrerpolicy: 'no-referrer' }); img.onerror = () => img.remove(); el.append(img); }
  return el;
}

/** ออกจากระบบหลังยืนยัน เก็บข้อมูลที่ยังไม่ซิงก์สำหรับบัญชีเดิม */
export async function signOut() {
  const user = app.cloud?.user();
  if (!user || app.leaving) return;
  await app.sync.syncNow();
  const pending = await app.sync.pendingCount();
  const ok = await confirmBox({ title: 'ออกจากระบบ?',
    body: pending ? `มี ${pending} รายการที่ยังไม่ได้ซิงก์ เครื่องนี้จะเก็บไว้ให้ซิงก์เมื่อเข้าบัญชีเดิมอีกครั้ง` : 'งานทั้งหมดอยู่ในบัญชีแล้ว · เครื่องนี้จะถูกล้าง เข้าสู่ระบบอีกครั้งงานจะกลับมา',
    ok: 'ออกจากระบบ' });
  if (!ok || app.cloud.user()?.id !== user.id || app.leaving) return;
  app.leaving = true;
  closeModal();
  document.documentElement.classList.add('gated');
  await pushOff(); // เครื่องนี้เลิกรับแจ้งเตือนของบัญชีนี้
  const keepLocal = pending || await app.sync.pendingCount();
  await app.cloud.signOut();
  if (keepLocal) {
    await clearRoomCache();
    location.reload();
  }
  else await wipeDevice();
}

async function deleteAccount() {
  const ok = await confirmBox({ title: 'ลบบัญชีถาวร?', body: 'บัญชี งาน วิชา โน้ต และรูปทั้งหมดบนคลาวด์จะถูกลบ กู้คืนไม่ได้ · งานในเครื่องนี้จะถูกล้างด้วย', ok: 'ลบบัญชีถาวร', danger: true });
  if (!ok) return;
  app.leaving = true;
  await pushOff();
  try { await app.cloud.deleteAccount(); }
  catch (e) { app.leaving = false; toast(e.offline ? 'ต้องต่อเน็ตก่อนจึงจะลบบัญชีได้' : `ลบบัญชีไม่สำเร็จ: ${e.message}`); return; }
  await wipeDevice();
}

async function clearRoomCache() {
  try { localStorage.removeItem('sabaii-room-last'); } catch {}
  try { await caches.delete('room-photos'); } catch {}
}

/** ล้างข้อมูลในเครื่องทั้งหมดแล้วเปิดแอปใหม่ (บัญชีบนคลาวด์ไม่ถูกแตะ) */
async function wipeDevice() {
  closeModal();
  await clearRoomCache();
  app.closeDB?.();
  await new Promise(res => { const r = indexedDB.deleteDatabase('sabaii'); r.onsuccess = r.onerror = r.onblocked = () => res(); });
  location.hash = '#/me';
  location.reload();
}
