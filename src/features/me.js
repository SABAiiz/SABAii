// หน้า "ฉัน" (0.9 · ยกระดับ 26 พ.ย.) — หัววงรุ้ง + ชื่อไล่สี + วันต่อเนื่อง · การ์ดกรมท่า (วง 7 วัน · กราฟ · ค้าง/ใกล้ส่ง/ถึงสอบ แตะได้)
//   · ตั้งค่า (ไอคอนสี · สลับโหมดปุ่มพูดในแถว) · ข้อมูลของฉัน · "เร็ว ๆ นี้" เป็นการ์ดเล็ก · ท้ายหน้า = รุ่น + เกี่ยวกับ
import { h, ic, icon, put, toast, openModal, closeModal, confirmBox, onBack, pushBack, dropBack, spinner, dots, whileBusy, copyText, floatLabel, glide, odo, themeWipe } from '../ui/kit.js';
import { pickImage } from './images.js';
import { dueLabel } from '../domain/dates.js';
import { SUBJECT_COLORS } from '../data/store.js';
import { app, S, today, urlOf } from './shared.js';
import { addTask } from './add.js';
import { MODES, listenMode } from './listen.js';
import { NOTE_THEMES, noteTheme, themeName, themePreview } from './notestyle.js';
import { openOnboarding } from './onboard.js';
import { openAccount, syncLabel, avatarEl, withPhoto, signOut } from './account.js';
import { notifyModal, notifyLabel } from './notify.js';
import { isNative, openSheet, SITE } from '../native.js';
import { fireOf, weekMarks, nextToSend, notesBySubject, recapNew, openRecap } from './recap.js';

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
  const row = (icon, tint, label, value, onclick, { sub, extra } = {}) => h('button.list-btn', { onclick },
    h('span.mi', { style: { '--mb': TINT[tint][0], '--mc': TINT[tint][1] }, html: ic(icon) }), h('span.lk', label, sub ? h('small', sub) : ''), value != null ? h('span.lv', value) : '', extra || '', h('span.chev', { html: ic('right') }));
  const nSubj = s.subjects.filter(x => !x.hidden).length;
  const mode = listenMode();
  const setMode = m => e => { e.stopPropagation(); if (m === listenMode()) return; slideFirst(e, async () => { await app.store.setPref('listen_mode', m); toast(`ปุ่มพูดจะเริ่มที่ "${MODES[m]}"`); }); };
  // 0.50.13 ขนาดหน้าจอ (จำแยกเครื่อง · ตัดสินก่อนวาดหน้าใน arrive.js): อัตโนมัติ = ไอแพดเต็มจอ เครื่องอื่นขนาดโทรศัพท์
  const SIZES = { auto: 'อัตโนมัติ', phone: 'มือถือ', tablet: 'ไอแพด' };
  const sizeRow = () => {
    const sz = globalThis.sabaiiSize, cur = sz?.pref() || 'auto';
    const sub = cur === 'auto' ? (sz?.isTablet() ? 'ตอนนี้: เต็มจอไอแพด' : 'ตอนนี้: ขนาดมือถือ') : cur === 'tablet' ? 'ขยายเต็มจอ เหมาะกับไอแพด' : 'กว้างเท่ามือถือทุกเครื่อง';
    const seg = h('span.mseg', { role: 'group', 'aria-label': 'ขนาดหน้าจอ' }, Object.entries(SIZES).map(([k, l]) => h('button', { 'aria-pressed': String(k === cur), onclick: e => {
      e.stopPropagation(); if (!sz || k === sz.pref()) return;
      slideFirst(e, () => { sz.apply(k); app.refresh?.(); toast(k === 'auto' ? 'ขนาดหน้าจอ: อัตโนมัติ' : `ขนาดหน้าจอ: ${l}`); });
    } }, l)));
    return h('div.list-btn.mrow-seg.mrow-size', { role: 'group', 'aria-label': 'ขนาดหน้าจอ' },
      h('span.mi', { style: { '--mb': TINT.blue[0], '--mc': TINT.blue[1] }, html: ic('devices') }), h('span.lk', 'ขนาดหน้าจอ', h('small', sub)), seg);
  };
  // 0.57.31 ธีมสี (จำแยกเครื่อง · ตัดสินก่อนวาดหน้าใน arrive.js) · สลับ = สีใหม่กวาดจากปุ่มที่แตะ
  const THEMES = { light: 'สว่าง', dark: 'มืด', auto: 'ตามเครื่อง' };
  const themeRow = () => {
    const th = globalThis.sabaiiTheme, cur = th?.pref() || 'light';
    const sub = cur === 'auto' ? `ตอนนี้: ${th?.isDark() ? 'มืด' : 'สว่าง'} ตามเครื่อง` : cur === 'dark' ? 'ถนอมสายตาตอนกลางคืน' : 'พื้นขาว อ่านง่ายตอนกลางวัน';
    const seg = h('span.mseg', { role: 'group', 'aria-label': 'ธีมสี' }, Object.entries(THEMES).map(([k, l]) => h('button', { 'aria-pressed': String(k === cur), onclick: e => {
      e.stopPropagation(); if (!th || k === th.pref()) return; const b = e.currentTarget;
      slideFirst(e, () => { const was = th.isDark(), next = k === 'dark' || (k === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches), go = () => { th.apply(k); app.refresh?.(); }; if (was === next) go(); else themeWipe(b, go); });
    } }, l)));
    return h('div.list-btn.mrow-seg.mrow-size', { role: 'group', 'aria-label': 'ธีมสี' },
      h('span.mi', { style: { '--mb': TINT.blue[0], '--mc': TINT.blue[1] }, html: ic('moon') }), h('span.lk', 'ธีมสี', h('small', sub)), seg);
  };
  const settings = [
    // 0.37 จัดใหม่ให้หาง่าย (เด็กสมาธิสั้นอ่านทีละกลุ่ม): ของฉัน → ตั้งค่า → ช่วยเหลือ · เรื่องไฟล์/ข้อมูล รวมเป็นแถวเดียว · เอาของที่ยังใช้ไม่ได้ ("เร็ว ๆ นี้") ออก
    // 0.57.8 เจ้าของ: "ตอนกดเข้าตั้งค่ามีปุ่มเปลี่ยนรูปโปรไฟล์" → การ์ดโปรไฟล์บนสุด (แทนแถว "รูปโปรไฟล์" เดิม)
    profileCard(name),
    h('h2.msec', 'ของฉัน'),
    h('div.mlist',
      row('book', 'green', 'วิชาของฉัน', `${nSubj} วิชา`, subjectsModal),
      row('notebook', 'green', 'สมุดจด · โปรเจกต์', null, () => { location.hash = '#/notebook'; })),
    h('h2.msec', 'ตั้งค่า'),
    h('div.mlist',
      row('bell', 'yellow', 'การแจ้งเตือน', notifyLabel(), notifyModal, { sub: 'เตือนก่อนส่งงาน' }),
      row('layout', 'blue', 'ธีมโน้ต', themeName(noteTheme()), stylePicker, { sub: 'หน้าตาตอนเปิดดูโน้ต', extra: h('img.mthumb', { src: themePreview(noteTheme()), alt: '', width: 26, height: 44, loading: 'lazy', decoding: 'async' }) }),
      // โหมดปุ่มพูด: สลับในแถวเลย ไม่ต้องเปิดกล่อง
      h('div.list-btn.mrow-seg', { role: 'group', 'aria-label': 'ปุ่มพูด เริ่มที่' },
        h('span.mi', { style: { '--mb': TINT.pink[0], '--mc': TINT.pink[1] }, html: ic('mic') }), h('span.lk', 'ปุ่มพูด เริ่มที่', h('small', 'ตอนกดปุ่มพูดในหน้าแรก')),
        h('span.mseg', ['self', 'teacher'].map(m => h('button', { 'aria-pressed': String(m === mode), 'aria-label': MODES[m], onclick: setMode(m) }, m === 'self' ? 'พูดเอง' : 'ฟังครู')))),
      themeRow(), sizeRow()),
    h('h2.msec', 'ช่วยเหลือ'),
    h('div.mlist',
      row('help', 'blue', 'ดูวิธีใช้แอป', '30 วิ', () => { location.hash = '#/home'; import('./tour.js').then(m => setTimeout(() => m.startTour(), 350)); }),
      row('tasks', 'yellow', 'งานตัวอย่าง', hasSamples ? 'ลบออก' : 'ลองใส่', toggleSamples),
      row('lock', 'slate', 'ข้อมูลของฉัน', app.cloud?.user() ? 'เครื่อง + บัญชี' : s.dbKind === 'indexeddb' ? 'เก็บในเครื่อง' : 'ชั่วคราว', dataSheet, { sub: 'สำรอง · กู้คืน · ความเป็นส่วนตัว' })),
    // แบบสอบถาม "เสียงนักเรียน" (/study/) — เปิดเต็มจอในแอป ตอบเสร็จการ์ดเปลี่ยนเป็นขอบคุณ
    h('h2.msec', 'ช่วยเราหน่อย'),
    h('button.studycard' + (s.prefs.study_done ? '.done' : ''), { onclick: s.prefs.study_done ? shareStudy : openStudy },
      h('span.sc-i', { html: ic(s.prefs.study_done ? 'check' : 'edit') }),
      h('span.sc-t', h('b', s.prefs.study_done ? 'ตอบแล้ว ขอบคุณมาก' : 'เล่าให้เราฟังหน่อย งานเยอะตรงไหน'),
        h('small', s.prefs.study_done ? 'ส่งลิงก์ให้เพื่อนในห้องช่วยตอบด้วยนะ' : '14 ข้อ ประมาณ 3 นาที ไม่ต้องใส่ชื่อ')),
      h('span.sc-go', s.prefs.study_done ? 'ส่งต่อ' : 'เริ่มตอบ')),
    app.cloud?.user() ? [h('h2.msec', 'บัญชี'), h('div.mlist.mout', accountRow(row), h('button.list-btn.dangertext', { id: 'me-out', onclick: signOut },
      h('span.mi', { style: { '--mb': '#FDECEC', '--mc': 'var(--error)' }, html: ic('logout') }), h('span.lk', 'ออกจากระบบ', h('small', 'งานยังอยู่ในบัญชี · เข้าใหม่งานกลับมาครบ'))))] : '',
    h('button.mfoot', { onclick: aboutModal, 'aria-label': 'เกี่ยวกับ SABAii.com' }, h('span', h('b', 'SABAii.com'), ` · รุ่น ${globalThis.SABAII_VERSION || ''}`), h('small', { html: ic('lock') + (app.cloud?.user() ? 'งานอยู่ในเครื่องนี้ + บัญชีของคุณ' : 'งานทั้งหมดอยู่ในเครื่องนี้เท่านั้น') })),
  ];
  // 0.54.1 #/me/set = หน้าตั้งค่า (ย้ายออกจากหน้าฉัน) · #/me = โปรไฟล์ของฉันหน้าตาเดียวกับหน้าห้อง
  if (arg === 'set') {
    // 0.57.8 เข้าจากปุ่มฟันเฟือง = ชิ้นต่าง ๆ ไหลขึ้นทีละชิ้น (เข้าตรงจากลิงก์/รีเฟรช = ขึ้นเลยไม่มีอนิเมชั่น)
    const enter = meEnter; meEnter = false;
    const body = settings.flat().filter(Boolean);
    body.forEach((el, i) => el.style?.setProperty('--i', Math.min(i, 10)));
    return put(root, h('div.me5-set' + (enter ? '.enter' : ''),
      h('div.phead.me3-sethead', h('button.iconbtn', { 'aria-label': 'กลับ', html: ic('back'), onclick: () => (history.length > 1 && meBack ? history.back() : (location.hash = '#/me')) }), h('h1', 'ตั้งค่า')),
      ...body));
  }
  put(root, ...privateTop(name));
}

/* ---------- 0.54.1 หน้าฉัน = ของเราคนเดียว (mockups/sabaii-me-private.html) ----------
   ไม่มีเพื่อน ผู้ติดตาม @ชื่อ หรือโน้ตที่แชร์ (social อยู่แค่ในห้อง และเป็นเรื่องงาน) · มีแค่ ไฟ · งานที่ต้องส่งไฟถึงไม่ดับ · โน้ตของฉันแยกวิชา
   รูปเรามีวงม่วง = สรุปสัปดาห์ (สตอรี่) ที่ยังไม่ได้ดู · แตะรูป = เปิดสตอรี่ */
let meBack = false, meEnter = false;
function privateTop(pref) {
  const name = pref || (app.cloud?.user()?.name || '').split(' ')[0]; // ยังไม่ตั้งชื่อเล่น = ชื่อแรกของบัญชี (หน้านี้เห็นคนเดียว)
  const td = today(), f = fireOf(), wk = weekMarks(), nx = nextToSend(), nb = notesBySubject();
  // 0.57.8 ฟันเฟืองหมุนก่อน แล้วค่อยเข้าหน้าตั้งค่า (หน้าตั้งค่าไหลเข้าทีละชิ้น)
  const goSet = e => {
    meBack = true; meEnter = true;
    const b = e?.currentTarget, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!b || still) { location.hash = '#/me/set'; return; }
    b.classList.add('spin'); setTimeout(() => { location.hash = '#/me/set'; }, 220);
  };
  const fresh = recapNew();
  const late = nx.late[0];
  return [h('section.me4' + (f.n ? '.lit' : ''),
    h('header.me4-hd',
      h('button.me4-av' + (fresh ? '.new' : ''), { id: 'me-story', onclick: openRecap, 'aria-label': fresh ? 'มีสรุปสัปดาห์ใหม่ · แตะเพื่อดู' : 'ดูสรุปสัปดาห์' }, withPhoto(h('span', (name || 'ฉ').slice(0, 1)))),
      h('div.me4-who',
        h('button.me4-name' + (name ? '' : '.unset'), { onclick: editName, 'aria-label': 'แก้ชื่อเล่น' }, name || 'ตั้งชื่อเล่น'),
        h('span.me4-lock', icon('lock'), ' หน้านี้เห็นคนเดียว')),
      h('button.me4-set', { id: 'me-set', onclick: goSet, 'aria-label': 'ตั้งค่า', html: ic('gear') })),
    // 0.57.8 การ์ดเดียว: ไฟ (ตัวเลข + 7 วันของสัปดาห์) · เส้นคั่น · งานที่ต้องส่งให้ไฟไม่ดับ
    h('div.me4-card' + (late ? '.late' : nx.next ? '.next' : '.ok'),
      // 0.57.10 เจ้าของ: "ทำให้เหมือน duolingo" → การ์ดไฟแบบแอปนับวันต่อเนื่อง: เลขใหญ่ซ้าย ไฟใหญ่ขวา (สีเรียบ 2 ชั้น ไม่ไล่สี)
      h('div.me4-fire', { role: 'group', 'aria-label': `ไฟ: ส่งงานตรงเวลาติดกัน ${f.n} งาน` },
        h('div.me4-fn', h('b', odo('fire', f.n)), h('span', f.n ? 'งานที่ส่งตรงเวลาติดกัน' : 'ยังไม่มีไฟ'),
          h('small', f.best > f.n ? `สถิติสูงสุด ${f.best} งาน` : f.n ? 'ส่งตรงเวลาต่อไป ไฟจะโตขึ้น' : 'ส่งตรงเวลา 1 งาน ไฟก็ติด')),
        h('span.me4-fl' + (f.n ? '' : '.off'), { 'aria-hidden': 'true', html: ic('fire') })),
      h('div.me4-wk', { 'aria-label': 'สัปดาห์นี้' }, wk.map(d => h('i' + (d.on ? '.on' : '') + (d.today ? '.td' : '') + (d.future ? '.fu' : ''), { title: d.d },
        h('small', d.l), h('b', { 'aria-hidden': 'true', html: d.on ? ic('check') : '' })))),
      late ? h('button.me4-keep', { onclick: () => app.openNotes(late.id) }, h('span.me4-ki', { html: ic('flag') }),
        h('span.me4-kt', h('b', `${late.title} เลยกำหนดแล้ว`), h('small', nx.late.length > 1 ? `เลยกำหนดทั้งหมด ${nx.late.length} งาน · ส่งให้เสร็จแล้วไฟจะเริ่มใหม่` : 'ส่งให้เสร็จแล้วไฟจะเริ่มใหม่')), h('span.me4-go', 'เปิดงาน'))
        : nx.next ? h('button.me4-keep', { onclick: () => app.openNotes(nx.next.id) }, h('span.me4-ki', { html: ic('clock') }),
          h('span.me4-kt', h('b', `${dueLabel(nx.next, td)} · ${nx.next.title}`), h('small', `ส่งทันแล้วไฟไม่ดับ${nx.open > 1 ? ` · ยังไม่ส่งทั้งหมด ${nx.open} งาน` : ''}`)), h('span.me4-go', 'เปิดงาน'))
        : h('div.me4-keep', h('span.me4-ki', { html: ic('check') }), h('span.me4-kt', h('b', nx.open ? `ยังไม่ส่ง ${nx.open} งาน (ไม่มีกำหนดส่ง)` : 'ส่งครบทุกงานแล้ว'), h('small', 'งานใหม่ที่จดไว้จะมาโชว์ตรงนี้')))),
    h('div.me4-sec', h('b', 'โน้ตของฉัน'), nb.total ? h('small', `${nb.total} ชิ้น`) : ''),
    nb.groups.length ? h('div.me4-subj', nb.groups.map(g => {
      const c = g.cover, url = c.a.kind === 'image' ? urlOf(c.a, true) : '';
      // 0.57.8 การ์ดโน้ตต่อวิชา: ปก (รูปล่าสุด/ข้อความบนกระดาษมีเส้น) + กระดาษซ้อนข้างหลังตามจำนวน · ชื่อวิชา + จำนวนโน้ตในการ์ด
      const n = g.items.length;
      return h('button.me4-sj' + (n > 2 ? '.s3' : n > 1 ? '.s2' : ''), { style: { '--sc': g.color }, onclick: () => subjectNotes(g), 'aria-label': `${g.name} · ${n} โน้ต` },
        h('span.me4-sjc', h('i' + (url ? '' : '.tx'), url ? { style: { backgroundImage: `url("${url}")` } } : {}, url ? '' : h('span', c.a.text.slice(0, 80)))),
        h('span.me4-sjt', h('em'), h('b', g.name), h('small', `${n} โน้ต`)));
    }), addTile()) : h('div.me4-empty', h('b', 'ยังไม่มีโน้ต'), h('small', 'ถ่ายรูปกระดานหรือพิมพ์โน้ตในงาน แล้วจะมาอยู่ตรงนี้ แยกตามวิชา'), h('button.btn.primary', { type: 'button', onclick: addNoteSheet }, 'เพิ่มโน้ต')))];
}
/** 0.57.8 การ์ดโปรไฟล์บนสุดของหน้าตั้งค่า: รูป (แตะ = เปลี่ยน) · ชื่อ (แตะ = แก้) · ปุ่มเปลี่ยนรูปโปรไฟล์
 *  ยังไม่เข้าสู่ระบบ = รูปเก็บที่บัญชีไม่ได้ → ปุ่มพาไปเข้าสู่ระบบแทน */
function profileCard(pref) {
  const user = app.cloud?.user(), name = pref || (user?.name || '').split(' ')[0];
  const photo = user ? avatarSheet : openAccount;
  return h('div.me5-prof',
    h('button.me5-pav', { type: 'button', onclick: photo, 'aria-label': user ? 'เปลี่ยนรูปโปรไฟล์' : 'เข้าสู่ระบบเพื่อใส่รูปโปรไฟล์' },
      withPhoto(h('span', (name || 'ฉ').slice(0, 1))), h('i', { 'aria-hidden': 'true', html: ic('camera') })),
    h('div.me5-pt',
      h('button.me5-pn' + (name ? '' : '.unset'), { type: 'button', onclick: editName, 'aria-label': 'แก้ชื่อเล่น' }, name || 'ตั้งชื่อเล่น', h('span', { 'aria-hidden': 'true', html: ic('edit') })),
      h('small', user ? 'เพื่อนในห้องเห็นรูปและชื่อนี้' : 'เข้าสู่ระบบแล้วใส่รูปของคุณได้')),
    h('button.me5-pbtn', { type: 'button', onclick: photo }, h('span', { 'aria-hidden': 'true', html: ic('camera') }), user ? 'เปลี่ยนรูปโปรไฟล์' : 'เข้าสู่ระบบ'));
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
  if (!navigator.onLine) { toast('ต้องต่ออินเทอร์เน็ตก่อน แบบสอบถามถึงจะเปิดได้'); return; }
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
  openModal({ title: 'เกี่ยวกับ SABAii.com', body: h('div',
    h('p', 'จดการบ้าน วันสอบ และโน้ตของทุกวิชาไว้ที่เดียว'),
    h('p.muted', `รุ่น ${globalThis.SABAII_VERSION || ''} (รุ่นทดลอง)`)) });
}
function stylePicker() {
  const cur = noteTheme();
  openModal({ title: 'ธีมโน้ต', label: 'เลือกธีมหน้าโน้ตงาน', body: h('div',
    h('p.muted', 'ทุกธีมใช้งานเหมือนกัน ปุ่มอยู่ที่เดิม ต่างกันที่หน้าตา · ดูได้ตอนดึงหน้าแรกลง'),
    h('div.stylegrid', NOTE_THEMES.map((st, i) => h('button.stylepick', { 'aria-pressed': String(st.id === cur), onclick: async () => {
      await app.store.setPref('note_theme', st.id); closeModal(); toast(`เปลี่ยนเป็นธีม "${st.name}" แล้ว`);
    } }, h('img', { src: themePreview(st.id), alt: '', width: 440, height: 951, loading: i < 2 ? 'eager' : 'lazy', decoding: 'async' }), h('b', st.name), h('small', st.desc))))) });
}
/** 0.53.71 รูปโปรไฟล์ (เจ้าของวงรูปที่หน้าฉัน: "อันนี้ด้วย" = ตั้งรูปเองได้ + ปรับรูปก่อนใช้ แบบแอปทั่วไป)
 *  แบบเดียวกับโปรไฟล์กลุ่ม: รูปใหญ่ แตะเพื่อเปลี่ยน · เปลี่ยนรูป / ใช้รูปจาก Google · ชื่อ แตะดินสอแก้
 *  ยังไม่เข้าระบบ = ไม่มีที่เก็บรูป → แก้ชื่ออย่างเดียวเหมือนเดิม */
function avatarSheet() {
  const cl = app.cloud;
  if (!cl?.user()) return editName();
  const name = S().prefs.display_name || '';
  let busyNow = false;
  const av = h('div.gp-av');
  const paint = () => put(av, withPhoto(h('span.me-avbig', (name || cl.user().name || 'ฉ').slice(0, 1))),
    h('i.gp-cam', { 'aria-hidden': 'true', html: ic('camera') }), busyNow ? h('span.gp-busy.round', { 'aria-hidden': 'true' }, dots()) : '');
  const run = async (fn, done) => {
    busyNow = true; paint(); [avBtn, ...links.children].forEach(b => { b.disabled = true; });
    try { await whileBusy(fn); toast(done); app.refresh?.(); }
    catch (e) { toast(e.offline ? 'ต่อเน็ตก่อนนะ' : e.status === 400 || e.status === 404 ? 'ตั้งรูปโปรไฟล์ยังไม่ได้ตอนนี้ · ลองใหม่ภายหลัง' : 'ตั้งรูปไม่สำเร็จ ลองใหม่อีกครั้ง'); }
    busyNow = false; paint(); fill();
  };
  const change = async () => {
    const file = await pickImage(); if (!file) return;
    let out; try { out = await (await import('./crop.js')).cropSquare(file, { title: 'ปรับรูปโปรไฟล์', round: true }); } catch (e) { return toast(e.message || 'เปิดรูปนี้ไม่ได้'); }
    if (!out) return; // ยกเลิกตอนปรับรูป
    await run(() => cl.setAvatar(out.blob), 'เปลี่ยนรูปโปรไฟล์แล้ว · เพื่อนเห็นรูปใหม่');
    URL.revokeObjectURL(out.url);
  };
  const reset = async () => {
    if (!await confirmBox({ title: 'เอารูปนี้ออก?', body: 'กลับไปใช้รูปจากบัญชีที่ใช้เข้าสู่ระบบ', ok: 'เอาออก' })) return;
    run(() => cl.clearAvatar(), 'กลับไปใช้รูปจากบัญชีแล้ว');
  };
  const avBtn = h('button.gp-avbtn', { type: 'button', 'aria-label': 'เปลี่ยนรูปโปรไฟล์', onclick: change }, av);
  const links = h('div.gp-photo');
  const fill = () => put(links, h('button.linkbtn', { type: 'button', onclick: change }, cl.hasOwnAvatar() ? 'เปลี่ยนรูป' : 'ใส่รูปของฉัน'),
    cl.hasOwnAvatar() ? h('button.linkbtn.gp-rm', { type: 'button', onclick: reset }, 'ใช้รูปจากบัญชี') : '');
  paint(); fill();
  openModal({ title: 'รูปโปรไฟล์', body: h('div.gp', avBtn, links,
    h('div.gp-name', h('h2', name || 'ยังไม่ได้ตั้งชื่อ'), h('button.gp-edit', { type: 'button', 'aria-label': 'แก้ชื่อที่แสดง', onclick: () => { closeModal(); setTimeout(editName, 320); }, html: ic('edit') })),
    h('p.muted.gp-note', 'เพื่อนในห้องและเพื่อนของคุณเห็นรูปนี้ · ไม่ควรใช้รูปที่บอกชื่อจริงหรือโรงเรียน')) });
}
/** 0.57.15 เจ้าของ: "สร้างตรงปุ่มบวกมาด้วย" → ช่อง ＋ ท้ายโน้ตของฉัน */
const addTile = () => h('button.me4-sj.add', { type: 'button', onclick: addNoteSheet, 'aria-haspopup': 'dialog' }, h('span.me4-plus', { 'aria-hidden': 'true', html: ic('plus') }), h('b', 'เพิ่มโน้ต'));
function addNoteSheet() {
  const item = (icon, label, sub, fn) => h('button.list-btn', { type: 'button', onclick: () => { closeModal(); fn(); } }, h('span.mi', { html: ic(icon) }), h('span.lk', label, h('small', sub)));
  openModal({ title: 'เพิ่มโน้ต', body: h('div.mlist.tmenu',
    item('camera', 'ถ่ายรูป', 'กระดาน ใบงาน หรือสมุด', () => addTask('camera')),
    item('img', 'แนบรูป', 'เลือกจากอัลบั้มหรือไฟล์', () => addTask('photo')),
    item('notebook', 'เขียนในสมุดจด', 'เปิดสมุดของแต่ละวิชา', () => { location.hash = '#/notebook'; })) });
}
function editName() {
  const inp = h('input.field', { id: 'me-name', value: S().prefs.display_name || '', maxlength: 40, 'aria-label': 'ชื่อที่แสดง', placeholder: 'ชื่อเล่น' });
  openModal({ title: 'ชื่อที่แสดง', body: h('div', floatLabel(inp, 'ชื่อเล่น')),
    foot: h('button.btn.primary', { onclick: async () => { await app.store.setPref('display_name', inp.value.trim()); closeModal(); } }, 'บันทึก') });
  setTimeout(() => inp.focus(), 300);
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
  const item = (icon, label, sub, fn) => h('button.list-btn', { onclick: go(fn) }, h('span.mi', { style: { '--mb': '#EEF2F8', '--mc': 'var(--ink)' }, html: ic(icon) }), h('span.lk', label, h('small', sub)), h('span.chev', { html: ic('right') }));
  openModal({ title: 'ข้อมูลของฉัน', body: h('div.mlist.mdata',
    item('lock', 'ข้อมูลและความเป็นส่วนตัว', app.cloud?.user() ? 'เก็บในเครื่อง + บัญชี · ลบบัญชี' : s.dbKind === 'indexeddb' ? 'เก็บในเครื่องนี้' : 'ชั่วคราว', privacyModal),
    item('save', 'สำรองข้อมูล', 'เก็บงานทั้งหมดเป็นไฟล์ JSON', exportData),
    item('restore', 'กู้คืนจากไฟล์สำรอง', 'ใช้ไฟล์ที่สำรองไว้', restoreModal),
    item('reset', 'ตอบแบบสอบถามเริ่มต้นใหม่', 'ชื่อเล่น · วิชาที่เรียน · ธีมโน้ต', () => openOnboarding({ redo: true }))) });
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
      h('p.muted', 'ปุ่มด้านล่างล้างเฉพาะเครื่องนี้ งานในบัญชียังอยู่ · ลบบัญชีถาวรได้ที่แถวบัญชีด้านบนของหน้าฉัน'),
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
  openModal({ title: 'วิชาของฉัน', body: h('div', h('p.muted', 'แตะวงกลมเพื่อเปลี่ยนสี · ลากจุดด้านซ้ายเพื่อเรียง'), body) });
}
