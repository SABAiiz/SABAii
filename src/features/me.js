// หน้า "ฉัน" (0.9 · ยกระดับ 26 พ.ย.) — หัววงรุ้ง + ชื่อไล่สี + วันต่อเนื่อง · การ์ดกรมท่า (วง 7 วัน · กราฟ · ค้าง/ใกล้ส่ง/ถึงสอบ แตะได้)
//   · ตั้งค่า (ไอคอนสี · สลับโหมดปุ่มพูดในแถว) · ข้อมูลของฉัน · "เร็ว ๆ นี้" เป็นการ์ดเล็ก · ท้ายหน้า = รุ่น + เกี่ยวกับ
import { h, ic, icon, put, toast, openModal, closeModal, confirmBox, onBack, pushBack, dropBack, spinner } from '../ui/kit.js';
import { isLive } from '../domain/tasks.js';
import { SUBJECT_COLORS } from '../data/store.js';
import { app, S, today, urlOf } from './shared.js';
import { MODES, listenMode } from './listen.js';
import { NOTE_THEMES, noteTheme, themeName, themePreview } from './notestyle.js';
import { openOnboarding } from './onboard.js';
import { openAccount, syncLabel, avatarEl, withPhoto, signOut } from './account.js';
import { notifyModal, notifyLabel } from './notify.js';
import { fireOf, weekMarks, notesBySubject, recapNew, openRecap } from './recap.js';

/** แอปใช้ธีมสว่างอย่างเดียว — ค่าธีมเก่าที่เคยเลือกไว้ไม่มีผลแล้ว */

// สีไอคอนแต่ละแถว (พื้นอ่อน + ไอคอนเข้ม) — ชุดเดียวกับปุ่มสติกเกอร์ในหน้าโน้ต
const TINT = { blue: ['#E7F0FE', '#0A6CF1'], pink: ['#FCE8F1', '#C2255C'], green: ['#E3F6EC', '#1E8A52'], yellow: ['#FFF4D1', '#B07800'],
  purple: ['#F0EAFE', '#6B35C2'], teal: ['#E0F5F5', '#0E7C86'], slate: ['#EEF1F6', '#3B4A6B'] };

// 0.54.1 หน้าฉันเป็นของเราคนเดียว (ไม่มีเพื่อน/โปรไฟล์) · ห้องของฉันอยู่ในแผ่นสลับห้องของหน้าห้อง
const social = { root: null };

export function meView(root, arg) {
  social.root = root;
  const s = S();
  const name = s.prefs.display_name || '';
  const hasSamples = s.tasks.some(t => t.source === 'sample');
  const row = (icon, tint, label, value, onclick, { sub, extra } = {}) => h('button.list-btn', { onclick },
    h('span.mi', { style: { '--mb': TINT[tint][0], '--mc': TINT[tint][1] }, html: ic(icon) }), h('span.lk', label, sub ? h('small', sub) : ''), value != null ? h('span.lv', value) : '', extra || '', h('span.chev', { html: ic('right') }));
  const nSubj = s.subjects.filter(x => !x.hidden).length;
  const mode = listenMode();
  const setMode = m => async e => { e.stopPropagation(); if (m === listenMode()) return; await app.store.setPref('listen_mode', m); toast(`ปุ่มพูดจะเริ่มที่ "${MODES[m]}"`); };
  // 0.50.13 ขนาดหน้าจอ (จำแยกเครื่อง · ตัดสินก่อนวาดหน้าใน arrive.js): อัตโนมัติ = ไอแพดเต็มจอ เครื่องอื่นขนาดโทรศัพท์
  const SIZES = { auto: 'อัตโนมัติ', phone: 'มือถือ', tablet: 'ไอแพด' };
  const sizeRow = () => {
    const sz = globalThis.sabaiiSize, cur = sz?.pref() || 'auto';
    const sub = cur === 'auto' ? (sz?.isTablet() ? 'ตอนนี้: เต็มจอไอแพด' : 'ตอนนี้: ขนาดมือถือ') : cur === 'tablet' ? 'ขยายเต็มจอ เหมาะกับไอแพด' : 'กว้างเท่ามือถือทุกเครื่อง';
    const seg = h('span.mseg', { role: 'group', 'aria-label': 'ขนาดหน้าจอ' }, Object.entries(SIZES).map(([k, l]) => h('button', { 'aria-pressed': String(k === cur), onclick: e => {
      e.stopPropagation(); if (!sz || k === sz.pref()) return;
      sz.apply(k); app.refresh?.(); toast(k === 'auto' ? 'ขนาดหน้าจอ: อัตโนมัติ' : `ขนาดหน้าจอ: ${l}`);
    } }, l)));
    return h('div.list-btn.mrow-seg.mrow-size', { role: 'group', 'aria-label': 'ขนาดหน้าจอ' },
      h('span.mi', { style: { '--mb': TINT.blue[0], '--mc': TINT.blue[1] }, html: ic('devices') }), h('span.lk', 'ขนาดหน้าจอ', h('small', sub)), seg);
  };
  const settings = [
    // 0.37 จัดใหม่ให้หาง่าย (เด็กสมาธิสั้นอ่านทีละกลุ่ม): ของฉัน → ตั้งค่า → ช่วยเหลือ · เรื่องไฟล์/ข้อมูล รวมเป็นแถวเดียว · เอาของที่ยังใช้ไม่ได้ ("เร็ว ๆ นี้") ออก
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
      sizeRow()),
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
  if (arg === 'set') return put(root,
    h('div.phead.me3-sethead', h('button.iconbtn', { 'aria-label': 'กลับ', html: ic('back'), onclick: () => (history.length > 1 && meBack ? history.back() : (location.hash = '#/me')) }), h('h1', 'ตั้งค่า')),
    ...settings);
  if (arg === 'edit') return editView(root);
  put(root, ...privateTop(name));
}

/* ---------- 0.58.0 หน้าฉัน สไตล์ Duo แบบกลาง ๆ (mockups/sabaii-me-duo-calm.html แบบ 4 ไม่มีเพื่อน) ----------
   ยังเป็นของเราคนเดียว: เพื่อนอยู่ในห้องที่เดียว · ไม่มีภารกิจ แถบความคืบหน้า เหรียญล็อก
   หัว = ตัวฉัน (การ์ตูน / รูป Google / ตัวอักษร) + ชื่อเล่น + "แก้โปรไฟล์" · ภาพรวม 3 ช่อง · สัปดาห์นี้ (วงส้ม = วันที่ส่งทัน) · โน้ตแยกวิชา
   รูปเรายังเปิดสตอรี่สรุปสัปดาห์ (วงม่วง = ยังไม่ได้ดู) · แก้โปรไฟล์ = #/me/edit */
let meBack = false;
export const AV = {
  skin: ['#FBE0C8', '#F6C9A0', '#E9B48A', '#D99A6C', '#B87449', '#8A5432'],
  hair: ['#2B2118', '#5A3A22', '#C9A227', '#E5484D', '#8B5CF6', '#0A6CF1'],
  bg: ['#E7F0FE', '#FFF4E8', '#E9F7EE', '#F3EEFF', '#FDECEE', '#F1F4FA'],
  letter: ['#2F6FDB', '#E8590C', '#16A34A', '#7C3AED', '#DC2626', '#0B1B4D'],
};
const AV_DEF = { skin: AV.skin[1], hair: AV.hair[0], bg: AV.bg[0], glasses: false, color: AV.letter[0] };
/** ตัวฉันที่ตั้งไว้ · ยังไม่ตั้ง = รูป Google ถ้ามี ไม่มี = ตัวการ์ตูน */
export function avatarPref(prefs = S().prefs) {
  const a = prefs.avatar && typeof prefs.avatar === 'object' ? prefs.avatar : {};
  const g = !!app.cloud?.user()?.avatar;
  const kind = a.kind === 'google' && !g ? 'toon' : (a.kind || (g ? 'google' : 'toon'));
  return { ...AV_DEF, ...a, kind };
}
const myName = (pref = S().prefs.display_name) => pref || (app.cloud?.user()?.name || '').split(' ')[0];
/** วาดตัวฉัน (ขนาดตาม font-size ของที่ใส่) */
export function meAvatar(a = avatarPref(), name = myName()) {
  const ch = (name || 'ฉ').trim().slice(0, 1).toUpperCase();
  if (a.kind === 'google') return withPhoto(h('span.mav.ltr', { style: { '--lc': AV.letter[0] } }, h('span', ch)));
  if (a.kind === 'letter') return h('span.mav.ltr', { style: { '--lc': a.color } }, h('span', ch));
  return h('span.mav', { style: { '--bg': a.bg } }, h('span.toon', { style: { '--sk': a.skin, '--hr': a.hair } },
    h('i.hr'), h('i.ey.l'), h('i.ey.r'), a.glasses ? [h('i.gl.l'), h('i.gl.r')] : '', h('i.mo')));
}

function privateTop(pref) {
  const name = myName(pref);
  const f = fireOf(), wk = weekMarks(), nb = notesBySubject();
  const mine = S().tasks.filter(t => isLive(t) && t.source !== 'sample');
  const sent = mine.filter(t => t.status === 'done' && t.type !== 'exam').length;
  const goSet = () => { meBack = true; location.hash = '#/me/set'; };
  const fresh = recapNew();
  const tile = (n, label, cls = '', tip) => h('button.me5-tile' + cls, { onclick: tip ? () => toast(tip) : null, 'aria-label': `${label} ${n}` }, h('b', String(n)), h('small', label));
  return [h('section.me5',
    h('header.me5-top', h('h1', 'ฉัน'), h('button.me5-set', { id: 'me-set', onclick: goSet, 'aria-label': 'ตั้งค่า', html: ic('gear') })),
    h('div.me5-who',
      h('button.me5-av' + (fresh ? '.new' : ''), { id: 'me-story', onclick: openRecap, 'aria-label': fresh ? 'มีสรุปสัปดาห์ใหม่ · แตะเพื่อดู' : 'ดูสรุปสัปดาห์' }, meAvatar(avatarPref(), name)),
      h('div.me5-id', h('b.me5-name' + (name ? '' : '.unset'), name || 'ยังไม่ตั้งชื่อเล่น'), h('small', '🔒 ไฟกับโน้ต เห็นคนเดียว'))),
    h('button.me5-edit', { id: 'me-edit', onclick: () => { meBack = true; location.hash = '#/me/edit'; } }, 'แก้โปรไฟล์'),
    h('h2.me5-h', 'ภาพรวม'),
    h('div.me5-st',
      tile(f.n, '🔥 ติดกัน', f.n ? '.fire' : '', `ไฟ = งานที่ส่งตรงเวลาติดกัน${f.best ? ` · สถิติสูงสุด ${f.best} งาน` : ' · ส่งตรงเวลา 1 งานไฟก็ติด'}`),
      tile(sent, 'ส่งแล้ว'), tile(mine.length, 'งานที่จด')),
    h('h2.me5-h', 'สัปดาห์นี้'),
    h('div.me5-wk', { role: 'group', 'aria-label': 'สัปดาห์นี้ วันที่ส่งงานตรงเวลา' }, wk.map(d => h('div', d.l,
      h('i' + (d.on ? '.on' : '') + (d.today ? '.td' : '') + (d.future ? '.fu' : ''), { title: d.d }, String(+d.d.slice(8)))))),
    h('p.me5-cap', 'วงส้ม = วันที่ส่งงานตรงเวลา'),
    h('div.me4-sec', h('b', 'โน้ตของฉัน'), nb.total ? h('small', `${nb.total} ชิ้น`) : ''),
    nb.groups.length ? h('div.me4-subj', nb.groups.map(g => {
      const c = g.cover, url = c.a.kind === 'image' ? urlOf(c.a, true) : '';
      return h('button.me4-sj', { onclick: () => subjectNotes(g), 'aria-label': `${g.name} · ${g.items.length} โน้ต` },
        h('i' + (url ? '' : '.tx'), url ? { style: { backgroundImage: `url("${url}")` } } : { style: { '--sc': g.color } }, url ? '' : h('span', c.a.text.slice(0, 60)), h('b', String(g.items.length))),
        h('span', h('em', { style: { background: g.color } }), g.name));
    })) : h('div.me4-empty', h('b', 'ยังไม่มีโน้ต'), h('small', 'ถ่ายรูปกระดานหรือพิมพ์โน้ตในงาน แล้วจะมาอยู่ตรงนี้ แยกตามวิชา')))];
}

/** #/me/edit แก้โปรไฟล์ = สร้างตัวฉัน + ชื่อเล่น · เก็บในเครื่อง (prefs) · ชื่อเล่นขึ้นบัญชีให้เพื่อนในห้องเห็น */
function editView(root) {
  const g = !!app.cloud?.user()?.avatar;
  const a = { ...avatarPref() };
  const nameIn = h('input.field.me5e-in', { id: 'me-name', value: S().prefs.display_name || '', maxlength: 20, 'aria-label': 'ชื่อเล่น', placeholder: 'ชื่อเล่น', oninput: () => draw() });
  const prev = h('div.me5e-pv'), kinds = h('div.me5e-kinds'), opts = h('div.me5e-opts');
  const KINDS = [g && ['google', 'รูป Google'], ['toon', 'ตัวการ์ตูน'], ['letter', 'ตัวอักษร']].filter(Boolean);
  const sw = (key, list, round = true) => h('div.me5e-sw', { role: 'radiogroup' }, list.map(c => h('button' + (a[key] === c ? '.sel' : ''), { role: 'radio', 'aria-checked': String(a[key] === c), 'aria-label': c, onclick: () => { a[key] = c; draw(); } },
    h('span', { style: { background: c, borderRadius: round ? '50%' : '50% 50% 6px 6px' } }))));
  function draw() {
    const nm = nameIn.value.trim() || myName('');
    prev.replaceChildren(meAvatar(a, nm));
    kinds.replaceChildren(...KINDS.map(([k, l]) => h('button' + (a.kind === k ? '.sel' : ''), { 'aria-pressed': String(a.kind === k), onclick: () => { a.kind = k; draw(); } },
      h('span.me5e-k', meAvatar({ ...a, kind: k }, nm)), l)));
    opts.replaceChildren(...(a.kind === 'toon' ? [
      h('b', 'สีผิว'), sw('skin', AV.skin), h('b', 'ผม'), sw('hair', AV.hair, false),
      h('b', 'แว่น'), h('div.me5e-seg', [[false, 'ไม่ใส่'], [true, 'ใส่แว่น']].map(([v, l]) => h('button' + (a.glasses === v ? '.sel' : ''), { 'aria-pressed': String(a.glasses === v), onclick: () => { a.glasses = v; draw(); } }, l))),
      h('b', 'สีพื้น'), sw('bg', AV.bg)]
      : a.kind === 'letter' ? [h('b', 'สี'), sw('color', AV.letter)]
      : [h('p.me5e-note', 'ใช้รูปจากบัญชี Google · เปลี่ยนรูปได้ที่บัญชี Google')]));
  }
  const back = () => (history.length > 1 && meBack ? history.back() : (location.hash = '#/me'));
  const save = async () => {
    await app.store.setPref('avatar', { kind: a.kind, skin: a.skin, hair: a.hair, bg: a.bg, glasses: !!a.glasses, color: a.color });
    await app.store.setPref('display_name', nameIn.value.trim());
    toast('บันทึกโปรไฟล์แล้ว'); back();
  };
  draw();
  put(root, h('section.me5e',
    h('header.me5e-hd', h('button.me5e-x', { onclick: back }, 'ยกเลิก'), h('h1', 'แก้โปรไฟล์'), h('button.me5e-ok', { id: 'me-save', onclick: save }, 'บันทึก')),
    prev, kinds, opts,
    h('label.me5e-lb', { for: 'me-name' }, 'ชื่อเล่น'), nameIn,
    h('p.me5e-note', '🔒 เพื่อนในห้องเห็นชื่อเล่นนี้ · ไฟ งาน และโน้ต ไม่มีใครเห็น · ไม่ต้องใส่ชื่อจริง')));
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
      h('button.btn.ghost', { onclick: async () => { try { await navigator.clipboard.writeText(url); toast('คัดลอกลิงก์แล้ว'); } catch { toast('คัดลอกไม่ได้ กดค้างที่ลิงก์แทน'); } } }, 'คัดลอกลิงก์'),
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
      h('button.btn.primary', { onclick: async () => { try { await navigator.clipboard.writeText(json); toast('คัดลอกแล้ว'); } catch { ta.focus(); ta.select(); toast('เลือกข้อความให้แล้ว กดคัดลอกเองได้เลย'); } } }, 'คัดลอก')] });
}
function restoreModal() {
  const file = h('input', { type: 'file', id: 'restore-file', accept: 'application/json,.json' });
  const ta = h('textarea.field', { id: 'restore-text', placeholder: 'หรือวางข้อความที่คัดลอกไว้ตอนสำรอง' });
  const run = async raw => { try { const r = await app.store.restoreBackup(raw); closeModal(); toast(`กู้คืน ${r.added} งาน${r.skipped ? ` · ข้าม ${r.skipped} งานที่มีอยู่แล้ว` : ''}`); } catch (e) { toast(e.message); } };
  file.onchange = async () => { const f = file.files?.[0]; if (f) run(await f.text()); };
  openModal({ title: 'กู้คืนจากไฟล์สำรอง', body: h('div', h('p.muted', 'งานที่มีอยู่แล้วจะไม่ถูกเขียนทับ กู้ซ้ำได้ไม่เกิดงานซ้ำ'),
    h('label.flabel', { for: 'restore-file' }, 'เลือกไฟล์'), file, h('label.flabel', { for: 'restore-text' }, 'หรือวางข้อความ'), ta),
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
      if (!await confirmBox({ title: 'ลบข้อมูลทั้งหมด?', body: 'งาน วิชา รูป และโน้ตในเครื่องนี้จะหายถาวร แนะนำให้สำรองข้อมูลก่อน', ok: 'ลบทั้งหมด', danger: true })) return;
      indexedDB.deleteDatabase('sabaii'); location.reload();
    } }, 'ลบข้อมูลทั้งหมดในเครื่อง')) });
}
function subjectsModal() {
  const body = h('div');
  let swapId = null; // 0.53.37 แถวที่เพิ่งกดซ่อน/แสดง → ไอคอนตาจางเข้าใหม่
  const paint = () => {
    const list = [...S().subjects].sort((a, b) => a.order - b.order);
    const newIn = h('input.field', { placeholder: 'ชื่อวิชาใหม่', 'aria-label': 'ชื่อวิชาใหม่', maxlength: 40 });
    put(body, list.map((sj, i) => h('div.subjrow' + (sj.hidden ? '.off' : ''),
      h('button.sw', { style: { background: sj.color }, 'aria-label': `เปลี่ยนสี ${sj.name}`, onclick: async () => { await app.store.updateSubject(sj.id, { color: SUBJECT_COLORS[(SUBJECT_COLORS.indexOf(sj.color) + 1) % SUBJECT_COLORS.length] }); paint(); } }),
      h('input.field', { value: sj.name, 'aria-label': 'ชื่อวิชา', maxlength: 40, onchange: async e => { const v = e.target.value.trim(); if (v) await app.store.updateSubject(sj.id, { name: v }); } }),
      h('button.iconbtn.sm', { 'aria-label': `เลื่อน ${sj.name} ขึ้น`, disabled: i === 0, html: ic('up'), onclick: async () => { const p = list[i - 1]; await app.store.updateSubject(sj.id, { order: p.order }); await app.store.updateSubject(p.id, { order: sj.order }); paint(); } }),
      h('button.iconbtn.sm' + (sj.id === swapId ? '.swap' : ''), { 'aria-label': sj.hidden ? `แสดง ${sj.name}` : `ซ่อน ${sj.name}`, html: ic(sj.hidden ? 'eyeoff' : 'eye'), onclick: async () => { await app.store.updateSubject(sj.id, { hidden: !sj.hidden }); swapId = sj.id; paint(); swapId = null; } }),
      h('button.iconbtn.sm', { 'aria-label': `ลบ ${sj.name}`, html: ic('trash'), onclick: async () => {
        const n = S().tasks.filter(t => isLive(t) && t.subject_id === sj.id).length;
        if (!await confirmBox({ title: `ลบวิชา ${sj.name}?`, body: n ? `มี ${n} งานในวิชานี้ งานจะไม่หาย แต่จะกลายเป็น "ไม่ระบุวิชา"` : 'ไม่มีงานในวิชานี้', ok: 'ลบวิชา', danger: true })) return;
        await app.store.deleteSubject(sj.id); paint();
      } }))),
      h('div.addrow', newIn, h('button.btn.primary.auto', { onclick: async () => { const v = newIn.value.trim(); if (!v) return; await app.store.ensureSubject(v); app.refresh(); paint(); } }, 'เพิ่ม')));
  };
  paint();
  openModal({ title: 'วิชาของฉัน', body: h('div', h('p.muted', 'แตะวงกลมเพื่อเปลี่ยนสี · ซ่อนวิชาที่ไม่ได้เรียนเทอมนี้ได้'), body) });
}
