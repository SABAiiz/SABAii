// หน้า "ฉัน" (0.9 · ยกระดับ 26 พ.ย.) — หัววงรุ้ง + ชื่อไล่สี + วันต่อเนื่อง · การ์ดกรมท่า (วง 7 วัน · กราฟ · ค้าง/ใกล้ส่ง/ถึงสอบ แตะได้)
//   · ตั้งค่า (ไอคอนสี · สลับโหมดปุ่มพูดในแถว) · ข้อมูลของฉัน · "เร็ว ๆ นี้" เป็นการ์ดเล็ก · ท้ายหน้า = รุ่น + เกี่ยวกับ
import { h, ic, icon, put, toast, openModal, closeModal, modalNow, confirmBox, onBack, pushBack, dropBack, spinner, dots, whileBusy, copyText, floatLabel, glide, odo, themeWipe } from '../ui/kit.js';
import { isLive } from '../domain/tasks.js';
import { dueLabel } from '../domain/dates.js';
import { finish } from './home.js';
import { SUBJECT_COLORS } from '../data/store.js';
import { app, S, today, urlOf, subj } from './shared.js';
import { addTask } from './add.js';
import { MODES, listenMode } from './listen.js';
import { openOnboarding } from './onboard.js';
import { openAccount, syncLabel, avatarEl, withPhoto, signOut } from './account.js';
import { notifyModal, notifyLabel } from './notify.js';
import { isNative, openSheet, SITE } from '../native.js';
import { openWidgetSetup } from './widget.js';
import { canInstall, installApp } from './install.js';
import { adList } from './ads.js';
import { fireOf, weekMarks, nextToSend, notesBySubject, recapNew, openRecap, onTimeRate } from './recap.js';

/** แอปใช้ธีมสว่างอย่างเดียว — ค่าธีมเก่าที่เคยเลือกไว้ไม่มีผลแล้ว */

// สีไอคอนแต่ละแถว (พื้นอ่อน + ไอคอนเข้ม) — ชุดเดียวกับปุ่มสติกเกอร์ในหน้าโน้ต
const TINT = { blue: ['#E7F0FE', '#0A6CF1'], pink: ['#FCE8F1', '#C2255C'], green: ['#E3F6EC', '#1E8A52'], yellow: ['#FFF4D1', '#B07800'],
  purple: ['#F0EAFE', '#6B35C2'], teal: ['#E0F5F5', '#0E7C86'], slate: ['#EEF1F6', '#3B4A6B'] };

// 0.54.1 หน้าฉันเป็นของเราคนเดียว (ไม่มีเพื่อน/โปรไฟล์) · ห้องของฉันอยู่ในแผ่นสลับห้องของหน้าห้อง
const social = { root: null };
addEventListener('sabaii:install', () => { if (location.hash === '#/me/set') app.refresh?.(); }); // ปุ่มติดตั้งโผล่/หายตอนเปิดหน้าตั้งค่าอยู่
/** 0.53.63 ปุ่มสลับ (เม็ดเลื่อน .mseg): เลื่อนเม็ดไปปุ่มใหม่ก่อน แล้วค่อยบันทึก (บันทึก = วาดหน้าใหม่ทั้งหน้า → ไม่เห็นเม็ดเลื่อน) */
const slideFirst = (e, then) => {
  const btn = e.currentTarget;
  btn.parentElement.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
  setTimeout(then, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 300);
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
  const setMode = m => e => { e.stopPropagation(); if (m === listenMode()) return; slideFirst(e, async () => { await app.store.setPref('listen_mode', m); toast(`ปุ่มพูดจะเริ่มที่ "${MODES[m]}"`); }); };
  // 0.50.13 ขนาดหน้าจอ (จำแยกเครื่อง · ตัดสินก่อนวาดหน้าใน arrive.js): อัตโนมัติ = ไอแพดเต็มจอ เครื่องอื่นขนาดโทรศัพท์
  const SIZES = { auto: 'อัตโนมัติ', phone: 'มือถือ', tablet: 'ไอแพด' };
  const sizeRow = () => {
    const sz = globalThis.sabaiiSize, cur = sz?.pref() || 'auto';
    const seg = h('span.mseg', { role: 'group', 'aria-label': 'ขนาดหน้าจอ' }, Object.entries(SIZES).map(([k, l]) => h('button', { 'aria-pressed': String(k === cur), onclick: e => {
      e.stopPropagation(); if (!sz || k === sz.pref()) return;
      slideFirst(e, () => { sz.apply(k); app.refresh?.(); toast(k === 'auto' ? 'ขนาดหน้าจอ: อัตโนมัติ' : `ขนาดหน้าจอ: ${l}`); });
    } }, l)));
    return h('div.list-btn.mrow-seg.mrow-size', { role: 'group', 'aria-label': 'ขนาดหน้าจอ' },
      h('span.mi', { style: { '--mb': TINT.blue[0], '--mc': TINT.blue[1] }, html: ic('devices') }), h('span.lk', 'ขนาดหน้าจอ'), seg);
  };
  // 0.57.31 ธีมสี (จำแยกเครื่อง · ตัดสินก่อนวาดหน้าใน arrive.js) · สลับ = สีใหม่กวาดจากปุ่มที่แตะ
  const THEMES = { light: 'สว่าง', dark: 'มืด', auto: 'ตามเครื่อง' };
  const themeRow = () => {
    const th = globalThis.sabaiiTheme, cur = th?.pref() || 'light';
    const seg = h('span.mseg', { role: 'group', 'aria-label': 'ธีมสี' }, Object.entries(THEMES).map(([k, l]) => h('button', { 'aria-pressed': String(k === cur), onclick: e => {
      e.stopPropagation(); if (!th || k === th.pref()) return; const b = e.currentTarget;
      slideFirst(e, () => { const was = th.isDark(), next = k === 'dark' || (k === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches), go = () => { th.apply(k); app.refresh?.(); }; if (was === next) go(); else themeWipe(b, go); });
    } }, l)));
    return h('div.list-btn.mrow-seg.mrow-size', { role: 'group', 'aria-label': 'ธีมสี' },
      h('span.mi', { style: { '--mb': TINT.blue[0], '--mc': TINT.blue[1] }, html: ic('moon') }), h('span.lk', 'ธีมสี'), seg);
  };
  const settings = [
    // 0.37 จัดใหม่ให้หาง่าย (เด็กสมาธิสั้นอ่านทีละกลุ่ม): ของฉัน → ตั้งค่า → ช่วยเหลือ · เรื่องไฟล์/ข้อมูล รวมเป็นแถวเดียว · เอาของที่ยังใช้ไม่ได้ ("เร็ว ๆ นี้") ออก
    // 0.57.8 เจ้าของ: "ตอนกดเข้าตั้งค่ามีปุ่มเปลี่ยนรูปโปรไฟล์" → การ์ดโปรไฟล์บนสุด (แทนแถว "รูปโปรไฟล์" เดิม)
    h('div.mlist', row('me', 'blue', 'แก้โปรไฟล์', name || null, () => { meBack = true; location.hash = '#/me/edit'; })),
    h('h2.msec', 'ของฉัน'),
    h('div.mlist',
      row('book', 'green', 'วิชาของฉัน', `${nSubj} วิชา`, subjectsModal),
      // 0.78.1 หัวงานย้ายจากหน้าฉันมาไว้ที่นี่ (ใช้ตอนเขียนหัวกระดาษ ไม่ต้องเห็นทุกครั้ง)
      row('school', 'purple', 'คัดลอกหัวงาน', null, async () => { const hd = headLine(); if (!hd) { meBack = true; location.hash = '#/me/edit'; return; } if (await copyText(hd)) toast('คัดลอกแล้ว · ' + hd); else toast(hd); }),
      row('notebook', 'green', 'สมุดจด · โปรเจกต์', null, () => { location.hash = '#/notebook'; })),
    h('h2.msec', 'ตั้งค่า'),
    h('div.mlist',
      row('bell', 'yellow', 'การแจ้งเตือน', notifyLabel(), notifyModal),
      // 0.60.3 เพื่อนในทีมหาวิดเจ็ตไม่เจอ → แถวในตั้งค่า
      row('grid', 'teal', 'วิดเจ็ตหน้าจอ', null, () => openWidgetSetup()),
      canInstall() ? row('devices', 'blue', 'ติดตั้งแอปบนคอม', null, async () => { if (await installApp()) toast('ติดตั้งแล้ว เปิด SABAii จากเมนู Start หรือหน้าจอคอมได้เลย', null, { ok: true }); }) : '',
      // โหมดปุ่มพูด: สลับในแถวเลย ไม่ต้องเปิดกล่อง
      h('div.list-btn.mrow-seg', { role: 'group', 'aria-label': 'ปุ่มพูด เริ่มที่' },
        h('span.mi', { style: { '--mb': TINT.pink[0], '--mc': TINT.pink[1] }, html: ic('mic') }), h('span.lk', 'ปุ่มพูด เริ่มที่'),
        h('span.mseg', ['self', 'teacher'].map(m => h('button', { 'aria-pressed': String(m === mode), 'aria-label': MODES[m], onclick: setMode(m) }, m === 'self' ? 'พูดเอง' : 'ฟังครู')))),
      themeRow(), sizeRow()),
    h('h2.msec', 'ช่วยเหลือ'),
    h('div.mlist',
      row('help', 'blue', 'ดูวิธีใช้แอป', '30 วิ', () => { location.hash = '#/home'; import('./tour.js').then(m => setTimeout(() => m.startTour(), 350)); }),
      row('tasks', 'yellow', 'งานตัวอย่าง', hasSamples ? 'ลบออก' : 'ลองใส่', toggleSamples),
      row('lock', 'slate', 'ข้อมูลของฉัน', app.cloud?.user() ? 'เครื่อง + บัญชี' : s.dbKind === 'indexeddb' ? 'เก็บในเครื่อง' : 'ชั่วคราว', dataSheet)),
    // แบบสอบถาม "เสียงนักเรียน" (/study/) — เปิดเต็มจอในแอป ตอบเสร็จการ์ดเปลี่ยนเป็นขอบคุณ
    h('h2.msec', 'ช่วยเราหน่อย'),
    h('button.studycard' + (s.prefs.study_done ? '.done' : ''), { onclick: s.prefs.study_done ? shareStudy : openStudy },
      h('span.sc-i', { html: ic(s.prefs.study_done ? 'check' : 'edit') }),
      h('span.sc-t', h('b', s.prefs.study_done ? 'ตอบแล้ว ขอบคุณมาก' : 'เล่าให้เราฟังหน่อย งานเยอะตรงไหน')), // 0.72.2 ไม่มีบรรทัดอธิบายเล็ก
      h('span.sc-go', s.prefs.study_done ? 'ส่งต่อ' : 'เริ่มตอบ')),
    app.cloud?.user() ? [h('h2.msec', 'บัญชี'), h('div.mlist.mout', accountRow(row), h('button.list-btn.dangertext', { id: 'me-out', onclick: signOut },
      h('span.mi', { style: { '--mb': '#FDECEC', '--mc': 'var(--error)' }, html: ic('logout') }), h('span.lk', 'ออกจากระบบ')))] : '',
    h('button.mfoot', { onclick: aboutModal, 'aria-label': 'เกี่ยวกับ SABAii' }, h('span', h('b', 'sabaii.app'), ` · รุ่น ${globalThis.SABAII_VERSION || ''}`)),
  ];
  // 0.54.1 #/me/set = หน้าตั้งค่า (ย้ายออกจากหน้าฉัน) · #/me = โปรไฟล์ของฉันหน้าตาเดียวกับหน้าห้อง
  if (arg === 'set') return put(root,
    h('div.phead.me3-sethead', h('button.iconbtn', { 'aria-label': 'กลับ', html: ic('back'), onclick: () => (history.length > 1 && meBack ? history.back() : (location.hash = '#/me')) }), h('h1', 'ตั้งค่า')),
    ...settings);
  if (arg === 'edit') { const on = root.querySelector('.me5e'); if (on && (on.dataset.touched || on.contains(document.activeElement))) return; return editView(root); } // กำลังกรอกอยู่ = ข้อมูลอื่นเปลี่ยนก็ไม่วาดทับ
  put(root, ...privateTop(name));
}

/* ---------- 0.58.0 หน้าฉัน สไตล์ Duo แบบกลาง ๆ (mockups/sabaii-me-duo-calm.html แบบ 4 ไม่มีเพื่อน) ----------
   ยังเป็นของเราคนเดียว: เพื่อนอยู่ในห้องที่เดียว · ไม่มีภารกิจ แถบความคืบหน้า เหรียญล็อก
   หัว = ตัวฉัน (การ์ตูน / รูป Google / ตัวอักษร) + ชื่อเล่น + "แก้โปรไฟล์" · ภาพรวม 3 ช่อง · สัปดาห์นี้ (วงส้ม = วันที่ส่งทัน) · โน้ตแยกวิชา
   รูปเรายังเปิดสตอรี่สรุปสัปดาห์ (วงม่วง = ยังไม่ได้ดู) · แก้โปรไฟล์ = #/me/edit */
let meBack = false;
/** รูปโปรไฟล์ที่ใช้ (prefs.avatar): photo = รูปที่เลือกเอง (data = ไว้แสดงในเครื่อง · url = บนเซิร์ฟเวอร์ให้เพื่อนเห็น)
 *  google = รูปบัญชี Google · none = ตัวอักษรแรกของชื่อ · ยังไม่เคยตั้ง = Google ถ้ามี */
export function avatarPref(prefs = S().prefs) {
  const a = prefs.avatar && typeof prefs.avatar === 'object' ? prefs.avatar : {};
  const g = app.cloud?.accountAvatar?.() || '';
  if (a.kind === 'photo' && (a.data || a.url)) return { kind: 'photo', src: a.data || a.url, url: a.url || '' };
  if (a.kind === 'none' || !g) return { kind: 'none' };
  return { kind: 'google', src: g };
}
const myName = (pref = S().prefs.display_name) => pref || (app.cloud?.user()?.name || '').split(' ')[0];
/** วาดรูปโปรไฟล์ (ขนาดตาม font-size ของที่ใส่) · รูปเสีย = ตัวอักษร */
export function meAvatar(a = avatarPref(), name = myName()) {
  const el = h('span.mav.ltr', h('span', (name || 'ฉ').trim().slice(0, 1).toUpperCase()));
  if (a.src) { const img = h('img', { src: a.src, alt: '', referrerpolicy: 'no-referrer' }); img.onerror = () => img.remove(); el.append(img); }
  return el;
}
/** ไฟล์รูป → สี่เหลี่ยมจัตุรัสตรงกลาง (ไม่ปรับสี) · คืน blob 512px สำหรับเซิร์ฟเวอร์ + data URL 256px สำหรับแสดงในเครื่อง */
async function squareOf(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => createImageBitmap(file));
  const side = Math.min(bmp.width, bmp.height), sx = (bmp.width - side) / 2, sy = (bmp.height - side) / 2;
  const draw = n => { const c = document.createElement('canvas'); c.width = c.height = n; c.getContext('2d').drawImage(bmp, sx, sy, side, side, 0, 0, n, n); return c; };
  const big = draw(Math.min(512, side));
  const blob = await new Promise(r => big.toBlob(r, 'image/jpeg', 0.86));
  const data = draw(Math.min(256, side)).toDataURL('image/jpeg', 0.82);
  bmp.close?.();
  return { blob, data };
}

/** 0.59 ชั้น/ห้อง/เลขที่ + ชื่อจริง (prefs.school) — ไว้บอกตัวเองบนหน้าฉัน และคัดลอกเป็น "หัวงาน" ตอนตั้งชื่อไฟล์/เขียนหัวกระดาษส่งงาน */
const schoolOf = (prefs = S().prefs) => (prefs.school && typeof prefs.school === 'object' ? prefs.school : {});
const classLine = (sc = schoolOf()) => [sc.grade && sc.room ? `${sc.grade}/${sc.room}` : sc.grade || '', sc.no ? `เลขที่ ${sc.no}` : ''].filter(Boolean).join(' ');
const headLine = (sc = schoolOf()) => sc.full ? [sc.full, classLine(sc)].filter(Boolean).join(' ') : '';

function privateTop(pref) {
  const name = myName(pref);
  const f = fireOf(), nb = notesBySubject(), wk = weekMarks(), rate = onTimeRate();
  const goSet = () => { meBack = true; location.hash = '#/me/set'; };
  const goEdit = () => { meBack = true; location.hash = '#/me/edit'; };
  const fresh = recapNew();
  // 0.79 เจ้าของเลือกแบบ 1 + 10 + 14 + 20 จาก mockups/sabaii-me-20ways (ไอเดียดี)
  //   ตัวฉันกลางจอ (20) → ประโยคใหญ่ "ส่งทันติดกัน N งาน" แทนการ์ดสถิติ (14 + 1) + บรรทัดเดียว สูงสุด · ตรงเวลา (20)
  //   → วงสัปดาห์ไม่มีกรอบ (1) → งานถัดไปการ์ดเดียว → ที่เหลือเป็นแถวในกลุ่มแบบ iOS (10): โน้ต สรุปสัปดาห์ วิชา · แจ้งเตือน ตั้งค่า
  const row = (icon, tint, label, value, onclick, dot) => h('button.list-btn', { onclick },
    h('span.mi', { style: { '--mb': TINT[tint][0], '--mc': TINT[tint][1] }, html: ic(icon) }), h('span.lk', label), dot ? h('i.me9-dot') : '', value != null ? h('span.lv', value) : '', h('span.chev', { html: ic('right') }));
  const nSubj = S().subjects.filter(x => !x.hidden).length;
  const notesAll = () => openModal({ title: 'โน้ตของฉัน', body: nb.groups.length ? h('div.me6-subj', nb.groups.map(g => {
    const c = g.cover, url = c.a.kind === 'image' ? urlOf(c.a, true) : '';
    return h('button.me6-sj', { onclick: () => subjectNotes(g), 'aria-label': `${g.name} · ${g.items.length} โน้ต` },
      h('i' + (url ? '' : '.tx'), url ? { style: { backgroundImage: `url("${url}")` } } : {}, url ? '' : h('span', c.a.text.slice(0, 90))),
      h('span', h('em', { style: { background: g.color } }), h('b', g.name), h('small', `${g.items.length}`)));
  })) : h('div.me4-empty', h('b', 'ยังไม่มีโน้ต')) });
  const nNotes = nb.groups.reduce((n, g) => n + g.items.length, 0);
  const STAT = { orange: ['#FFEDE0', '#E8590C'], green: TINT.green, purple: TINT.purple };
  const stat = (icon, t, num, label) => h('div.me10-st', h('span.mi', { style: { '--mb': STAT[t][0], '--mc': STAT[t][1] }, html: ic(icon) }), h('b', String(num)), h('small', label));
  const door = (icon, tint, label, onclick, dot) => h('button.me10-door', { onclick, 'aria-label': label },
    h('span.mi', { style: { '--mb': TINT[tint][0], '--mc': TINT[tint][1] }, html: ic(icon) }), dot ? h('i.me9-dot') : '', h('span', label));
  const sub = [f.best ? `ดีที่สุด ${f.best} งาน` : '', rate == null ? '' : `ตรงเวลา ${rate}%`].filter(Boolean).join(' · ');
  // 0.79.3 เจ้าของ (วงแดงบนภาพ 0.79.2): ส่วนบน "ลอยๆ ไม่มีการ์ด · ยาวเกิน กินที่" · ชั้นห้อง "ตัดออกเลย" · การ์ดงานถัดไป "ไม่ต้องมี"
  //   → การ์ดเดียวแบบเดียวกับแถวด้านล่าง: รูป + ชื่อ ซ้าย · ไฟ + ตัวเลข ขวา · วงสัปดาห์แถวล่าง
  return [h('section.me5.me9.me93',
    h('header.me5-top', h('h1', 'ฉัน'), h('button.me5-set', { id: 'me-set', onclick: goSet, 'aria-label': 'ตั้งค่า', html: ic('gear') })),
    h('div.mlist.me9-list.me93-card',
      h('div.me93-row',
        h('button.me5-av' + (fresh ? '.new' : ''), { id: 'me-story', onclick: openRecap, 'aria-label': fresh ? 'มีสรุปสัปดาห์ใหม่ · แตะเพื่อดู' : 'ดูสรุปสัปดาห์' }, meAvatar(avatarPref(), name)),
        h('button.me93-name' + (name ? '' : '.unset'), { id: 'me-edit', onclick: goEdit, 'aria-label': 'แก้โปรไฟล์' }, name || 'ตั้งชื่อเล่น'),
        h('button.me93-fire', { onclick: () => toast(sub ? `ไฟ = งานที่ส่งตรงเวลาติดกัน · ${sub}` : 'ไฟ = งานที่ส่งตรงเวลาติดกัน'), 'aria-label': `ส่งทันติดกัน ${f.n} งาน` },
          h('b', h('i', { html: ic('fire') }), String(f.n)), h('small', 'ส่งทันติดกัน'))),
      h('div.me93-wk', { role: 'group', 'aria-label': 'สัปดาห์นี้ วันที่ส่งงานตรงเวลา' }, wk.map(d =>
        h('i' + (d.on ? '.on' : '') + (d.today ? '.td' : '') + (d.future ? '.fu' : ''), { title: d.d }, d.l)))),
    // 0.80.0 เจ้าของ: "น้อยไป อยากให้เป็น hub ระบบ หาเงินจากแหล่งนี้" · เลือก: ประตูไปทุกฟีเจอร์ + สถิติเยอะขึ้น + ข่าวจาก SABAii · เงิน = สปอนเซอร์ · ต้นแบบ = หน้า "คุณ" ของ Spotify/YouTube
    //   การ์ดฉัน → สถิติ 3 ช่อง → ชั้นวาง "จาก SABAii" (ข่าว + การ์ดสปอนเซอร์ มีป้ายประชาสัมพันธ์) → ประตูทุกฟีเจอร์ 4×2 → แถวตั้งค่า
    h('div.me10-stats',
      stat('fire', 'orange', f.best || 0, 'ไฟสูงสุด'),
      stat('check', 'green', rate == null ? '–' : rate + '%', 'ส่งตรงเวลา'),
      stat('camera', 'purple', nNotes, 'โน้ต')),
    shelf(),
    h('h2.me10-h', 'ทุกอย่างใน SABAii'),
    h('div.mlist.me9-list.me10-doors',
      door('camera', 'purple', 'โน้ต', notesAll),
      door('play', 'pink', 'สรุปสัปดาห์', openRecap, fresh),
      door('book', 'green', 'วิชา', subjectsModal),
      door('notebook', 'teal', 'สมุดจด', () => { location.hash = '#/notebook'; }),
      door('users', 'blue', 'ห้อง', () => { location.hash = '#/room'; }),
      door('grid', 'slate', 'วิดเจ็ต', () => openWidgetSetup()),
      door('school', 'yellow', 'หัวงาน', async () => { const hd = headLine(); if (!hd) return goEdit(); if (await copyText(hd)) toast('คัดลอกแล้ว · ' + hd); else toast(hd); }),
      door('help', 'blue', 'วิธีใช้', () => { location.hash = '#/home'; import('./tour.js').then(m => setTimeout(() => m.startTour(), 350)); })),
    h('div.mlist.me9-list',
      row('bell', 'yellow', 'การแจ้งเตือน', notifyLabel(), notifyModal),
      row('gear', 'slate', 'ตั้งค่าทั้งหมด', null, goSet)))];

}

/** 0.80.0 ชั้นวาง "จาก SABAii": ข่าว/วิธีใช้ของแอป + การ์ดสปอนเซอร์ (adList · ป้าย "ประชาสัมพันธ์" เสมอ · ไม่ติดตามตัวตน) เลื่อนข้าง */
const NEWS = [
  { kick: 'ใหม่', title: 'สรุปสัปดาห์ ดูย้อนหลังได้', img: 'assets/promo/app-book.webp', go: () => openRecap() },
  { kick: 'วิธีใช้', title: 'ถ่ายกระดาน แอปเตือนให้', img: 'assets/promo/app-shoot.webp', go: () => addTask('camera') },
  { kick: 'ชวนเพื่อน', title: 'ชวนทั้งห้องมาจดด้วยกัน', img: 'assets/promo/app-room.webp', go: () => { location.hash = '#/room'; } },
  { kick: 'วิธีใช้', title: 'เปิดแจ้งเตือน ก่อนวันส่ง', img: 'assets/promo/app-notify.webp', go: () => notifyModal() },
];
function shelf() {
  const ads = adList(), cards = NEWS.map(n => h('button.me10-card', { onclick: n.go, 'aria-label': `${n.kick} · ${n.title}` },
    h('span.me10-ph', h('img', { src: n.img, alt: '', loading: 'lazy', decoding: 'async' })), h('small', n.kick), h('b', n.title)));
  ads.slice(0, 2).forEach((a, i) => cards.splice(1 + i * 2, 0, h('a.me10-card.ad', { href: a.url, target: '_blank', rel: 'sponsored noopener noreferrer', 'aria-label': `ประชาสัมพันธ์ · ${a.brand} · ${a.title}` },
    h('span.me10-ph', { style: { background: a.color || '#E9EDF5' } }, a.img ? h('img', { src: a.img, alt: '', loading: 'lazy', decoding: 'async' }) : '', h('em', 'ประชาสัมพันธ์')),
    h('small', a.brand), h('b', a.title))));
  return h('section.me10-shelf', { 'aria-label': 'จาก SABAii' }, h('h2.me10-h', 'จาก SABAii'), h('div.me10-track', cards));
}

/** 0.77 ใต้วงสัปดาห์นี้: งานถัดไป + วงติ๊กส่ง ("ส่งงานนี้ ไฟเป็น N+1") · ไม่มีงานค้าง = "เรียบร้อย" · เป้าหมายเจ้าของ: เด็กอยากส่งงานต่อ สบายใจ */
function nextRow(f) {
  const nx = nextToSend(), t = nx.next;
  if (!t) return h('div.me7-next.ok', h('i', { html: ic('check') }), h('span', nx.late.length ? `ยังไม่ได้ส่ง ${nx.late.length} งาน` : 'ไม่มีงานค้าง เรียบร้อย'));
  const sj = subj(t.subject_id);
  const tick = e => { const b = e.currentTarget; b.classList.add('on'); b.disabled = true; setTimeout(async () => { await finish(t.id); app.refresh?.(); }, 320); };
  return h('div.me7-next',
    h('button.me7-tt', { onclick: () => app.openNotes(t.id) },
      h('small', f.n ? `ส่งงานนี้ ไฟเป็น ${f.n + 1}` : 'ส่งงานนี้ ไฟติดเลย'),
      h('b', h('em', { style: { background: sj.color || '#C6CEDC' } }), t.title), h('span', dueLabel(t, today()))),
    h('button.me7-tick', { id: 'me-tick', 'aria-label': `ส่งแล้ว ${t.title}`, onclick: tick, html: ic('check') }));
}

/** #/me/edit แก้โปรไฟล์ = รูป + ชื่อเล่น · รูปที่เลือก: ตัดเป็นสี่เหลี่ยม เก็บในเครื่อง + ขึ้นบัญชีให้เพื่อนในห้องเห็น */
function editView(root) {
  const g = app.cloud?.accountAvatar?.() || '';
  let a = { ...avatarPref() }, shot = null; // shot = รูปใหม่ที่ยังไม่บันทึก { blob, data }
  const nameIn = h('input.field.me5e-in', { id: 'me-name', value: S().prefs.display_name || '', maxlength: 20, 'aria-label': 'ชื่อเล่น', placeholder: 'ชื่อเล่น', oninput: () => draw() });
  const sc0 = schoolOf();
  const GRADES = ['ป.4', 'ป.5', 'ป.6', 'ม.1', 'ม.2', 'ม.3', 'ม.4', 'ม.5', 'ม.6'];
  const grade = h('select.field.me6e-sel', { id: 'me-grade', 'aria-label': 'ชั้น' }, h('option', { value: '' }, 'ชั้น'), GRADES.map(g => h('option', { value: g, selected: sc0.grade === g }, g)));
  const room = h('input.field.me6e-in', { id: 'me-room', value: sc0.room || '', maxlength: 4, inputmode: 'numeric', placeholder: 'ห้อง', 'aria-label': 'ห้อง' });
  const no = h('input.field.me6e-in', { id: 'me-no', value: sc0.no || '', maxlength: 3, inputmode: 'numeric', placeholder: 'เลขที่', 'aria-label': 'เลขที่' });
  const full = h('input.field.me5e-in', { id: 'me-full', value: sc0.full || '', maxlength: 60, placeholder: 'ชื่อ นามสกุล', 'aria-label': 'ชื่อจริง' });
  const pick = h('input', { type: 'file', accept: 'image/*', hidden: true, id: 'me-pick', onchange: e => use(e.target.files?.[0], e.target) });
  const cam = h('input', { type: 'file', accept: 'image/*', capture: 'user', hidden: true, id: 'me-cam', onchange: e => use(e.target.files?.[0], e.target) });
  const prev = h('button.me5e-pv', { onclick: () => pick.click(), 'aria-label': 'เลือกรูปโปรไฟล์' }), acts = h('div.me5e-acts');
  async function use(file, inp) {
    if (!file) return;
    try { shot = await squareOf(file); a = { kind: 'photo', src: shot.data }; draw(); } catch { toast('เปิดรูปนี้ไม่ได้ ลองรูปอื่น'); }
    inp.value = '';
  }
  function draw() {
    if (a.kind !== avatarPref().kind || shot) prev.closest('.me5e')?.setAttribute('data-touched', '1');
    const nm = nameIn.value.trim() || myName('');
    prev.replaceChildren(meAvatar(a, nm), h('span.me5e-cam', { html: ic('camera') }));
    const b = (id, label, fn, on) => h('button' + (on ? '.sel' : ''), { id, onclick: fn }, label);
    acts.replaceChildren(
      b('me-pick-btn', 'เลือกรูป', () => pick.click()), b('me-cam-btn', 'ถ่ายรูป', () => cam.click()),
      g ? b('me-google', 'รูป Google', () => { shot = null; a = { kind: 'google', src: g }; draw(); }, a.kind === 'google') : '',
      a.kind !== 'none' ? b('me-nophoto', 'ไม่ใช้รูป', () => { shot = null; a = { kind: 'none' }; draw(); }) : '');
  }
  const back = () => (history.length > 1 && meBack ? history.back() : (location.hash = '#/me'));
  const save = async () => {
    const btn = document.getElementById('me-save'); btn.disabled = true;
    const cloud = app.cloud?.user() ? app.cloud : null;
    let pref = a.kind === 'photo' ? { kind: 'photo', data: shot ? shot.data : (S().prefs.avatar?.data || ''), url: shot ? '' : (a.url || '') } : { kind: a.kind };
    let note = 'บันทึกโปรไฟล์แล้ว';
    if (cloud) {
      try {
        if (shot) pref.url = await cloud.uploadAvatar(shot.blob);
        else if (a.kind !== 'photo') await cloud.removeAvatars().catch(() => {});
        const url = a.kind === 'photo' ? pref.url : a.kind === 'google' ? g : null;
        if (a.kind !== 'photo' || pref.url) await cloud.linkAvatar(a.kind, url);
      } catch { note = 'บันทึกในเครื่องแล้ว · เพื่อนในห้องจะเห็นรูปใหม่เมื่อต่อเน็ตได้'; }
    }
    await app.store.setPref('avatar', pref);
    await app.store.setPref('display_name', nameIn.value.trim(), false);
    await app.store.setPref('school', { grade: grade.value, room: room.value.trim(), no: no.value.trim(), full: full.value.trim() });
    toast(note); back();
  };
  draw();
  put(root, h('section.me5e', { oninput: e => { e.currentTarget.dataset.touched = '1'; }, onchange: e => { e.currentTarget.dataset.touched = '1'; } },
    h('header.me5e-hd', h('button.me5e-x', { onclick: back }, 'ยกเลิก'), h('h1', 'แก้โปรไฟล์'), h('button.me5e-ok', { id: 'me-save', onclick: save }, 'บันทึก')),
    prev, acts, pick, cam,
    h('label.me5e-lb', { for: 'me-name' }, 'ชื่อเล่น'), nameIn,
    h('p.me5e-note', h('span', { html: ic('lock') }), ' เพื่อนในห้องเห็นรูปและชื่อเล่น'),
    h('label.me5e-lb', { for: 'me-grade' }, 'ชั้นเรียน'), h('div.me6e-row', h('label', h('small', 'ชั้น'), grade), h('label', h('small', 'ห้อง'), room), h('label', h('small', 'เลขที่'), no)),
    h('label.me5e-lb', { for: 'me-full' }, 'ชื่อจริง (ไว้เขียนหัวงาน)'), full,
    h('p.me5e-note', h('span', { html: ic('lock') }), ' เห็นคนเดียว')));
}

/** โน้ตทั้งหมดของวิชาเดียว · แตะ = เปิดงานของโน้ตนั้น */
function subjectNotes(g) {
  openModal({ title: g.name, label: `โน้ต ${g.name}`, body: h('div.me4-notes', g.items.map(({ a, t }) => {
    const url = a.kind === 'image' ? urlOf(a, true) : '';
    return h('button.me4-nt' + (url ? '' : '.tx'), { onclick: () => { closeModal(); setTimeout(() => app.openNotes(t.id), 300); }, 'aria-label': `${t.title} · ${a.kind === 'image' ? 'รูป' : 'ข้อความ'}`, style: url ? { backgroundImage: `url("${url}")` } : {} },
      url ? '' : h('span', a.text), h('small', t.title));
  })) });
}

/** แถวบัญชี: ยังไม่เข้า = ปุ่มชวนเข้าสู่ระบบ (Google / Facebook) · เข้าแล้ว = รูป + อีเมล + สถานะซิงก์ */
function accountRow(row) {
  const u = app.cloud?.user();
  if (!u) return row('cloud', 'blue', 'เข้าสู่ระบบ', null, openAccount, { sub: 'งานและสมุดไม่หายเมื่อเปลี่ยนเครื่อง' });
  const syncing = app.sync?.status()?.state === 'syncing';
  const st = h('span.lv', { id: 'me-sync' }, syncing ? spinner('.lv-spin') : '', syncLabel().replace(/…$/, '')); // 0.52 วงหมุนแทนจุดสามจุด
  return h('button.list-btn', { onclick: openAccount },
    avatarEl(u, 'span.mi.accpic'), h('span.lk', u.name || 'บัญชีและซิงก์', h('small', u.email)), st, h('span.chev', { html: ic('right') }));
}

/* ---------- แบบสอบถาม "เสียงนักเรียน" แบบเต็มจอ (iframe ของ /study/ — ต้องออนไลน์) ---------- */
let studyEl = null;
function closeStudy(fromPop = false) {
  if (!studyEl) return;
  const el = studyEl; studyEl = null;
  if (!fromPop) dropBack('study');
  el.classList.remove('show'); setTimeout(() => el.remove(), 250);
}
onBack(() => { if (!studyEl) return false; closeStudy(true); return true; }, 'study');
window.addEventListener('message', e => {
  if (e.origin !== location.origin || e.data?.type !== 'sabaii-study') return;
  if (e.data.done && !S().prefs.study_done) app.store.setPref('study_done', true);
  if (e.data.close) { closeStudy(); toast('ขอบคุณที่ช่วยตอบ'); }
});
function openStudy() {
  if (!navigator.onLine) { toast('ต้องต่อเน็ตก่อน แบบสอบถามถึงจะเปิดได้'); return; }
  if (isNative) { openSheet(SITE + '/study/?src=app').catch(() => {}); return; } // 0.53.70 แอปแท้: แบบสอบถามไม่ได้อยู่ในตัวแอป
  if (studyEl) return;
  const src = new URL('/study/?src=app&embed=1', location.origin).href;
  studyEl = h('section.studysheet', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'แบบสอบถาม เสียงนักเรียน' },
    h('div.ss-head', h('b', 'เสียงนักเรียน'), h('button.iconbtn', { 'aria-label': 'ปิด', onclick: () => closeStudy(), html: ic('close') })),
    h('iframe', { src, title: 'แบบสอบถาม เสียงนักเรียน' }));
  document.body.append(studyEl);
  requestAnimationFrame(() => studyEl?.classList.add('show'));
  pushBack({ study: 1 });
}

function shareStudy() {
  const url = new URL('/study/', location.origin).href;
  const msg = 'ช่วยตอบแบบสอบถามสั้น ๆ (3 นาที) เรื่องงานเยอะ ลืมส่ง จดไม่ทัน หน่อยนะ ไม่ต้องใส่ชื่อ\n' + url;
  openModal({ title: 'ชวนเพื่อนตอบ', body: h('div',
    h('p.muted', 'ยิ่งเพื่อนตอบเยอะ แอปยิ่งตรงกับที่นักเรียนต้องการ'),
    h('p', h('b', url)),
    h('div.study-share',
      h('a.btn.primary', { href: 'https://line.me/R/share?text=' + encodeURIComponent(msg), target: '_blank', rel: 'noopener' }, 'ส่งทาง LINE'),
      h('button.btn.ghost', { onclick: async e => { if (!await copyText(url, e.currentTarget)) toast('คัดลอกไม่ได้ กดค้างที่ลิงก์แทน'); } }, 'คัดลอกลิงก์'),
      h('button.btn.ghost', { onclick: () => { closeModal(); openStudy(); } }, 'ตอบอีกครั้ง'))) });
}

function aboutModal() {
  openModal({ title: 'เกี่ยวกับ SABAii', body: h('div',
    h('p', 'จดการบ้าน วันสอบ และโน้ตของทุกวิชาไว้ที่เดียว'),
    h('p.muted', `รุ่น ${globalThis.SABAII_VERSION || ''} (รุ่นทดลอง)`)) });
}
async function toggleSamples() {
  if (S().tasks.some(t => t.source === 'sample')) {
    if (!await confirmBox({ title: 'ลบงานตัวอย่าง?', body: 'ลบเฉพาะงานที่ติดป้าย "ตัวอย่าง" งานของคุณเองไม่หาย', ok: 'ลบงานตัวอย่าง', danger: true })) return;
    toast(`ลบงานตัวอย่าง ${await app.store.removeSamples()} งานแล้ว`);
  } else { await app.store.addSamples(); toast('ใส่งานตัวอย่าง 6 งานแล้ว'); }
}
/** 0.37 ข้อมูลของฉัน: ของที่ใช้นาน ๆ ครั้ง รวมไว้กล่องเดียว (เดิม 4 แถวในหน้าฉัน) */
function dataSheet() {
  const s = S(), go = fn => () => { closeModal(); setTimeout(fn, 320); };
  const item = (icon, label, sub, fn) => h('button.list-btn', { onclick: go(fn) }, h('span.mi', { style: { '--mb': '#EEF2F8', '--mc': 'var(--ink)' }, html: ic(icon) }), h('span.lk', label, sub ? h('small', sub) : ''), h('span.chev', { html: ic('right') }));
  openModal({ title: 'ข้อมูลของฉัน', body: h('div.mlist.mdata',
    item('lock', 'ข้อมูลและความเป็นส่วนตัว', s.dbKind === 'indexeddb' || app.cloud?.user() ? null : 'ชั่วคราว', privacyModal),
    item('save', 'สำรองข้อมูล', null, exportData),
    item('restore', 'กู้คืนจากไฟล์สำรอง', null, restoreModal),
    item('reset', 'ตอบแบบสอบถามเริ่มต้นใหม่', null, () => openOnboarding({ redo: true }))) });
}
function exportData() {
  const json = app.store.exportJSON();
  const ta = h('textarea.field.mono', { id: 'backup-json', readOnly: true, 'aria-label': 'ข้อมูลสำรอง' }); ta.value = json;
  openModal({ title: 'สำรองข้อมูล', body: h('div', h('p.muted', `${S().tasks.length} งาน · ${S().subjects.length} วิชา · ไม่รวมรูป · กู้คืนได้จากเมนู "กู้คืนจากไฟล์สำรอง"`), ta),
    foot: [
      h('button.btn.ghost', { onclick: () => { const a = h('a', { href: URL.createObjectURL(new Blob([json], { type: 'application/json' })), download: `sabaii-backup-${today()}.json` }); document.body.append(a); a.click(); a.remove(); } }, 'ดาวน์โหลดไฟล์'),
      h('button.btn.primary', { onclick: async e => { if (!await copyText(json, e.currentTarget)) { ta.focus(); ta.select(); toast('เลือกข้อความให้แล้ว กดคัดลอกเองได้เลย'); } } }, 'คัดลอก')] });
}
function restoreModal() {
  const file = h('input', { type: 'file', id: 'restore-file', accept: 'application/json,.json' });
  const ta = h('textarea.field', { id: 'restore-text' });
  const run = async raw => { const sheet = modalNow(); try { const r = await app.store.restoreBackup(raw); sheet?.close(true); toast(`กู้คืน ${r.added} งาน${r.skipped ? ` · ข้าม ${r.skipped} งานที่มีอยู่แล้ว` : ''}`); } catch (e) { toast(e.message); } };
  file.onchange = async () => { const f = file.files?.[0]; if (f) run(await f.text()); };
  openModal({ title: 'กู้คืนจากไฟล์สำรอง', body: h('div', h('p.muted', 'งานที่มีอยู่แล้วจะไม่ถูกเขียนทับ กู้ซ้ำได้ไม่เกิดงานซ้ำ'),
    h('label.flabel', { for: 'restore-file' }, 'เลือกไฟล์'), file, floatLabel(ta, 'หรือวางข้อความที่คัดลอกไว้')),
    foot: h('button.btn.primary', { onclick: () => ta.value.trim() && run(ta.value) }, 'กู้คืนจากข้อความ'), isDirty: () => !!ta.value.trim() });
}
function privacyModal() {
  openModal({ title: 'ข้อมูลและความเป็นส่วนตัว', body: h('div',
    ...(app.cloud?.user() ? [
      h('p', `งาน วิชา รูป โน้ต และสมุดเก็บในเครื่องนี้ และซิงก์ขึ้นบัญชี ${app.cloud.user().email} (เซิร์ฟเวอร์ในสิงคโปร์ · เห็นได้เฉพาะเจ้าของบัญชี)`),
      h('p.muted', 'ปุ่มด้านล่างล้างเฉพาะเครื่องนี้ งานในบัญชียังอยู่ ถ้าจะลบบัญชีถาวร ไปที่หัวข้อ "บัญชี" ล่างสุดของหน้าตั้งค่า'),
    ] : [
      h('p', 'งาน วิชา รูป โน้ต และสมุดทั้งหมดเก็บอยู่ในเบราว์เซอร์ของเครื่องนี้เท่านั้น ยังไม่มีการส่งขึ้นเซิร์ฟเวอร์ (จนกว่าจะเข้าสู่ระบบ)'),
      h('p.muted', 'ถ้าล้างข้อมูลเบราว์เซอร์หรือลบแอป ข้อมูลจะหาย เข้าสู่ระบบหรือสำรองเป็นไฟล์ไว้ก่อน'),
    ]),
    h('button.btn.danger.full', { onclick: async () => {
      if (!await confirmBox({ hold: true, title: 'ลบข้อมูลทั้งหมด?', body: 'งาน วิชา รูป และโน้ตในเครื่องนี้จะหายถาวร แนะนำให้สำรองข้อมูลก่อน', ok: 'ลบ', danger: true })) return;
      indexedDB.deleteDatabase('sabaii'); location.reload();
    } }, 'ลบข้อมูลทั้งหมดในเครื่อง')) });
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
      toast(used ? `เอา ${s.name} ออกแล้ว งานเดิมยังอยู่` : `ลบ ${s.name} แล้ว`, { label: 'เลิกทำ', run: async () => {
        const back = used ? s : await app.store.ensureSubject(s.name);
        await app.store.updateSubject(back.id, { hidden: false, aliases: s.aliases || [], ...was }); paint();
      } });
    };
    const newIn = h('input.field', { placeholder: 'ชื่อวิชาใหม่', 'aria-label': 'ชื่อวิชาใหม่', maxlength: 40 });
    const move = async (from, to, focus) => {
      const next = [...list]; next.splice(to, 0, ...next.splice(from, 1));
      for (const [i, s] of next.entries()) if (s.order !== i) await app.store.updateSubject(s.id, { order: i });
      paint();
      if (focus) { const b = [...body.querySelectorAll('.subjrow')][to]?.querySelectorAll('.sj-mv button'); (b?.[focus === 'up' ? 0 : 1]?.disabled ? b[focus === 'up' ? 1 : 0] : b?.[focus === 'up' ? 0 : 1])?.focus(); } // วาดใหม่แล้วโฟกัสยังอยู่ที่วิชาเดิม กดต่อได้
    };
    put(body, list.map((sj, i) => { const row = h('div.subjrow', { 'data-fk': 's' + sj.id }, h('span.sj-grip', { title: 'ลากเพื่อเรียง', 'aria-hidden': 'true', html: ic('grip') }),
      h('button.sw', { style: { background: sj.color }, 'aria-label': `เปลี่ยนสี ${sj.name}`, onclick: async () => { await app.store.updateSubject(sj.id, { color: SUBJECT_COLORS[(SUBJECT_COLORS.indexOf(sj.color) + 1) % SUBJECT_COLORS.length] }); paint(); } }),
      h('input.field', { value: sj.name, 'aria-label': 'ชื่อวิชา', maxlength: 40, onchange: async e => { const v = e.target.value.trim(); if (v) await app.store.updateSubject(sj.id, { name: v }); } }),
      h('span.sj-mv', h('button', { type: 'button', 'aria-label': `เลื่อน ${sj.name} ขึ้น`, disabled: i === 0, html: ic('up'), onclick: () => move(i, i - 1, 'up') }),
        h('button', { type: 'button', 'aria-label': `เลื่อน ${sj.name} ลง`, disabled: i === list.length - 1, html: ic('down'), onclick: () => move(i, i + 1, 'down') })),
      h('button.iconbtn.sm', { 'aria-label': `เอา ${sj.name} ออก`, html: ic('trash'), onclick: () => takeOut(sj) })); dragRow(row.firstChild, row, move); return row; }),
      h('div.addrow', floatLabel(newIn, 'ชื่อวิชาใหม่'), h('button.btn.primary.auto', { onclick: async () => { const v = newIn.value.trim(); if (!v) return; const s = await app.store.ensureSubject(v); if (s.hidden) await bringBack(s); app.refresh(); paint(); } }, 'เพิ่ม')),
      off.length ? h('div.sj-off', h('small', 'วิชาที่เอาออกไว้ แตะเพื่อเพิ่มกลับ'), h('div', off.map(s => h('button', { type: 'button', style: { '--c': s.color }, 'aria-label': `เพิ่ม ${s.name} กลับ`, onclick: () => bringBack(s) }, h('span', { html: ic('plus') }), s.name)))) : '');
  };
  paint();
  openModal({ title: 'วิชาของฉัน', body }); // 0.72.3 ไม่มีบรรทัดสอน · ลูกศรขึ้นลงซ่อน (เหลือจุดลาก) แต่ยังกดด้วยคีย์บอร์ด/โปรแกรมอ่านจอได้
}
