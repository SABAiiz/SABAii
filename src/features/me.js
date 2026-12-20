// หน้า "ฉัน" (0.9 · ยกระดับ 26 พ.ย.) — หัววงรุ้ง + ชื่อไล่สี + วันต่อเนื่อง · การ์ดกรมท่า (วง 7 วัน · กราฟ · ค้าง/ใกล้ส่ง/ถึงสอบ แตะได้)
//   · ตั้งค่า (ไอคอนสี · สลับโหมดปุ่มพูดในแถว) · ข้อมูลของฉัน · "เร็ว ๆ นี้" เป็นการ์ดเล็ก · ท้ายหน้า = รุ่น + เกี่ยวกับ
import { h, ic, icon, put, toast, openModal, closeModal, confirmBox, onBack, pushBack, dropBack, spinner, dots, whileBusy, copyText, floatLabel, glide, odo, themeWipe } from '../ui/kit.js';
import { isLive } from '../domain/tasks.js';
import { SUBJECT_COLORS } from '../data/store.js';
import { app, S, today, urlOf } from './shared.js';
import { addTask } from './add.js';
import { MODES, listenMode } from './listen.js';
import { openOnboarding } from './onboard.js';
import { openAccount, syncLabel, avatarEl, withPhoto, signOut } from './account.js';
import { notifyModal, notifyLabel } from './notify.js';
import { isNative, openSheet, SITE } from '../native.js';
import { openWidgetSetup } from './widget.js';
import { fireOf, weekMarks, notesBySubject, recapNew, openRecap, onTimeRate } from './recap.js';

/** แอปใช้ธีมสว่างอย่างเดียว — ค่าธีมเก่าที่เคยเลือกไว้ไม่มีผลแล้ว */

// สีไอคอนแต่ละแถว (พื้นอ่อน + ไอคอนเข้ม) — ชุดเดียวกับปุ่มสติกเกอร์ในหน้าโน้ต
const TINT = { blue: ['#E7F0FE', '#0A6CF1'], pink: ['#FCE8F1', '#C2255C'], green: ['#E3F6EC', '#1E8A52'], yellow: ['#FFF4D1', '#B07800'],
  purple: ['#F0EAFE', '#6B35C2'], teal: ['#E0F5F5', '#0E7C86'], slate: ['#EEF1F6', '#3B4A6B'] };

// 0.54.1 หน้าฉันเป็นของเราคนเดียว (ไม่มีเพื่อน/โปรไฟล์) · ห้องของฉันอยู่ในแผ่นสลับห้องของหน้าห้อง
const social = { root: null };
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
  const nb = notesBySubject();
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
    h('h2.msec', 'ของฉัน'),
    h('div.mlist',
      row('book', 'green', 'วิชาของฉัน', `${nSubj} วิชา`, subjectsModal),
      nb.total ? row('camera', 'purple', 'โน้ตของฉัน', `${nb.total} ชิ้น`, () => notesModal(nb)) : '',
      row('notebook', 'green', 'สมุดจด · โปรเจกต์', null, () => { location.hash = '#/notebook'; })),
    h('h2.msec', 'ตั้งค่า'),
    h('div.mlist',
      row('bell', 'yellow', 'การแจ้งเตือน', notifyLabel(), notifyModal),
      // 0.60.3 เพื่อนในทีมหาวิดเจ็ตไม่เจอ → แถวในตั้งค่า
      row('grid', 'teal', 'วิดเจ็ตหน้าจอ', null, () => openWidgetSetup()),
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
  // 0.73.0 เจ้าของ: เด็กเปิดหน้าฉันเพื่อ "ตั้งค่า + บัญชี" เป็นหลัก → ตั้งค่าอยู่บนหน้าฉันเลย (ไม่ต้องกดเฟืองเข้าไปอีกชั้น)
  //   บนสุด = การ์ดโปรไฟล์ย่อ + สถิติ 4 ช่องแถวเดียว · #/me/set (ลิงก์เก่า/วิดเจ็ต) = หน้าเดียวกัน
  if (arg === 'edit') return editView(root);
  // 0.74 ลองหลายแบบ (localStorage sabaii.mev = a…f) · เจ้าของเลือกแล้วจะเหลือแบบเดียว
  let v = 'a'; try { v = localStorage.getItem('sabaii.mev') || 'a'; } catch {}
  if (v !== 'a' && VARIANTS[v]) return put(root, h(`section.me5.me6.me8.mev.mev-${v}`, ...VARIANTS[v]({ name, row, settings, nb, nSubj, hasSamples })));
  put(root, h('section.me5.me6.me8', ...privateTop(name), ...settings));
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
  const name = myName(pref), sc = schoolOf(), cls = classLine(sc), head = headLine(sc);
  const f = fireOf(), rate = onTimeRate();
  const mine = S().tasks.filter(t => isLive(t) && t.source !== 'sample');
  const goEdit = () => { meBack = true; location.hash = '#/me/edit'; };
  const fresh = recapNew();
  const stat = (icon, tone, n, label, tip) => h('button.me6-stat.me8-stat' + (n === 0 || n === '–' ? '.zero' : ''), { onclick: tip ? () => toast(tip) : null, 'aria-label': `${label} ${n}` },
    h('i.me6-ic.' + tone, { html: ic(icon) }), h('b', String(n)), h('small', label));
  const copyHead = async e => { e.stopPropagation(); if (!await copyText(head, e.currentTarget.querySelector('em'))) toast(head); }; // คำว่า "คัดลอก" ในปุ่มเปลี่ยนเป็นติ๊ก · คัดลอกไม่ได้ = โชว์ให้จดเอง
  return [
    h('header.me5-top', h('h1', 'ฉัน')),
    h('div.me6-card.me8-pro',
      h('div.me8-who',
        h('button.me5-av' + (fresh ? '.new' : ''), { id: 'me-story', onclick: openRecap, 'aria-label': fresh ? 'มีสรุปสัปดาห์ใหม่ · แตะเพื่อดู' : 'ดูสรุปสัปดาห์' }, meAvatar(avatarPref(), name)),
        h('button.me8-id', { id: 'me-edit', onclick: goEdit, 'aria-label': 'แก้โปรไฟล์' },
          h('b.me5-name' + (name ? '' : '.unset'), name || 'ตั้งชื่อเล่น'),
          cls ? h('span.me6-cls', { html: ic('school') + `<span>${cls}</span>` }) : h('span.me6-cls.add', '+ ชั้น ห้อง เลขที่'),
          h('i.me8-pen', { html: ic('edit') }))),
      head ? h('button.me6-head', { id: 'me-head', onclick: copyHead, 'aria-label': 'คัดลอกหัวงาน' }, h('span', h('small', 'หัวงาน'), h('b', head)), h('em', 'คัดลอก')) : ''),
    h('div.me6-st.me8-st',
      stat('fire', 'or', f.n, 'ไฟติดกัน', `ไฟ = งานที่ส่งตรงเวลาติดกัน${f.n ? '' : ' · ส่งตรงเวลา 1 งานไฟก็ติด'}`),
      stat('check', 'gr', rate == null ? '–' : rate + '%', 'ตรงเวลา', 'ส่งตรงเวลา · นับจากงานที่ส่งแล้วทั้งหมด (ไม่นับสอบ)'),
      stat('edit', 'bl', mine.length, 'งานที่จด'),
      stat('crown', 'pu', f.best, 'ไฟสูงสุด', 'ไฟยาวที่สุดที่เคยทำได้'))];
}

/* ---------- 0.74 แบบลองของหน้าฉัน (ตั้งค่า + บัญชีเป็นหลัก · การ์ดเป็นชิ้น · ไอคอนสี) ---------- */
function meBits(pref) {
  const name = myName(pref), sc = schoolOf(), cls = classLine(sc), head = headLine(sc);
  const f = fireOf(), rate = onTimeRate(), wk = weekMarks();
  const mine = S().tasks.filter(t => isLive(t) && t.source !== 'sample');
  const goEdit = () => { meBack = true; location.hash = '#/me/edit'; };
  const fresh = recapNew();
  const av = () => h('button.me5-av' + (fresh ? '.new' : ''), { id: 'me-story', onclick: openRecap, 'aria-label': 'ดูสรุปสัปดาห์' }, meAvatar(avatarPref(), name));
  const fireTip = `ไฟ = งานที่ส่งตรงเวลาติดกัน${f.n ? '' : ' · ส่งตรงเวลา 1 งานไฟก็ติด'}`;
  const stat = (icon, tone, n, label, tip) => h('button.me6-stat.me8-stat' + (n === 0 || n === '–' ? '.zero' : ''), { onclick: tip ? () => toast(tip) : null, 'aria-label': `${label} ${n}` },
    h('i.me6-ic.' + tone, { html: ic(icon) }), h('b', String(n)), h('small', label));
  const pct = rate == null ? '–' : rate + '%';
  const stats = (cls2 = '') => h('div.me6-st.me8-st' + cls2,
    stat('fire', 'or', f.n, 'ไฟติดกัน', fireTip), stat('check', 'gr', pct, 'ตรงเวลา', 'ส่งตรงเวลา · นับจากงานที่ส่งแล้ว (ไม่นับสอบ)'),
    stat('edit', 'bl', mine.length, 'งานที่จด'), stat('crown', 'pu', f.best, 'ไฟสูงสุด', 'ไฟยาวที่สุดที่เคยทำได้'));
  const copyHead = async e => { e.stopPropagation(); if (!await copyText(head, e.currentTarget.querySelector('em'))) toast(head); };
  const headBtn = () => head ? h('button.me6-head', { id: 'me-head', onclick: copyHead, 'aria-label': 'คัดลอกหัวงาน' }, h('span', h('small', 'หัวงาน'), h('b', head)), h('em', 'คัดลอก')) : '';
  const clsChip = () => cls ? h('span.me6-cls', { html: ic('school') + `<span>${cls}</span>` }) : h('span.me6-cls.add', '+ ชั้น ห้อง เลขที่');
  const week = () => h('div.me6-wk', wk.map(d => h('div', h('small', d.l),
    h('i' + (d.on ? '.on' : '') + (d.today ? '.td' : '') + (d.future ? '.fu' : ''), d.on ? { html: ic('fire') } : {}, d.on ? '' : String(+d.d.slice(8))))));
  return { name, sc, cls, head, f, rate, pct, mine, goEdit, av, stats, stat, headBtn, clsChip, week, fireTip };
}
const top = () => h('header.me5-top', h('h1', 'ฉัน'));
const VARIANTS = {
  // B การ์ดบัญชี: โปรไฟล์ + บัญชี/ซิงก์อยู่การ์ดเดียว (แบบหน้า Apple ID) · สถิติเป็นเม็ดเล็กในการ์ด
  b({ name, settings }) {
    const m = meBits(name), u = app.cloud?.user();
    return [top(),
      h('button.me6-card.mvb-card', { id: 'me-edit', onclick: m.goEdit },
        h('span.mvb-av', meAvatar(avatarPref(), m.name)),
        h('span.mvb-id', h('b', m.name || 'ตั้งชื่อเล่น'), h('small', [m.cls, u?.email].filter(Boolean).join(' · ') || 'แตะเพื่อแก้โปรไฟล์')),
        h('span.chev', { html: ic('right') })),
      h('div.mvb-pills',
        h('button.mvb-pill.or' + (m.f.n ? '' : '.zero'), { onclick: () => toast(m.fireTip) }, h('i', { html: ic('fire') }), h('b', String(m.f.n)), ' ไฟ'),
        h('button.mvb-pill.gr', { onclick: () => toast('ส่งตรงเวลา') }, h('i', { html: ic('check') }), h('b', m.pct), ' ตรงเวลา'),
        h('button.mvb-pill.bl', {}, h('i', { html: ic('edit') }), h('b', String(m.mine.length)), ' งาน')),
      m.headBtn(), ...settings];
  },
  // C หัวสี: แผ่นสีเรียบ (ฟ้าอ่อน) + รูปกลาง + ชื่อ · สถิติ 4 ช่องลอยทับขอบล่าง
  c({ name, settings }) {
    const m = meBits(name);
    return [h('div.mvc-hero',
      h('header.me5-top', h('h1', 'ฉัน'), h('button.mvc-pen', { id: 'me-edit', onclick: m.goEdit, 'aria-label': 'แก้โปรไฟล์', html: ic('edit') })),
      m.av(), h('b.me5-name', m.name || 'ตั้งชื่อเล่น'), m.clsChip()),
      m.stats('.mvc-st'), m.headBtn(), ...settings];
  },
  // D ปุ่มลัด: โปรไฟล์แถวเดียว + ตารางปุ่มใหญ่ 3×2 (สิ่งที่กดบ่อย) + การ์ดการแสดงผล
  d({ name, settings, nb, nSubj }) {
    const m = meBits(name);
    const tile = (icon, tint, label, val, fn) => h('button.me6-card.mvd-t', { onclick: fn },
      h('span.mi', { style: { '--mb': TINT[tint][0], '--mc': TINT[tint][1] }, html: ic(icon) }), h('b', label), val != null ? h('small', val) : '');
    // settings[3] = กล่องตั้งค่า (แจ้งเตือน วิดเจ็ต ปุ่มพูด ธีม ขนาด) → เหลือแค่แถวสลับ
    const box = settings[3].cloneNode(false); [...settings[3].children].slice(2).forEach(c => box.append(c));
    return [top(),
      h('div.mvd-who', m.av(), h('span', h('b.me5-name', m.name || 'ตั้งชื่อเล่น'), m.clsChip()), h('button.me8-pen.mvd-pen', { id: 'me-edit', onclick: m.goEdit, 'aria-label': 'แก้โปรไฟล์', html: ic('edit') })),
      m.stats(),
      h('div.mvd-grid',
        tile('bell', 'yellow', 'แจ้งเตือน', notifyLabel(), notifyModal),
        tile('grid', 'teal', 'วิดเจ็ต', null, () => openWidgetSetup()),
        tile('book', 'green', 'วิชา', `${nSubj} วิชา`, subjectsModal),
        tile('camera', 'purple', 'โน้ต', `${nb.total} ชิ้น`, () => notesModal(nb)),
        tile('notebook', 'green', 'สมุดจด', null, () => { location.hash = '#/notebook'; }),
        tile('help', 'blue', 'วิธีใช้', '30 วิ', () => { location.hash = '#/home'; import('./tour.js').then(x => setTimeout(() => x.startTour(), 350)); })),
      h('h2.msec', 'การแสดงผล'), box, ...settings.slice(4)];
  },
  // E บัตรนักเรียน: โปรไฟล์เป็นบัตรสีกรมท่าเรียบ (รูป ชื่อ ชั้น เลขที่ หัวงาน) · สถิติ 4 ช่องใต้บัตร
  e({ name, settings }) {
    const m = meBits(name), sc = m.sc;
    return [top(),
      h('div.mve-id',
        h('div.mve-top', h('span.mve-brand', 'SABAii'), h('span', 'บัตรนักเรียน'), h('button.mve-pen', { id: 'me-edit', onclick: m.goEdit, 'aria-label': 'แก้โปรไฟล์', html: ic('edit') })),
        h('div.mve-who', m.av(), h('span', h('b', m.name || 'ตั้งชื่อเล่น'), h('small', sc.full || 'ยังไม่ใส่ชื่อจริง'))),
        h('div.mve-row', h('span', h('small', 'ชั้น'), h('b', sc.grade && sc.room ? `${sc.grade}/${sc.room}` : sc.grade || '–')), h('span', h('small', 'เลขที่'), h('b', sc.no || '–')),
          h('span', h('small', 'ไฟ'), h('b', String(m.f.n)))),
        m.head ? h('button.mve-copy', { id: 'me-head', onclick: async e => { if (!await copyText(m.head, e.currentTarget.querySelector('em'))) toast(m.head); } }, h('span', m.head), h('em', 'คัดลอกหัวงาน')) : ''),
      m.stats(), ...settings];
  },
  // F แท็บ: การ์ดโปรไฟล์ + แท็บ ตั้งค่า (เปิดก่อน) | สถิติ | โน้ต
  f({ name, settings, nb }) {
    const m = meBits(name);
    const panes = {
      set: () => settings,
      stat: () => [m.stats('.mvf-st2'), h('div.me6-card.mvf-wk', h('b', 'สัปดาห์นี้'), m.week())],
      note: () => [h('div.me6-subj', nb.groups.map(g => { const c = g.cover, url = c.a.kind === 'image' ? urlOf(c.a, true) : '';
        return h('button.me6-sj', { onclick: () => subjectNotes(g) }, h('i' + (url ? '' : '.tx'), url ? { style: { backgroundImage: `url("${url}")` } } : {}, url ? '' : h('span', c.a.text.slice(0, 90))),
          h('span', h('em', { style: { background: g.color } }), h('b', g.name), h('small', `${g.items.length} โน้ต`))); }))],
    };
    const body = h('div.mvf-body');
    const tabs = h('div.mvf-tabs', [['set', 'ตั้งค่า'], ['stat', 'สถิติ'], ['note', 'โน้ต']].map(([k, l], i) => h('button', { 'aria-pressed': String(!i), onclick: e => {
      tabs.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget))); body.replaceChildren(...panes[k]().flat()); } }, l)));
    body.append(...panes.set().flat());
    return [top(),
      h('div.me6-card.me8-pro', h('div.me8-who', m.av(), h('button.me8-id', { id: 'me-edit', onclick: m.goEdit }, h('b.me5-name', m.name || 'ตั้งชื่อเล่น'), m.clsChip(), h('i.me8-pen', { html: ic('edit') }))), m.headBtn()),
      tabs, body];
  },
};

/** โน้ตของฉัน แยกวิชา (แถวในหน้าฉัน) → กล่องรูปปกวิชา · แตะวิชา = โน้ตทั้งหมดของวิชานั้น */
function notesModal(nb) {
  openModal({ title: 'โน้ตของฉัน', body: h('div.me6-subj.me8-subj', nb.groups.map(g => {
    const c = g.cover, url = c.a.kind === 'image' ? urlOf(c.a, true) : '';
    return h('button.me6-sj', { onclick: () => { closeModal(); setTimeout(() => subjectNotes(g), 300); }, 'aria-label': `${g.name} · ${g.items.length} โน้ต` },
      h('i' + (url ? '' : '.tx'), url ? { style: { backgroundImage: `url("${url}")` } } : {}, url ? '' : h('span', c.a.text.slice(0, 90))),
      h('span', h('em', { style: { background: g.color } }), h('b', g.name), h('small', `${g.items.length} โน้ต`)));
  })) });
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
  put(root, h('section.me5e',
    h('header.me5e-hd', h('button.me5e-x', { onclick: back }, 'ยกเลิก'), h('h1', 'แก้โปรไฟล์'), h('button.me5e-ok', { id: 'me-save', onclick: save }, 'บันทึก')),
    prev, acts, pick, cam,
    h('label.me5e-lb', { for: 'me-name' }, 'ชื่อเล่น'), nameIn,
    h('p.me5e-note', '🔒 เพื่อนในห้องเห็นรูปและชื่อเล่น'),
    h('label.me5e-lb', { for: 'me-grade' }, 'ชั้นเรียน'), h('div.me6e-row', h('label', h('small', 'ชั้น'), grade), h('label', h('small', 'ห้อง'), room), h('label', h('small', 'เลขที่'), no)),
    h('label.me5e-lb', { for: 'me-full' }, 'ชื่อจริง (ไว้เขียนหัวงาน)'), full,
    h('p.me5e-note', '🔒 เห็นคนเดียว')));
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
onBack(() => { if (!studyEl) return false; closeStudy(true); return true; });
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
  const run = async raw => { try { const r = await app.store.restoreBackup(raw); closeModal(); toast(`กู้คืน ${r.added} งาน${r.skipped ? ` · ข้าม ${r.skipped} งานที่มีอยู่แล้ว` : ''}`); } catch (e) { toast(e.message); } };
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
        await app.store.updateSubject(back.id, { hidden: false, ...was }); paint();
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
