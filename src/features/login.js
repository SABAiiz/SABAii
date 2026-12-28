// หน้าเข้าสู่ระบบ (0.13.2) — ต้องเข้าสู่ระบบทุกครั้งก่อนเข้าแอป
//   เจ้าของเลือกแบบ D + ปุ่มกรมท่าแบบ B จาก mockups/sabaii-login-variants.jpg:
//   พื้นเทาอ่อน · โลโก้บน · กล่องขาวกลางจอ · รูปงานจริง 3 ใบโผล่เหนือกล่อง (คลี่ออกตอนเปิด) · ปุ่ม Google สีกรมท่า
//   0.14.1: เพิ่ม Facebook · Apple · อีเมล (รหัสทางอีเมล) ใต้ปุ่ม Google
//   0.99.34: เหลือ Google + อีเมล (เจ้าของสั่ง) · Facebook ออกเพราะแอปใน Meta ยัง Publish ไม่ได้ ติดยืนยันธุรกิจ · คนที่เคยใช้เข้าด้วยอีเมลเดิมได้
//     มือถือ: รูปอยู่กลางจอ ปุ่มอยู่ล่างใกล้นิ้ว · จอกว้าง: กล่องขาวกลางจอ · ไม่มีข้อความเล็กท้ายหน้า (ข้อตกลง/ความเป็นส่วนตัวย้ายไปกล่องบัญชี)
//   0.15.1: รหัสอีเมลรับ 6–8 หลัก (Supabase ตั้งความยาวได้ — ค่าตอนนี้ 8) · ครบ 8 ส่งเอง · 6–7 กดยืนยัน
//   หน้าแนะนำ → "ลองใช้เลย" → หน้านี้ → Google/อีเมล → แบบสอบถาม (ครั้งแรก) → แอป
//   หลุดจากระบบกลางทาง → หน้านี้ (แบบ "อีกครั้ง") ทับแอป ข้อมูลในเครื่องยังอยู่
import { tr, isEn, setLang } from '../i18n.js';
import { h, ic, busy, inlineCheck, floatLabel } from '../ui/kit.js';
import { previewBlur, previewSrc } from '../ui/load-art.js';
import { isNative, openSheet, NATIVE_RETURN } from '../native.js'; // 0.53.70 แอป Android แท้

const G_LOGO = '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';
const PHOTOS = ['board', 'notes', 'sticky'];

/** กลับมาที่หน้าเดิมของแอป (ไม่เอา ?/# ไปด้วย) — ต้องอยู่ในรายการ Redirect URLs ของ Supabase */
export const returnUrl = () => location.origin + location.pathname;

const MAIL_LOGO = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m4 7 8 6 8-6"/></svg>';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const REVIEW_EMAIL = 'play-review@sabaii.app'; // บัญชีผู้ตรวจของ Google Play (มีรหัสผ่าน) — ดู docs/google-play.md ข้อ 0.6

/** เปิดหน้าเข้าสู่ระบบเต็มจอ · error = ข้อความจากรอบก่อน (กดยกเลิก ฯลฯ) · again = เคยเข้าแล้วแต่หลุด
    2 ทาง: Google (ปุ่มหลักสีกรมท่า) · อีเมล (รหัสทางอีเมล ไม่ต้องตั้งรหัสผ่าน) */
export function showLogin(cloud, { error = '', again = false } = {}) {
  if (document.getElementById('login')) return;
  document.documentElement.classList.add('gated');
  const err = h('p.lg-err', { role: 'alert' }, error);
  const say = m => { err.textContent = m; };
  const online = () => navigator.onLine || (say(tr`ยังไม่ได้ต่อเน็ต ต่อเน็ตแล้วกดอีกครั้ง`), false);

  // 0.41.3 เปิดลิงก์ในแอป LINE/Facebook/IG = เบราว์เซอร์ในแอป → Google ไม่ยอมให้เข้าสู่ระบบ (403 disallowed_useragent)
  //   LINE: ใส่ ?openExternalBrowser=1 = LINE เปิดด้วย Chrome/Safari ให้เอง · พารหัสห้องที่ชวนไว้ไปด้วย
  const ua = navigator.userAgent || '', inLine = /\bLine\//i.test(ua), inSocial = inLine || /FBAN|FBAV|FB_IAB|Instagram/i.test(ua);
  // ----- ปุ่มผู้ให้บริการ: ไปหน้าเลือกบัญชีของเขา แล้วเด้งกลับมาที่แอป -----
  const PROVIDERS = [
    ['google', 'Google', G_LOGO, inSocial ? 'lg-btn.alt' : 'lg-btn'], // ในแอป LINE/FB: Google ใช้ไม่ได้ → ปุ่มหลักคือ "เปิดใน Chrome / Safari"
  ];
  const oauthBtns = PROVIDERS.map(([id, name, logo, cls]) => {
    const label = h('span.lg-lbl', tr`เข้าด้วย ${name}`);
    const b = h('button.' + cls, { id: 'acc-' + id, type: 'button' }, h('span.lg-ic', { html: logo }), label);
    b.onclick = async () => {
      say('');
      if (!online()) return;
      all.forEach(x => { x.disabled = true; });
      label.textContent = tr`กำลังไปที่ ${name}…`;
      // 0.53.70 แอปแท้: Google ไม่ยอมให้เข้าสู่ระบบในตัวแอป → เปิดแผ่นเบราว์เซอร์ของระบบ แล้วเด้งกลับ app.sabaii://login
      try { if (isNative) { await openSheet(await cloud.oauthUrl(id, NATIVE_RETURN)); reset(); } else window.top.location.assign(await cloud.oauthUrl(id, returnUrl())); } // บนคอมแอปอยู่ในกรอบ (frame.js): Google ไม่ยอมเปิดในกรอบ → ไปทั้งหน้าต่าง
      catch (e) { say(e.message); reset(); }
    };
    b._reset = () => { label.textContent = tr`เข้าด้วย ${name}`; };
    return b;
  });
  const mailBtn = h('button.lg-btn.alt', { id: 'acc-email', type: 'button' }, h('span.lg-ic', { html: MAIL_LOGO }), h('span.lg-lbl', tr`เข้าด้วยอีเมล`));
  const all = [...oauthBtns, mailBtn];
  const reset = () => all.forEach(x => { x.disabled = false; x._reset?.(); });
  // กดย้อนกลับจากหน้าผู้ให้บริการ (หน้าเก่าจากแคชของเบราว์เซอร์) → ปุ่มต้องกดได้อีก
  addEventListener('pageshow', reset);

  // ----- อีเมล: กรอกอีเมล → ส่งรหัส → กรอกรหัส (อยู่ในหน้านี้ ไม่ต้องออกจากแอป) -----
  const choose = h('div.lg-choose', [...oauthBtns, mailBtn]);
  let joinCode = '', joinName = ''; try { joinCode = localStorage.getItem('sabaii-join') || ''; joinName = localStorage.getItem('sabaii-join-name') || ''; } catch {}
  if (!/^[A-Z0-9]{6}$/.test(joinCode)) joinCode = joinName = '';
  // 0.99.94 มาจากลิงก์ชวน: หน้านี้บอกแล้วว่ากำลังจะเข้าห้อง → กดเข้าสู่ระบบ = ตกลงเข้าห้องนั้น ไม่ต้องกดซ้ำอีกกล่อง (joinPending ใน room.js)
  if (joinCode) all.forEach(b => b.addEventListener('click', () => { try { localStorage.setItem('sabaii-join-ok', joinCode); } catch {} }));
  const outside = returnUrl() + '?openExternalBrowser=1' + (joinName ? '&room=' + encodeURIComponent(joinName) : '') + (joinCode ? '#/join/' + joinCode : '');
  const inAppNote = !inSocial ? '' : h('div.lg-inapp', { role: 'note' },
    h('p', tr`เปิดอยู่ในแอป${inLine ? ' LINE' : ''} จึงเข้าด้วย Google จากหน้านี้ไม่ได้`),
    inLine ? h('a.lg-btn', { id: 'lg-external', href: outside }, tr`เปิดใน Chrome / Safari`) : h('p', tr`กด ⋯ มุมขวาบน แล้วเลือก "เปิดในเบราว์เซอร์" หรือใช้อีเมลด้านล่าง`));
  const emailIn = h('input.lg-in', { id: 'acc-email-in', type: 'email', inputmode: 'email', autocomplete: 'email', placeholder: 'name@gmail.com', 'aria-label': tr`อีเมล`, required: true });
  const codeIn = h('input.lg-in.code', { id: 'acc-code-in', type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 8, placeholder: tr`รหัสจากอีเมล`, 'aria-label': tr`รหัสจากอีเมล` });
  // บัญชีผู้ตรวจของ Google Play: อีเมลนี้ = กรอกรหัสผ่านแทนการส่งรหัสทางอีเมล (ผู้ตรวจเปิดอีเมลของเราไม่ได้)
  const passIn = h('input.lg-in', { id: 'acc-pass-in', type: 'password', autocomplete: 'current-password', placeholder: tr`รหัสผ่าน`, 'aria-label': tr`รหัสผ่าน` });
  // 0.57.13 ปุ่มตา: เริ่มที่ซ่อน · แตะ = ดูรหัส · ออกจากขั้นนี้แล้วกลับมา = ซ่อนใหม่
  const eye = h('button.lg-eye', { type: 'button', onclick: () => { showPass(passIn.type === 'password'); passIn.focus(); } });
  const showPass = on => { passIn.type = on ? 'text' : 'password'; eye.innerHTML = ic(on ? 'eyeoff' : 'eye'); eye.setAttribute('aria-label', on ? tr`ซ่อนรหัสผ่าน` : tr`แสดงรหัสผ่าน`); };
  showPass(false);
  const emailOk = inlineCheck(emailIn, v => EMAIL_RE.test(v.trim()) ? '' : tr`อีเมลยังไม่ครบ เช่น name@gmail.com`);
  const passBtn = h('button.lg-btn', { id: 'acc-pass', type: 'submit' }, h('span.lg-lbl', tr`เข้าสู่ระบบ`));
  const stepPass = h('form.lg-form', { novalidate: true, hidden: true }, h('div.lg-pw', floatLabel(passIn, tr`รหัสผ่าน`), eye), passBtn);
  const sendBtn = h('button.lg-btn', { id: 'acc-send', type: 'submit' }, h('span.lg-lbl', tr`ส่งรหัสไปที่อีเมล`));
  const okBtn = h('button.lg-btn', { id: 'acc-verify', type: 'submit' }, h('span.lg-lbl', tr`ยืนยัน`));
  const sentTo = h('p.lg-note');
  const back = h('button.lg-link', { type: 'button' }, tr`ย้อนกลับ`);
  const resend = h('button.lg-link', { type: 'button' }, tr`ส่งรหัสอีกครั้ง`);
  const stepEmail = h('form.lg-form', { novalidate: true }, h('div', floatLabel(emailIn, tr`อีเมลของคุณ`), emailOk.err), sendBtn);
  const stepCode = h('form.lg-form', { novalidate: true, hidden: true }, sentTo, floatLabel(codeIn, tr`รหัสจากอีเมล`, 'mid'), okBtn);
  const mailBox = h('div.lg-mail', { hidden: true }, stepEmail, stepCode, stepPass, h('div.lg-links', back, resend));
  const busyBtn = (b, on, text) => { busy(b, on); b.querySelector('.lg-lbl').textContent = text; }; // 0.52 วงหมุนหน้าข้อความ

  const show = which => {
    say(''); showPass(false);
    choose.hidden = which !== 'choose';
    mailBox.hidden = which === 'choose';
    document.querySelector('#login .lg-card')?.classList.toggle('typing', which !== 'choose'); // มือถือ: เก็บรูป เลื่อนช่องขึ้นบน ไม่ให้แป้นพิมพ์บัง
    stepEmail.hidden = which !== 'email';
    stepCode.hidden = which !== 'code';
    stepPass.hidden = which !== 'pass';
    resend.hidden = which !== 'code';
    (which === 'email' ? emailIn : which === 'code' ? codeIn : which === 'pass' ? passIn : null)?.focus();
  };
  mailBtn.onclick = () => show('email');
  back.onclick = () => show(stepCode.hidden && stepPass.hidden ? 'choose' : 'email');

  const send = async () => {
    const email = emailIn.value.trim();
    if (!emailOk.ok()) return false;
    if (!online()) return false;
    try { await cloud.sendEmailCode(email); }
    catch (e) { say(e.message); return false; }
    sentTo.replaceChildren(tr`ส่งรหัสไปที่ `, h('b', email), tr` แล้ว`, h('br'), tr`เปิดอีเมลแล้วกรอกรหัสที่ได้ (ดูในจดหมายขยะด้วย)`);
    return true;
  };
  stepEmail.onsubmit = async e => {
    e.preventDefault(); say('');
    if (emailIn.value.trim().toLowerCase() === REVIEW_EMAIL) { passIn.value = ''; show('pass'); return; }
    busyBtn(sendBtn, true, tr`กำลังส่งรหัส…`);
    const ok = await send();
    busyBtn(sendBtn, false, tr`ส่งรหัสไปที่อีเมล`);
    if (ok) { codeIn.value = ''; show('code'); }
  };
  resend.onclick = async () => {
    say(''); resend.disabled = true;
    if (await send()) say(tr`ส่งรหัสใหม่แล้ว`);
    setTimeout(() => { resend.disabled = false; }, 30_000); // กันกดรัว (Supabase จำกัดจำนวนอีเมลต่อชั่วโมง)
  };
  codeIn.oninput = () => { codeIn.value = codeIn.value.replace(/\D/g, '').slice(0, 8); if (codeIn.value.length === 8) stepCode.requestSubmit(); };
  stepCode.onsubmit = async e => {
    e.preventDefault(); say('');
    if (codeIn.value.length < 6) { say(tr`ใส่รหัสที่ได้จากอีเมลให้ครบ`); codeIn.focus(); return; }
    if (!online()) return;
    busyBtn(okBtn, true, tr`กำลังตรวจรหัส…`);
    try {
      await cloud.verifyEmailCode(emailIn.value, codeIn.value);
      // เปิดแอปใหม่เหมือนเพิ่งกลับจาก Google (แบบสอบถามครั้งแรก · ซิงก์ · งานในเครื่องขึ้นบัญชี)
      try { sessionStorage.setItem('sabaii-just-in', '1'); } catch {}
      history.replaceState(null, '', returnUrl() + '#/home');
      location.reload();
    } catch (e2) { say(e2.message); busyBtn(okBtn, false, tr`ยืนยัน`); codeIn.select(); }
  };

  stepPass.onsubmit = async e => {
    e.preventDefault(); say('');
    if (!passIn.value) { passIn.focus(); return; }
    if (!online()) return;
    busyBtn(passBtn, true, tr`กำลังเข้าสู่ระบบ…`);
    try {
      await cloud.signInPassword(emailIn.value, passIn.value);
      try { sessionStorage.setItem('sabaii-just-in', '1'); } catch {}
      history.replaceState(null, '', returnUrl() + '#/home');
      location.reload();
    } catch (e2) { say(e2.message); busyBtn(passBtn, false, tr`เข้าสู่ระบบ`); passIn.select(); }
  };

  // 0.99.63 คนต่างชาติเปิดมาครั้งแรกอ่านไทยไม่ออก → สลับภาษาได้ตั้งแต่หน้านี้ (เขียนชื่อภาษาปลายทางเป็นภาษานั้นเอง)
  const other = isEn ? { lang: 'th', name: 'ภาษาไทย' } : { lang: 'en', name: 'English' };
  const langBtn = h('button.lg-lang', { type: 'button', lang: other.lang, onclick: () => setLang(other.lang), html: ic('globe') }, h('span', other.name));
  document.body.append(h('div', { id: 'login', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'lg-title' },
    h('header.lg-top', h('img', { src: 'icon-192.png', alt: '', width: 26, height: 26 }), h('span', 'SABAii'), langBtn),
    h('main.lg-card',
      h('div.lg-stack', { 'aria-hidden': 'true' }, PHOTOS.map((name, i) => h('img', { src: previewSrc(name), alt: '', width: 112, height: 112, decoding: 'async', style: { '--i': i, backgroundImage: previewBlur(name) } }))),
      h('h1', { id: 'lg-title' }, joinCode ? (joinName ? tr`เพื่อนชวนเข้าห้อง ${joinName}` : tr`เพื่อนชวนคุณเข้าห้อง`) : again ? tr`เข้าสู่ระบบอีกครั้ง` : tr`ยินดีต้อนรับสู่ SABAii`),
      h('p.lg-sub', joinCode ? [tr`เข้าสู่ระบบแล้วเข้าห้องได้เลย`, h('br'), tr`เห็นการบ้านกับวันสอบที่เพื่อนจดไว้`] : again ? [tr`งานในเครื่องนี้ยังอยู่ครบ`, h('br'), tr`แค่ยืนยันว่าเป็นคุณ`] : [tr`เข้าสู่ระบบเพื่อเก็บงานไว้ในบัญชี`, h('br'), tr`เปิดได้ทุกเครื่อง`]),
      h('div.lg-act', inAppNote, choose, mailBox, err))));
}

export function hideLogin() {
  const box = document.getElementById('login'); if (box) { box.id = 'login-out'; box.classList.add('lg-out'); setTimeout(() => box.remove(), 260); } // 0.88 ค่อย ๆ จางออก
  document.documentElement.classList.remove('gated');
}
