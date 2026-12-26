// 0.93 รูปโปรไฟล์ของฉัน — ที่เดียวที่บอกว่า "ฉัน" ใช้รูปไหน ทุกหน้าถามที่นี่
//   เดิมหน้าฉันอ่านจาก prefs.avatar แต่หน้าแรก คลัง และแถวบัญชีอ่านรูป Google จากบัญชี → เปลี่ยนรูปแล้วที่อื่นไม่เปลี่ยนตาม
//   เลือกรูป = เก็บลงเครื่องและใช้ทันที แล้วค่อยส่งขึ้นบัญชีเบื้องหลัง (เดิมรอส่งให้เสร็จก่อนค่อยเก็บ เน็ตค้าง = รูปที่เลือกหาย)
//   ส่งไม่ได้ = จำไว้ (todo) ลองใหม่ตอนเปิดแอปครั้งหน้า
import { tr } from '../i18n.js';
import { h, toast, popMenu } from '../ui/kit.js';
import { app, S } from './shared.js';
import { ALLOWED, loadBitmap } from './images.js';

/** prefs.avatar = { kind: photo | google | none, data (256px ไว้แสดง), url (บนเซิร์ฟเวอร์ให้เพื่อนเห็น), at, todo = ยังไม่ได้ส่งขึ้นบัญชี }
 *  ยังไม่เคยเลือก = รูปของบัญชี (ที่เคยตั้งไว้ หรือรูป Google) · ไม่มี = ตัวอักษรแรกของชื่อ */
export function avatarPref(prefs = S().prefs) {
  const a = prefs.avatar && typeof prefs.avatar === 'object' ? prefs.avatar : {}, g = googlePic();
  if (a.kind === 'photo' && (a.data || a.url)) return { kind: 'photo', src: a.data || a.url };
  if (a.kind === 'none') return { kind: 'none', src: '' };
  const src = a.kind === 'google' ? g : app.cloud?.user()?.avatar || g;
  return src ? { kind: 'google', src } : { kind: 'none', src: '' };
}
export const googlePic = () => app.cloud?.accountAvatar?.() || '';
/** รูปของฉันในรายชื่อคน (ห้อง · โปรไฟล์): เลือกเองแล้ว = รูปนั้น · ยังไม่เคยเลือก = ตามที่เซิร์ฟเวอร์ส่งมา */
export const myPic = (fromServer = '') => S().prefs.avatar?.kind ? avatarPref().src : fromServer || avatarPref().src;
/** ใส่รูปของฉันทับตัวอักษรใน el · รูปเสีย/ไม่มีเน็ต = เหลือตัวอักษร */
export function withPhoto(el) {
  const { src } = avatarPref(); if (!src) return el;
  const img = h('img', { src, alt: '', referrerpolicy: 'no-referrer' }); img.onerror = () => img.remove(); el.append(img);
  return el;
}

/* ---------- เปลี่ยนรูป (ทุกครั้งที่รูปเปลี่ยนส่งเหตุการณ์ sabaii:avatar ให้หน้าที่เปิดอยู่วาดใหม่) ---------- */
const put = async a => { await app.store.setPref('avatar', a); dispatchEvent(new Event('sabaii:avatar')); };
let fresh = null; // รูปคมชัด 512px ที่เพิ่งเลือก { at, blob } (ในเครื่องเก็บแค่ 256px)
/** ใช้รูปนี้เลย (เสร็จเมื่อเก็บลงเครื่องแล้ว) · shot = { blob, data } เฉพาะ kind photo */
export async function setAvatar(kind, shot = null) {
  const was = S().prefs.avatar, at = Date.now();
  if (shot) fresh = { at, blob: shot.blob };
  await put(kind === 'photo' ? { kind, data: shot.data, url: '', at, todo: true } : { kind, at, todo: true });
  toast(kind === 'none' ? tr`เอารูปออกแล้ว` : tr`เปลี่ยนรูปแล้ว`, { label: tr`เลิกทำ`, run: async () => {
    const back = was?.kind ? was : { kind: 'google' };
    await put({ kind: back.kind, ...(back.kind === 'photo' ? { data: back.data || '', url: back.data ? '' : back.url || '' } : {}), at: Date.now(), todo: true });
    sendAvatar();
  } });
  sendAvatar(); // ไม่รอ: รูปใช้ได้ในเครื่องแล้ว
}
const waits = (a = S().prefs.avatar) => !!a?.kind && (!!a.todo || (a.kind === 'photo' && !a.url));
/** เข้าระบบอยู่ แต่รูปที่เลือกยังไม่ถึงเพื่อน */
export const avatarWaiting = () => !!app.cloud?.user() && waits();

let line = Promise.resolve();
/** รอบส่งที่ค้างอยู่จบแล้ว (สำเร็จหรือไม่ก็ตาม) */
export const avatarSettled = () => line;
/** ส่งรูปที่เลือกขึ้นบัญชี ทีละครั้งตามลำดับ · ล้ม = เงียบ (ยังเป็น todo) */
export const sendAvatar = () => (line = line.then(() => Promise.race([send(), new Promise(r => setTimeout(r, 40_000))])).catch(() => {}));
async function send() {
  const cloud = app.cloud, a = S().prefs.avatar;
  if (!cloud?.user() || !waits(a)) return;
  const still = () => { const n = S().prefs.avatar; return n?.kind === a.kind && n.at === a.at; }; // เปลี่ยนรูปอีกระหว่างส่ง = รอบนี้ไม่เอา
  let url = '';
  if (a.kind === 'photo') { if (!a.data) return; url = await cloud.uploadAvatar(fresh && fresh.at === a.at ? fresh.blob : blobOf(a.data)); }
  if (!still()) return;
  await cloud.linkAvatar(a.kind, a.kind === 'google' ? googlePic() || null : url || null);
  if (still()) { fresh = null; await app.store.setPref('avatar', { kind: a.kind, ...(url ? { data: a.data, url } : {}), at: a.at || Date.now() }); }
  await cloud.removeAvatars(url); // ลบไฟล์เก่าหลังรูปใหม่ใช้ได้แล้วเท่านั้น
}
function blobOf(data) { const s = atob(data.split(',')[1] || ''), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return new Blob([b], { type: 'image/jpeg' }); }
async function small(blob, n = 256) {
  const bmp = await loadBitmap(blob), c = document.createElement('canvas'); c.width = c.height = n;
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(bmp, 0, 0, n, n); bmp.close?.();
  return c.toDataURL('image/jpeg', .82);
}
/** ไฟล์รูป → หน้าปรับรูป (วงกลม) → ใช้เลย */
export async function useAvatarFile(file) {
  if (!file) return;
  let shot = null;
  try { shot = await (await import('./crop.js')).cropSquare(file, { title: tr`รูปโปรไฟล์`, round: true }); } catch (e) { toast(e.message || tr`เปิดรูปนี้ไม่ได้ ลองรูปอื่น`); }
  if (!shot) return;
  URL.revokeObjectURL(shot.url);
  try { await setAvatar('photo', { blob: shot.blob, data: await small(shot.blob) }); } catch { toast(tr`เปลี่ยนรูปไม่สำเร็จ ลองอีกครั้ง`); }
}
export function pickAvatar() {
  const inp = h('input', { type: 'file', accept: ALLOWED.join(','), hidden: true, onchange: () => { const f = inp.files?.[0]; inp.remove(); useAvatarFile(f); }, oncancel: () => inp.remove() });
  document.body.append(inp); inp.click();
}
export const shootAvatar = async () => useAvatarFile(await (await import('./camera.js')).liveCamera({ front: true }));
/** เมนูเปลี่ยนรูป (ปุ่มกล้องที่มุมรูปในหน้าฉัน) */
export function avatarMenu(at) {
  const now = avatarPref(), g = googlePic(), go = k => () => setAvatar(k);
  popMenu({ at, title: tr`รูปโปรไฟล์`, items: [['img', tr`เลือกรูป`, pickAvatar], ['camera', tr`ถ่ายรูป`, shootAvatar],
    g && now.src !== g && ['me', tr`ใช้รูป Google`, go('google')], now.kind !== 'none' && ['trash', tr`ไม่ใช้รูป`, go('none')]] });
}
