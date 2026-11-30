// แจ้งเตือน (0.16) — Web Push · เด้งแม้ปิดแอป
//   0.23.1 หน้าฉัน › การแจ้งเตือน = สวิตช์เปิด/ปิดอันเดียว + ลองส่ง (เจ้าของ: "เอาออกไปแล้วให้คนกดเปิดและปิดพอ เพราะตั้งแจ้งเตือนในโน้ตได้ สะดวกกว่า")
//   ตั้งเวลาเตือนรายงาน = ปุ่มนาฬิกาในหน้าโน้ตงาน (taskRemindModal) · เตือนรายวิชารายวันยังทำงานตามเวลาเดิมของวิชา (ค่าเริ่มต้น 19:00 · ไม่มีหน้าตั้งแล้ว)
//   เปิด/ปิด = ของเครื่องนี้: ขออนุญาต → pushManager.subscribe (กุญแจจาก push_public_key) → push_subscribe (เขตเวลา)
//   เซิร์ฟเวอร์ (supabase/functions/push-reminders) เช็กทุก 5 นาที → ถึงเวลาของวิชาไหน เตือนงานที่ยังไม่เสร็จของวิชานั้น
//   iPhone ต้องเพิ่มลงหน้าจอโฮมก่อน (iOS 16.4+)
import { h, put, toast, openModal } from '../ui/kit.js';
import { app, S } from './shared.js';
import { parseRemind } from '../domain/remind-parse.js';
import { startListening, speechSupported } from './voice.js';

const ON_KEY = 'sabaii-push';
const SAVE_ERROR = 'บันทึกเวลาเตือนไม่สำเร็จ · ลองอีกครั้ง';
const ls = {
  get: k => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} },
};

const MSG = {
  unsupported: 'เบราว์เซอร์นี้ยังไม่รองรับการแจ้งเตือน ลองเปิด SABAii ด้วย Chrome หรือ Safari รุ่นใหม่',
  denied: 'เบราว์เซอร์บล็อกการแจ้งเตือนของ SABAii ไว้ เปิดได้ที่ตั้งค่าของเบราว์เซอร์ › การแจ้งเตือน แล้วกลับมากดอีกครั้ง',
  'ios-install': 'บน iPhone ต้องเพิ่ม SABAii ลงหน้าจอโฮมก่อน จึงจะแจ้งเตือนได้',
  notReady: 'ระบบแจ้งเตือนยังไม่พร้อม ปิดแล้วเปิดแอปใหม่ แล้วลองอีกครั้ง',
  signedOut: 'ต้องเข้าสู่ระบบก่อน จึงจะเปิดการแจ้งเตือนได้',
};
const isIOS = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

/** 'ok' | 'ios-install' | 'unsupported' | 'denied' */
export function support() {
  if (isIOS() && !standalone()) return 'ios-install';
  if (!('serviceWorker' in navigator) || !('PushManager' in globalThis) || !('Notification' in globalThis)) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  return 'ok';
}
export const notifyOn = () => ls.get(ON_KEY) === '1' && support() === 'ok' && Notification.permission === 'granted';
/** ค่าที่แสดงในแถวของหน้าฉัน */
export const notifyLabel = () => (notifyOn() ? 'เปิด' : 'ปิด');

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

const ownedByAnotherAccount = error => error?.code === 'PT409';

async function subscribe(reg) {
  const key = await app.cloud.rpc('push_public_key');
  if (!key) throw new Error(MSG.notReady);
  return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(key) });
}

export async function enable() {
  const st = support();
  if (st !== 'ok') throw new Error(MSG[st]);
  if (!app.cloud?.user()) throw new Error(MSG.signedOut);
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error(perm === 'denied' ? MSG.denied : 'ยังไม่ได้อนุญาตการแจ้งเตือน กดอีกครั้งแล้วเลือก "อนุญาต"');
  const reg = await registration();
  const existing = await reg.pushManager.getSubscription();
  try { await save(existing || await subscribe(reg)); }
  catch (error) {
    if (!existing || !ownedByAnotherAccount(error)) throw error;
    await existing.unsubscribe();
    await save(await subscribe(reg));
  }
  ls.set(ON_KEY, '1');
  app.sync?.syncNow?.(); // เวลาเตือนของงานต้องขึ้นบัญชีก่อน เซิร์ฟเวอร์จึงรู้
}

/** ปิดในเครื่องนี้ (ใช้ตอนออกจากระบบ/ลบบัญชีด้วย) — ล้มบางส่วนก็ไม่เป็นไร */
export async function disable() {
  const was = ls.get(ON_KEY) === '1';
  ls.set(ON_KEY, null);
  if (!was || !('serviceWorker' in navigator)) return;
  try {
    const reg = await registration();
    const sub = await reg.pushManager.getSubscription();
    if (!sub) return;
    try { await sub.unsubscribe(); } catch {}
    try { await app.cloud.rpc('push_unsubscribe', { p_endpoint: sub.endpoint }); } catch {}
  } catch {}
}

/** เปิดแอป: ส่งข้อมูลเครื่องซ้ำ (endpoint อาจเปลี่ยน · เข้าบัญชีใหม่ในเครื่องเดิม) — เงียบ ๆ */
export async function refreshPush() {
  if (!notifyOn() || !app.cloud?.user()) return;
  let sub;
  try {
    sub = await (await registration()).pushManager.getSubscription();
    if (sub) await save(sub); else ls.set(ON_KEY, null);
  } catch (error) {
    if (!ownedByAnotherAccount(error)) return;
    ls.set(ON_KEY, null);
    try { await sub?.unsubscribe(); } catch {}
  }
}

// ---------- 0.23.1 ถามครั้งแรก: กล่องหน้าตาแบบแจ้งเตือนของระบบ "อนุญาต / ไม่อนุญาต" ----------
//   iOS ให้ขออนุญาตได้เฉพาะตอนผู้ใช้แตะ (เปิดแอปแล้วเด้งเองไม่ได้) และถ้ากด "ไม่อนุญาต" ที่ระบบ จะถามซ้ำไม่ได้อีก
//   → กล่องของเราก่อน · แตะ "อนุญาต" = เรียกกล่องของระบบในการแตะเดียวกัน · ถามครั้งเดียวต่อเครื่อง (เปลี่ยนใจได้ที่หน้าฉัน)
const ASKED_KEY = 'sabaii-push-asked';
const BELL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 01-3.4 0"/></svg>';
export const shouldAskNotify = () => !ls.get(ASKED_KEY) && support() === 'ok' && Notification.permission === 'default' && !notifyOn() && !!app.cloud?.user();
export function askNotify() {
  if (!shouldAskNotify() || document.querySelector('.pa, #onboard') || document.body.classList.contains('tour-on')) return; // ไม่ทับแบบสอบถาม/ทัวร์ (ทั้งคู่เรียกซ้ำตอนจบ)
  ls.set(ASKED_KEY, '1');
  const close = () => { wrap.classList.remove('show'); setTimeout(() => wrap.remove(), 220); };
  const wrap = h('div.pa', { role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'pa-t' },
    h('div.pa-box',
      h('div.pa-ic', { html: BELL }),
      h('h2', { id: 'pa-t' }, 'ให้ SABAii แจ้งเตือนไหม?'),
      h('p', 'เตือนก่อนถึงกำหนดส่ง แม้ปิดแอปอยู่'),
      h('div.pa-acts',
        h('button', { type: 'button', id: 'pa-no', onclick: () => { close(); toast('เปิดทีหลังได้ที่หน้าฉัน › การแจ้งเตือน'); } }, 'ไม่อนุญาต'),
        h('button.pa-yes', { type: 'button', id: 'pa-yes', onclick: async () => {
          close(); // ปิดกล่องเราก่อน กล่องของระบบจะขึ้นต่อทันที
          try { await enable(); toast('เปิดการแจ้งเตือนแล้ว'); app.refresh?.(); }
          catch (e) { toast(e.offline ? 'ต้องต่อเน็ตก่อน · เปิดทีหลังได้ที่หน้าฉัน' : e.message); }
        } }, 'อนุญาต'))));
  document.body.append(wrap);
  requestAnimationFrame(() => wrap.classList.add('show'));
}

/** 0.23.1 สวิตช์เดียว: เปิด/ปิดการแจ้งเตือนในเครื่องนี้ · เปิดอยู่ = มีปุ่มลองส่ง */
export function notifyModal() {
  const body = h('div.nt-box'); // ฟอนต์ชุดเดียวกับหน้าฉัน (Anuphan)
  const done = () => { paint(); app.refresh?.(); };

  const paint = () => {
    const st = support(), on = notifyOn(), signed = !!app.cloud?.user(), can = st === 'ok' && signed;
    const err = h('p.ferr', { role: 'alert' });
    const sw = h('button.rm-sw', { type: 'button', id: 'nt-sw', role: 'switch', 'aria-checked': String(on), 'aria-label': 'การแจ้งเตือน', disabled: !can && !on,
      onclick: async () => {
        sw.disabled = true; err.textContent = '';
        if (on) { await disable(); toast('ปิดการแจ้งเตือนแล้ว'); return done(); }
        sw.setAttribute('aria-checked', 'true');
        try { await enable(); toast('เปิดการแจ้งเตือนแล้ว'); done(); }
        catch (e) { sw.setAttribute('aria-checked', 'false'); sw.disabled = false; err.textContent = e.offline ? 'ต้องต่อเน็ตก่อนจึงจะเปิดได้' : e.message; }
      } });
    const test = h('button.btn.ghost.full', { id: 'nt-test', onclick: async () => {
      test.disabled = true; err.textContent = '';
      try {
        const r = await app.cloud.fn('push-reminders', { test: true });
        if (r?.sent) toast('ส่งแล้ว ดูที่แถบแจ้งเตือนของเครื่อง');
        else err.textContent = 'ส่งไม่ถึงเครื่องนี้ ลองปิดแล้วเปิดการแจ้งเตือนใหม่';
      } catch (e) { err.textContent = e.offline ? 'ต้องต่อเน็ตก่อนจึงจะทดสอบได้' : e.message; }
      setTimeout(() => { test.disabled = false; }, 4000);
    } }, 'ลองส่ง');

    put(body,
      h('div.nt-row', h('div.nt-txt', h('b', 'แจ้งเตือนงาน'), h('span', on ? 'เปิดอยู่ · เด้งแม้ปิดแอป' : 'ปิดอยู่')), sw),
      st === 'ios-install' ? iosHelp()
        : st !== 'ok' ? h('p.nwarn', MSG[st])
        : !signed ? h('p.nwarn', MSG.signedOut) : '',
      h('p.muted.rm-note', 'ตั้งเวลาเตือนแต่ละงานได้ที่ปุ่มนาฬิกาในหน้าโน้ตงาน'),
      err,
      on ? test : '');
  };
  openModal({ title: 'การแจ้งเตือน', body });
  paint();
}

function iosHelp() {
  return h('div.nios',
    h('p.nwarn', MSG['ios-install']),
    h('ol',
      h('li', 'เปิด SABAii ใน Safari แล้วแตะปุ่มแชร์ (สี่เหลี่ยมมีลูกศรชี้ขึ้น)'),
      h('li', 'เลือก "เพิ่มไปยังหน้าจอโฮม"'),
      h('li', 'เปิด SABAii จากไอคอนบนหน้าจอโฮม แล้วกลับมาเปิดสวิตช์ที่นี่')),
    h('p.muted', 'ต้องเป็น iOS 16.4 ขึ้นไป'));
}

// ---------- เตือนรายงาน (0.22): ปุ่มนาฬิกามุมขวาบนของหน้าโน้ตงาน (แทนปุ่มมือ — เจ้าของขอ 29 พ.ย. 69) ----------
//   แตะ → ฟังทันที พูด/พิมพ์ "2 ทุ่ม" "อีก 30 นาที" "พรุ่งนี้เช้า" (src/domain/remind-parse.js · ไม่ใช้ AI) → งาน.remind_at (ISO) ซิงก์ขึ้นบัญชี
//   เซิร์ฟเวอร์เด้ง "ถึงเวลาทำ <ชื่องาน>" ครั้งเดียว (ช้าสุด ~5 นาที) · แตะ = เปิดหน้าโน้ตของงานนั้น · งานเสร็จก่อน = ไม่เด้ง
//   ยังไม่เคยเปิดการแจ้งเตือน = แตะตัวอย่าง/พิมพ์แล้วขออนุญาตให้เลย · พูด = มีปุ่ม "เปิดการแจ้งเตือนให้เด้ง" (ขออนุญาตต้องมาจากการแตะ)
const pad = n => String(n).padStart(2, '0');
const hm = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const dayStart = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const DOW = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
/** เวลาเตือนของงานที่ยังไม่ถึง (Date) · ไม่มี/ผ่านไปแล้ว = null */
export function taskRemindAt(t, now = new Date()) {
  const d = t?.remind_at ? new Date(t.remind_at) : null;
  return d && !Number.isNaN(+d) && d > now ? d : null;
}
/** "วันนี้ 20:00" · "พรุ่งนี้ 07:00" · "พ. 07:00" · "3 ธ.ค. 07:00" · short (ป้ายบนปุ่ม): วันนี้ = "20:00" วันอื่น = "พ. 07:00" */
export function whenLabel(d, now = new Date(), short = false) {
  const days = Math.round((dayStart(d) - dayStart(now)) / 86400000);
  if (days === 0) return short ? hm(d) : `วันนี้ ${hm(d)}`;
  if (days === 1 && !short) return `พรุ่งนี้ ${hm(d)}`;
  if (days < 7) return `${DOW[d.getDay()]} ${hm(d)}`;
  return `${d.getDate()} ${['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'][d.getMonth()]} ${hm(d)}`;
}
const EXAMPLES = ['2 ทุ่ม', 'อีก 30 นาที', 'พรุ่งนี้เช้า', 'ก่อนนอน'];
const MIC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/></svg>';
const MIC_ERR = { 'not-allowed': 'ยังไม่ได้อนุญาตไมโครโฟน · พิมพ์แทนได้เลย', 'service-not-allowed': 'ยังไม่ได้อนุญาตไมโครโฟน · พิมพ์แทนได้เลย',
  'no-speech': 'ไม่ได้ยินเสียง · แตะไมค์แล้วพูดอีกครั้ง', 'audio-capture': 'ไม่พบไมโครโฟน · พิมพ์แทนได้เลย', network: 'ฟังเสียงต้องต่อเน็ต · พิมพ์แทนได้เลย' };

/** แตะนาฬิกา → ฟังทันที: พูด "2 ทุ่ม" / "อีก 30 นาที" / "พรุ่งนี้เช้า" → ตั้งให้เลย · พิมพ์หรือแตะตัวอย่างก็ได้ (แบบ 1 ที่เจ้าของเลือก) */
export function taskRemindModal(t) {
  if (!t) return;
  const body = h('div.nt-box.tr-box');
  let api, rec = null, timer = 0, done = false, closed = false;
  const stop = () => {
    clearTimeout(timer);
    const active = rec;
    rec = null;
    active?.abort();
    mic.classList.remove('on');
  };
  const st = h('p.tr-st', { role: 'status', 'aria-live': 'polite' });
  const heard = h('div.tr-heard');
  const mic = h('button.tr-mic', { type: 'button', id: 'tr-mic', 'aria-label': 'แตะแล้วพูดเวลา', html: MIC, onclick: () => (rec ? (stop(), say('แตะไมค์แล้วพูดเวลา')) : listen()) });
  const say = (msg, bad = false) => { st.textContent = msg; st.classList.toggle('bad', bad); };
  const input = h('input.field', { id: 'tr-text', placeholder: 'หรือพิมพ์ เช่น 6 โมงเย็น', 'aria-label': 'พิมพ์เวลาเตือน', enterkeyhint: 'done',
    onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); apply(input.value, true); } } });

  async function saveTaskReminder(value) {
    if (done || closed) return false;
    done = true;
    try { await app.store.patchTask(t.id, { remind_at: value }); }
    catch {
      done = false;
      say(SAVE_ERROR, true);
      return false;
    }
    app.sync?.syncNow?.();
    return true;
  }
  async function apply(text, gesture = false) {
    text = String(text || '').trim();
    if (!text || done) return;
    stop();
    heard.replaceChildren(h('b', `“${text}”`));
    const r = parseRemind(text);
    if (!r.at) { say(r.error === 'past' ? 'เวลานั้นผ่านไปแล้ว · ลองบอกเวลาใหม่' : 'ยังไม่เข้าใจ · ลองพูดว่า "2 ทุ่ม" หรือแตะตัวอย่างด้านล่าง', true); return; }
    if (!await saveTaskReminder(r.at.toISOString()) || closed) return;
    if (gesture && !notifyOn() && support() === 'ok' && app.cloud?.user()) { try { await enable(); } catch {} }
    if (!closed) showDone(r.at);
  }
  function showDone(at) {
    const on = notifyOn(), ok = support() === 'ok';
    const turnOn = h('button.btn.primary.full', { id: 'tr-enable', onclick: async () => {
      try { await enable(); toast('เปิดการแจ้งเตือนแล้ว'); api?.close(true); } catch (e) { say(e.offline ? 'ต้องต่อเน็ตก่อน' : e.message, true); }
    } }, 'เปิดการแจ้งเตือนให้เด้ง');
    put(body,
      h('p.tr-sub', t.title),
      heard,
      h('p.tr-ok', { id: 'tr-ok' }, navigator.onLine
        ? `✓ จะเตือน ${whenLabel(at)}`
        : `✓ บันทึกเวลา ${whenLabel(at)} ในเครื่องแล้ว · ต่อเน็ตเพื่อซิงก์การเตือน`),
      on ? h('button.btn.primary.full', { id: 'tr-done', onclick: () => api?.close(true) }, 'เรียบร้อย')
        : ok ? turnOn : h('p.nwarn.tr-warn', support() === 'ios-install' ? MSG['ios-install'] + ' แล้วเปิดการแจ้งเตือนที่หน้าฉัน' : MSG[support()]),
      st,
      h('button.tr-link', { type: 'button', onclick: () => { done = false; paint(); listen(); } }, 'บอกเวลาใหม่'));
    say('');
  }
  function listen() {
    if (!speechSupported()) { say('เครื่องนี้พูดสั่งไม่ได้ · พิมพ์หรือแตะตัวอย่างได้เลย'); return; }
    heard.replaceChildren();
    say('กำลังฟัง… พูดเวลาได้เลย');
    mic.classList.add('on');
    rec = startListening({
      onText: (text, final) => {
        heard.replaceChildren(h('b', `“${text}”`));
        if (!final) return;
        if (parseRemind(text).at) apply(text);
        else { clearTimeout(timer); timer = setTimeout(() => rec?.stop(), 1500); } // พูดจบแต่ยังไม่ใช่เวลา: เงียบ 1.5 วิ = หยุดแล้วบอกว่าไม่เข้าใจ
      },
      onEnd: (text, err) => { const was = !!rec; rec = null; mic.classList.remove('on'); clearTimeout(timer); if (done || !was) return;
        if (text) apply(text); else say(MIC_ERR[err] || 'แตะไมค์แล้วพูดเวลา', !!err); },
    });
    timer = setTimeout(() => rec?.stop(), 8000); // พูดจบแล้วเงียบ = หยุดฟังเอง
  }
  function paint() {
    const cur = taskRemindAt(S().tasks.find(task => task.id === t.id));
    put(body,
      h('p.tr-sub', t.title),
      cur ? h('div.tr-cur', h('span', `ตอนนี้จะเตือน ${whenLabel(cur)}`), h('button', { type: 'button', id: 'tr-clear', onclick: async () => {
        stop();
        if (!await saveTaskReminder(null)) return;
        api?.close(true);
        toast(navigator.onLine ? 'ยกเลิกเตือนงานนี้แล้ว' : 'บันทึกการยกเลิกในเครื่องแล้ว · ต่อเน็ตเพื่อซิงก์');
      } }, 'ไม่เตือนงานนี้')) : '',
      mic, st, heard,
      h('div.tr-ex', EXAMPLES.map(x => h('button', { type: 'button', onclick: () => apply(x, true) }, x))),
      h('div.tr-type', input, h('button.btn.primary', { type: 'button', id: 'tr-set', onclick: () => apply(input.value, true) }, 'ตั้ง')));
  }
  paint();
  api = openModal({ title: 'จะให้เตือนตอนไหน', body, onClose: () => { closed = true; stop(); } });
  listen(); // แตะนาฬิกา = เริ่มฟังเลย (ต้องเริ่มในการแตะเดียวกัน)
}
