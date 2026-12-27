// แจ้งเตือน (0.16) — Web Push · เด้งแม้ปิดแอป
//   0.23.1 หน้าฉัน › การแจ้งเตือน = สวิตช์เปิด/ปิดอันเดียว + ลองส่ง (เจ้าของ: "เอาออกไปแล้วให้คนกดเปิดและปิดพอ เพราะตั้งแจ้งเตือนในโน้ตได้ สะดวกกว่า")
//   ตั้งเวลาเตือนรายงาน = ปุ่มนาฬิกาในหน้าโน้ตงาน (taskRemindModal) · เตือนรายวิชารายวัน 19:00 เอาออกแล้ว (0012 · เจ้าของ: "มันเด้งรั่วๆ")
//   เปิด/ปิด = ของเครื่องนี้: ขออนุญาต → pushManager.subscribe (กุญแจจาก push_public_key) → push_subscribe (เขตเวลา)
//   เซิร์ฟเวอร์ (supabase/functions/push-reminders) เช็กทุก 5 นาที → ถึงเวลาเตือนรายงานที่ตั้งไว้ = ส่ง · แจ้งเตือนของห้อง
//   iPhone ต้องเพิ่มลงหน้าจอโฮมก่อน (iOS 16.4+)
//   0.99.72 สองส่วน: อัตโนมัติ (remind.js เลือกเวลาให้) กับตั้งเวลาเอง (มาก่อนเสมอ อัตโนมัติหลบให้)
import { tr, trc } from '../i18n.js';
import { h, ic, put, toast, openModal, whileBusy, floatLabel } from '../ui/kit.js';
import { app, S } from './shared.js';
import { parseRemind } from '../domain/remind-parse.js';
import { QUICK_TYPES, remindBefore, isOpen } from '../domain/tasks.js';
import { toYMD, toHM } from '../domain/dates.js';
import { startListening, speechSupported } from './voice.js';
import { autoReady, autoOn, autoTimes, autoNext, autoPlan, setAuto, checkAuto, askAI } from './remind.js';
import { isNative, fcmReady, pushPermission, pushToken, pushUnregister, FCM_PREFIX } from '../native.js';

const ON_KEY = 'sabaii-push';
const ls = {
  get: k => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} },
};

const MSG = {
  native: tr`แอปรุ่นนี้ยังเตือนไม่ได้ ระหว่างนี้เปิดการแจ้งเตือนที่ www.sabaii.app ใน Chrome ได้`,
  'native-denied': tr`ปิดการแจ้งเตือนของ SABAii ไว้ที่เครื่อง เปิดได้ที่ ตั้งค่า › แอป › SABAii › การแจ้งเตือน`,
  unsupported: tr`เบราว์เซอร์นี้ยังไม่รองรับการแจ้งเตือน ลองเปิด SABAii ด้วย Chrome หรือ Safari รุ่นใหม่`,
  denied: tr`เบราว์เซอร์บล็อกการแจ้งเตือนของ SABAii ไว้ เปิดได้ที่ตั้งค่าของเบราว์เซอร์ › การแจ้งเตือน แล้วกลับมากดอีกครั้ง`,
  'ios-install': tr`บน iPhone ต้องเพิ่ม SABAii ลงหน้าจอโฮมก่อน จึงจะแจ้งเตือนได้`,
  notReady: tr`ระบบแจ้งเตือนยังไม่พร้อม ปิดแล้วเปิดแอปใหม่ แล้วลองอีกครั้ง`,
  signedOut: tr`ต้องเข้าสู่ระบบก่อน จึงจะเปิดการแจ้งเตือนได้`,
};
const isIOS = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

/** 'ok' | 'ios-install' | 'unsupported' | 'denied' */
export function support() {
  // 0.53.71 แอป Android แท้: Firebase Cloud Messaging (native.js) · แอปที่ build ไม่มี Firebase = ยังเตือนไม่ได้
  if (isNative) return !fcmReady ? 'native' : pushPermission() === 'denied' ? 'denied' : 'ok';
  if (isIOS() && !standalone()) return 'ios-install';
  if (!('serviceWorker' in navigator) || !('PushManager' in globalThis) || !('Notification' in globalThis)) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  return 'ok';
}
/** สิทธิ์แจ้งเตือนของเครื่อง: เว็บ = Notification.permission · แอปแท้ = ของ Android (ใน WebView ไม่มี Notification) */
const permission = () => (isNative ? pushPermission() : globalThis.Notification?.permission || 'default');
export const notifyOn = () => ls.get(ON_KEY) === '1' && support() === 'ok' && permission() === 'granted';
/** ค่าที่แสดงในแถวของหน้าฉัน */
export const notifyLabel = () => (notifyOn() ? tr`เปิด` : trc('off', 'ปิด'));

const b64 = s => { const t = s.replace(/-/g, '+').replace(/_/g, '/'); return Uint8Array.from(atob(t + '='.repeat((4 - t.length % 4) % 4)), c => c.charCodeAt(0)); };
/** service worker ที่ลงทะเบียนแล้ว (ไม่มี = ไม่พร้อม · ไม่รอนานเกิน 6 วินาที) */
async function registration() {
  const reg = await Promise.race([navigator.serviceWorker.ready, new Promise(r => setTimeout(() => r(null), 6000))]);
  if (!reg) throw new Error(MSG.notReady);
  return reg;
}
async function save(sub) {
  const j = sub.toJSON();
  await app.cloud.rpc('push_subscribe', { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth,
    p_tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Bangkok' });
}

/** 0.53.69 ปุ่ม "เปิดแจ้งเตือน" ที่แตะหมุนจนลงทะเบียนเสร็จ (ขอสิทธิ์ + รอ service worker + บันทึก ใช้เวลาหลายวิ) */
export const enable = () => whileBusy(enableNow);
async function enableNow() {
  const st = support();
  if (st !== 'ok') throw new Error(MSG[st]);
  if (!app.cloud?.user()) throw new Error(MSG.signedOut);
  if (isNative) return enableNative();
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error(perm === 'denied' ? MSG.denied : tr`ยังไม่ได้อนุญาตการแจ้งเตือน กดอีกครั้งแล้วเลือก "อนุญาต"`);
  const reg = await registration();
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    const key = await app.cloud.rpc('push_public_key');
    if (!key) throw new Error(MSG.notReady);
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(key) });
  }
  await save(sub);
  ls.set(ON_KEY, '1');
  await checkAuto(); askAI(3000, notifyOn);
  app.sync?.syncNow?.(); // เวลาเตือนของงานต้องขึ้นบัญชีก่อน เซิร์ฟเวอร์จึงรู้
}

/** 0.53.71 แอปแท้: สิทธิ์ของ Android → token ของ FCM → บันทึกเป็น endpoint 'fcm:<token>' (ช่อง p256dh/auth ไม่ใช้) */
const TOKEN_KEY = 'sabaii-fcm';
async function saveNative(token) {
  await app.cloud.rpc('push_subscribe', { p_endpoint: FCM_PREFIX + token, p_p256dh: '', p_auth: '',
    p_tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Bangkok' });
  ls.set(TOKEN_KEY, token);
}
async function enableNative() {
  const token = await pushToken();
  if (!token) throw new Error(pushPermission() === 'denied' ? MSG['native-denied'] : tr`ยังไม่ได้อนุญาตการแจ้งเตือน กดอีกครั้งแล้วเลือก "อนุญาต"`);
  await saveNative(token);
  ls.set(ON_KEY, '1');
  await checkAuto(); askAI(3000, notifyOn);
  app.sync?.syncNow?.();
}

/** ปิดในเครื่องนี้ (ใช้ตอนออกจากระบบ/ลบบัญชีด้วย) — ล้มบางส่วนก็ไม่เป็นไร */
export async function disable() {
  const was = ls.get(ON_KEY) === '1';
  ls.set(ON_KEY, null);
  if (isNative) {
    const token = ls.get(TOKEN_KEY); ls.set(TOKEN_KEY, null);
    if (was && token) { try { await app.cloud.rpc('push_unsubscribe', { p_endpoint: FCM_PREFIX + token }); } catch {} }
    await pushUnregister();
    return;
  }
  if (!was || !('serviceWorker' in navigator)) return;
  try {
    const reg = await registration();
    const sub = await reg.pushManager.getSubscription();
    if (!sub) return;
    try { await app.cloud.rpc('push_unsubscribe', { p_endpoint: sub.endpoint }); } catch {}
    await sub.unsubscribe();
  } catch {}
}

/** เปิดแอป: ส่งข้อมูลเครื่องซ้ำ (endpoint อาจเปลี่ยน · เข้าบัญชีใหม่ในเครื่องเดิม) — เงียบ ๆ */
export async function refreshPush() {
  checkAuto().then(() => { app.refresh?.(); planAI(); });
  if (!notifyOn() || !app.cloud?.user()) return;
  // แอปแท้: token ของ FCM เปลี่ยนได้ (ล้างข้อมูลแอป · Google หมุน) → ส่งของปัจจุบันซ้ำ · ไม่ขึ้นกล่องขอสิทธิ์
  if (isNative) { try { const t = await pushToken({ ask: false }); if (t) await saveNative(t); else ls.set(ON_KEY, null); } catch {} return; }
  try {
    const sub = await (await registration()).pushManager.getSubscription();
    if (sub) await save(sub); else ls.set(ON_KEY, null);
  } catch {}
}

/** งานเปลี่ยน → ให้ AI ดูงานใหม่ (รอผู้ใช้หยุดแก้ก่อน) · เฉพาะเครื่องที่เปิดแจ้งเตือน */
export const planAI = () => askAI(15_000, notifyOn);

// ---------- 0.23.1 ถามครั้งแรก: กล่องหน้าตาแบบแจ้งเตือนของระบบ "อนุญาต / ไม่อนุญาต" ----------
//   iOS ให้ขออนุญาตได้เฉพาะตอนผู้ใช้แตะ (เปิดแอปแล้วเด้งเองไม่ได้) และถ้ากด "ไม่อนุญาต" ที่ระบบ จะถามซ้ำไม่ได้อีก
//   → กล่องของเราก่อน · แตะ "อนุญาต" = เรียกกล่องของระบบในการแตะเดียวกัน · ถามครั้งเดียวต่อเครื่อง (เปลี่ยนใจได้ที่หน้าฉัน)
const ASKED_KEY = 'sabaii-push-asked';
const BELL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 01-3.4 0"/></svg>';
export const shouldAskNotify = () => !ls.get(ASKED_KEY) && support() === 'ok' && ['default', 'prompt'].includes(permission()) && !notifyOn() && !!app.cloud?.user();
/** 0.50 ถามตอนเพิ่งบันทึกงานที่มีวันส่ง (add.js) — ตอนที่คำถามมีเหตุผล ไม่ใช่ตอนเปิดแอปครั้งแรก
 *  หน้าตาของ SABAii เอง (การ์ดล่างจอ) ไม่เลียนกล่องระบบ iOS · ปุ่ม "เตือนฉัน" = แตะของผู้ใช้ → กล่องขออนุญาตของระบบขึ้นต่อได้ */
export function askNotify({ title = '', ids = [] } = {}) {
  if (!shouldAskNotify() || document.querySelector('.pa, #onboard, .modal.show') || document.body.classList.contains('tour-on')) return; // ไม่ทับแบบสอบถาม/ทัวร์/กล่องอื่น
  ls.set(ASKED_KEY, '1');
  const close = () => { wrap.classList.remove('show'); setTimeout(() => wrap.remove(), 220); };
  const name = title.length > 22 ? title.slice(0, 21) + '…' : title;
  const wrap = h('div.pa', { role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'pa-t', onclick: e => { if (e.target === wrap) { close(); toast(tr`เปิดทีหลังได้ที่ หน้าฉัน › ตั้งค่า › การแจ้งเตือน`); } } },
    h('div.pa-box',
      h('div.pa-ic', { html: BELL }),
      h('h2', { id: 'pa-t' }, ids.length > 1 ? tr`เตือนก่อนส่ง ${ids.length} งานนี้ไหม?` : name ? tr`เตือนก่อนส่ง "${name}" ไหม?` : tr`เตือนก่อนถึงวันส่งไหม?`),
      h('p', tr`SABAii จะเตือนคืนก่อนส่งให้ แม้ปิดแอปอยู่ เปลี่ยนเวลาได้ที่ปุ่มเตือนในหน้างาน`),
      h('div.pa-acts',
        h('button.btn.ghost', { type: 'button', id: 'pa-no', onclick: () => { close(); toast(tr`เปิดทีหลังได้ที่ หน้าฉัน › ตั้งค่า › การแจ้งเตือน`); } }, tr`ไว้ทีหลัง`),
        h('button.btn.primary.pa-yes', { type: 'button', id: 'pa-yes', onclick: async () => {
          close(); // ปิดกล่องเราก่อน กล่องของระบบจะขึ้นต่อทันที
          try {
            await enable();
            const at = await remindDue(ids); // 0.99.27 ตั้งเวลาเตือนให้จริง (เดิมขอแค่สิทธิ์ ไม่มีอะไรเด้งเลย)
            toast(at ? tr`จะเตือน ${whenLabel(at)}` : tr`เปิดการแจ้งเตือนแล้ว`); app.refresh?.();
          }
          catch (e) { toast(e.offline ? tr`ต้องต่อเน็ตก่อน เปิดทีหลังได้ที่ หน้าฉัน › ตั้งค่า` : e.message); }
        } }, tr`เตือนฉัน`))));
  document.body.append(wrap);
  requestAnimationFrame(() => { wrap.classList.add('show'); wrap.querySelector('#pa-yes')?.focus({ preventScroll: true }); });
}

/** 0.23.1 สวิตช์เดียว: เปิด/ปิดการแจ้งเตือนในเครื่องนี้ · เปิดอยู่ = มีปุ่มลองส่ง */
export function notifyModal() {
  const body = h('div.nt-box'); // ฟอนต์ชุดเดียวกับหน้าฉัน (Anuphan)
  const done = () => { paint(); app.refresh?.(); };

  const paint = () => {
    const st = support(), on = notifyOn(), signed = !!app.cloud?.user(), can = st === 'ok' && signed;
    const err = h('p.ferr', { role: 'alert' });
    const sw = h('button.rm-sw', { type: 'button', id: 'nt-sw', role: 'switch', 'aria-checked': String(on), 'aria-label': tr`การแจ้งเตือน`, disabled: !can && !on,
      onclick: async () => {
        sw.disabled = true; err.textContent = '';
        if (on) { await disable(); toast(tr`ปิดการแจ้งเตือนแล้ว`); return done(); }
        sw.setAttribute('aria-checked', 'true');
        try { await enable(); toast(tr`เปิดการแจ้งเตือนแล้ว`); done(); }
        catch (e) { sw.setAttribute('aria-checked', 'false'); sw.disabled = false; err.textContent = e.offline ? tr`ต้องต่อเน็ตก่อนจึงจะเปิดได้` : e.message; }
      } });
    const test = h('button.btn.ghost.full', { id: 'nt-test', onclick: async () => {
      test.disabled = true; err.textContent = '';
      try {
        const r = await app.cloud.fn('push-reminders', { test: true });
        if (r?.sent) toast(tr`ส่งแล้ว ดูที่แถบแจ้งเตือนของเครื่อง`);
        else err.textContent = tr`ส่งไม่ถึงเครื่องนี้ ลองปิดแล้วเปิดการแจ้งเตือนใหม่`;
      } catch (e) { err.textContent = e.offline ? tr`ต้องต่อเน็ตก่อนจึงจะทดสอบได้` : e.message; }
      setTimeout(() => { test.disabled = false; }, 4000);
    } }, tr`ลองส่ง`);

    put(body,
      h('div.nt-row', h('div.nt-txt', h('b', tr`แจ้งเตือนงาน`), h('span', on ? tr`เปิดอยู่ · เด้งแม้ปิดแอป` : tr`ปิดอยู่`)), sw),
      st === 'ios-install' ? iosHelp()
        : st !== 'ok' ? h('p.nwarn', MSG[isNative && st === 'denied' ? 'native-denied' : st])
        : !signed ? h('p.nwarn', MSG.signedOut) : '',
      on && autoReady() ? autoRow(err, paint) : '',
      h('p.muted.rm-note', tr`ตั้งเวลาเตือนแต่ละงานได้ที่ปุ่ม "แจ้งเตือน" ในหน้าโน้ตงาน`),
      err,
      on ? test : '');
  };
  openModal({ title: tr`การแจ้งเตือน`, body });
  paint();
}

/** 0.99.72 สวิตช์เตือนอัตโนมัติ + รอบต่อไปที่จะเด้งจริง */
function autoRow(err, paint) {
  const on = autoOn(), next = on ? autoNext(3) : [];
  const sw = h('button.rm-sw', { type: 'button', id: 'nt-auto', role: 'switch', 'aria-checked': String(on), 'aria-label': tr`เตือนอัตโนมัติ`, onclick: async () => {
    sw.disabled = true;
    try { await setAuto(!on); if (!on) askAI(1000, notifyOn); app.refresh?.(); } catch (e) { err.textContent = e.message; }
    paint();
  } });
  return h('div.nt-auto',
    h('div.nt-row', h('div.nt-txt', h('b', tr`เตือนอัตโนมัติ`), h('span', on ? tr`เลือกเวลาให้เอง วันละไม่เกิน 2 ครั้ง` : tr`ปิดอยู่ เตือนเฉพาะเวลาที่ตั้งเอง`)), sw),
    next.length ? h('ol.nt-next', { 'aria-label': tr`รอบต่อไป` }, next.map(s => h('li', h('b', whenLabel(s.at)), h('span', s.tasks.map(t => t.title).join(', '))))) : '',
    on ? h('p.nt-ai', tr`AI อ่านงานที่จดไว้ เพื่อดูว่าอันไหนต้องเริ่มก่อน`) : '');
}

function iosHelp() {
  return h('div.nios',
    h('p.nwarn', MSG['ios-install']),
    h('ol',
      h('li', tr`เปิด SABAii ใน Safari แล้วแตะปุ่มแชร์ (สี่เหลี่ยมมีลูกศรชี้ขึ้น)`),
      h('li', tr`เลือก "เพิ่มไปยังหน้าจอโฮม"`),
      h('li', tr`เปิด SABAii จากไอคอนบนหน้าจอโฮม แล้วกลับมาเปิดสวิตช์ที่นี่`)),
    h('p.muted', tr`ต้องเป็น iOS 16.4 ขึ้นไป`));
}

// ---------- เตือนรายงาน (0.22): ปุ่มนาฬิกามุมขวาบนของหน้าโน้ตงาน (แทนปุ่มมือ — เจ้าของขอ 29 พ.ย. 69) ----------
//   แตะ → ฟังทันที พูด/พิมพ์ "2 ทุ่ม" "อีก 30 นาที" "พรุ่งนี้เช้า" (src/domain/remind-parse.js · ไม่ใช้ AI) → งาน.remind_at (ISO) ซิงก์ขึ้นบัญชี
//   เซิร์ฟเวอร์เด้ง "ถึงเวลาทำ <ชื่องาน>" ครั้งเดียว (ช้าสุด ~5 นาที) · แตะ = เปิดหน้าโน้ตของงานนั้น · งานเสร็จก่อน = ไม่เด้ง
//   ยังไม่เคยเปิดการแจ้งเตือน = แตะตัวอย่าง/พิมพ์แล้วขออนุญาตให้เลย · พูด = มีปุ่ม "เปิดการแจ้งเตือนให้เด้ง" (ขออนุญาตต้องมาจากการแตะ)
const pad = n => String(n).padStart(2, '0');
const hm = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const dayStart = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const DOW = [tr`อา.`, tr`จ.`, tr`อ.`, tr`พ.`, tr`พฤ.`, tr`ศ.`, tr`ส.`];
/** เวลาเตือนของงานที่ยังไม่ถึง (Date) · ไม่มี/ผ่านไปแล้ว = null */
export function taskRemindAt(t, now = new Date()) {
  if (t?.remind_auto && autoReady()) return null; // 0.99.72 เวลาที่แอปรุ่นก่อนตั้งให้ = อัตโนมัติดูแลแล้ว
  const d = t?.remind_at ? new Date(t.remind_at) : null;
  return d && !Number.isNaN(+d) && d > now ? d : null;
}
/** เวลาที่งานนี้จะเด้งครั้งต่อไป ตั้งเองหรืออัตโนมัติก็ได้ (ป้ายใต้ปุ่มแจ้งเตือน) */
export function nextRemind(t) {
  const mine = taskRemindAt(t), auto = notifyOn() ? autoTimes(t).times[0]?.at : null;
  return mine && auto ? (mine < auto ? mine : auto) : mine || auto || null;
}
/** 0.99.27 ตั้งเตือนก่อนวันส่งให้งานเหล่านี้ (งานที่ตั้งเวลาเองไว้แล้ว/ไม่มีวันส่ง = ไม่แตะ) · คืนเวลาเตือนที่ใกล้สุด หรือ null */
export async function remindDue(ids) {
  let first = null;
  if (autoReady()) { // 0.99.72 อัตโนมัติดูแลทุกงานอยู่แล้ว แค่บอกว่ารอบแรกเมื่อไหร่
    for (const id of ids) { const at = autoTimes(S().tasks.find(x => x.id === id && !x.deleted_at)).times[0]?.at; if (at && (!first || at < first)) first = at; }
    return first;
  }
  for (const id of ids) {
    const t = S().tasks.find(x => x.id === id && !x.deleted_at);
    if (!t || t.status === 'done' || taskRemindAt(t)) continue;
    const at = remindBefore(t.due_date); if (!at) continue;
    await app.store.patchTask(id, { remind_at: at, remind_auto: true });
    if (!first || at < first) first = at;
  }
  if (first) app.sync?.syncNow?.();
  return first && new Date(first);
}
/** "วันนี้ 20:00" · "พรุ่งนี้ 07:00" · "พ. 07:00" · "3 ธ.ค. 07:00" · short (ป้ายบนปุ่ม): วันนี้ = "20:00" วันอื่น = "พ. 07:00" */
export function whenLabel(d, now = new Date(), short = false) {
  const days = Math.round((dayStart(d) - dayStart(now)) / 86400000);
  if (days === 0) return short ? hm(d) : tr`วันนี้ ${hm(d)}`;
  if (days === 1 && !short) return tr`พรุ่งนี้ ${hm(d)}`;
  if (days < 7) return `${DOW[d.getDay()]} ${hm(d)}`;
  return `${d.getDate()} ${[tr`ม.ค.`, tr`ก.พ.`, tr`มี.ค.`, tr`เม.ย.`, tr`พ.ค.`, tr`มิ.ย.`, tr`ก.ค.`, tr`ส.ค.`, tr`ก.ย.`, tr`ต.ค.`, tr`พ.ย.`, tr`ธ.ค.`][d.getMonth()]} ${hm(d)}`;
}
const EXAMPLES = [tr`อีก 30 นาที`, tr`2 ทุ่ม`, tr`ก่อนนอน`, tr`พรุ่งนี้เช้า`];
const MIC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/></svg>';
const MIC_ERR = { 'not-allowed': tr`ยังไม่ได้อนุญาตไมโครโฟน · พิมพ์แทนได้เลย`, 'service-not-allowed': tr`ยังไม่ได้อนุญาตไมโครโฟน · พิมพ์แทนได้เลย`,
  'no-speech': tr`ไม่ได้ยินเสียง · แตะไมค์แล้วพูดอีกครั้ง`, 'audio-capture': tr`ไม่พบไมโครโฟน · พิมพ์แทนได้เลย`, network: tr`ฟังเสียงต้องต่อเน็ต · พิมพ์แทนได้เลย` };

/** แตะนาฬิกา → ฟังทันที: พูด "2 ทุ่ม" / "อีก 30 นาที" / "พรุ่งนี้เช้า" → ตั้งให้เลย · พิมพ์หรือแตะตัวอย่างก็ได้ (แบบ 1 ที่เจ้าของเลือก) */
export function taskRemindModal(t) {
  if (!t) return;
  t = S().tasks.find(x => x.id === t.id) || t;
  const body = h('div.nt-box.tr-box' + (autoReady() ? '.two' : ''));
  let api, rec = null, timer = 0, done = false;
  const stop = () => { clearTimeout(timer); rec?.abort(); rec = null; mic.classList.remove('on'); };
  const st = h('p.tr-st', { role: 'status', 'aria-live': 'polite' });
  const heard = h('div.tr-heard');
  const mic = h('button.tr-mic', { type: 'button', id: 'tr-mic', 'aria-label': tr`แตะแล้วพูดเวลา`, html: MIC, onclick: () => (rec ? (stop(), say(tr`แตะไมค์แล้วพูดเวลา`)) : listen()) });
  const say = (msg, bad = false) => { st.textContent = msg; st.classList.toggle('bad', bad); };
  const input = h('input.field', { id: 'tr-text', 'aria-label': tr`พิมพ์เวลาเตือน`, enterkeyhint: 'done',
    onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); apply(input.value, true); } } });

  async function apply(text, gesture = false) {
    text = String(text || '').trim();
    if (!text || done) return;
    stop();
    heard.replaceChildren(h('b', `“${text}”`));
    const r = parseRemind(text);
    if (!r.at) { say(r.error === 'past' ? tr`เวลานั้นผ่านไปแล้ว · ลองบอกเวลาใหม่` : tr`ยังไม่เข้าใจ · ลองพูดว่า "2 ทุ่ม" หรือแตะตัวอย่างด้านล่าง`, true); return; }
    done = true;
    await app.store.patchTask(t.id, { remind_at: r.at.toISOString(), remind_auto: false });
    app.sync?.syncNow?.();
    if (gesture && !notifyOn() && support() === 'ok' && app.cloud?.user()) { try { await enable(); } catch {} }
    showDone(r.at);
  }
  const head = x => { const b = body.closest('.modal')?.querySelector('.mhead h2'); if (b) b.textContent = x; };
  function showDone(at) {
    const on = notifyOn(), ok = support() === 'ok';
    const turnOn = h('button.btn.primary.full', { id: 'tr-enable', onclick: async () => {
      try { await enable(); toast(tr`เปิดการแจ้งเตือนแล้ว`); api?.close(true); } catch (e) { say(e.offline ? tr`ต้องต่อเน็ตก่อน` : e.message, true); }
    } }, tr`เปิดการแจ้งเตือนให้เด้ง`);
    head(tr`ตั้งเตือนแล้ว`);
    const note = clashNote(at);
    put(body,
      h('p.tr-sub', t.title),
      h('div.tr-set', h('span.tr-okic', { 'aria-hidden': 'true', html: ic('bell') }),
        h('p.tr-ok', { id: 'tr-ok' }, h('small', tr`จะเตือน `), h('b', whenLabel(at))), heard, note ? h('p.tr-note', { id: 'tr-note' }, note) : ''),
      on ? h('button.btn.primary.full', { id: 'tr-done', onclick: () => api?.close(true) }, tr`เรียบร้อย`)
        : ok ? turnOn : h('p.nwarn.tr-warn', support() === 'ios-install' ? MSG['ios-install'] + tr` แล้วเปิดการแจ้งเตือนที่ หน้าฉัน › ตั้งค่า` : MSG[support()]),
      st,
      h('button.tr-link', { type: 'button', onclick: () => { done = false; head(tr`จะให้เตือนตอนไหน`); paint(); listen(); } }, tr`บอกเวลาใหม่`));
    say('');
  }
  /** 0.99.72 เวลาที่เพิ่งตั้งชนกับอะไรไหม: เลยกำหนด → ใกล้กับที่ตั้งเองของงานอื่น → อัตโนมัติหลบให้แล้ว */
  function clashNote(at) {
    const now = S().tasks.find(x => x.id === t.id) || t;
    if (now.due_date && toYMD(at) + (now.due_time ? toHM(at) : '') > now.due_date + (now.due_time || '')) return tr`เวลานี้เลยกำหนดของงานแล้วนะ`;
    const near = S().tasks.find(x => x.id !== t.id && isOpen(x) && Math.abs((taskRemindAt(x) || 0) - at) < 10 * 60e3);
    if (near) return tr`ใกล้กับที่ตั้งเตือน "${near.title.length > 22 ? near.title.slice(0, 21) + '…' : near.title}" ไว้ ${hm(taskRemindAt(near))}`;
    return autoOn() && autoPlan().muted.some(m => m.id === t.id) ? tr`รอบอัตโนมัติที่ใกล้กันจะเงียบให้ ไม่เด้งซ้ำ` : '';
  }
  function listen() {
    if (!speechSupported()) { say(tr`เครื่องนี้พูดสั่งไม่ได้ · พิมพ์หรือแตะตัวอย่างได้เลย`); return; }
    heard.replaceChildren();
    say(tr`กำลังฟัง… พูดเวลาได้เลย`);
    mic.classList.add('on');
    rec = startListening({
      onText: (text, final) => {
        heard.replaceChildren(h('b', `“${text}”`));
        if (!final) return;
        if (parseRemind(text).at) apply(text);
        else { clearTimeout(timer); timer = setTimeout(() => rec?.stop(), 1500); } // พูดจบแต่ยังไม่ใช่เวลา: เงียบ 1.5 วิ = หยุดแล้วบอกว่าไม่เข้าใจ
      },
      onEnd: (text, err) => { const was = !!rec; rec = null; mic.classList.remove('on'); clearTimeout(timer); if (done || !was) return;
        if (text) apply(text); else say(MIC_ERR[err] || tr`แตะไมค์แล้วพูดเวลา`, !!err); },
    });
    timer = setTimeout(() => rec?.stop(), 8000); // พูดจบแล้วเงียบ = หยุดฟังเอง
  }
  // 0.72 แยกประเภทตอนตั้งเตือน: การบ้าน · สอบ · กิจกรรม · เตือนอื่นๆ (เปลี่ยนประเภทของงานนี้เลย · ข้อความแจ้งเตือนพูดตามประเภท)
  const kinds = () => h('div.qchips.tr-kinds', { role: 'group', 'aria-label': tr`ประเภทการเตือน` },
    (t.type === 'project' ? [QUICK_TYPES[0], ['project', tr`งานกลุ่ม`], ...QUICK_TYPES.slice(1)] : QUICK_TYPES).map(([k, v]) =>
      h('button.qchip', { type: 'button', 'aria-pressed': String(k === (t.type || 'homework')), onclick: async () => {
        if (k === t.type) return;
        t = await app.store.patchTask(t.id, { type: k }) || { ...t, type: k };
        app.sync?.syncNow?.();
        body.querySelector('.tr-kinds')?.replaceWith(kinds()); body.querySelector('.tr-auto')?.replaceWith(auto());
      } }, v)));
  /** 0.99.72 ส่วนที่ 1: อัตโนมัติ — บอกเวลาจริงที่จะเด้งและเหตุผล · สวิตช์ = เฉพาะงานนี้ */
  const WHY = { early: i => (i.step ? tr`ล่วงหน้า ${i.days} วัน · ${i.step}` : tr`ล่วงหน้า ${i.days} วัน`), morning: () => tr`เช้าวันนั้น ก่อนออกจากบ้าน`, today: () => tr`ก่อนถึงเวลา`,
    eve: () => (t.type === 'exam' ? tr`คืนก่อนสอบ` : t.type === 'activity' || t.type === 'reminder' ? tr`คืนก่อนหน้า` : tr`คืนก่อนส่ง`) };
  function auto() {
    const on = autoOn() && !t.remind_off, { times, muted } = on ? autoTimes(t) : { times: [], muted: false }, list = times.filter(i => WHY[i.why]).slice(0, 3);
    const sw = h('button.rm-sw', { type: 'button', id: 'tr-auto', role: 'switch', 'aria-checked': String(on), 'aria-label': tr`เตือนงานนี้อัตโนมัติ`, onclick: async () => {
      sw.disabled = true;
      if (!on && !autoOn()) await setAuto(true); // ปิดไว้ทั้งแอป: เปิดจากตรงนี้ได้เลย
      t = await app.store.patchTask(t.id, { remind_off: on }) || { ...t, remind_off: on };
      app.sync?.syncNow?.();
      body.querySelector('.tr-auto')?.replaceWith(auto());
      if (!on && !notifyOn() && support() === 'ok' && app.cloud?.user()) { try { await enable(); } catch (e) { say(e.message, true); } }
    } });
    return h('section.tr-auto', { 'aria-label': tr`เตือนอัตโนมัติ` },
      h('div.tr-ah', h('h3', tr`เตือนอัตโนมัติ`), sw),
      list.length ? h('ol', list.map(i => h('li', h('b', whenLabel(i.at)), h('span', WHY[i.why](i), i.moved ? tr` · หลบเวลาที่ตั้งเอง` : ''))))
        : h('p', !on ? tr`งานนี้เตือนเฉพาะเวลาที่ตั้งเอง` : !t.due_date ? tr`ใส่วันส่งก่อน แล้วจะเลือกเวลาเตือนให้` : muted ? tr`ใช้เวลาที่ตั้งเองแทน จะได้ไม่เด้งซ้ำ` : tr`ไม่มีรอบเตือนเหลือแล้ว`));
  }
  function paint() {
    const cur = taskRemindAt(t), two = autoReady();
    put(body,
      h('p.tr-sub', t.title),
      kinds(),
      two ? auto() : '',
      two ? h('h3.tr-h', tr`ตั้งเวลาเอง`) : '',
      cur ? h('div.tr-cur', h('i', { 'aria-hidden': 'true', html: ic('bell') }), h('span', h('small', tr`ตอนนี้จะเตือน `), h('b', whenLabel(cur))), h('button', { type: 'button', id: 'tr-clear', onclick: async () => {
        stop(); await app.store.patchTask(t.id, { remind_at: null, remind_auto: false }); api?.close(true); app.sync?.syncNow?.(); toast(two ? tr`ลบเวลาที่ตั้งเองแล้ว` : tr`ยกเลิกเตือนงานนี้แล้ว`); } }, two ? tr`ลบเวลานี้` : tr`ไม่เตือนงานนี้`)) : '',
      h('div.tr-talk', mic, st, heard),
      // 0.98 ปุ่มลัดบอกเวลาจริงที่จะตั้ง (เช่น แตะ "2 ทุ่ม" ตอนสี่ทุ่ม = พรุ่งนี้)
      h('div.tr-ex', EXAMPLES.map(x => { const at = parseRemind(x).at; return h('button', { type: 'button', onclick: () => apply(x, true) }, h('b', x), at ? h('small', whenLabel(at)) : ''); })),
      h('div.tr-type', floatLabel(input, tr`หรือพิมพ์เวลาเตือน`), h('button.btn.primary', { type: 'button', id: 'tr-set', onclick: () => apply(input.value, true) }, tr`ตั้ง`)));
  }
  paint();
  api = openModal({ title: tr`จะให้เตือนตอนไหน`, body, onClose: stop });
  listen(); // แตะนาฬิกา = เริ่มฟังเลย (ต้องเริ่มในการแตะเดียวกัน)
}

// 0.53.71 แอปแท้เปิดอยู่ตอนแจ้งเตือนมา: Android ไม่เด้งเอง → แถบสั้น ๆ ในแอป (แตะแจ้งเตือนในแถบเครื่องจัดการที่ native.js)
addEventListener('sabaii:push', e => { if (e.detail?.title) toast(e.detail.title); });
