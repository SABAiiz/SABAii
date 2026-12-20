// 0.53.70 แอป Android แท้ (Capacitor · โฟลเดอร์ native/) — ไฟล์แอปอยู่ในตัวแอป เปิดจาก https://localhost ไม่ผ่าน Chrome
//   ไม่มี bundler: คุยกับปลั๊กอินผ่าน window.Capacitor ที่แอปฉีดให้เอง (nativePromise / addListener) · บนเว็บไฟล์นี้ไม่ทำอะไร
const cap = globalThis.Capacitor;
export const isNative = !!cap?.isNativePlatform?.();
/** ที่อยู่ที่ Supabase ส่งกลับหลังเลือกบัญชี (เจ้าของต้องเพิ่มใน Supabase › Auth › URL Configuration › Redirect URLs) */
export const NATIVE_RETURN = 'app.sabaii://login';
/** เว็บจริง: หน้าที่ไม่ได้อยู่ในตัวแอป (ข้อตกลง · ความเป็นส่วนตัว · แบบสอบถาม · หน้าแนะนำ) */
export const SITE = 'https://www.sabaii.app';

const call = (plugin, method, opts = {}) => cap.nativePromise(plugin, method, opts);
/** เปิดหน้าเว็บในแผ่นเบราว์เซอร์ของระบบ (Custom Tab) ทับแอป · ปิดแล้วกลับมาที่แอปเดิม */
export const openSheet = url => call('Browser', 'open', { url, presentationStyle: 'popover' });
/** ที่อยู่แอปบนเว็บ ไว้ทำลิงก์ส่งให้เพื่อน · ในแอป Android location เป็นที่อยู่ภายในเครื่อง (https://localhost) เพื่อนเปิดไม่ได้ */
export const webBase = () => (isNative ? SITE + '/app/' : location.origin + location.pathname);

/* ---------- 0.53.71 แจ้งเตือนในแอปแท้: Firebase Cloud Messaging (ปลั๊กอิน PushNotifications) ----------
   เครื่องนี้ = แถวใน push_subs ที่ endpoint = 'fcm:<token>' · เซิร์ฟเวอร์ (push-reminders) เห็นคำนำหน้า fcm: แล้วส่งผ่าน FCM แทน Web Push
   แอปที่ build โดยไม่มี google-services.json: Firebase ไม่ได้เริ่ม · เรียก register = แอปเด้งปิด
   → native/scripts/fcm-flag.mjs ใส่ไฟล์ fcm.json ในแอปเฉพาะตอนมี google-services.json · ไม่มีไฟล์ = ซ่อนการแจ้งเตือนไว้เหมือนเดิม */
//   ไม่ใช้ await ระดับไฟล์ (เบราว์เซอร์เก่าอ่านไฟล์ไม่ออก = ทั้งเว็บเปิดไม่ได้) → main.js รอ nativeReady ก่อนวาดหน้า (บนเว็บเสร็จทันที)
export let fcmReady = false;
let perm = 'denied';
export const nativeReady = !isNative ? Promise.resolve() : (async () => {
  fcmReady = await fetch('./fcm.json').then(r => (r.ok ? r.json() : null)).then(j => j?.on === true, () => false);
  if (fcmReady) perm = await call('PushNotifications', 'checkPermissions').then(r => r?.receive, () => 'denied');
  if (fcmReady) listenPush();
})();
/** 'granted' | 'denied' | 'prompt' — เหมือน Notification.permission ('prompt' = 'default') */
export const pushPermission = () => (perm === 'granted' || perm === 'denied' ? perm : 'prompt');
export const FCM_PREFIX = 'fcm:';

/** ขอสิทธิ์ (Android 13+ ขึ้นกล่องของระบบ) → ลงทะเบียน → token ของเครื่องนี้ */
export async function pushToken({ ask = true } = {}) {
  if (!fcmReady) throw new Error('fcm-off');
  if (ask && perm !== 'granted') perm = (await call('PushNotifications', 'requestPermissions'))?.receive;
  if (perm !== 'granted') return null;
  // ช่องแจ้งเตือนของ Android 8+ (ผู้ใช้ปิดแยกได้ที่ตั้งค่าแอป) · มีแล้ว = ไม่ทับ
  await call('PushNotifications', 'createChannel', { id: 'sabaii', name: 'เตือนงานและห้อง', description: 'เตือนก่อนส่งงาน · งานใหม่ในห้อง · แชท', importance: 4, visibility: 1, vibration: true }).catch(() => {});
  return new Promise((ok, no) => {
    const done = [], end = () => done.forEach(l => l.remove?.());
    const tm = setTimeout(() => { end(); no(new Error('ระบบแจ้งเตือนของเครื่องไม่ตอบ ลองอีกครั้ง')); }, 15000);
    done.push(cap.addListener('PushNotifications', 'registration', t => { clearTimeout(tm); end(); ok(t?.value || null); }));
    done.push(cap.addListener('PushNotifications', 'registrationError', e => { clearTimeout(tm); end(); no(new Error('ลงทะเบียนแจ้งเตือนไม่สำเร็จ' + (e?.error ? ` (${e.error})` : ''))); }));
    call('PushNotifications', 'register').catch(e => { clearTimeout(tm); end(); no(e); });
  });
}
export const pushUnregister = () => (fcmReady ? call('PushNotifications', 'unregister').catch(() => {}) : Promise.resolve());

function listenPush() {
  // แตะแจ้งเตือน (แอปปิดอยู่หรืออยู่เบื้องหลัง) → เปิดหน้าที่แจ้ง (#/note/… #/room/…/chat/… #/subject/… ฯลฯ)
  //   url มาจากเซิร์ฟเวอร์: รับเฉพาะลิงก์ในแอป (#/ ตามด้วยตัวอักษรไม่มีช่องว่าง) · ตั้ง hash เปลี่ยนได้แค่หน้าในแอป ออกนอกแอปไม่ได้
  cap.addListener('PushNotifications', 'pushNotificationActionPerformed', a => {
    const url = String(a?.notification?.data?.url || '');
    location.hash = /^#\/\S{0,200}$/.test(url) ? url : '#/tasks';
  });
  // เปิดแอปอยู่: Android ไม่โชว์แจ้งเตือนเอง → ส่งต่อให้หน้าแอปขึ้นแถบสั้น ๆ (notify.js)
  cap.addListener('PushNotifications', 'pushNotificationReceived', n => {
    dispatchEvent(new CustomEvent('sabaii:push', { detail: { title: n?.title || '', url: n?.data?.url || '' } }));
  });
}

if (isNative) {
  document.documentElement.dataset.native = '1';
  // Google/Facebook ส่งกลับมาที่ app.sabaii://login?code=… → ปิดแผ่นเบราว์เซอร์ แล้วเปิดแอปใหม่พร้อม ?code
  //   main.js แลก code เป็นการเข้าสู่ระบบเหมือนบนเว็บ (ต้องมีรหัสลับ PKCE ในเครื่องนี้ ลิงก์ที่แอปอื่นปลอมมาจึงใช้ไม่ได้)
  cap.addListener('App', 'appUrlOpen', ({ url } = {}) => {
    let u; try { u = new URL(url); } catch { return; }
    if (u.protocol !== 'app.sabaii:' || u.host !== 'login') return;
    call('Browser', 'close').catch(() => {});
    const q = new URLSearchParams(u.search), keep = new URLSearchParams();
    for (const k of ['code', 'error', 'error_code']) if (q.get(k)) keep.set(k, q.get(k)); // ส่งต่อเฉพาะที่ main.js ใช้
    if ([...keep].length) location.replace(location.pathname + '?' + keep);
  });
  // ลิงก์ไปหน้าที่ไม่ได้อยู่ในแอป (../terms/ ฯลฯ) → เปิดจากเว็บจริงในแผ่นเบราว์เซอร์ แทนหน้าว่างใน https://localhost
  //   ในแอปไฟล์อยู่ที่ราก (/) ไม่ใช่ /app/ → ../terms/ กลายเป็น /terms/ · ลิงก์ไปเว็บอื่น Capacitor เปิดด้วยเบราว์เซอร์ของเครื่องให้เอง
  const OUTSIDE = /^\/(terms|privacy|data-deletion|study|care)(\/|$)/;
  document.addEventListener('click', e => {
    const a = e.target.closest?.('a[href]');
    if (!a) return;
    const u = new URL(a.href, location.href);
    if (u.origin !== location.origin || !OUTSIDE.test(u.pathname)) return;
    e.preventDefault();
    openSheet(SITE + u.pathname + u.search + u.hash).catch(() => {});
  }, true);
}
