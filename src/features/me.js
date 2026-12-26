// หน้า "ฉัน" (0.9 · ยกระดับ 26 พ.ย.) — หัววงรุ้ง + ชื่อไล่สี + วันต่อเนื่อง · การ์ดกรมท่า (วง 7 วัน · กราฟ · ค้าง/ใกล้ส่ง/ถึงสอบ แตะได้)
//   · ตั้งค่า (ไอคอนสี · สลับโหมดปุ่มพูดในแถว) · ข้อมูลของฉัน · "เร็ว ๆ นี้" เป็นการ์ดเล็ก · ท้ายหน้า = รุ่น + เกี่ยวกับ
import { tr, trc, trText, low, isEn, LANG, setLang } from '../i18n.js';
import { h, ic, badge, emptyCard, put, toast, popMenu, openModal, closeModal, confirmBox, onBack, pushBack, dropBack, spinner, dots, whileBusy, copyText, floatLabel, glide, odo, themeWipe, subjText } from '../ui/kit.js';
import { isLive, trashOf } from '../domain/tasks.js';
import { relDay, toYMD, daysBetween } from '../domain/dates.js';
import { SUBJECT_COLORS } from '../data/store.js';
import { app, S, today, urlOf, visibleSubjects } from './shared.js';
import { addTask } from './add.js';
import { MODES, listenMode } from './listen.js';
import { openOnboarding } from './onboard.js';
import { helpSheet } from './help.js';
import { openAccount, syncLabel, avatarEl, signOut } from './account.js';
import { avatarPref, avatarMenu, avatarSettled, avatarWaiting, googlePic, setAvatar, shootAvatar, useAvatarFile } from './avatar.js';
import { ALLOWED } from './images.js';
import { notifyModal, notifyLabel } from './notify.js';
import { isNative, openSheet, SITE } from '../native.js';
import { openWidgetSetup } from './widget.js';
import { goClassroom, classroomLabel, classroomReady } from './classroom.js';
import { fireOf, weekMarks, notesBySubject, recapNew, openRecap, onTimeRate } from './recap.js';
import { aimRow } from './aim.js';

/** แอปใช้ธีมสว่างอย่างเดียว — ค่าธีมเก่าที่เคยเลือกไว้ไม่มีผลแล้ว */

// สีไอคอนแต่ละแถว (พื้นอ่อน + ไอคอนเข้ม) — ชุดเดียวกับปุ่มสติกเกอร์ในหน้าโน้ต
const TINT = { blue: ['#E7F0FE', '#0A6CF1'], pink: ['#FCE8F1', '#C2255C'], green: ['#E3F6EC', '#1E8A52'], yellow: ['#FFF4D1', '#B07800'],
  purple: ['#F0EAFE', '#6B35C2'], teal: ['#E0F5F5', '#0E7C86'], slate: ['#EEF1F6', '#3B4A6B'] };

// 0.54.1 หน้าฉันเป็นของเราคนเดียว (ไม่มีเพื่อน/โปรไฟล์) · ห้องของฉันอยู่ในแผ่นสลับห้องของหน้าห้อง
const social = { root: null };
/** 0.53.63 ปุ่มสลับ (เม็ดเลื่อน .mseg): เลื่อนเม็ดไปปุ่มใหม่ก่อน แล้วค่อยบันทึก (บันทึก = วาดหน้าใหม่ทั้งหน้า → ไม่เห็นเม็ดเลื่อน) */
let themeWant = ''; // ธีมที่แตะล่าสุด (เม็ดยังเลื่อนอยู่ ยังไม่ได้เปลี่ยนจริง)
const slideFirst = (e, then, ms = 300) => {
  const btn = e.currentTarget;
  btn.parentElement.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
  setTimeout(then, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : ms);
};

/** 0.99.41 ท้ายหน้าตั้งค่าบอกว่าไอโฟนเปิดเต็มจอให้ไหม · 0.99.45 ไอคอนจาก /full/ มีเลขต่อท้าย: ที่เว้นให้เวลา/ความสูงหน้า/ความสูงเครื่อง + f = ได้โหมด fullscreen + t = แอปยืดหน้าเองให้เต็มเครื่อง (คำว่า "เต็มจอ" อย่างเดียวเคยพาแก้ผิดทาง) */
const fullNote = () => {
  let on = false; try { on = localStorage.getItem('sabaii.full') === '1'; } catch {}
  const full = document.documentElement.classList.contains('full'); if (!on && (full || navigator.standalone !== true)) return full ? tr` · เต็มจอ` : ''; // 0.99.47 แอปบนหน้าโฮมที่ iOS ไม่ให้เต็มจอ บอกเลขทุกไอคอน
  const p = h('div', { style: { position: 'fixed', visibility: 'hidden', paddingTop: 'env(safe-area-inset-top, 0px)' } }); document.body.append(p); const t = Math.round(parseFloat(getComputedStyle(p).paddingTop)) || 0; p.remove();
  return `${full ? tr` · เต็มจอ` : tr` · เต็มจอไม่ติด`} ${t}/${innerHeight}/${screen.height}${matchMedia('(display-mode: fullscreen)').matches ? 'f' : ''}${document.documentElement.classList.contains('tall') ? 't' : ''}`;
};
export function meView(root, arg) {
  social.root = root;
  const s = S();
  const name = s.prefs.display_name || '';
  const hasSamples = s.tasks.some(t => t.source === 'sample');
  const row = (icon, tint, label, value, onclick, { sub, extra } = {}) => h('button.list-btn', { onclick },
    h('span.mi', { style: { '--mb': TINT[tint][0], '--mc': TINT[tint][1] }, html: ic(icon) }), h('span.lk', label, sub ? h('small', sub) : ''), value != null ? h('span.lv', value) : '', extra || '', h('span.chev', { html: ic('right') }));
  const nSubj = s.subjects.filter(x => !x.hidden).length;
  const mode = listenMode();
  const setMode = m => e => { e.stopPropagation(); if (m === listenMode()) return; slideFirst(e, async () => { await app.store.setPref('listen_mode', m); toast(tr`ปุ่มพูดจะเริ่มที่ "${MODES[m]}"`); }); };
  // 0.50.13 ขนาดหน้าจอ (จำแยกเครื่อง · ตัดสินก่อนวาดหน้าใน arrive.js): อัตโนมัติ = ไอแพดเต็มจอ เครื่องอื่นขนาดโทรศัพท์
  const SIZES = { auto: tr`อัตโนมัติ`, phone: tr`มือถือ`, tablet: tr`ไอแพด` };
  const sizeRow = () => {
    // 0.85 อยู่ในกรอบบนคอม (frame.js) = เลือกว่าจะโชว์ในเครื่องไหน · บนเครื่องจริง = ขนาดหน้าจอเหมือนเดิม
    const inDv = document.documentElement.dataset.dv, DEV = { ios: tr`ไอโฟน`, android: tr`แอนดรอยด์`, tablet: tr`ไอแพด` }, name = inDv ? tr`เครื่องที่แสดง` : tr`ขนาดหน้าจอ`, list = inDv ? DEV : SIZES;
    const sz = globalThis.sabaiiSize, devNow = () => sz.pref() === 'tablet' ? 'tablet' : localStorage.getItem('sabaii.dev') === 'android' ? 'android' : 'ios', cur = !sz ? 'auto' : inDv ? devNow() : sz.pref();
    const seg = h('span.mseg', { role: 'group', 'aria-label': name }, Object.entries(list).map(([k, l]) => h('button', { 'aria-pressed': String(k === cur), onclick: e => {
      e.stopPropagation(); if (!sz || k === cur) return;
      slideFirst(e, () => { if (inDv && k !== 'tablet') localStorage.setItem('sabaii.dev', k); sz.apply(inDv && k !== 'tablet' ? 'phone' : k); app.refresh?.(); toast(`${name}: ${l}`); });
    } }, l)));
    return h('div.list-btn.mrow-seg.mrow-size', { role: 'group', 'aria-label': name },
      h('span.mi', { style: { '--mb': TINT.blue[0], '--mc': TINT.blue[1] }, html: ic('devices') }), h('span.lk', name), seg);
  };
  // 0.57.31 ธีมสี (จำแยกเครื่อง · ตัดสินก่อนวาดหน้าใน arrive.js) · สลับ = สีใหม่กวาดจากปุ่มที่แตะ
  const THEMES = { light: tr`สว่าง`, dark: tr`มืด`, auto: tr`ตามเครื่อง` };
  const themeRow = () => {
    const th = globalThis.sabaiiTheme, cur = th?.pref() || 'light';
    const seg = h('span.mseg', { role: 'group', 'aria-label': tr`ธีมสี` }, Object.entries(THEMES).map(([k, l]) => h('button', { 'aria-pressed': String(k === cur), onclick: e => {
      e.stopPropagation(); if (!th || k === (themeWant || th.pref())) return; const b = e.currentTarget.getBoundingClientRect(); themeWant = k; // จำตำแหน่งตั้งแต่ตอนแตะ (ข้อมูลซิงก์เข้ามา = หน้าวาดใหม่ ปุ่มเดิมหาย)
     
      slideFirst(e, () => { if (themeWant !== k) return; themeWant = ''; if (k === th.pref()) return; const look = v => v === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : v, go = () => { th.apply(k); app.refresh?.(); }; if (look(th.pref()) === look(k)) go(); else themeWipe(b, go); }, 200);
    } }, l)));
    return h('div.list-btn.mrow-seg.mrow-size', { role: 'group', 'aria-label': tr`ธีมสี` },
      h('span.mi', { style: { '--mb': TINT.blue[0], '--mc': TINT.blue[1] }, html: ic('moon') }), h('span.lk', tr`ธีมสี`), seg);
  };
  // 0.99.63 ภาษาของแอป (จำแยกเครื่อง) · สลับ = เปิดแอปใหม่เป็นภาษานั้น · ชื่อสองภาษาเสมอ คนที่กดผิดหาทางกลับเจอ
  const langRow = () => h('div.list-btn.mrow-seg.mrow-lang', { role: 'group', 'aria-label': tr`ภาษา` },
    h('span.mi', { style: { '--mb': TINT.green[0], '--mc': TINT.green[1] }, html: ic('globe') }), h('span.lk', isEn ? 'Language' : 'ภาษา · Language'),
    h('span.mseg', Object.entries({ th: 'ไทย', en: 'English' }).map(([k, l]) => h('button', { lang: k, 'aria-pressed': String(k === LANG), onclick: e => {
      e.stopPropagation(); if (k !== LANG) slideFirst(e, () => setLang(k));
    } }, l))));
  const settings = [
    // 0.37 จัดใหม่ให้หาง่าย (เด็กสมาธิสั้นอ่านทีละกลุ่ม): ของฉัน → ตั้งค่า → ช่วยเหลือ · เรื่องไฟล์/ข้อมูล รวมเป็นแถวเดียว · เอาของที่ยังใช้ไม่ได้ ("เร็ว ๆ นี้") ออก
    // 0.57.8 เจ้าของ: "ตอนกดเข้าตั้งค่ามีปุ่มเปลี่ยนรูปโปรไฟล์" → การ์ดโปรไฟล์บนสุด (แทนแถว "รูปโปรไฟล์" เดิม)
    h('div.mlist', row('me', 'blue', tr`แก้โปรไฟล์`, name || null, () => { meBack = true; location.hash = '#/me/edit'; })),
    h('h2.msec', tr`ของฉัน`),
    h('div.mlist',
      row('book', 'green', tr`วิชาของฉัน`, tr`${nSubj} วิชา`, subjectsModal),
      // 0.78.1 หัวงานย้ายจากหน้าฉันมาไว้ที่นี่ (ใช้ตอนเขียนหัวกระดาษ ไม่ต้องเห็นทุกครั้ง)
      row('school', 'purple', tr`คัดลอกหัวงาน`, null, async () => { const hd = headLine(); if (!hd) { meBack = true; location.hash = '#/me/edit'; return; } if (await copyText(hd)) toast(tr`คัดลอกแล้ว · ` + hd); else toast(hd); }),
      row('notebook', 'green', tr`สมุดจด · โปรเจกต์`, null, () => { location.hash = '#/notebook'; })),
    h('h2.msec', tr`ตั้งค่า`),
    h('div.mlist',
      row('bell', 'yellow', tr`การแจ้งเตือน`, notifyLabel(), notifyModal),
      app.cloud?.user() && classroomReady() ? row('school', 'green', 'Google Classroom', classroomLabel(), goClassroom) : '',
      // 0.60.3 เพื่อนในทีมหาวิดเจ็ตไม่เจอ → แถวในตั้งค่า
      row('grid', 'teal', tr`วิดเจ็ตหน้าจอ`, null, () => openWidgetSetup()),
      // โหมดปุ่มพูด: สลับในแถวเลย ไม่ต้องเปิดกล่อง
      h('div.list-btn.mrow-seg', { role: 'group', 'aria-label': tr`ปุ่มพูด เริ่มที่` },
        h('span.mi', { style: { '--mb': TINT.pink[0], '--mc': TINT.pink[1] }, html: ic('mic') }), h('span.lk', tr`ปุ่มพูด เริ่มที่`),
        h('span.mseg', ['self', 'teacher'].map(m => h('button', { 'aria-pressed': String(m === mode), 'aria-label': MODES[m], onclick: setMode(m) }, m === 'self' ? tr`พูดเอง` : tr`ฟังครู`)))),
      langRow(), themeRow(), sizeRow()),
    h('h2.msec', tr`ช่วยเหลือ`),
    h('div.mlist',
      row('help', 'blue', tr`ดูวิธีใช้แอป`, tr`30 วิ`, () => { location.hash = '#/home'; import('./tour.js').then(m => setTimeout(() => m.startTour(), 350)); }),
      row('tasks', 'yellow', tr`งานตัวอย่าง`, hasSamples ? tr`ลบออก` : tr`ลองใส่`, toggleSamples),
      row('mail', 'green', tr`แจ้งปัญหา`, null, helpSheet),
      row('lock', 'slate', tr`ข้อมูลของฉัน`, app.cloud?.user() ? tr`เครื่อง + บัญชี` : s.dbKind === 'indexeddb' ? tr`เก็บในเครื่อง` : tr`ชั่วคราว`, dataSheet)),
    // แบบสอบถาม "เสียงนักเรียน" (/study/) — เปิดเต็มจอในแอป ตอบเสร็จการ์ดเปลี่ยนเป็นขอบคุณ
    h('h2.msec', tr`ช่วยเราหน่อย`),
    h('button.studycard' + (s.prefs.study_done ? '.done' : ''), { onclick: s.prefs.study_done ? shareStudy : openStudy },
      h('span.sc-i', { html: ic(s.prefs.study_done ? 'check' : 'edit') }),
      h('span.sc-t', h('b', s.prefs.study_done ? tr`ตอบแล้ว ขอบคุณมาก` : tr`เล่าให้เราฟังหน่อย งานเยอะตรงไหน`)), // 0.72.2 ไม่มีบรรทัดอธิบายเล็ก
      h('span.sc-go', s.prefs.study_done ? tr`ส่งต่อ` : tr`เริ่มตอบ`)),
    app.cloud?.user() ? [h('h2.msec', tr`บัญชี`), h('div.mlist.mout', accountRow(row), h('button.list-btn.dangertext', { id: 'me-out', onclick: signOut },
      h('span.mi', { style: { '--mb': '#FDECEC', '--mc': 'var(--error)' }, html: ic('logout') }), h('span.lk', tr`ออกจากระบบ`)))] : '',
    h('button.mfoot', { onclick: aboutModal, 'aria-label': tr`เกี่ยวกับ SABAii` }, h('span', h('b', 'sabaii.app'), tr` · รุ่น ${globalThis.SABAII_VERSION || ''}${fullNote()}`)),
  ];
  // 0.54.1 #/me/set = หน้าตั้งค่า (ย้ายออกจากหน้าฉัน) · #/me = โปรไฟล์ของฉันหน้าตาเดียวกับหน้าห้อง
  if (arg === 'set') return put(root,
    h('div.phead.me3-sethead', h('button.iconbtn', { 'aria-label': tr`กลับ`, html: ic('back'), onclick: () => (history.length > 1 && meBack ? history.back() : (location.hash = '#/me')) }), h('h1', tr`ตั้งค่า`)),
    ...settings);
  if (arg === 'edit') { if (editing && root.querySelector('.me5e[data-touched]')) return; return editView(root); } // แตะ/พิมพ์แล้ว = กำลังกรอก ข้อมูลซิงก์เข้ามาห้ามวาดทับ (เดิมรายการเลือกชั้นปิดเอง ชื่อที่พิมพ์ค้างหาย)
  put(root, ...privateTop(name));
}

/* ---------- 0.58.0 หน้าฉัน สไตล์ Duo แบบกลาง ๆ (mockups/sabaii-me-duo-calm.html แบบ 4 ไม่มีเพื่อน) ----------
   ยังเป็นของเราคนเดียว: เพื่อนอยู่ในห้องที่เดียว · ไม่มีภารกิจ แถบความคืบหน้า เหรียญล็อก
   หัว = ตัวฉัน (การ์ตูน / รูป Google / ตัวอักษร) + ชื่อเล่น + "แก้โปรไฟล์" · ภาพรวม 3 ช่อง · สัปดาห์นี้ (วงส้ม = วันที่ส่งทัน) · โน้ตแยกวิชา
   รูปเรายังเปิดสตอรี่สรุปสัปดาห์ (วงม่วง = ยังไม่ได้ดู) · แก้โปรไฟล์ = #/me/edit */
let meBack = false;
// 0.96 แก้โปรไฟล์ค้างแล้วออกจากหน้า (เมนู/ย้อนกลับ) = จำที่พิมพ์ไว้ในหน่วยความจำ บอกให้รู้ กลับมาแก้ต่อได้ (เดิมหายเงียบ)
let unsaved = null, editing = false;
addEventListener('hashchange', () => {
  if (!editing || /^#\/?me\/edit/.test(location.hash)) return;
  editing = false; if (unsaved) toast(tr`โปรไฟล์ยังไม่ได้บันทึก`, { label: tr`กลับไปแก้`, run: () => { meBack = true; location.hash = '#/me/edit'; } });
});
const myName = (pref = S().prefs.display_name) => pref || (app.cloud?.user()?.name || '').split(' ')[0];
/** วาดรูปโปรไฟล์ (ขนาดตาม font-size ของที่ใส่) · รูปเสีย = ตัวอักษร */
export function meAvatar(a = avatarPref(), name = myName()) {
  const el = h('span.mav.ltr', h('span', (name || tr`ฉ`).trim().slice(0, 1).toUpperCase()));
  if (a.src) { const img = h('img', { src: a.src, alt: '', referrerpolicy: 'no-referrer' }); img.onerror = () => img.remove(); el.append(img); }
  return el;
}
/** 0.59 ชั้น/ห้อง/เลขที่ + ชื่อจริง (prefs.school) — ชั้นขึ้นใต้ชื่อบนหน้าฉัน · ทั้งชุดคัดลอกเป็น "หัวงาน" ได้ในตั้งค่า ตอนตั้งชื่อไฟล์/เขียนหัวกระดาษส่งงาน */
const schoolOf = (prefs = S().prefs) => (prefs.school && typeof prefs.school === 'object' ? prefs.school : {});
// ช่องห้องพิมพ์มาเป็น "4/16" ทั้งที่เลือก ม.4 แล้ว = ตัดเลขชั้นที่ซ้ำ (เดิมขึ้น ม.4/4/16)
const roomOf = sc => { const g = String(sc.grade || '').replace(/\D/g, ''), r = String(sc.room || ''); return g && r.startsWith(g + '/') ? r.slice(g.length + 1) : r; };
const classLine = (sc = schoolOf()) => [sc.grade && roomOf(sc) ? `${sc.grade}/${roomOf(sc)}` : sc.grade || '', sc.no ? tr`เลขที่ ${sc.no}` : ''].filter(Boolean).join(' ');
const headLine = (sc = schoolOf()) => sc.full ? [sc.full, classLine(sc)].filter(Boolean).join(' ') : '';

/** 0.88 รูปพื้นหลังการ์ดหน้าฉัน (เจ้าของ: "ทำให้ใส่พื้นหลังตรงนี้ได้") · ย่อเหลือกว้าง 900 เก็บในเครื่องนี้เท่านั้น ไม่ขึ้นเซิร์ฟเวอร์ (LOCAL_PREFS) */
async function cardBgOf(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => createImageBitmap(file)), k = Math.min(1, 900 / bmp.width, 1200 / bmp.height);
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); bmp.close?.();
  return c.toDataURL('image/jpeg', .8);
}
function pickCardBg() {
  const inp = h('input', { type: 'file', accept: 'image/*', hidden: true, id: 'me-bg-in', onchange: async () => {
    const f = inp.files?.[0]; inp.remove(); if (!f) return;
    try { await app.store.setPref('card_bg', await cardBgOf(f)); toast(tr`ใส่พื้นหลังแล้ว`); } catch { toast(tr`เปิดรูปนี้ไม่ได้ ลองรูปอื่น`); }
  } });
  document.body.append(inp); inp.click();
}
const cardBgMenu = e => { const was = S().prefs.card_bg; if (!was) return pickCardBg(); popMenu({ at: e.currentTarget, title: tr`พื้นหลังการ์ด`, items: [['img', tr`เปลี่ยนรูป`, pickCardBg], ['trash', tr`เอาพื้นหลังออก`, async () => { await app.store.setPref('card_bg', null); toast(tr`เอาพื้นหลังออกแล้ว`, { label: tr`เลิกทำ`, run: () => app.store.setPref('card_bg', was) }); }, '.danger']] }); };

function privateTop(pref) {
  const name = myName(pref), cls = classLine();
  const f = fireOf(), wk = weekMarks(), nb = notesBySubject(), rate = onTimeRate();
  const mine = S().tasks.filter(t => isLive(t) && t.source !== 'sample');
  const goSet = () => { meBack = true; location.hash = '#/me/set'; };
  const goEdit = () => { meBack = true; location.hash = '#/me/edit'; };
  const fresh = recapNew();
  const onDays = wk.filter(d => d.on).length;
  const stat = (icon, tone, n, label, tip) => h('button.me6-stat' + (n === 0 || n === '–' ? '.zero' : ''), { onclick: tip ? () => toast(tip) : null, 'aria-label': `${label} ${n}` },
    h('i.me6-ic.' + tone, { html: ic(icon) }), h('span', h('b', String(n)), h('small', label)));
  return [h('section.me5.me6',
    h('header.me5-top', h('h1', tr`ฉัน`), h('button.me5-set', { id: 'me-set', onclick: goSet, 'aria-label': tr`ตั้งค่า`, html: ic('gear') })),
    h('div.me6-card.me6-pro' + (S().prefs.card_bg ? '.has-bg' : ''), { style: S().prefs.card_bg ? { '--cbg': `url("${S().prefs.card_bg}")` } : {} },
      h('button.me6-pen.me6-bgb', { id: 'me-bg', onclick: cardBgMenu, 'aria-label': S().prefs.card_bg ? tr`เปลี่ยนพื้นหลังการ์ด` : tr`ใส่พื้นหลังการ์ด`, html: ic('img') }),
      h('button.me6-pen', { id: 'me-edit', onclick: goEdit, 'aria-label': tr`แก้โปรไฟล์`, html: ic('edit') }),
      h('div.me6-avw', h('button.me5-av' + (fresh ? '.new' : ''), { id: 'me-story', onclick: openRecap, 'aria-label': fresh ? tr`มีสรุปสัปดาห์ใหม่ · แตะเพื่อดู` : tr`ดูสรุปสัปดาห์` }, meAvatar(avatarPref(), name)),
        h('button.me6-avc', { id: 'me-pic', type: 'button', 'aria-label': tr`เปลี่ยนรูปโปรไฟล์`, html: ic('camera'), onclick: e => avatarMenu(e.currentTarget) })),
      h('b.me5-name' + (name ? '' : '.unset'), name || tr`ยังไม่ตั้งชื่อเล่น`),
      cls ? h('span.me6-cls', cls) : h('button.me6-cls.add', { onclick: goEdit }, tr`+ ใส่ชั้น ห้อง เลขที่ ชื่อจริง`),
      aimRow()), // 0.99.16 ใต้ชื่อเหลือบรรทัดเดียว · คัดลอกหัวงานอยู่ในตั้งค่า
    h('h2.me5-h', tr`สถิติ`),
    h('div.me6-st',
      stat('fire', 'or', f.n, tr`ไฟติดกัน`, tr`ไฟ = งานที่ส่งตรงเวลาติดกัน${f.n ? '' : tr` · ส่งตรงเวลา 1 งานไฟก็ติด`}`),
      stat('check', 'gr', rate == null ? '–' : rate + '%', tr`ส่งตรงเวลา`, tr`นับจากงานที่ส่งแล้วทั้งหมด (ไม่นับสอบกับกิจกรรม)`),
      stat('edit', 'bl', mine.length, tr`งานที่จด`),
      stat('crown', 'pu', f.best, tr`ไฟสูงสุด`, tr`ไฟยาวที่สุดที่เคยทำได้`)),
    h('div.me6-card.me6-wkc',
      h('div.me6-wkh', h('b', tr`สัปดาห์นี้`), h('small' + (onDays ? '' : '.no'), onDays ? tr`ส่งทัน ${onDays} วัน` : tr`ยังไม่ได้ส่ง`)),
      h('div.me6-wk', { role: 'group', 'aria-label': tr`สัปดาห์นี้ วันที่ส่งงานตรงเวลา` }, wk.map(d => h('div', h('small', d.l),
        h('i' + (d.on ? '.on' : '') + (d.today ? '.td' : '') + (d.future ? '.fu' : ''), d.on ? { title: d.d, html: ic('fire') } : { title: d.d }, d.on ? '' : String(+d.d.slice(8))))))),
    h('div.me4-sec', h('b', tr`โน้ตของฉัน`), nb.total ? h('small', tr`${nb.total} ชิ้น · ${nb.groups.length} วิชา`) : ''),
    nb.groups.length ? h('div.me6-subj', nb.groups.map(g => {
      const c = g.cover, url = c.a.kind === 'image' ? urlOf(c.a, true) : '';
      return h('button.me6-sj', { onclick: () => subjectNotes(g), 'aria-label': tr`${g.name} · ${g.items.length} โน้ต` },
        h('i' + (url ? '' : '.tx'), url ? { style: { backgroundImage: `url("${url}")` } } : {}, url ? '' : h('span', c.a.text.slice(0, 90))),
        h('span', h('em', { style: { background: g.color } }), h('b', g.name), h('small', tr`${g.items.length} โน้ต`)));
    })) : emptyCard(tr`ยังไม่มีโน้ต`, visibleSubjects(), [['camera', tr`ถ่ายรูป`, () => addTask('camera')], ['edit', tr`พิมพ์`, () => addTask('text')]]))];
}

/** #/me/edit แก้โปรไฟล์ = รูป (avatar.js) + ชื่อเล่น + ชั้นเรียน */
function editView(root) {
  const g = googlePic(), sc = schoolOf(), saved0 = { name: S().prefs.display_name || '', grade: sc.grade || '', room: sc.room || '', no: sc.no || '', full: sc.full || '' }, sc0 = unsaved || saved0;
  editing = true;
  const nameIn = h('input.field.me5e-in', { id: 'me-name', value: sc0.name, maxlength: 20, 'aria-label': tr`ชื่อเล่น`, placeholder: tr`ชื่อเล่น`, autocomplete: 'nickname', oninput: () => draw() });
  const GRADES = ['ป.4', 'ป.5', 'ป.6', 'ม.1', 'ม.2', 'ม.3', 'ม.4', 'ม.5', 'ม.6'];
  const grade = h('select.field.me6e-sel', { id: 'me-grade', 'aria-label': tr`ชั้น` }, h('option', { value: '' }, tr`ชั้น`), GRADES.map(g => h('option', { value: g, selected: sc0.grade === g }, trText(g))));
  const room = h('input.field.me6e-in', { id: 'me-room', value: sc0.room || '', maxlength: 4, inputmode: 'numeric', autocomplete: 'off', placeholder: trc('class', 'ห้อง'), 'aria-label': trc('class', 'ห้อง') });
  const no = h('input.field.me6e-in', { id: 'me-no', value: sc0.no || '', maxlength: 3, inputmode: 'numeric', autocomplete: 'off', placeholder: tr`เลขที่`, 'aria-label': tr`เลขที่` });
  const full = h('input.field.me5e-in', { id: 'me-full', value: sc0.full || '', maxlength: 60, placeholder: tr`ชื่อ นามสกุล`, autocomplete: 'name', 'aria-label': tr`ชื่อจริง` });
  // 0.93 รูปใช้ทันทีที่เลือก ไม่ต้องกดบันทึก (เดิมลืมกด = รูปหาย · กดแล้วเน็ตค้าง = ค้างทั้งหน้า) · "บันทึก" เหลือไว้สำหรับชื่อกับชั้นเรียน
  const pick = h('input', { type: 'file', accept: ALLOWED.join(','), hidden: true, id: 'me-pick', onchange: () => { useAvatarFile(pick.files?.[0]); pick.value = ''; } });
  const prev = h('button.me5e-pv', { onclick: () => pick.click(), 'aria-label': tr`เปลี่ยนรูปโปรไฟล์` }), acts = h('div.me5e-acts'), wait = h('p.me5e-note', { hidden: true, role: 'status' }, tr`เพื่อนในห้องยังเห็นรูปเดิม แอปจะส่งรูปใหม่ให้เองอีกครั้ง`);
  function draw() {
    const a = avatarPref(), nm = nameIn.value.trim() || myName('');
    prev.replaceChildren(meAvatar(a, nm), h('span.me5e-cam', { html: ic('camera') }));
    const b = (id, label, fn, on) => h('button' + (on ? '.sel' : ''), { id, type: 'button', onclick: fn }, label);
    acts.replaceChildren(
      b('me-pick-btn', tr`เลือกรูป`, () => pick.click()), b('me-cam-btn', tr`ถ่ายรูป`, shootAvatar),
      g ? b('me-google', tr`รูป Google`, () => setAvatar('google'), a.src === g) : '',
      a.kind !== 'none' ? b('me-nophoto', tr`ไม่ใช้รูป`, () => setAvatar('none')) : '');
    wait.hidden = true; avatarSettled().then(() => { wait.hidden = !avatarWaiting(); });
  }
  const back = () => (history.length > 1 && meBack ? history.back() : (location.hash = '#/me'));
  const save = async () => {
    const btn = document.getElementById('me-save'); btn.disabled = true;
    await app.store.setPref('display_name', nameIn.value.trim(), false);
    await app.store.setPref('school', { grade: grade.value, room: room.value.trim(), no: no.value.trim(), full: full.value.trim() });
    unsaved = null; toast(tr`บันทึกโปรไฟล์แล้ว`); back();
  };
  const track = () => { const v = { name: nameIn.value.trim(), grade: grade.value, room: room.value.trim(), no: no.value.trim(), full: full.value.trim() }; unsaved = Object.keys(v).some(k => v[k] !== saved0[k]) ? v : null; };
  const cancel = async () => {
    if (unsaved && !await confirmBox({ title: tr`ทิ้งที่แก้ไว้?`, body: tr`ยังไม่ได้บันทึก ถ้าออกตอนนี้ที่แก้จะหาย`, ok: tr`ทิ้ง`, cancel: tr`กลับไปแก้ต่อ`, danger: true })) return;
    unsaved = null; back();
  };
  draw();
  const redraw = () => prev.isConnected ? draw() : removeEventListener('sabaii:avatar', redraw); addEventListener('sabaii:avatar', redraw); // หน้านี้ไม่วาดใหม่ตามข้อมูล (กันทับที่พิมพ์ค้าง) จึงฟังเรื่องรูปเอง
  const touch = e => { e.currentTarget.dataset.touched = '1'; };
  put(root, h('section.me5e', { 'data-touched': unsaved ? '1' : null, oninput: e => { touch(e); track(); }, onpointerdown: touch },
    h('header.me5e-hd', h('button.me5e-x', { onclick: cancel }, tr`ยกเลิก`), h('h1', tr`แก้โปรไฟล์`), h('button.me5e-ok', { id: 'me-save', onclick: save }, tr`บันทึก`)),
    prev, acts, wait, pick,
    h('label.me5e-lb', { for: 'me-name' }, tr`ชื่อเล่น`), nameIn,
    h('label.me5e-lb', { for: 'me-grade' }, tr`ชั้นเรียน`), h('div.me6e-row', h('label', h('small', tr`ชั้น`), grade), h('label', h('small', trc('class', 'ห้อง')), room), h('label', h('small', tr`เลขที่`), no)),
    h('label.me5e-lb', { for: 'me-full' }, tr`ชื่อจริง (ไว้เขียนหัวงาน)`), full));
}

/** โน้ตทั้งหมดของวิชาเดียว · แตะ = เปิดงานของโน้ตนั้น */
function subjectNotes(g) {
  openModal({ title: g.name, label: tr`โน้ต ${g.name}`, body: h('div.me4-notes', g.items.map(({ a, t }) => {
    const url = a.kind === 'image' ? urlOf(a, true) : '';
    return h('button.me4-nt' + (url ? '' : '.tx'), { onclick: () => { closeModal(); setTimeout(() => app.openNotes(t.id), 300); }, 'aria-label': `${t.title} · ${a.kind === 'image' ? tr`รูป` : tr`ข้อความ`}`, style: url ? { backgroundImage: `url("${url}")` } : {} },
      url ? '' : h('span', a.text), h('small', t.title));
  })) });
}

/** แถวบัญชี: ยังไม่เข้า = ปุ่มชวนเข้าสู่ระบบ · เข้าแล้ว = รูป + อีเมล + สถานะซิงก์ */
function accountRow(row) {
  const u = app.cloud?.user();
  if (!u) return row('cloud', 'blue', tr`เข้าสู่ระบบ`, null, openAccount, { sub: tr`งานและสมุดไม่หายเมื่อเปลี่ยนเครื่อง` });
  const syncing = app.sync?.status()?.state === 'syncing';
  const st = h('span.lv' + (app.sync?.status()?.state === 'error' ? '.bad' : ''), { id: 'me-sync' }, syncing ? spinner('.lv-spin') : '', syncLabel().replace(/…$/, '')); // 0.52 วงหมุนแทนจุดสามจุด
  return h('button.list-btn', { onclick: openAccount },
    avatarEl(u, 'span.mi.accpic'), h('span.lk', u.name || tr`บัญชีและซิงก์`, h('small', u.email)), st, h('span.chev', { html: ic('right') }));
}

/* ---------- แบบสอบถาม "เสียงนักเรียน" แบบเต็มจอ (iframe ของ /study/ — ต้องออนไลน์) ---------- */
let studyEl = null;
function closeStudy(fromPop = false) {
  if (!studyEl) return;
  const el = studyEl; studyEl = null;
  if (!fromPop) dropBack('study');
  el.classList.remove('show'); setTimeout(() => el.remove(), 250);
}
onBack(() => { if (!studyEl) return false; closeStudy(true); return true; });
window.addEventListener('message', e => {
  if (e.origin !== location.origin || e.data?.type !== 'sabaii-study') return;
  if (e.data.done && !S().prefs.study_done) app.store.setPref('study_done', true);
  if (e.data.close) { closeStudy(); toast(tr`ขอบคุณที่ช่วยตอบ`); }
});
function openStudy() {
  if (!navigator.onLine) { toast(tr`ต้องต่อเน็ตก่อน แบบสอบถามถึงจะเปิดได้`); return; }
  if (isNative) { openSheet(SITE + '/study/?src=app').catch(() => {}); return; } // 0.53.70 แอปแท้: แบบสอบถามไม่ได้อยู่ในตัวแอป
  if (studyEl) return;
  const src = new URL('/study/?src=app&embed=1' + (globalThis.sabaiiTheme?.isDark() ? '&theme=dark' : ''), location.origin).href;
  studyEl = h('section.studysheet', { role: 'dialog', 'aria-modal': 'true', 'aria-label': tr`แบบสอบถาม เสียงนักเรียน` },
    h('div.ss-head', h('b', tr`เสียงนักเรียน`), h('button.iconbtn', { 'aria-label': tr`ปิด`, onclick: () => closeStudy(), html: ic('close') })),
    h('iframe', { src, title: tr`แบบสอบถาม เสียงนักเรียน` }));
  document.body.append(studyEl);
  requestAnimationFrame(() => studyEl?.classList.add('show'));
  pushBack({ study: 1 });
}

function shareStudy() {
  const url = new URL('/study/', location.origin).href;
  const msg = tr`ช่วยตอบแบบสอบถามสั้น ๆ (3 นาที) เรื่องงานเยอะ ลืมส่ง จดไม่ทัน หน่อยนะ ไม่ต้องใส่ชื่อ\n` + url;
  openModal({ title: tr`ชวนเพื่อนตอบ`, body: h('div',
    h('p.muted', tr`ยิ่งเพื่อนตอบเยอะ แอปยิ่งตรงกับที่นักเรียนต้องการ`),
    h('p', h('b', url)),
    h('div.study-share',
      h('a.btn.primary', { href: 'https://line.me/R/share?text=' + encodeURIComponent(msg), target: '_blank', rel: 'noopener' }, tr`ส่งทาง LINE`),
      h('button.btn.ghost', { onclick: async e => { if (!await copyText(url, e.currentTarget)) toast(tr`คัดลอกไม่ได้ กดค้างที่ลิงก์แทน`); } }, tr`คัดลอกลิงก์`),
      h('button.btn.ghost', { onclick: () => { closeModal(); openStudy(); } }, tr`ตอบอีกครั้ง`))) });
}

function aboutModal() {
  openModal({ title: tr`เกี่ยวกับ SABAii`, body: h('div',
    h('p', tr`จดการบ้าน วันสอบ และโน้ตของทุกวิชาไว้ที่เดียว`),
    h('p.muted', tr`รุ่น ${globalThis.SABAII_VERSION || ''} (รุ่นทดลอง)`)) });
}
async function toggleSamples() {
  if (S().tasks.some(t => t.source === 'sample')) {
    if (!await confirmBox({ title: tr`ลบงานตัวอย่าง?`, body: tr`ลบเฉพาะงานที่ติดป้าย "ตัวอย่าง" งานของคุณเองไม่หาย`, ok: tr`ลบงานตัวอย่าง`, danger: true })) return;
    toast(tr`ลบงานตัวอย่าง ${await app.store.removeSamples()} งานแล้ว`);
  } else { await app.store.addSamples(); toast(tr`ใส่งานตัวอย่าง 6 งานแล้ว`); }
}
/** 0.37 ข้อมูลของฉัน: ของที่ใช้นาน ๆ ครั้ง รวมไว้กล่องเดียว (เดิม 4 แถวในหน้าฉัน) */
function dataSheet() {
  const s = S(), go = fn => () => { closeModal(); setTimeout(fn, 320); };
  const item = (icon, label, sub, fn) => h('button.list-btn', { onclick: go(fn) }, h('span.mi', { style: { '--mb': '#EEF2F8', '--mc': 'var(--ink)' }, html: ic(icon) }), h('span.lk', label, sub ? h('small', sub) : ''), h('span.chev', { html: ic('right') }));
  openModal({ title: tr`ข้อมูลของฉัน`, body: h('div.mlist.mdata',
    item('lock', tr`ข้อมูลและความเป็นส่วนตัว`, s.dbKind === 'indexeddb' || app.cloud?.user() ? null : tr`ชั่วคราว`, privacyModal),
    item('trash', tr`งานที่ลบ`, null, trashSheet),
    item('save', tr`สำรองข้อมูล`, null, exportData),
    item('restore', tr`กู้คืนจากไฟล์สำรอง`, null, restoreModal),
    item('reset', tr`ตอบแบบสอบถามเริ่มต้นใหม่`, null, () => openOnboarding({ redo: true }))) });
}
/** 0.99.68 งานที่ลบ (เก็บไว้ 30 วัน): แตะกู้คืนได้หลายงานในกล่องเดียว · โน้ตกับรูปของงานกลับมาด้วย */
const trashNow = () => trashOf(S().tasks, id => app.store.attachmentsOf(id).length > 0);
function trashSheet() {
  const box = h('div.trash');
  const draw = () => { const list = trashNow(); put(box, list.length ? [h('p.muted', tr`เก็บไว้ 30 วันแล้วลบจริง`), ...list.map(row)] : h('p.muted', tr`ไม่มีงานที่ลบ`)); };
  const row = ({ t, left }) => {
    const s = S().subjects.find(x => x.id === t.subject_id), at = toYMD(new Date(t.deleted_at)), day = relDay(at, today()), near = daysBetween(at, today()) < 2;
    return h('div.rp-brow', badge(s), h('span', h('b', t.title), h('small', (near ? tr`ลบ${low(day)}` : tr`ลบเมื่อ ${day}`) + tr` · เหลือ ${left} วัน`)),
      h('button.pbtn', { type: 'button', 'aria-label': tr`กู้คืน ${t.title}`, onclick: async e => {
        e.currentTarget.disabled = true;
        try { await app.store.restoreTask(t.id); } catch (err) { draw(); return toast(err.message || tr`กู้คืนไม่สำเร็จ ลองอีกครั้ง`); }
        draw(); (box.querySelector('.pbtn') || box.closest('.modal')?.querySelector('button'))?.focus({ preventScroll: true });
        toast(tr`กู้คืนงานแล้ว`, { label: tr`เปิดดู`, run: () => { closeModal(); setTimeout(() => { location.hash = '#/task/' + encodeURIComponent(t.id); }, 320); } });
      } }, tr`กู้คืน`));
  };
  draw();
  openModal({ title: tr`งานที่ลบ`, body: box });
}
function exportData() {
  const json = app.store.exportJSON();
  const ta = h('textarea.field.mono', { id: 'backup-json', readOnly: true, 'aria-label': tr`ข้อมูลสำรอง` }); ta.value = json;
  openModal({ title: tr`สำรองข้อมูล`, body: h('div', h('p.muted', tr`${S().tasks.length} งาน · ${S().subjects.length} วิชา · ไม่รวมรูป · กู้คืนได้จากเมนู "กู้คืนจากไฟล์สำรอง"`), ta),
    foot: [
      h('button.btn.ghost', { onclick: () => { const a = h('a', { href: URL.createObjectURL(new Blob([json], { type: 'application/json' })), download: `sabaii-backup-${today()}.json` }); document.body.append(a); a.click(); a.remove(); } }, tr`ดาวน์โหลดไฟล์`),
      h('button.btn.primary', { onclick: async e => { if (!await copyText(json, e.currentTarget)) { ta.focus(); ta.select(); toast(tr`เลือกข้อความให้แล้ว กดคัดลอกเองได้เลย`); } } }, tr`คัดลอก`)] });
}
function restoreModal() {
  const file = h('input', { type: 'file', id: 'restore-file', accept: 'application/json,.json' });
  const ta = h('textarea.field', { id: 'restore-text' });
  const run = async raw => { try { const r = await app.store.restoreBackup(raw); closeModal(); toast(tr`กู้คืน ${r.added} งาน${r.skipped ? tr` · ข้าม ${r.skipped} งานที่มีอยู่แล้ว` : ''}`); } catch (e) { toast(e.message); } };
  file.onchange = async () => { const f = file.files?.[0]; if (f) run(await f.text()); };
  openModal({ title: tr`กู้คืนจากไฟล์สำรอง`, body: h('div', h('p.muted', tr`งานที่มีอยู่แล้วจะไม่ถูกเขียนทับ กู้ซ้ำได้ไม่เกิดงานซ้ำ`),
    h('label.flabel', { for: 'restore-file' }, tr`เลือกไฟล์`), file, floatLabel(ta, tr`หรือวางข้อความที่คัดลอกไว้`)),
    foot: h('button.btn.primary', { onclick: () => ta.value.trim() && run(ta.value) }, tr`กู้คืนจากข้อความ`), isDirty: () => !!ta.value.trim() });
}
function privacyModal() {
  openModal({ title: tr`ข้อมูลและความเป็นส่วนตัว`, body: h('div',
    ...(app.cloud?.user() ? [
      h('p', tr`งาน วิชา รูป โน้ต และสมุดเก็บในเครื่องนี้ และซิงก์ขึ้นบัญชี ${app.cloud.user().email} (เซิร์ฟเวอร์ในสิงคโปร์ · เห็นได้เฉพาะเจ้าของบัญชี)`),
      h('p.muted', tr`ปุ่มด้านล่างล้างเฉพาะเครื่องนี้ งานในบัญชียังอยู่ ถ้าจะลบบัญชีถาวร ไปที่หัวข้อ "บัญชี" ล่างสุดของหน้าตั้งค่า`),
    ] : [
      h('p', tr`งาน วิชา รูป โน้ต และสมุดทั้งหมดเก็บอยู่ในเบราว์เซอร์ของเครื่องนี้เท่านั้น ยังไม่มีการส่งขึ้นเซิร์ฟเวอร์ (จนกว่าจะเข้าสู่ระบบ)`),
      h('p.muted', tr`ถ้าล้างข้อมูลเบราว์เซอร์หรือลบแอป ข้อมูลจะหาย เข้าสู่ระบบหรือสำรองเป็นไฟล์ไว้ก่อน`),
    ]),
    h('button.btn.danger.full', { onclick: async () => {
      if (!await confirmBox({ hold: true, title: tr`ลบข้อมูลทั้งหมด?`, body: tr`งาน วิชา รูป และโน้ตในเครื่องนี้จะหายถาวร แนะนำให้สำรองข้อมูลก่อน`, ok: tr`ลบ`, danger: true })) return;
      indexedDB.deleteDatabase('sabaii'); location.reload();
    } }, tr`ลบข้อมูลทั้งหมดในเครื่อง`)) });
}
/** 0.57.13 ลากที่จับ ⋮⋮ เพื่อเรียงแถวใหม่ (นิ้ว/เมาส์/ปากกา) · แถวอื่นหลบให้ดูระหว่างลาก · ปล่อย = onDrop(จาก, ไป) · คีย์บอร์ด/โปรแกรมอ่านจอใช้ปุ่ม ↑↓ */
function dragRow(grip, row, onDrop) {
  grip.onpointerdown = e => {
    if (e.button) return;
    e.preventDefault(); grip.setPointerCapture(e.pointerId); navigator.vibrate?.(8);
    const rows = [...row.parentNode.children].filter(r => r.classList.contains('subjrow')), from = rows.indexOf(row);
    const box = row.closest('.mbody'), top0 = box?.scrollTop || 0, y0 = e.clientY;
    const mid = rows.map(r => r.offsetTop + r.offsetHeight / 2), step = rows.length > 1 ? Math.abs(rows[1].offsetTop - rows[0].offsetTop) : 0;
    let to = from;
    row.classList.add('drag'); row.parentNode.classList.add('sorting');
    grip.onpointermove = ev => {
      if (box) { const b = box.getBoundingClientRect(); if (ev.clientY > b.bottom - 44) box.scrollTop += 9; else if (ev.clientY < b.top + 44) box.scrollTop -= 9; }
      const dy = ev.clientY - y0 + (box ? box.scrollTop - top0 : 0), at = mid[from] + dy;
      to = mid.reduce((best, m, i) => Math.abs(m - at) < Math.abs(mid[best] - at) ? i : best, from);
      row.style.transform = `translateY(${dy}px)`;
      rows.forEach((r, i) => { if (r !== row) r.style.transform = i > from && i <= to ? `translateY(${-step}px)` : i < from && i >= to ? `translateY(${step}px)` : ''; });
    };
    const end = ok => {
      grip.onpointermove = grip.onpointerup = grip.onpointercancel = null;
      if (ok && to !== from) return onDrop(from, to); // วาดใหม่ทั้งรายการ: แถวไหลจากจุดที่ปล่อยนิ้ว
      row.classList.remove('drag'); row.parentNode?.classList.remove('sorting'); rows.forEach(r => { r.style.transform = ''; });
    };
    grip.onpointerup = () => end(true); grip.onpointercancel = () => end(false);
  };
}
function subjectsModal() {
  const body = h('div', { 'data-fbox': 'sj' });
  const paint = () => glide(body, paintNow);
  const paintNow = () => {
    // 0.57.19 เจ้าของ: "อันนี้มีไว้เพื่ออะไร ถ้าไม่ช่วยก็ลบทิ้ง" → ไม่มีปุ่มตาแล้ว · รายการ = วิชาที่เรียนอยู่ · ถังขยะ = เอาออก (งานเดิมยังอยู่) แตะเพิ่มกลับได้ข้างล่าง
    const all = [...S().subjects].sort((a, b) => a.order - b.order), list = all.filter(s => !s.hidden), off = all.filter(s => s.hidden);
    const bringBack = async s => { await app.store.updateSubject(s.id, { hidden: false, order: Math.max(-1, ...list.map(x => x.order)) + 1 }); paint(); };
    const takeOut = async s => {
      // มีงาน/สมุดผูกอยู่ = แค่ไม่โชว์ในตัวเลือก (งานเก่ายังมีชื่อวิชา) · ไม่มีอะไรผูก = ลบจริง · ทั้งคู่กดเลิกทำได้
      const used = S().tasks.some(t => t.subject_id === s.id) || S().books.some(b => b.subject_id === s.id), was = { color: s.color, order: s.order };
      if (used) await app.store.updateSubject(s.id, { hidden: true }); else await app.store.deleteSubject(s.id);
      paint();
      toast(used ? tr`เอา ${subjText(s.name)} ออกแล้ว งานเดิมยังอยู่` : tr`ลบ ${subjText(s.name)} แล้ว`, { label: tr`เลิกทำ`, run: async () => {
        if (used) await app.store.updateSubject(s.id, { hidden: false, ...was }); else await app.store.restoreSubject(s); paint();
      } });
    };
    const newIn = h('input.field', { placeholder: tr`ชื่อวิชาใหม่`, 'aria-label': tr`ชื่อวิชาใหม่`, maxlength: 40 });
    const move = async (from, to, focus) => {
      const next = [...list]; next.splice(to, 0, ...next.splice(from, 1));
      for (const [i, s] of next.entries()) if (s.order !== i) await app.store.updateSubject(s.id, { order: i });
      paint();
      if (focus) { const b = [...body.querySelectorAll('.subjrow')][to]?.querySelectorAll('.sj-mv button'); (b?.[focus === 'up' ? 0 : 1]?.disabled ? b[focus === 'up' ? 1 : 0] : b?.[focus === 'up' ? 0 : 1])?.focus(); } // วาดใหม่แล้วโฟกัสยังอยู่ที่วิชาเดิม กดต่อได้
    };
    put(body, list.map((sj, i) => { const row = h('div.subjrow', { 'data-fk': 's' + sj.id }, h('span.sj-grip', { title: tr`ลากเพื่อเรียง`, 'aria-hidden': 'true', html: ic('grip') }),
      h('button.sw', { style: { background: sj.color }, 'aria-label': tr`เปลี่ยนสี ${subjText(sj.name)}`, onclick: async () => { await app.store.updateSubject(sj.id, { color: SUBJECT_COLORS[(SUBJECT_COLORS.indexOf(sj.color) + 1) % SUBJECT_COLORS.length] }); paint(); } }),
      h('input.field', { value: subjText(sj.name), 'aria-label': tr`ชื่อวิชา`, maxlength: 40, onchange: async e => { const v = e.target.value.trim(); if (v) await app.store.updateSubject(sj.id, { name: v }); } }),
      h('span.sj-mv', h('button', { type: 'button', 'aria-label': tr`เลื่อน ${subjText(sj.name)} ขึ้น`, disabled: i === 0, html: ic('up'), onclick: () => move(i, i - 1, 'up') }),
        h('button', { type: 'button', 'aria-label': tr`เลื่อน ${subjText(sj.name)} ลง`, disabled: i === list.length - 1, html: ic('down'), onclick: () => move(i, i + 1, 'down') })),
      h('button.iconbtn.sm', { 'aria-label': tr`เอา ${subjText(sj.name)} ออก`, html: ic('trash'), onclick: () => takeOut(sj) })); dragRow(row.firstChild, row, move); return row; }),
      h('div.addrow', floatLabel(newIn, tr`ชื่อวิชาใหม่`), h('button.btn.primary.auto', { onclick: async () => { const v = newIn.value.trim(); if (!v) return; const s = await app.store.ensureSubject(v); if (s.hidden) await bringBack(s); app.refresh(); paint(); } }, tr`เพิ่ม`)),
      off.length ? h('div.sj-off', h('small', tr`วิชาที่เอาออกไว้ แตะเพื่อเพิ่มกลับ`), h('div', off.map(s => h('button', { type: 'button', style: { '--c': s.color }, 'aria-label': tr`เพิ่ม ${s.name} กลับ`, onclick: () => bringBack(s) }, h('span', { html: ic('plus') }), s.name)))) : '');
  };
  paint();
  openModal({ title: tr`วิชาของฉัน`, body }); // 0.72.3 ไม่มีบรรทัดสอน · ลูกศรขึ้นลงซ่อน (เหลือจุดลาก) แต่ยังกดด้วยคีย์บอร์ด/โปรแกรมอ่านจอได้
}
