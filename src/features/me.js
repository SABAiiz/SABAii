// หน้า "ฉัน" (0.9 · ยกระดับ 26 พ.ย.) — หัววงรุ้ง + ชื่อไล่สี + วันต่อเนื่อง · การ์ดกรมท่า (วง 7 วัน · กราฟ · ค้าง/ใกล้ส่ง/ถึงสอบ แตะได้)
//   · ตั้งค่า (ไอคอนสี · สลับโหมดปุ่มพูดในแถว) · ข้อมูลของฉัน · "เร็ว ๆ นี้" เป็นการ์ดเล็ก · ท้ายหน้า = รุ่น + เกี่ยวกับ
import { h, ic, icon, put, toast, openModal, closeModal, confirmBox, onBack, pushBack, dropBack, spinner } from '../ui/kit.js';
import { toYMD, fromYMD, addDaysYMD, daysBetween, DOW_SHORT, MONTH_SHORT } from '../domain/dates.js';
import { summary, isLive, nextExam, streakOf } from '../domain/tasks.js';
import { SUBJECT_COLORS } from '../data/store.js';
import { app, S, subj, today } from './shared.js';
import { MODES, listenMode } from './listen.js';
import { NOTE_THEMES, noteTheme, themeName, themePreview } from './notestyle.js';
import { openOnboarding } from './onboard.js';
import { openAccount, syncLabel, avatarEl, withPhoto, signOut } from './account.js';
import { notifyModal, notifyLabel } from './notify.js';
import { myCardNow, myNotesGrid, myNoteCount, myLatestPhoto, refreshSaved, editSheet, friendsSheet } from './profile.js';

/** แอปใช้ธีมสว่างอย่างเดียว — ค่าธีมเก่าที่เคยเลือกไว้ไม่มีผลแล้ว */

// สีไอคอนแต่ละแถว (พื้นอ่อน + ไอคอนเข้ม) — ชุดเดียวกับปุ่มสติกเกอร์ในหน้าโน้ต
const TINT = { blue: ['#E7F0FE', '#0A6CF1'], pink: ['#FCE8F1', '#C2255C'], green: ['#E3F6EC', '#1E8A52'], yellow: ['#FFF4D1', '#B07800'],
  purple: ['#F0EAFE', '#6B35C2'], teal: ['#E0F5F5', '#0E7C86'], slate: ['#EEF1F6', '#3B4A6B'] };

// ALT · โปรไฟล์ (เพื่อน · คำขอ · @ชื่อ) มาจาก profile.js ชุดเดียวกับหน้าโปรไฟล์ · ห้องของฉันย้ายไปแผ่นสลับห้องในหน้าห้อง
const social = { root: null };

let statSpan = 'week'; // 0.53 การ์ดสถิติ: สัปดาห์ (7 แท่ง/วัน) หรือ เดือน (4 แท่ง/สัปดาห์)
let statSwap = false; // 0.53.20 สลับสัปดาห์/เดือน → เม็ดเลื่อนก่อน แล้วการ์ดค่อยเปลี่ยน (ข้อความ/ป้ายแท่งโผล่ขึ้นมาใหม่)
export function meView(root, arg) {
  social.root = root;
  const swap = statSwap; statSwap = false; // วาดครั้งเดียวพอ · วาดใหม่ครั้งถัดไป (เช่นโหลดเพื่อนเสร็จ) ไม่เล่นซ้ำ
  const s = S(), td = today(), sum = summary(s.tasks, td);
  const liveIds = new Set(s.tasks.filter(isLive).map(t => t.id));
  const nNotes = s.attachments.filter(a => liveIds.has(a.task_id) && ((a.kind === 'image' && a.blob) || (a.kind === 'text' && a.text?.trim()))).length;
  const name = s.prefs.display_name || '';
  const hasSamples = s.tasks.some(t => t.source === 'sample');
  const exam = nextExam(s.tasks.filter(isLive), td);

  // แท่งกราฟ: สัปดาห์ = 7 วันล่าสุด วันละแท่ง · เดือน = 28 วันล่าสุด สัปดาห์ละแท่ง (30 แท่งเล็กเกินแตะ/อ่าน)
  const month = statSpan === 'month', nb = month ? 4 : 7, per = month ? 7 : 1;
  const bins = Array.from({ length: nb }, (_, i) => { const to = addDaysYMD(td, (i - nb + 1) * per); return { from: addDaysYMD(to, 1 - per), to, n: 0 }; });
  const doneDays = new Set();
  for (const t of s.tasks) if (isLive(t) && t.status === 'done' && t.completed_at) { const d = toYMD(new Date(t.completed_at)); doneDays.add(d); const b = bins.find(x => x.from <= d && d <= x.to); if (b) b.n++; }
  const week = bins.reduce((a, b) => a + b.n, 0), max = Math.max(month ? 6 : 3, ...bins.map(b => b.n)); // 1 งานไม่เต็มแท่ง
  const binLabel = (b, k) => month ? (k === nb - 1 ? 'สัปดาห์นี้' : `${fromYMD(b.from).getDate()} ${MONTH_SHORT[fromYMD(b.from).getMonth()]}`) : b.to === td ? 'วันนี้' : DOW_SHORT[fromYMD(b.to).getDay()].replace('.', '');
  const spanTx = month ? '4 สัปดาห์นี้' : '7 วันนี้';
  const streak = streakOf(doneDays, td);
  const row = (icon, tint, label, value, onclick, { sub, extra } = {}) => h('button.list-btn', { onclick },
    h('span.mi', { style: { '--mb': TINT[tint][0], '--mc': TINT[tint][1] }, html: ic(icon) }), h('span.lk', label, sub ? h('small', sub) : ''), value != null ? h('span.lv', value) : '', extra || '', h('span.chev', { html: ic('right') }));
  const left = week + sum.open, pct = left ? week / left : 0, C = 2 * Math.PI * 36;
  const nSubj = s.subjects.filter(x => !x.hidden).length;
  const ringOn = h('span.rs', { html: `<svg viewBox="0 0 84 84"><defs><linearGradient id="me-rg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9CC3FF"/><stop offset="1" stop-color="#4C8DFF"/></linearGradient></defs><circle cx="42" cy="42" r="36"/><circle class="on" cx="42" cy="42" r="36" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${C.toFixed(1)}"/></svg>` });
  requestAnimationFrame(() => requestAnimationFrame(() => ringOn.querySelector('.on')?.setAttribute('stroke-dashoffset', (C * (1 - pct)).toFixed(1)))); // วงค่อย ๆ เต็ม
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
  const examSubj = exam && subj(exam.subject_id);

  const statCard =
    // การ์ดกรมท่าใบเดียว: ความคืบหน้า 7 วัน · กราฟ · ตัวเลขจากงานจริง (แตะตัวเลขไปหน้างาน)
    h('section.mecard' + (swap ? '.swap' : ''), { 'aria-label': 'สรุปงาน' },
      h('div.mc-head', h('b', 'สรุปงาน'),
        h('span.mseg', { role: 'group', 'aria-label': 'ช่วงเวลา' }, [['week', 'สัปดาห์'], ['month', 'เดือน']].map(([k, l]) => h('button', { 'aria-pressed': String(k === statSpan),
          onclick: e => {
            if (k === statSpan) return;
            // เม็ดขาวเลื่อนไปปุ่มใหม่ก่อน (ปุ่มเดิมยังอยู่ = transition ทำงาน) แล้วค่อยวาดการ์ดใหม่ตอนเม็ดเกือบถึง
            e.currentTarget.parentElement.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
            statSpan = k; statSwap = true;
            setTimeout(() => { if (statSpan === k) meView(root); }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 280);
          } }, l)))),
      h('div.mc-top',
        h('div.ring', { role: 'img', 'aria-label': `ทำเสร็จ ${week} จาก ${left} งาน (${Math.round(pct * 100)}%)` }, ringOn, h('b', `${Math.round(pct * 100)}%`, h('small', `${week}/${left}`))),
        h('div.mc-tx', h('small', spanTx), h('strong', week ? `ทำเสร็จ ${week} งาน` : 'ยังไม่มีงานเสร็จ', h('br'), h('span.mc-left', sum.open ? `เหลืออีก ${sum.open}` : 'ไม่มีงานค้าง')))),
      h('div.week' + (month ? '.m' : ''), { role: 'img', 'aria-label': `งานที่ทำเสร็จ${month ? ' 4 สัปดาห์' : ' 7 วัน'}ล่าสุด รวม ${week} งาน` }, bins.map((b, k) => {
        const n = b.n;
        return h('div.wcol' + (k === nb - 1 ? '.today' : ''), { style: { '--k': k } },
          h('div.wbar', n ? h('i', { style: { height: `${Math.max(16, n / max * 100)}%` } }, h('em', String(n))) : h('i.none')),
          h('span', binLabel(b, k)));
      })),
      h('div.stats',
        h('button.stat', { onclick: () => { location.hash = '#/tasks'; } }, h('b', String(sum.open)), h('small', 'งานค้าง')),
        h('button.stat', { onclick: () => { location.hash = '#/tasks'; } }, h('b', String(sum.soon)), h('small', 'ใกล้ส่ง')),
        h('button.stat.r' + (exam ? '' : '.empty'), { onclick: () => (exam ? app.openNotes(exam.id) : (location.hash = '#/tasks')) },
          h('b', exam ? String(Math.max(0, daysBetween(td, exam.due_date))) : '—'), h('small', exam ? `วันถึงสอบ${examSubj.id ? ' ' + examSubj.name.replace(/^ภาษา/, '') : ''}` : 'ยังไม่มีสอบ'))));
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
  // ALT · #/me/set = หน้าตั้งค่า (ย้ายออกจากหน้าฉัน) · #/me = โปรไฟล์ของฉันหน้าตาเดียวกับหน้าห้อง
  if (arg === 'set') return put(root,
    h('div.phead.me3-sethead', h('button.iconbtn', { 'aria-label': 'กลับ', html: ic('back'), onclick: () => (history.length > 1 && meBack ? history.back() : (location.hash = '#/me')) }), h('h1', 'ตั้งค่า')),
    ...settings);
  put(root, ...profileTop({ name, nSubj, done: sum.done, streak, open: sum.open, soon: sum.soon, exam, examSubj, td }), meTab === 'stats' ? statCard : '');
}

/* ---------- ALT · หน้าฉัน = โปรไฟล์ของฉัน (ภาษาเดียวกับหน้าห้อง: ปก · รูปล้นขอบปก · ชื่อ · ปุ่ม 3 อัน · แท็บขีดเส้นใต้) ---------- */
let meTab = 'notes', meBack = false;
function profileTop({ name, nSubj, done, streak, open, soon, exam, examSubj, td }) {
  const rer = () => { if (social.root?.isConnected && /^#\/?me\/?$/.test(location.hash || '#/me')) meView(social.root); };
  const user = !!app.cloud?.user();
  const card = myCardNow(rer), photo = myLatestPhoto();
  const goSet = () => { meBack = true; location.hash = '#/me/set'; };
  const btn = (cls, label, onclick, extra = {}) => h('button.me3-b' + cls, { onclick, ...extra }, label);
  const tabs = [['notes', `โน้ต ${myNoteCount()}`], ...(user ? [['saved', 'เก็บไว้']] : []), ['stats', 'สรุปงาน']];
  return [
    h('header.me3-cover' + (photo ? '.ph' : ''), photo ? { style: { backgroundImage: `url("${photo}")` } } : {}), // ปก = รูปโน้ตล่าสุดของฉัน (ไม่ปรับสี) · ยังไม่มีรูป = สีอ่อน
    h('section.me3',
      h('div.me3-id',
        h('button.me3-av', { onclick: user ? editSheet : editName, 'aria-label': 'แก้โปรไฟล์' }, withPhoto(h('span', (name || 'ฉ').slice(0, 1)))),
        h('div.me3-who',
          h('button.me3-name' + (card?.name || name ? '' : '.unset'), { onclick: user ? editSheet : editName }, card?.name || name || 'ตั้งชื่อเล่น'),
          h('small', card?.username ? '@' + card.username + ' · ' : '', `${nSubj} วิชา · ส่งแล้ว ${done} งาน`))),
      h('div.me3-stats',
        h('div', h('b', String(myNoteCount())), h('small', 'โน้ต')),
        h('button', { onclick: user ? friendsSheet : openAccount }, h('b', card ? String(card.friends) : '–'), h('small', 'เพื่อน')),
        h('div' + (streak ? '.fire' : ''), h('b', { html: (streak ? ic('flame') : '') + streak }), h('small', 'วันติดกัน'))),
      user && !card?.username && card ? h('button.pf-nudge', { onclick: editSheet }, h('span', { html: ic('spark') }), h('span', h('b', 'ตั้ง @ชื่อผู้ใช้'), h('small', 'ให้เพื่อนค้นเจอและแอดคุณได้')), h('i', { html: ic('right') })) : '',
      h('div.me3-btns',
        user ? btn('', 'แก้โปรไฟล์', editSheet) : btn('', 'ตั้งชื่อ', editName),
        user ? btn(card?.incoming ? '.hot' : '', card?.incoming ? `คำขอเพื่อน ${card.incoming}` : 'แอดเพื่อน', friendsSheet) : btn('', 'เข้าสู่ระบบ', openAccount),
        btn('.p', h('span', { html: ic('gear') }), goSet, { id: 'me-set', 'aria-label': 'ตั้งค่า' })),
      // แถบเดียวแบบ "งานใหม่" ของหน้าห้อง: ตัวเลขที่ต้องรู้ แตะไปคลัง
      h('button.me3-bar', { onclick: () => { location.hash = '#/tasks'; } },
        h('span.me3-bi', { html: ic('tasks') }),
        h('span.me3-bt', h('b', open ? `ยังไม่ส่ง ${open} งาน` : 'ส่งครบทุกงานแล้ว'), h('small', [soon ? `ใกล้ส่ง ${soon}` : '', exam ? `สอบ${examSubj?.id ? examSubj.name.replace(/^ภาษา/, '') : ''}อีก ${Math.max(0, daysBetween(td, exam.due_date))} วัน` : ''].filter(Boolean).join(' · ') || 'ไม่มีงานใกล้ส่ง')),
        h('span.me3-go', 'ดูงาน'))),
    h('div.pf-tabs.me3-tabs', { role: 'tablist' }, tabs.map(([t, l]) => h('button', { role: 'tab', 'aria-selected': String(meTab === t),
      onclick: () => { meTab = t; if (t === 'saved') refreshSaved(); rer(); } }, l))),
    meTab === 'stats' ? '' : h('div.me3-grid', myNotesGrid(meTab, rer)),
  ];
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
function editName() {
  const inp = h('input.field', { id: 'me-name', value: S().prefs.display_name || '', maxlength: 40, 'aria-label': 'ชื่อที่แสดง', placeholder: 'ชื่อเล่น' });
  openModal({ title: 'ชื่อที่แสดง', body: h('div', inp, h('p.muted', 'ไม่ต้องใส่ชื่อจริง ไม่ต้องบอกโรงเรียน')),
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
