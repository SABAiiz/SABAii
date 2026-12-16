// หน้า "ฉัน" (0.9 · ยกระดับ 26 พ.ย.) — หัววงรุ้ง + ชื่อไล่สี + วันต่อเนื่อง · การ์ดกรมท่า (วง 7 วัน · กราฟ · ค้าง/ใกล้ส่ง/ถึงสอบ แตะได้)
//   · ตั้งค่า (ไอคอนสี · สลับโหมดปุ่มพูดในแถว) · ข้อมูลของฉัน · "เร็ว ๆ นี้" เป็นการ์ดเล็ก · ท้ายหน้า = รุ่น + เกี่ยวกับ
import { h, ic, icon, badge, put, toast, openModal, closeModal, confirmBox, onBack, pushBack, dropBack, spinner } from '../ui/kit.js';
import { isLive } from '../domain/tasks.js';
import { SUBJECT_COLORS } from '../data/store.js';
import { app, S, today, urlOf, subj, dueInfo } from './shared.js';
import { MODES, listenMode } from './listen.js';
import { NOTE_THEMES, noteTheme, themeName, themePreview } from './notestyle.js';
import { openOnboarding } from './onboard.js';
import { openAccount, syncLabel, avatarEl, withPhoto, signOut } from './account.js';
import { notifyModal, notifyLabel } from './notify.js';
import { openWidgetSetup } from './widget.js';
import { notesBySubject, recapNew, openRecap, hwStats } from './recap.js';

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
      // 0.60.3 เพื่อนในทีมหาวิดเจ็ตไม่เจอ → แถวในตั้งค่า
      row('grid', 'teal', 'วิดเจ็ตหน้าจอ', null, () => openWidgetSetup(), { sub: 'งานใกล้ส่งบนหน้าจอหลัก · จดงานจากจอล็อก' }),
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
/** รูปโปรไฟล์ที่ใช้ (prefs.avatar): photo = รูปที่เลือกเอง (data = ไว้แสดงในเครื่อง · url = บนเซิร์ฟเวอร์ให้เพื่อนเห็น)
 *  google = รูปบัญชี Google · none = ตัวอักษรแรกของชื่อ · ยังไม่เคยตั้ง = Google ถ้ามี */
export function avatarPref(prefs = S().prefs) {
  const a = prefs.avatar && typeof prefs.avatar === 'object' ? prefs.avatar : {};
  const g = app.cloud?.user()?.avatar || '';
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

/* 0.61 หน้าฉัน ภาษาเดียวกับทั้งแอป (เจ้าของ: "เปลี่ยนดีกว่ายกระดับให้ตรงกับแอปเรา" · "หน้าฉันทั้งหมด")
   ชื่อสีรุ้งแบบหน้าหลัก · ปุ่มคู่ กรมท่า + อ่อน แบบหน้าห้อง · กล่อง 3 ช่องแบบกล่องจดงานหน้าหลัก (ยังไม่ส่ง = น้ำเงินทึบ แตะ = คลัง)
   แท็บตัวหนังสือแบบห้อง/คลัง: วิชา (ป้ายวิชาแบบหน้าหลัก · ส่งแล้วกี่ชิ้น · ค้าง/ครบ · แตะ = แผ่นวิชา) | โน้ต (การ์ด 2 คอลัมน์แบบคลัง รูปตามจริง) */
let meTab = 'over';
const TH_MON = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const shortDay = ymd => { const [, m, d] = ymd.split('-').map(Number); return `${d} ${TH_MON[m - 1]}`; };
/** 0.61 ภาพรวม ("เป้าหมายคือมีประโยชน์ ส่งงานยัง ส่งกี่งานแล้ว analysis"): สัปดาห์นี้ · เดือนนี้ตรงเวลากี่ % · 6 สัปดาห์ · ส่งก่อนกำหนดเฉลี่ย */
function overview() {
  const st = hwStats(), w = st.week, m = st.month, mx = Math.max(1, ...st.weeks.map(x => x.n));
  const card = (title, side, ...kids) => h('div.me8-card', h('div.me8-ch', h('h3', title), side ? h('small', side) : ''), ...kids);
  return h('div.me8-ov',
    card('สัปดาห์นี้', w.total ? `ส่งแล้ว ${w.done} จาก ${w.total} งาน` : 'ไม่มีงานต้องส่ง',
      w.total ? h('div.me8-pbar', h('i', { style: { width: Math.round(w.done / w.total * 100) + '%' } })) : '',
      h('div.me8-days', w.days.map(d => { const left = d.due - d.done, cls = !d.due ? '.none' : !left ? '.ok' : d.past ? '.late' : '';
        return h('div' + (d.today ? '.td' : ''), { 'aria-label': `${d.l} ${shortDay(d.d)} · ${d.due ? `ส่งแล้ว ${d.done} จาก ${d.due}` : 'ไม่มีงาน'}` }, h('small', d.l),
          h('i' + cls, !d.due ? '' : !left ? { html: ic('check') } : {}, d.due && left ? `${d.done}/${d.due}` : ''));
      }))),
    card('เดือนนี้ส่งตรงเวลา', m.n ? `ส่งแล้ว ${m.n} งาน` : '',
      m.n ? [h('b.me8-big', Math.round(m.on / m.n * 100) + '%'),
        h('div.me8-split', m.on ? h('i.on', { style: { flex: m.on } }) : '', m.late ? h('i.late', { style: { flex: m.late } }) : ''),
        h('div.me8-leg', h('span', h('i.on'), `ตรงเวลา ${m.on}`), h('span', h('i.late'), `ส่งช้า ${m.late}`))]
        : h('p.me8-none', 'เดือนนี้ยังไม่ได้ส่งงาน')),
    card('ส่งงานรายสัปดาห์', '6 สัปดาห์ล่าสุด',
      h('div.me8-bars', st.weeks.map(x => h('button' + (x.now ? '.now' : ''), { type: 'button', 'aria-label': `${x.now ? 'สัปดาห์นี้' : 'สัปดาห์ ' + shortDay(x.from)} ส่ง ${x.n} งาน`, onclick: () => toast(`${x.now ? 'สัปดาห์นี้' : shortDay(x.from) + ' – ' + shortDay(x.to)} · ส่ง ${x.n} งาน`) },
        h('span', x.now || (x.n === mx && x.n) ? String(x.n) : ''), h('i', { style: { height: (x.n ? Math.max(6, Math.round(x.n / mx * 100)) : 0) + '%' } }), h('small', x.now ? 'สัปดาห์นี้' : shortDay(x.from)))))),
    st.early != null ? h('div.me8-card.me8-row', h('span', st.early >= 0 ? 'ส่งก่อนกำหนดเฉลี่ย' : 'ส่งช้ากว่ากำหนดเฉลี่ย'), h('b' + (st.early < 0 ? '.late' : ''), `${Math.abs(st.early)} วัน`)) : '');
}
const pastExam = t => t.type === 'exam' && t.due_date && t.due_date < today();
/** วิชาของฉัน: งานทั้งหมด (ไม่นับสอบ) · ส่งแล้ว · ค้าง · โน้ตของวิชา · รูปหน้าปก */
function mySubjects(mine, nb) {
  const by = new Map();
  const get = id => { if (!by.has(id)) { const s = subj(id); by.set(id, { id, name: s.id ? s.name : 'ไม่ระบุวิชา', color: s.color || '#C6CEDC', all: 0, done: 0, open: [], items: [], cover: null }); } return by.get(id); };
  for (const t of mine) { const g = get(t.subject_id || '');
    if (t.type !== 'exam') { g.all++; if (t.status === 'done') g.done++; }
    if (t.status !== 'done' && !pastExam(t)) g.open.push(t); }
  for (const n of nb.groups) { const g = get(n.id); g.items = n.items; g.cover = n.cover; }
  for (const g of by.values()) g.open.sort((x, y) => (x.due_date || '9999').localeCompare(y.due_date || '9999'));
  return [...by.values()].filter(g => g.all || g.open.length || g.items.length)
    .sort((x, y) => (y.open.length > 0) - (x.open.length > 0) || y.open.length - x.open.length || y.all - x.all);
}
function privateTop(pref) {
  const name = myName(pref), sc = schoolOf(), cls = classLine(sc), head = headLine(sc);
  const nb = notesBySubject();
  const mine = S().tasks.filter(t => isLive(t) && t.source !== 'sample');
  const done = mine.filter(t => t.status === 'done').length;
  const open = mine.filter(t => t.status !== 'done' && !pastExam(t));
  const late = open.filter(t => t.type !== 'exam' && t.due_date && t.due_date < today()).length;
  const subs = mySubjects(mine, nb);
  const goSet = () => { meBack = true; location.hash = '#/me/set'; };
  const goEdit = () => { meBack = true; location.hash = '#/me/edit'; };
  const fresh = recapNew();
  const copyHead = async () => { try { await navigator.clipboard.writeText(head); toast('คัดลอกหัวงานแล้ว · วางตอนตั้งชื่อไฟล์หรือส่งงานได้เลย'); } catch { toast(head); } };
  const subjList = () => subs.length ? h('ul.me8-sl', subs.map(g => {
      const s = subj(g.id);
      return h('li', h('button.me8-sr', { onclick: () => subjectSheet(g), style: { '--c': g.color }, 'aria-label': `${g.name} · ส่งแล้ว ${g.done} จาก ${g.all}${g.open.length ? ` · ค้าง ${g.open.length}` : ''}` },
        badge(s.id ? s : { name: g.name, color: g.color }),
        h('span.me8-sm', h('b', g.name), g.all ? h('span.me8-bar', h('i', { style: { width: Math.round(g.done / g.all * 100) + '%' } })) : '', h('small', g.all ? `ส่งแล้ว ${g.done} จาก ${g.all}` : `โน้ต ${g.items.length}`)),
        g.open.length ? h('em.me8-tag', `ค้าง ${g.open.length}`) : g.all ? h('em.me8-tag.ok', { html: ic('check') + '<span>ครบ</span>' }) : '',
        h('span.me8-chev', { html: ic('right') })));
    })) : h('div.me4-empty', h('b', 'ยังไม่มีงาน'), h('small', 'จดงานที่หน้าหลัก แล้วจะเห็นแต่ละวิชาตรงนี้'));
  const noteList = () => nb.total ? h('div.me8-pins', nb.groups.flatMap(g => g.items).sort((x, y) => y.a.created_at.localeCompare(x.a.created_at)).map(({ a, t }) => {
      const url = a.kind === 'image' ? urlOf(a, true) : '', s = subj(t.subject_id);
      return h('button.me8-pin', { onclick: () => app.openNotes(t.id), 'aria-label': `${t.title} · ${a.kind === 'image' ? 'รูป' : 'ข้อความ'}` },
        url ? h('i', { style: { backgroundImage: `url("${url}")` } }) : h('i.tx', h('span', a.text.slice(0, 80))),
        h('b', t.title), h('small', s.id ? s.name : 'ไม่ระบุวิชา'));
    })) : h('div.me4-empty', h('b', 'ยังไม่มีโน้ต'), h('small', 'ถ่ายรูปกระดานหรือพิมพ์โน้ตในงาน แล้วจะมาอยู่ตรงนี้'));
  const pick = k => k === 'notes' ? noteList() : k === 'subj' ? subjList() : overview();
  const body = h('div.me8-body', pick(meTab));
  const tabs = h('div.me8-tabs', { role: 'tablist' }, [['over', 'ภาพรวม', 0], ['subj', 'วิชา', subs.filter(g => g.open.length).length], ['notes', 'โน้ต', 0]].map(([k, l, n]) =>
    h('button' + (meTab === k ? '.on' : ''), { role: 'tab', id: 'me-tab-' + k, 'aria-selected': String(meTab === k), onclick: e => {
      meTab = k; tabs.querySelectorAll('button').forEach(b => { const on = b === e.currentTarget; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); });
      body.replaceChildren(pick(k));
    } }, l, n ? h('i', String(n)) : '')));
  return [h('section.me8',
    h('header.me8-top', h('span', 'ฉัน'), h('button.me8-ib', { id: 'me-set', onclick: goSet, 'aria-label': 'ตั้งค่า', html: ic('gear') })),
    h('div.me8-hero',
      h('button.me5-av' + (fresh ? '.new' : ''), { id: 'me-story', onclick: openRecap, 'aria-label': fresh ? 'มีสรุปสัปดาห์ใหม่ · แตะเพื่อดู' : 'ดูสรุปสัปดาห์' }, meAvatar(avatarPref(), name)),
      h('div.me8-who', h('h1', h('span.g', name || 'ยังไม่ตั้งชื่อเล่น')), cls ? h('small', cls) : '')),
    h('div.me8-acts',
      head ? h('button.pri', { id: 'me-head', onclick: copyHead, html: ic('share') + '<span>คัดลอกหัวงาน</span>' }) : h('button.pri', { id: 'me-cls', onclick: goEdit, html: ic('school') + '<span>ใส่ชั้น ห้อง เลขที่</span>' }),
      h('button', { id: 'me-edit', onclick: goEdit, html: ic('edit') + '<span>แก้โปรไฟล์</span>' })),
    h('div.me8-tiles',
      h('button.me8-t.open', { id: 'me-n-open', onclick: () => { location.hash = '#/tasks'; }, 'aria-label': `ยังไม่ส่ง ${open.length} งาน · เปิดคลัง` }, h('b', String(open.length)), h('small', 'ยังไม่ส่ง'), late ? h('em', `เลยกำหนด ${late}`) : ''),
      h('div.me8-t.done', { id: 'me-n-done' }, h('b', String(done)), h('small', 'ส่งแล้ว')),
      h('div.me8-t.notes', { id: 'me-n-notes' }, h('b', String(nb.total)), h('small', 'โน้ต'))),
    tabs, body)];
}

/** #/me/edit แก้โปรไฟล์ = รูป + ชื่อเล่น · รูปที่เลือก: ตัดเป็นสี่เหลี่ยม เก็บในเครื่อง + ขึ้นบัญชีให้เพื่อนในห้องเห็น */
function editView(root) {
  const g = app.cloud?.user()?.avatar || '';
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
        if (a.kind !== 'photo' || pref.url) await cloud.updateProfile({ avatar_url: url });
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
    h('p.me5e-note', '🔒 เพื่อนในห้องเห็นรูปและชื่อเล่นนี้ · ไฟ งาน และโน้ต ไม่มีใครเห็น'),
    h('label.me5e-lb', { for: 'me-grade' }, 'ชั้นเรียน'), h('div.me6e-row', h('label', h('small', 'ชั้น'), grade), h('label', h('small', 'ห้อง'), room), h('label', h('small', 'เลขที่'), no)),
    h('label.me5e-lb', { for: 'me-full' }, 'ชื่อจริง (ไว้เขียนหัวงาน)'), full,
    h('p.me5e-note', '🔒 ชั้น เลขที่ และชื่อจริง เห็นคนเดียว · หน้าฉันมีปุ่มคัดลอกหัวงาน เช่น ตอนตั้งชื่อไฟล์ส่งครู')));
}

/** โน้ตทั้งหมดของวิชาเดียว · แตะ = เปิดงานของโน้ตนั้น */
/** 0.61 แผ่นวิชา: ส่งแล้ว X จาก Y · งานที่ยังไม่ส่ง (แตะ = หน้างาน) · โน้ตของวิชา (แตะ = เปิดโน้ต) */
function subjectSheet(g) {
  const go = fn => () => { closeModal(); setTimeout(fn, 300); };
  openModal({ title: g.name, label: `วิชา ${g.name}`, body: h('div.me7-sh',
    g.all ? h('div.me7-shp', h('b', `ส่งแล้ว ${g.done} จาก ${g.all}`), h('div.me7-shbar', h('i', { style: { width: Math.round(g.done / g.all * 100) + '%', background: g.color } }))) : '',
    g.open.length ? [h('h3', `ยังไม่ส่ง ${g.open.length}`), h('div.me7-shl', g.open.map(t => { const d = t.due_date ? dueInfo(t) : null;
      return h('button.me7-shr', { onclick: go(() => { location.hash = '#/task/' + encodeURIComponent(t.id); }) }, h('b', t.title), h('small' + (d?.urgent ? '.hot' : ''), d ? d.text : 'ไม่มีวันส่ง'), h('span', { html: ic('right') }));
    }))] : g.all ? h('p.me7-shok', 'ส่งครบทุกงานแล้ว') : '',
    g.items.length ? [h('h3', `โน้ต ${g.items.length}`), h('div.me4-notes', g.items.map(({ a, t }) => {
      const url = a.kind === 'image' ? urlOf(a, true) : '';
      return h('button.me4-nt' + (url ? '' : '.tx'), { onclick: go(() => app.openNotes(t.id)), 'aria-label': `${t.title} · ${a.kind === 'image' ? 'รูป' : 'ข้อความ'}`, style: url ? { backgroundImage: `url("${url}")` } : {} },
        url ? '' : h('span', a.text), h('small', t.title));
    }))] : '') });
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
