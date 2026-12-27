// หน้า "คลัง" (0.47) — แทนหน้า "งาน" เดิม · บอร์ด 2 คอลัมน์แบบ Pinterest ของ "งาน" ทุกชิ้น (รูปโน้ตจริงเป็นหน้าการ์ด)
// เจ้าของ: "กลัวไม่รู้ว่าส่งหรือยัง · เอาอันที่ยังไม่ส่งขึ้นก่อน · ให้วันส่งอยู่ด้านบน" → ยังไม่ส่งเรียงใกล้สุดก่อน แบ่งหมวด เลยกำหนด/วันนี้/พรุ่งนี้… · ส่งแล้วอยู่ท้าย (จางลง + ✓) · ติ๊กส่งได้จากมุมการ์ดเลย
// หน้าวิชา (subjectView) ยังอยู่ท้ายไฟล์เหมือนเดิม
import { tidyLinks } from '../domain/highlight.js';
import { tr, trc, low, isEn } from '../i18n.js';
import { h, ic, emptyCard, badge, put, toast, nameOf, subjIcon, NONE, openModal, closeModal, odo, subjText } from '../ui/kit.js';
import { openNoteEditor } from './noteedit.js';
import { fromYMD, daysBetween, dueSortKey, DOW_LONG, MONTH_SHORT } from '../domain/dates.js';
import { isLive, isExpired, TYPES, dueVerb, dueGroup, applyOrder, mergeOrder, moveId } from '../domain/tasks.js';
import { app, S, task, subj, today, dueLine, notesOf, urlOf, visibleSubjects } from './shared.js';
import { addTask, addNote, editTask, miniOf, viewPhoto, taskMenu, slipTask } from './add.js';
import { finish } from './home.js';
import { notesPanel, subjectBook } from './sketch.js';
import { withAds, adList } from './ads.js';
import { hubRooms, hubLogo, hubPhoto, addRoomSheet } from './room.js';
import { withPhoto } from './avatar.js';
import { taskCover, coverGone, coverSheet, isLong, briefOf } from './brief.js';
import { classroomDoor, classroomSource, goClassroom } from './classroom.js';
let kpJust = ''; // งานที่เพิ่งกดส่งในหน้างาน → ปุ่มที่วาดใหม่ "เด้ง" ต่ออีกจังหวะ

// 0.99.7 ตัวกรองที่เลือกอยู่ รีเฟรชแล้วยังอยู่ (เก็บแบบเดียวกับแท็บห้อง) · 'todo' / 'done' / 's:<รหัสวิชา>'
const KEPT = (() => { try { return sessionStorage.getItem('sabaii.kltab') || ''; } catch { return ''; } })();
const keepTab = () => { try { sessionStorage.setItem('sabaii.kltab', tv.subj ? 's:' + tv.subj : tv.filter); } catch {} };
const tv = { filter: ['todo', 'late', 'done'].includes(KEPT) ? KEPT : 'all', subj: KEPT.startsWith('s:') ? KEPT.slice(2) : '', q: '', y: 0, back: false, lateOpen: false };
// 0.50.24 อนิเมชัน: reflow = เพิ่งกดชิปวิชา/ตัวกรอง → การ์ดชุดใหม่เด้งเข้าทีละใบ (ข้อมูลเปลี่ยนเฉย ๆ ไม่เล่น กันกระพริบ) · flip = งานที่เพิ่งติ๊ก/ย้อน → เล่นท่าจบบนการ์ดใบใหม่
let reflow = false, flip = '';
// 0.53.3 อนิเมชันแถบสถานะ + ชิปวิชา (เจ้าของวงสองแถวนี้ "สร้างอนิเมชั่นให้หน่อย"): ทั้งแถวสร้างใหม่ทุกครั้งที่กด
//   จึงจำ "ตำแหน่งเดิม" ไว้ แล้วเล่นจากเดิม → ใหม่ หลังวาดเสร็จ · เม็ดสถานะเลื่อนเด้ง · วงชิปไหลไปชิปใหม่ (ยืดตามความกว้าง)
let lastF = -1, chipPrev = null, chipScroll = 0;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const live = () => S().tasks.filter(isLive);
const norm = x => String(x || '').toLowerCase();
const aspect = new Map(); // id โน้ต → สูง/กว้างของรูปจริง (รู้แล้วจัดคอลัมน์ใหม่ให้พอดี)

const enChip = (pre, day, time) => (pre ? `${pre} ${low(day)}` : day) + time;
/** ป้ายวันส่งบนการ์ด + ชนิดสี (late แดงเข้ม · today แดง · soon เหลือง · later ขาว · none เทา · done เขียว) */
export function dueChip(x, t = today()) {
  const ev = x.type === 'activity' || x.type === 'reminder'; // 0.72 กิจกรรม/เตือน: ไม่มี "ส่ง" · ผ่านไปแล้วไม่แดง
  if (x.status === 'done') return { tone: 'done', text: ev ? tr`เสร็จแล้ว` : tr`ส่งแล้ว` };
  if (!x.due_date) return { tone: 'none', text: ev ? tr`ยังไม่กำหนดวัน` : tr`ยังไม่กำหนดส่ง` };
  const n = daysBetween(t, x.due_date), d = fromYMD(x.due_date), pre = dueVerb(x.type), time = x.due_time ? ' ' + x.due_time : '';
  if (n < 0) return ev ? { tone: 'none', text: tr`ผ่านไปแล้ว ${-n} วัน` } : { tone: 'late', text: tr`เลยมา ${-n} วัน` };
  if (n === 0) return { tone: 'today', text: isEn ? enChip(pre, 'Today', time) : `${pre}วันนี้${time}` };
  if (n === 1) return { tone: 'soon', text: isEn ? enChip(pre, 'Tomorrow', time) : `${pre}พรุ่งนี้${time}` };
  if (n < 7) return { tone: n <= 3 ? 'soon' : 'later', text: isEn ? enChip(pre, DOW_LONG[d.getDay()], time) : `${pre}วัน${DOW_LONG[d.getDay()]}${time}` };
  return { tone: 'later', text: `${pre || (isEn ? '' : 'วันที่')} ${d.getDate()} ${MONTH_SHORT[d.getMonth()]}`.trim() };
}
/** หมวดของหน้า: ลำดับนี้ = ลำดับบนหน้าจอ (ยังไม่ส่งก่อน · ส่งแล้วท้ายสุด) */
const GROUPS = [
  { k: 'late', t: tr`เลยกำหนด`, s: tr`ถ้าส่งไปแล้ว กดติ๊ก ✓ มุมการ์ดได้เลย` },
  { k: 'today', t: tr`วันนี้` }, { k: 'tomorrow', t: tr`พรุ่งนี้` },
  { k: 'week', t: tr`สัปดาห์นี้` }, { k: 'later', t: tr`หลังจากนี้` },
  { k: 'none', t: tr`ยังไม่กำหนดวันส่ง` }, { k: 'done', t: tr`ส่งแล้ว` },
];
/** 0.58 หมวดบนบอร์ด (รวมหมวดเล็กให้เหลือ 4 · ป้ายบนการ์ดบอกวันละเอียดอยู่แล้ว) · ใกล้ส่งขึ้นก่อน = สิ่งที่ต้องโฟกัสตอนนี้ */
const SECS = [
  { k: 'soon', t: tr`ใกล้ส่ง`, of: ['today', 'tomorrow'] },
  { k: 'late', t: tr`เลยกำหนด`, of: ['late'] },
  { k: 'next', t: tr`ถัดไป`, of: ['week', 'later', 'none'] },
  { k: 'done', t: tr`ส่งแล้ว`, of: ['done'] },
];
export function groupOf(x, t = today()) {
  if (x.status === 'done') return 'done';
  if (!x.due_date) return 'none';
  return dueGroup(x.due_date, t); // 0.53.68 "สัปดาห์นี้" = ถึงวันอาทิตย์นี้ (ไม่รวมจันทร์–พฤหัสหน้า)
}
const count = (list, f) => list.filter(f).length;

function matches(x, k) {
  if (!k) return true;
  return [x.title, x.description, nameOf(subj(x.subject_id)), ...notesOf(x.id).filter(a => a.kind === 'text').map(a => a.text)].some(v => norm(v).includes(k));
}

/** ติ๊กส่งแล้ว: ปุ่มเด้งเขียว + สั่นเบา ๆ แล้วการ์ดค่อย ๆ หายไปท้ายบอร์ด (ให้รู้สึกว่า "ได้ส่งจริง") */
async function toggleDone(x, el) {
  if (x.status === 'done') {
    const prev = { status: 'done', completed_at: x.completed_at || null };
    flip = x.id;
    await app.store.patchTask(x.id, { status: 'todo' });
    toast(tr`ย้ายกลับเป็นยังไม่ส่ง`, { label: tr`เลิกทำ`, run: () => app.store.patchTask(x.id, prev) });
    return;
  }
  try { navigator.vibrate?.(14); } catch {}
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // ตราปั๊ม "ส่งแล้ว" กระแทกลงบนกระดาษ → การ์ดค่อยจาง แล้วค่อยบันทึก (การ์ดใบใหม่ที่วาดตามมาเล่นป้ายเด้งต่อ ดู .just-done)
  if (el && !reduce) {
    el.querySelector('.kl-media')?.append(h('span.kl-stamp', { 'aria-hidden': 'true' }, h('span', { html: ic('check') }), tr`ส่งแล้ว`));
    el.classList.add('is-ticking'); await new Promise(r => setTimeout(r, 640));
  }
  flip = x.id;
  await finish(x.id);
}

/** การ์ดไม่มีรูป: ทรงคงที่ต่องาน (จัตุรัส · 4:5 · 3:4 · 2:3) ให้บอร์ดดูหลากหลายแบบ Pinterest */
const SHAPES = [1, 1.25, 1.333, 1.5];
const shapeOf = id => { let n = 0; for (const ch of String(id)) n = (n * 31 + ch.charCodeAt(0)) >>> 0; return SHAPES[n % SHAPES.length]; };
const PIN_SHAPES = [1.08, 1.2, 1.3, 1.14];
/** วันที่เหลือถึงวันสอบ (-1 = ไม่ใช่สอบ / ส่งแล้ว / สอบไปแล้ว → ไม่นับถอยหลัง) */
const examLeft = (x, t) => x.type === 'exam' && x.status !== 'done' && x.due_date ? Math.max(-1, daysBetween(t, x.due_date)) : -1;
/** แตะการ์ด = เปิดหน้าของงานนั้นจริง ๆ (เจ้าของ: "กดเข้าไปก็คือสิ่งนั้นจริงๆ ไม่ใช่พาไปโน้ตตลอด") · จำตำแหน่งบอร์ดไว้ กลับมาที่เดิม */
function openTask(id) {
  const pg = document.getElementById('page');
  if (location.hash.startsWith('#/tasks')) { tv.y = pg?.scrollTop || 0; tv.back = true; }
  location.hash = '#/task/' + encodeURIComponent(id);
}
/** การ์ดงาน — มีรูปโน้ต = รูปเป็นหน้าการ์ด · ไม่มีรูป = การ์ดตัวหนังสือสีวิชา (ชื่องานอยู่ในการ์ดเลย) */
/** 0.57 การ์ดบนบอร์ดคลัง (เจ้าของเลือกแบบ "โน้ต" บนพื้นม่วงอ่อน · ภาพ v2 ใน mockups/)
 *  การ์ดรูป = รูปเปล่า มีแค่ป้ายวันส่งแบบเดิม · ใต้รูป: ชื่อ + วิชา (+ จำนวนโน้ต) + วงติ๊ก
 *  การ์ดข้อความ = 3 ระดับเท่านั้น: ป้ายวันส่ง → ชื่อ (หนา) → ตัวอย่างสั้น ≤3 บรรทัด (จาง) · สูตร/ศัพท์หลายบรรทัดสั้น โชว์ตามบรรทัด
 *  เจ้าของ: "ไม่อยากให้มีข้อมูลเยอะ จัดลำดับสายตา" → ติ๊ก หัวข้อ รูปในโน้ต ฯลฯ อยู่ข้างใน แตะการ์ดเพื่อดู */
// 0.72.2 ขนาดชื่อบนการ์ดตัวหนังสือ: ตามความยาว + คำอังกฤษ/ตัวเลขที่ยาวสุด (ภาษาไทยตัดคำเองได้ แต่ "Vocabulary" ตัวใหญ่เกินช่อง = ขาดกลางคำ)
const LADDER = ['xl', 'l', 'm', 's'];
export const titleFs = title => {
  const n = title.length, byLen = n <= 10 ? 0 : n <= 20 ? 1 : n <= 34 ? 2 : 3;
  const word = Math.max(0, ...(title.match(/[A-Za-z0-9.'’-]+/g) || []).map(w => w.length));
  return LADDER[Math.max(byLen, word >= 8 ? 3 : word >= 6 ? 2 : 0)];
};
const previewOf = (x, notes) => {
  const tx = notes.find(n => n.kind === 'text' && n.text?.trim())?.text || tidyLinks(x.description || '');
  const lines = tx.trim().split(/\n+/).map(l => l.trim()).filter(Boolean);
  const list = lines.length >= 2 && lines.slice(0, 3).every(l => l.length <= 28);
  return { text: list ? lines.slice(0, 3).join('\n') : lines.join(' ').slice(0, 140), list, n: list ? Math.min(3, lines.length) : Math.min(3, Math.ceil(lines.join(' ').length / 22)) };
};
function pinCard(x, t, first) {
  const s = subj(x.subject_id), ch = dueChip(x, t), done = x.status === 'done';
  const notes = notesOf(x.id), img = taskCover(x);
  const sname = nameOf(s) || tr`ไม่ระบุวิชา`;
  const chip = h('span.kl-chip.tn-' + ch.tone, ch.tone === 'done' ? [h('span', { html: ic('check') }), ch.text] : ch.text);
  let media;
  if (img) {
    const im = h('img', { src: img.src, alt: '', referrerpolicy: 'no-referrer', decoding: 'async', loading: first ? 'eager' : 'lazy' });
    media = h('span.kl-media.m-ph', { style: { aspectRatio: String(1 / (aspect.get(img.id) || 1.4)) } }, im, chip);
    im.onload = () => { im.classList.add('in'); const r = Math.min(1.75, Math.max(1.2, im.naturalHeight / im.naturalWidth || 0)); if (im.naturalWidth) aspect.set(img.id, r); if (im.naturalWidth && Math.abs(1 / (parseFloat(media.style.aspectRatio) || 9) - r) > .02) { /* 0.99.89 เทียบกับสัดส่วนที่ใบนี้ใช้อยู่ (บีบแล้ว) · เดิมรูปแนวนอนนับว่าเปลี่ยนทุกครั้ง = เรียงคลังใหม่ทุกครั้งที่โหลด */ media.style.aspectRatio = String(1 / aspect.get(img.id)); relayout(); } };
    if (im.complete) im.classList.add('in');
    im.onerror = () => { if (img.file) return coverGone(img); const full = img.full; if (full && !im.src.endsWith(full)) im.src = full; }; // 0.80.2 รูปย่อเปิดไม่ได้ = ใช้รูปเต็ม
    if (img.note) media.dataset.note = img.id;
  } else {
    const pv = previewOf(x, notes), tl = Math.min(3, Math.ceil(x.title.length / 13));
    // 0.58 การ์ดทรงตั้งแบบพิน Pinterest (เจ้าของ: "การ์ดเราก็เท่าเดิม อยากได้แบบเขาเลย") · สูงต่างกันตามงาน ไม่เตี้ยแบนอีก
    const sh = PIN_SHAPES[Math.round(shapeOf(x.id) * 7) % PIN_SHAPES.length] + (pv.n > 1 ? .18 : pv.text ? .1 : 0);
    const fs = titleFs(x.title);
    media = h('span.kl-media.m-note', { 'data-lines': tl * 23 + (pv.text ? pv.n * 21 + 6 : 0), 'data-shape': sh, style: { aspectRatio: String(1 / sh) } }, chip,
      h('span.kl-ntitle.fs-' + fs, x.title), pv.text ? h('span.kl-nprev' + (pv.list ? '.list' : ''), pv.text) : '');
  }
  const nn = img ? notes.filter(n => n.kind === 'text' && n.text?.trim()).length : 0;
  const open = () => openTask(x.id);
  const el = h('div.kl-card.kl-pin' + (done ? '.is-done' : '') + (x.id === flip ? (done ? '.just-done' : '.just-undone') : ''), { 'data-id': x.id, 'data-fk': 'k' + x.id, 'data-tone': ch.tone });
  const chk = h('button.kl-chk' + (done ? '.is-on' : ''), { type: 'button', 'aria-pressed': String(done),
    'aria-label': done ? tr`${x.title} ส่งแล้ว (แตะเพื่อย้อนกลับ)` : tr`ส่ง ${x.title} แล้ว`, html: ic('check'), onclick: e => { e.stopPropagation(); toggleDone(x, el); } });
  // 0.68 การ์ดแบบพินของ 0.58 (ป้ายบนการ์ด · ชื่อใต้รูป) + ปักหมุด · เมนู ⋯ · กดค้างแล้วลากจัดลำดับ ของ 0.57.14–18
  const pinned = !!x.pinned_at && !done;
  if (pinned) el.classList.add('is-pin');
  el.append(h('button.kl-open', { type: 'button', onclick: open, 'aria-label': `${x.title} · ${ch.text}${pinned ? tr` · ปักหมุดไว้` : ''}${nn ? tr` · โน้ต ${nn}` : ''}` }, media),
    h('div.kl-pcap', h('button.kl-pmeta', { type: 'button', onclick: open, tabindex: '-1', 'aria-hidden': 'true' },
      h('b.kl-t', pinned ? h('span.kl-pinned', { html: ic('pin') }) : '', img ? x.title : sname), img ? h('small', sname, nn ? h('span.kl-nt', h('i', { html: ic('edit') }), String(nn)) : '') : ''),
      h('button.kl-more', { type: 'button', 'aria-label': tr`เมนูของ ${x.title}`, 'aria-haspopup': 'menu', html: ic('more'), onclick: () => cardMenu(x.id) }), chk));
  el.dataset.grp = done ? 'done' : pinned ? 'pin' : 'todo';
  el.classList.add('lp');
  return el;
}
function adCard(a) {
  const c = a.color || '#3b4a6b';
  return h('div.kl-card.kl-ad', { 'data-ad': a.id },
    h('a.kl-open', { href: a.url, target: '_blank', rel: 'sponsored noopener noreferrer', 'aria-label': tr`โฆษณา · ${a.brand} · ${a.title}` },
      h('span.kl-media.m-ad', { style: { '--c': c } }, a.img ? h('img.in', { src: a.img, alt: '', loading: 'lazy', decoding: 'async' }) : '', h('span.kl-chip.kl-adtag', tr`ประชาสัมพันธ์`),
        h('span.kl-adcta', a.cta || tr`ดูเพิ่มเติม`, h('i', { html: ic('right') }))),
      h('span.kl-cap', h('b', a.title), h('small.kl-adby', h('i.kl-adav', { style: { background: c } }, (a.brand || '?').slice(0, 1)), a.brand))));
}
/** ประกาศของแอปเป็นการ์ดในบอร์ด (0.58 · เดิมเป็นสไลด์ใหญ่บนสุด) */
function promoCard(p) {
  return h('div.kl-card.kl-pin.kl-promo', { 'data-promo': p.id },
    h('button.kl-open', { type: 'button', onclick: p.go, 'aria-label': tr`ประกาศ · ${p.title}` },
      h('span.kl-media.m-ph.m-promo', { style: { aspectRatio: String(1 / 1.45) } }, h('img.in', { src: p.img, alt: '', loading: 'lazy', decoding: 'async' }))),
    h('div.kl-pcap', h('button.kl-pmeta', { type: 'button', onclick: p.go, tabindex: '-1', 'aria-hidden': 'true' }, h('b.kl-t', p.title), h('small', p.from))));
}
/** ปุ่ม ＋ ในคลัง: เขียนโน้ตยาว · พิมพ์งาน · ถ่ายรูป */
function createMenu() {
  openModal({ title: tr`สร้างในคลัง`, body: h('div.pills.col',
    h('button.pill', { onclick: async () => { closeModal(); const [x] = await app.store.addTasks([{ title: tr`โน้ตใหม่`, due_date: null, source: 'text', draft_key: 'note-' + Date.now() }]); if (x) openNoteEditor(x.id, null, { fresh: true }); }, html: ic('edit') + tr`เขียนโน้ต` }),
    h('button.pill', { onclick: () => { closeModal(); addTask('text'); }, html: ic('text') + tr`พิมพ์งาน` }),
    h('button.pill', { onclick: () => { closeModal(); addTask('camera'); }, html: ic('camera') + tr`ถ่ายรูปงาน` })) });
}
const estH = (el, w) => {
  if (el.classList.contains('kl-ad')) return w * 1.2 + 52;
  const m = el.querySelector('.kl-media');
  if (m.classList.contains('m-promo')) return w * 1.45 + 46;
  if (m.classList.contains('m-ph')) return w * (aspect.get(m.dataset.note) || 1.4) + 46;
  if (m.classList.contains('m-note')) return w * (+m.dataset.shape || 1.4) + 46;
  return w * (+m.dataset.shape || 1.25) + 38; // + เม็ดชื่อวิชาใต้ภาพ (0.53.8 สูงขึ้นจาก 30)
};
let layoutT = 0, lastCols = [], drawTok = 0;
let vw = innerWidth; addEventListener('resize', () => { vw = innerWidth; }); // 0.99.86 จำไว้: อ่าน innerWidth ระหว่างวาด = บังคับคำนวณทั้งหน้า (แตะแท็บคลังช้าลงเกือบเท่าตัว)
const colW = () => (Math.min(vw, 560) - 10 - 4) / 2;
let lastScroll = 0; addEventListener('scroll', () => { lastScroll = performance.now(); }, { capture: true, passive: true });
/** 0.99.89 รูปเพิ่งโหลด รู้สัดส่วนจริง → รอเลื่อนหยุดก่อน แล้วเรียงเฉพาะใบใต้จอ · ใบที่เห็นหรือผ่านไปแล้วอยู่ที่เดิม (เดิมเรียงทั้งคลังระหว่างนิ้วเลื่อน = หน่วงและการ์ดกระโดด) */
function relayout() {
  clearTimeout(layoutT);
  layoutT = setTimeout(() => { if (performance.now() - lastScroll < 180) return relayout(); lastCols.forEach(settleBelow); }, 120);
}
function settleBelow(cols) {
  if (!cols.isConnected || dragging) return;
  const edge = innerHeight + 60, w = colW(), seen = [...cols.querySelectorAll('.kl-card')].filter(c => c.getBoundingClientRect().top < edge);
  if (!seen.length) return place(cols);
  const from = Math.max(...seen.map(c => +c.dataset.k)) + 1;
  cols._tall = [...cols.children].map(col => [...col.children].reduce((n, c) => n + (c.dataset.k < from ? (c.offsetHeight || estH(c, w)) + 10 : 0), 0));
  place(cols, from);
}
/* ── 0.57.18 เจ้าของ: "ให้เลื่อนงานได้ด้วยการกดค้างแล้วลาก" ──
   กดค้าง = การ์ดยกขึ้น → ลาก = จัดลำดับ · ปล่อยโดยไม่ลาก = เมนูลัด (แบบไอคอนบนหน้าจอมือถือ) · คลิกขวา = เมนู
   ลากได้ในกลุ่มเดียวกัน (ยังไม่ส่งรวมใบปักหมุด · ส่งแล้ว) · ลำดับเก็บในค่าตั้ง board_order → ซิงก์ทุกเครื่อง */
let fullOrder = { todo: [], done: [] };
let dragging = null, stale = false; // กำลังลากอยู่ = ซิงก์/ข้อมูลใหม่รอก่อน วางเสร็จแล้วค่อยวาดหน้าใหม่ (ไม่งั้นการ์ดหลุดมือ)
const grpKey = g => g === 'done' ? 'done' : 'todo';
const saved = () => { const o = S().prefs.board_order; return o && typeof o === 'object' ? o : {}; };
const saveOrder = (key, ids) => app.store.setPref('board_order', { ...saved(), [key]: ids.slice(0, 600) });
const pinsIn = cols => [...cols.querySelectorAll('.kl-pin')].sort((a, b) => a.dataset.k - b.dataset.k);
const grpIds = g => pinsIn(document).filter(c => c.dataset.grp === g).map(c => c.dataset.id);
/** เมนูของการ์ด + เลื่อนขึ้น/ลงทีละใบ (ทำอย่างเดียวกับการลาก สำหรับคนที่ลากไม่ถนัด) */
function cardMenu(id) {
  const el = document.querySelector(`.kl-pin[data-id="${CSS.escape(id)}"]`), ids = el ? grpIds(el.dataset.grp) : [], at = ids.indexOf(id);
  const step = d => () => { const key = grpKey(el.dataset.grp); return saveOrder(key, mergeOrder(fullOrder[key], moveId(ids, id, at + d))); };
  taskMenu(id, [at > 0 && ['up', tr`เลื่อนขึ้น`, step(-1)], at >= 0 && at < ids.length - 1 && ['down', tr`เลื่อนลง`, step(1)]].filter(Boolean), el?.querySelector('.kl-more'));
}
function boardDrag(cols) {
  let s = null, timer = 0, raf = 0;
  const page = () => document.getElementById('page');
  const stop = () => { clearTimeout(timer); cancelAnimationFrame(raf); timer = raf = 0; };
  const start = (el, x, y, wait) => { stop(); s = { el, x, y, lx: x, ly: y, up: false, moved: false, last: null, busy: 0 }; timer = setTimeout(lift, wait); };
  const lift = () => {
    if (!s?.el.isConnected) { s = null; return; }
    const r = s.el.getBoundingClientRect(), g = s.el.cloneNode(true);
    s.up = true; s.first = pinsIn(cols).map(c => c.dataset.id).join(); navigator.vibrate?.(12); getSelection?.()?.removeAllRanges();
    g.removeAttribute('data-id'); g.setAttribute('aria-hidden', 'true'); g.inert = true; g.className += ' kl-ghost'; g.style.width = r.width + 'px'; g.style.height = r.height + 'px';
    cols.parentNode.append(g); const z = g.getBoundingClientRect(); // กล่องแม่อาจขยับได้ → วัดแล้วชดเชย ให้ลอยตรงการ์ดเดิมพอดี
    s.ghost = g; s.ox = r.left - z.left; s.oy = r.top - z.top; cols.classList.remove('enter', 'swap'); cols.classList.add('moving'); s.el.classList.add('kl-slot'); dragging = cols;
    float(); raf = requestAnimationFrame(edge);
    if (!calm()) g.animate([{ scale: '.97', boxShadow: '0 0 0 0 rgba(10,108,241,0), 0 2px 6px -2px rgba(11,27,77,.2)' }, { scale: '1.02', offset: .6 }, { scale: '1' }], { duration: 280, easing: 'cubic-bezier(.2,.8,.2,1)' }); // 0.57.30 ยกขึ้นจากบอร์ด: ยุบนิด → ลอย + เงาโตตาม
  };
  // 0.57.24 การ์ดเอียงตามแรงลาก (ลากเร็ว = เอียงมาก ไม่เกิน 8°) หยุดมือ = ตั้งตรง
  const float = () => { s.ghost.style.transform = `translate(${s.ox + s.lx - s.x}px, ${s.oy + s.ly - s.y}px) rotate(${(s.tilt || 0).toFixed(2)}deg) scale(1.03)`; };
  /** ใกล้ขอบบน/ล่าง = เลื่อนหน้าให้เอง */
  const edge = () => {
    if (!s?.up) return;
    if (!calm()) { const t = Math.max(-8, Math.min(8, (s.vx || 0) * 14)); s.vx = (s.vx || 0) * .86; s.tilt = (s.tilt || 0) + (t - (s.tilt || 0)) * .18; float(); }
    const p = page(), v = s.ly < 110 ? -(110 - s.ly) / 7 : s.ly > innerHeight - 150 ? (s.ly - innerHeight + 150) / 7 : 0;
    if (v && s.moved) { p.scrollTop += Math.max(-16, Math.min(16, v)); hit(); }
    raf = requestAnimationFrame(edge);
  };
  const move = (x, y) => {
    if (!s) return;
    const now = performance.now(); if (s.mt && now > s.mt) s.vx = (s.vx || 0) * .6 + (x - s.lx) / (now - s.mt) * .4; s.mt = now;
    s.lx = x; s.ly = y;
    if (!s.up) { if (Math.hypot(x - s.x, y - s.y) > 10) { stop(); s = null; } return; } // ขยับก่อนยก = เลื่อนหน้า
    if (!s.el.isConnected) return end(true);
    if (Math.hypot(x - s.x, y - s.y) > 8) s.moved = true;
    float(); if (s.moved) hit();
  };
  /** การ์ดในกลุ่มเดียวกันที่อยู่ใต้นิ้ว (หรือใกล้สุด) → สลับที่ แล้วใบอื่นไหลหลบ */
  const hit = () => {
    const all = pinsIn(cols), mine = grpKey(s.el.dataset.grp), same = all.filter(c => grpKey(c.dataset.grp) === mine);
    s.over = all.some(c => { if (grpKey(c.dataset.grp) === mine) return false; const r = c.getBoundingClientRect(); return s.lx > r.left && s.lx < r.right && s.ly > r.top && s.ly < r.bottom; });
    if (performance.now() < s.busy) return;
    let best = null, d0 = 90;
    for (const c of same) { const r = c.getBoundingClientRect(), d = Math.hypot(Math.max(r.left - s.lx, 0, s.lx - r.right), Math.max(r.top - s.ly, 0, s.ly - r.bottom)); if (d < d0) { d0 = d; best = c; if (!d) break; } }
    if (!best || best === s.el) { if (best) s.last = null; return; }
    if (best === s.last) return; // เพิ่งสลับกับใบนี้ (การ์ดสูงไม่เท่ากัน นิ้วยังอยู่บนใบเดิม) → ไม่สลับกลับไปกลับมา
    s.last = best; s.busy = performance.now() + 190;
    const was = new Map(all.map(c => [c, c.getBoundingClientRect()])), ks = same.map(c => c.dataset.k);
    const next = moveId(same, s.el, same.indexOf(best)); next.forEach((c, i) => { c.dataset.k = ks[i]; });
    place(cols); navigator.vibrate?.(4);
    if (!calm()) for (const c of all) { const a = was.get(c), b = c.getBoundingClientRect(), dx = a.left - b.left, dy = a.top - b.top; if (dx || dy) c.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.2,.8,.2,1)' }); }
  };
  const end = cancel => {
    const d = s; s = null; stop(); if (!d?.up) return false;
    const clean = () => { dragging = null; d.ghost.remove(); d.el.classList.remove('kl-slot'); cols.classList.remove('moving'); };
    if (cancel) { clean(); stale = false; app.refresh(); return true; }
    const key = grpKey(d.el.dataset.grp), changed = d.moved && pinsIn(cols).map(c => c.dataset.id).join() !== d.first;
    // 0.90 ข้ามเส้นปักหมุดได้: ลากใบปักหมุดลงต่ำกว่าใบธรรมดา = เลิกปัก · ลากใบธรรมดาขึ้นเหนือใบที่ปัก = ปัก (เดิมสลับกันไม่ได้ ปักไว้ใบเดียว = ลากแล้วเหมือนค้าง)
    const flip = () => { const q = pinsIn(cols).filter(c => grpKey(c.dataset.grp) === 'todo'), i = q.indexOf(d.el); return d.el.dataset.grp === 'pin' ? (q.slice(0, i).some(c => c.dataset.grp === 'todo') ? false : null) : d.el.dataset.grp === 'todo' && q.slice(i + 1).some(c => c.dataset.grp === 'pin') ? true : null; };
    const done = async () => {
      const id = d.el.dataset.id, order = pinsIn(cols).filter(c => grpKey(c.dataset.grp) === key).map(c => c.dataset.id), pin = changed ? flip() : null, was = task(id)?.pinned_at || null, old = saved();
      if (pin !== null) { d.ghost.remove(); d.el.classList.remove('kl-slot'); try { await app.store.patchTask(id, { pinned_at: pin ? new Date().toISOString() : null }); toast(pin ? tr`ปักหมุดแล้ว` : tr`เลิกปักหมุดแล้ว`, { label: tr`เลิกทำ`, run: async () => { await app.store.patchTask(id, { pinned_at: was }); await app.store.setPref('board_order', old); } }); } catch { toast(tr`ย้ายไม่สำเร็จ ลองอีกครั้ง`); } } // ยังไม่ปล่อย dragging = หน้ายังไม่วาดใหม่ จนลำดับครบ
      clean();
      if (changed) saveOrder(key, mergeOrder(fullOrder[key], order)); else if (!d.moved) cardMenu(id);
      if (d.over && pin === null) toast(key === 'done' ? tr`แตะปุ่มติ๊กที่การ์ด เพื่อย้ายกลับไปยังไม่ส่ง` : tr`แตะปุ่มติ๊กที่การ์ด เพื่อย้ายไปส่งแล้ว`);
      if (stale && !changed) app.refresh(); stale = false;
    };
    if (!d.moved || calm()) { done(); return true; }
    const r = d.el.getBoundingClientRect(), z = d.ghost.getBoundingClientRect(); // ร่อนลงช่องก่อน แล้วค่อยบันทึก
    const a = d.ghost.animate([{ transform: d.ghost.style.transform }, { transform: `translate(${d.ox + d.lx - d.x + r.left - z.left}px, ${d.oy + d.ly - d.y + r.top - z.top}px)` }], { duration: 170, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' });
    let once = false; const fin = () => { if (!once) { once = true; done(); } }; a.onfinish = fin; setTimeout(fin, 260);
    return true;
  };
  const cardAt = t => t.closest?.('.kl-chk, .kl-more') ? null : t.closest?.('.kl-pin');
  // นิ้ว: touch event ล้วน (การ์ดย้ายคอลัมน์ระหว่างลาก pointer event จะหลุด) · กันหน้าเลื่อนเฉพาะตอนยกการ์ดแล้ว
  cols.addEventListener('touchstart', e => { const el = cardAt(e.target); if (e.touches.length !== 1 || !el) { if (s) end(true); return; } start(el, e.touches[0].clientX, e.touches[0].clientY, 360); }, { passive: true });
  cols.addEventListener('touchmove', e => { if (s?.up) { e.preventDefault(); e.stopPropagation(); } move(e.touches[0].clientX, e.touches[0].clientY); }, { passive: false });
  cols.addEventListener('touchend', e => { if (end(false)) e.preventDefault(); }, { passive: false }); // ไม่ให้กลายเป็นแตะเปิดงาน/แตะโดนเมนูที่เพิ่งเปิด
  cols.addEventListener('touchcancel', () => end(true));
  // เมาส์: กดค้างแล้วลาก · คลิกขวา = เมนู
  cols.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse' || e.button) return;
    const el = cardAt(e.target); if (!el) return;
    start(el, e.clientX, e.clientY, 240);
    const mv = ev => move(ev.clientX, ev.clientY), key = ev => { if (ev.key === 'Escape' && s?.up) off(true); };
    const eat = ev => { ev.preventDefault(); ev.stopPropagation(); };
    const off = cancel => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('keydown', key, true);
      if (end(cancel)) { addEventListener('click', eat, true); setTimeout(() => removeEventListener('click', eat, true), 60); } };
    const up = () => off(false);
    addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('keydown', key, true);
  });
  cols.addEventListener('dragstart', e => e.preventDefault());
  cols.addEventListener('contextmenu', e => { const el = e.target.closest('.kl-pin'); if (!el) return; e.preventDefault(); if (!s) cardMenu(el.dataset.id); });
}
/** 0.99.86 ใส่การ์ดใหม่ลงคอลัมน์ที่คาดไว้เลย (ความสูงประมาณ) แล้วให้ place วัดจริงและย้ายเฉพาะใบที่ผิด · เดิมลงคอลัมน์ซ้ายทั้งหมดก่อนแล้วย้าย = คำนวณหน้าสองรอบทุกชุด */
function seat(cols, cards) {
  const w = colW(); let [hl, hr] = cols._tall || [0, 0];
  for (const c of cards) { const e = estH(c, w) + 10, left = hl <= hr; left ? hl += e : hr += e; cols.children[left ? 0 : 1].append(c); }
}
/** วางทีละใบลงคอลัมน์ที่เตี้ยกว่า → ลำดับอ่านจากบนลงล่าง ซ้าย-ขวา ยังเรียงตามวันส่ง */
function place(cols, from = 0) { // from = ใบแรกที่เพิ่งเติม: ใบก่อนหน้าวางไว้แล้ว ไม่ต้องวัดซ้ำ
  if (!cols?.isConnected) return;
  const cards = [...cols.querySelectorAll('.kl-card')].filter(c => c.dataset.k >= from).sort((a, b) => a.dataset.k - b.dataset.k), [l, r] = cols.children, w = colW();
  let [hl, hr] = from && cols._tall || [0, 0];
  const tall = new Map(cards.map(c => [c, c.offsetHeight || estH(c, w)])); // 0.57.18 ความสูงจริง (อ่านรวดเดียวก่อนย้าย) → สองคอลัมน์เสมอกัน ลากแล้วการ์ดไม่กระโดด
  const L = from ? [...l.children].filter(c => !tall.has(c)) : [], R = from ? [...r.children].filter(c => !tall.has(c)) : [];
  for (const c of cards) { const e = tall.get(c) + 10; if (hl <= hr) { L.push(c); hl += e; } else { R.push(c); hr += e; } }
  cols._tall = [hl, hr];
  // 0.97 ย้ายเฉพาะใบที่อยู่ผิดที่ · เดิมถอดแล้วใส่ใหม่ทุกใบทุกรอบ = จัดหน้าใหม่ทั้งคลัง
  for (const [col, want] of [[l, L], [r, R]]) want.forEach((c, i) => { if (col.children[i] !== c) col.insertBefore(c, col.children[i] || null); });
}
/* ── บนสุด: แถบค้นหา + สไลด์ประกาศ (ของแอปเอง · โฆษณาจริงแทรกได้) · ล่าง: แท็บ + ชิปวิชา + บอร์ด 2 คอลัมน์ การ์ดสูงไม่เท่ากัน ── */
const PROMOS = [
  { id: 'room', from: tr`จาก SABAii`, title: tr`ชวนเพื่อน มาทำการบ้าน`, cta: tr`ไปที่ห้อง`, img: 'assets/promo/app-room.webp', color: '#4C6FFF', go: () => { location.hash = '#/room'; } },
  { id: 'shoot', from: tr`จาก SABAii`, title: tr`ถ่ายกระดาน ตั้งเตือนได้`, cta: tr`ถ่ายเลย`, img: 'assets/promo/app-shoot.webp', color: '#2BB97E', go: () => addTask('camera') },
  { id: 'notify', from: tr`จาก SABAii`, title: tr`เปิดแจ้งเตือน ก่อนวันส่ง`, cta: tr`ตั้งค่า`, img: 'assets/promo/app-notify.webp', color: '#FF8A4C', go: () => { location.hash = '#/me'; } },
  { id: 'book', from: tr`จาก SABAii`, title: tr`สมุดโน้ต ทุกวิชา`, cta: tr`เปิดสมุด`, img: 'assets/promo/app-book.webp', color: '#A35CFF', go: () => { location.hash = '#/notebook'; } },
];

/* ── 0.70 คลัง = ศูนย์กลาง (เจ้าของ: "มันเป็นเหมือนศูนย์กลางอะ" + ภาพหน้าค้นหาของ Pinterest/Dime · mockups/sabaii-klang-center.jpg)
   ปกใหญ่เต็มกว้าง (ของจาก SABAii: ฟีเจอร์ใหม่/วิธีใช้ · ช่องโฆษณาในอนาคต) มีช่องค้นลอยบนปก → กล่องประตูทุกแหล่ง (ของฉัน · ทุกห้อง · แตะห้อง = ไปหน้าห้อง)
   → แถวละแหล่งแบบ "ไอเดียสำหรับคุณ" (รูปสูง 4 ใบติดกัน · แหล่งที่มีของใหม่ล่าสุดขึ้นก่อน) → บอร์ดเดิม "ของที่จดไว้ทั้งหมด" */
const COVERS = [
  { kick: tr`ใหม่ในห้อง`, title: tr`สตอรี่งานจากเพื่อน`, img: 'friends', n: 2, go: () => { location.hash = '#/room'; } },
  { kick: tr`วิธีใช้`, title: tr`ถ่ายกระดาน ตั้งเตือนได้`, img: 'snap', n: 3, go: () => addTask('camera') },
  { kick: tr`วิธีใช้`, title: tr`เขียนโน้ตยาว เก็บไว้ในคลัง`, img: 'write', n: 3, go: () => createMenu() },
  { kick: tr`วิธีใช้`, title: tr`เปิดแจ้งเตือน ก่อนวันส่ง`, img: 'remind', n: 3, go: () => { location.hash = '#/me'; } },
  { kick: tr`ชวนเพื่อน`, title: tr`ชวนทั้งห้องมาจดด้วยกัน`, img: 'invite', n: 2, go: () => { location.hash = '#/room'; } },
];
// 0.99.72 แต่ละใบมีรูปของตัวเอง 2–3 รูปที่ตรงกับข้อความ วันละรูป (เดิมรูปเดียวตลอด · เจ้าของ: "เห็นรูปพวกนี้มาจนเบื่อแล้ว") · เพิ่มรูป = วางไฟล์ <img>-<ลำดับ>.webp + แก้ n + LAZY ใน sw.js
const coverImg = c => { const d = new Date(), day = Math.floor((d - d.getTimezoneOffset() * 6e4) / 864e5); return `assets/klang/${c.img}-${day % c.n + 1}.webp`; };
let coverAt = 0, coverTimer = 0, coverStill = false;
// 0.99.7 แตะหรือเลือกปกแล้ว = หยุดเลื่อนเองจนกว่าจะออกจากคลัง (เดิมเลือกภาพไว้ก็เลื่อนหนี) · อยู่นอก cover() เพราะปกวาดใหม่ทุกครั้งที่ข้อมูลเปลี่ยน
addEventListener('hashchange', () => { if (!/^#\/?tasks/.test(location.hash)) coverStill = false; });
// ห้องโหลดเสร็จ (เปิดแอปมาที่คลังเลย) → วาดแถวห้องใหม่ · ยกเว้นตอนพิมพ์ค้นหาอยู่
app.onRoomData = () => { if (/^#\/?rooms$/.test(location.hash)) return app.refresh(); if (/^#\/?tasks/.test(location.hash) && !tv.sopen && !tv.q && document.querySelector('.hb')) app.refresh(); };
function cover() {
  const slides = COVERS.map((c, i) => h('button.hb-slide', { type: 'button', onclick: c.go, 'aria-label': `${c.kick} · ${c.title}`, style: { backgroundImage: `url(${coverImg(c)})` } },
    h('span.hb-ct', h('small', c.kick), h('b', c.title))));
  const track = h('div.hb-track', slides), dots = h('div.hb-dots', { role: 'group', 'aria-label': tr`เลือกภาพ` }, COVERS.map((c, i) => h('button' + (i === coverAt ? '.on' : ''), { type: 'button', 'aria-label': tr`ภาพที่ ${i + 1}: ${c.title}`, 'aria-current': String(i === coverAt), onclick: () => go(i) }, h('i')))); // 0.86 กดจุดเลื่อนไปภาพนั้น (เดิมเป็นแค่รูป)
  const go = (i, smooth = true) => { coverAt = (i + COVERS.length) % COVERS.length; track.scrollTo({ left: coverAt * track.clientWidth, behavior: smooth && !calm() ? 'smooth' : 'auto' }); };
  track.addEventListener('scroll', () => { const i = Math.round(track.scrollLeft / Math.max(1, track.clientWidth)); if (i !== coverAt) { coverAt = i; [...dots.children].forEach((d, j) => { d.classList.toggle('on', j === i); d.setAttribute('aria-current', String(j === i)); }); } }, { passive: true });
  clearInterval(coverTimer);
  coverTimer = setInterval(() => { if (!track.isConnected) return clearInterval(coverTimer); if (document.hidden || coverStill || calm()) return; go(coverAt + 1); }, 5000);
  requestAnimationFrame(() => go(coverAt, false));
  const search = h('div.hb-search', h('button.hb-sq', { type: 'button', onclick: () => { tv.sopen = true; app.refresh(); requestAnimationFrame(() => document.getElementById('kl-q')?.focus()); } },
    h('span', { html: ic('search') }), tr`ค้นหาในคลัง`), h('button.hb-plus', { type: 'button', 'aria-label': tr`สร้างใหม่`, html: ic('plus'), onclick: createMenu }));
  const box = h('section.hb-cover', { 'aria-label': tr`จาก SABAii` }, track, search, dots);
  for (const ev of ['pointerdown', 'focusin']) box.addEventListener(ev, () => { coverStill = true; }, { passive: true });
  return box;
}
const toBoard = () => document.getElementById('kl-all')?.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth' });
const ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>';
/** 0.80.2 รูปย่อในแถว "ที่ฉันจด": ลองรูปย่อก่อน เปิดไม่ได้ = ลองรูปเต็ม · ไม่ได้ทั้งคู่ = การ์ดชื่องาน (เดิมเป็นช่องดำว่าง) */
function cellPhoto(el, srcs, text) {
  const list = [...new Set(srcs.filter(Boolean))];
  const next = i => {
    if (i >= list.length) { if (el.isConnected) el.replaceWith(text()); else el.dataset.bad = '1'; return; }
    const im = new Image(); im.decoding = 'async';
    im.onload = () => { if (im.naturalWidth) el.style.backgroundImage = `url("${list[i]}")`; else next(i + 1); };
    im.onerror = () => next(i + 1);
    im.src = list[i];
  };
  el.style.backgroundImage = `url("${list[0]}")`; next(0);
  return el;
}
function hubTop(all) {
  const rooms = hubRooms(), name = S().prefs.display_name || tr`ฉัน`;
  const doors = [h('button.hb-door', { type: 'button', onclick: toBoard }, withPhoto(h('span.hb-dic.me', name.slice(0, 1))), h('span', tr`ของฉัน`)),
    classroomDoor()].filter(Boolean);
  // 0.99.67 วงกลมไม่เกิน 6 (2 แถว) · ห้องเยอะกว่านั้น อันสุดท้าย = "+จำนวนที่เหลือ" ไปหน้ารวมทุกห้อง (เพิ่มห้องอยู่ในหน้านั้น)
  const free = 6 - doors.length - 1, more = rooms.length > free;
  for (const r of rooms.slice(0, free)) doors.push(h('button.hb-door', { type: 'button', onclick: () => { location.hash = '#/room/' + r.id; } }, hubLogo(r.room, 'span.rlogo.hb-dic'), h('span', r.name)));
  if (more) doors.push(h('button.hb-door', { type: 'button', id: 'hb-all', 'aria-label': tr`ห้องทั้งหมด · ${rooms.length}`, onclick: () => { location.hash = '#/rooms'; } }, h('span.hb-dic.add', '+' + (rooms.length - free)), h('span', tr`ดูทั้งหมด`)));
  else doors.push(h('button.hb-door', { type: 'button', onclick: () => { if (rooms.length) addRoomSheet(); else location.hash = '#/room'; } }, h('span.hb-dic.add', { html: ic('plus') }), h('span', rooms.length ? tr`ห้องใหม่` : tr`เข้าห้อง`)));
  // แถวละแหล่ง: ที่ฉันจด + ห้องละแถว (ต้องมีอย่างน้อย 2 ชิ้น) · เรียงตามของใหม่ล่าสุด
  const stamp = x => Date.parse(x.created_at || '') || 0;
  const last = pick => all.filter(pick).sort((a, b) => stamp(b) - stamp(a)).slice(0, 4);
  const mine = last(x => !x.gc), given = last(x => x.gc);
  const rows = [];
  const cell = x => {
    const img = taskCover(x), open = () => openTask(x.id);
    const note = [tidyLinks(x.description || ''), ...notesOf(x.id).filter(n => n.kind === 'text').map(n => n.text)].map(v => String(v || '').trim()).filter(Boolean).join('\n');
    // 0.88 การ์ดข้อความ = ชื่อ + เนื้อโน้ต (เดิมเห็นแค่ชื่อ) · ยังไม่มีโน้ต = แตะแล้วเขียนได้เลย
    const text = () => h('button.hb-cell.t' + (note ? '.nt' : '.wr') + (titleFs(x.title) === 's' ? '.sm' : ''), { type: 'button', onclick: note || img ? open : () => openNoteEditor(x.id), 'aria-label': note ? `${x.title} · ${note.slice(0, 80)}` : tr`เขียนโน้ต ${x.title}` }, h('span', x.title), note ? h('p', note) : h('em', { html: ic('edit') + (notesOf(x.id).some(n => n.kind === 'page') ? tr`ดูลายมือ` : trc('card', 'เขียนโน้ต')) }));
    return img ? cellPhoto(h('button.hb-cell', { type: 'button', onclick: open, 'aria-label': x.title }), [img.src, img.full], text) : text();
  };
  if (mine.length >= 2) rows.push({ at: stamp(mine[0]), kick: tr`ที่ฉันจด`, name: tr`ล่าสุด`, more: toBoard, cells: mine.map(cell) });
  if (given.length >= 2) rows.push({ at: stamp(given[0]), kick: tr`จาก Classroom`, name: tr`ครูเพิ่งสั่ง`, more: goClassroom, cells: given.map(cell) });
  for (const r of rooms) if (r.cards.length >= 2) rows.push({ at: r.at, kick: tr`จากห้อง`, name: r.name, more: () => { location.hash = '#/room/' + r.id; }, cells: r.cards.slice(0, 4).map(c => {
    const open = () => { location.hash = `#/room/${r.id}/talk/${c.id}`; };
    return c.photo ? hubPhoto(h('button.hb-cell', { type: 'button', onclick: open, 'aria-label': c.title }), c.photo) : h('button.hb-cell.t' + (c.note ? '.nt' : '') + (titleFs(c.title) === 's' ? '.sm' : ''), { type: 'button', onclick: open }, h('span', c.title), c.note ? h('p', c.note) : '');
  }) });
  rows.sort((a, b) => b.at - a.at);
  return h('div.hb', cover(), h('nav.hb-doors', { 'aria-label': tr`แหล่งของที่จด` }, doors),
    rows.slice(0, 4).map(rw => h('section.hb-row',
      h('div.hb-rh', h('button.hb-rt', { type: 'button', onclick: rw.more }, h('small', rw.kick), h('b', rw.name)), h('button.hb-more', { type: 'button', 'aria-label': tr`ดูทั้งหมด · ${rw.name}`, html: ARROW, onclick: rw.more })),
      h('div.hb-strip', { style: { '--n': rw.cells.length } }, rw.cells))));
}
export function tasksView(root) {
  if (dragging?.isConnected && root.contains(dragging)) { stale = true; return; }
  const t = today(), all = live(), k = norm(tv.q).trim();
  const unsent = all.filter(x => x.status !== 'done'), sent = all.filter(x => x.status === 'done');
  const late = count(unsent, x => groupOf(x, t) === 'late');
  const FILTERS = [['all', tr`ทั้งหมด`, all.length], ['todo', tr`ยังไม่ส่ง`, unsent.length], ...(late ? [['late', tr`เลยกำหนด`, late]] : []), ['done', tr`ส่งแล้ว`, sent.length]];
  if (app.klTab) { tv.filter = app.klTab; tv.subj = tv.q = ''; tv.sopen = false; app.klTab = null; } // มาจากลิงก์ "เลยกำหนด" บนหน้าแรก
  if (tv.filter === 'late' && !late) tv.filter = 'all'; // เคลียร์หมดแล้ว แท็บหายไป
  const fIdx = Math.max(0, FILTERS.findIndex(f => f[0] === tv.filter));
  const subs = [...new Map(all.map(x => subj(x.subject_id)).filter(s => s.id).map(s => [s.id, s])).values()];
  if (tv.subj && !subs.some(s => s.id === tv.subj)) tv.subj = '';

  // 0.57.18 ลำดับเต็มก่อนกรอง: ตามวันส่ง แล้วทับด้วยที่ผู้ใช้จัดเอง (แยก ยังไม่ส่ง/ส่งแล้ว) · ปักหมุดอยู่บนสุดเสมอ
  const RANK = { today: 0, tomorrow: 1, late: 2, week: 3, later: 4, none: 5, done: 6 };
  const man = saved();
  const base = [...all].sort((p, q2) => RANK[groupOf(p, t)] - RANK[groupOf(q2, t)] || (p.status === 'done' ? String(q2.completed_at || q2.updated_at).localeCompare(String(p.completed_at || p.updated_at)) : groupOf(p, t) === 'late' ? dueSortKey(q2) - dueSortKey(p) : dueSortKey(p) - dueSortKey(q2)));
  const idsOf = done => applyOrder(base.filter(x => (x.status === 'done') === done).map(x => x.id), man[done ? 'done' : 'todo']);
  fullOrder = { todo: idsOf(false), done: idsOf(true) };
  const seq = new Map([...fullOrder.todo, ...fullOrder.done].map((id, i) => [id, i])), unpin = x => x.pinned_at && x.status !== 'done' ? 0 : 1;
  const mine = tv.filter !== 'done' && man.todo?.length || tv.filter !== 'todo' && man.done?.length;

  let list = all.filter(x => (!tv.subj || x.subject_id === tv.subj) && matches(x, k));
  // 0.99.25 เลยกำหนดเกิน 24 ชม. ออกจากบอร์ดเอง → เหลือในแท็บ "เลยกำหนด" (ค้นหายังเจอ)
  const inTab = x => tv.filter === 'late' ? groupOf(x, t) === 'late' : tv.filter === 'done' ? x.status === 'done' : (tv.filter === 'all' || x.status !== 'done') && (!!k || !isExpired(x));
  const gone = list.some(x => isExpired(x)); list = list.filter(inTab);
  // ยังไม่ส่งก่อน (เลยกำหนด → วันนี้ → พรุ่งนี้ → … → ไม่มีกำหนด) · ส่งแล้วท้ายสุด
  list.sort((p, q2) => unpin(p) - unpin(q2) || seq.get(p.id) - seq.get(q2.id));

  // 0.58 เจ้าของ: "ลายตา ไม่รู้จะโฟกัสอะไร" แล้ว "การ์ดห้ามทิ้งช่องว่าง ต้องเต็ม" (แบบ Pinterest)
  //   → บอร์ดเดียวต่อกันไม่มีหัวหมวด ไม่มีแถบคั่น · ลำดับ = ใกล้ส่ง (วันนี้/พรุ่งนี้) → เลยกำหนด (เพิ่งเลยก่อน = ยังตามทัน) → ถัดไป → ส่งแล้ว
  //   ประกาศของแอปเป็นการ์ดใบหนึ่งในบอร์ด (เดิมเป็นสไลด์ใหญ่ด้านบน)
  const cols = h('div.kl-cols' + (!root.querySelector('.kl-wrap') ? '.enter' : reflow ? '.enter.swap' : ''), h('div.kl-col'), h('div.kl-col'));
  // 0.53.65 เล่นท่าเข้าเฉพาะการ์ดจอแรก (10 ใบแรก) · ใบที่อยู่นอกจอไม่เล่น (มองไม่เห็นอยู่แล้ว) — เดิมทุกใบเล่นพร้อมกัน งานเยอะ = เปิดหน้าคลังช้า
  const items = withAds(list), tok = ++drawTok;
  // 0.70 ประกาศของแอปย้ายขึ้นปกใหญ่ด้านบน (เจ้าของ: ปกนำเสนอของจาก SABAii) · บอร์ดมีแต่ของที่จด
  const mk = (it, i) => { const c = it.promo ? promoCard(it.promo) : it.ad ? adCard(it.ad) : pinCard(it.x, t, i < 4); c.dataset.k = i; if (i < 10) c.style.setProperty('--i', i); else c.classList.add('kl-still'); return c; };
  // 0.53.65 เพิ่งแตะเข้าหน้าคลัง (ไม่ใช่กลับจากหน้างาน/ข้อมูลเปลี่ยน) = วาด 12 ใบแรกก่อน (เต็มจอแล้ว) · ที่เหลือทยอยต่อทีละ 24 ใบหลังจอขึ้น
  //   เดิมสร้าง + จัดหน้าการ์ดทุกใบก่อนจอขึ้น งานร้อยกว่างาน = แตะแล้วค้างเกือบวินาที
  // 0.97 จอมือถือบอร์ดอยู่ใต้ปกกับแถววิชา (เลยจอแรกไปแล้ว) → 6 ใบพอ ที่เหลือรอท่าเข้าหน้าจบก่อน
  const phone = vw < 700, firstN = !root.querySelector('.kl-wrap') && !tv.back && items.length > 16 ? (phone ? 6 : 12) : items.length;
  seat(cols, items.slice(0, firstN).map(mk));
  boardDrag(cols);
  lastCols = [cols]; reflow = false; flip = '';

  const q = h('input', { id: 'kl-q', type: 'search', placeholder: tr`ค้นหาในคลัง`, value: tv.q, enterkeyhint: 'search', 'aria-label': tr`ค้นหาในคลัง`,
    oninput: e => { tv.q = e.target.value; clearTimeout(q._t); q._t = setTimeout(() => { app.refresh(); const el = document.getElementById('kl-q'); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }, 160); } });
  // 0.58 หัวแบบ Pinterest: แถวเดียว ชื่อหน้า + ค้นหา + ＋ · แตะค้นหาค่อยมีช่องพิมพ์
  const searching = tv.sopen || !!tv.q;
  const bar = searching
    ? h('header.kl-sbar', h('label.kl-sfield', h('span', { html: ic('search') }), q,
        tv.q ? h('button.kl-sclear', { type: 'button', 'aria-label': tr`ล้างคำค้น`, html: ic('close'), onclick: () => { tv.q = ''; app.refresh(); } }) : ''),
      h('button.kl-scancel', { type: 'button', onclick: () => { tv.q = ''; tv.sopen = false; app.refresh(); } }, tr`ยกเลิก`))
    : hubTop(all);

  // 0.58 แถวเดียวบนสุด (เจ้าของวง "ด้านบนไม่สวย"): สถานะ + วิชา เป็นแท็บตัวหนังสือแถวเดียวกัน ขีดเส้นใต้อันที่เลือก · ไม่มีกล่อง ไม่มีตัวเลข ไม่มีไล่สี
  const tabs = [...FILTERS.map(([key, label]) => ({ on: !tv.subj && tv.filter === key, label, go: () => { tv.filter = key; tv.subj = ''; } })),
    ...subs.map(s2 => ({ on: tv.subj === s2.id, label: nameOf(s2), go: () => { tv.subj = s2.id; tv.filter = 'all'; } }))];
  put(root, h('div.kl-wrap.kb', { 'data-art': 'pin' }, h('h1.kl-h1', tr`คลัง`), bar, // 0.99.8 หัวข้อหลักของหน้า (มองไม่เห็น · โปรแกรมอ่านจอใช้กระโดด)
    searching ? '' : h('h2.hb-allh', { id: 'kl-all' }, tr`ของที่จดไว้ทั้งหมด`),
    h('nav.kl-tabs', { 'aria-label': tr`กรองงาน` }, tabs.map(tb => h('button', { type: 'button', 'aria-pressed': String(tb.on),
      onclick: e => { chipScroll = e.currentTarget.parentElement.scrollLeft; if (!tb.on) { reflow = true; tb.go(); keepTab(); app.refresh(); } } }, tb.label))),
    k ? h('p.kl-found', tr`เจอ ${list.length} งาน สำหรับ “${tv.q.trim()}”`) : '',
    mine && list.length ? h('div.kl-mine', h('span', tr`เรียงตามที่คุณจัดไว้`), h('button', { type: 'button', onclick: () => {
      const was = S().prefs.board_order; app.store.setPref('board_order', null);
      toast(tr`กลับไปเรียงตามวันส่งแล้ว`, { label: tr`เลิกทำ`, run: () => app.store.setPref('board_order', was) });
    } }, tr`เรียงตามวันส่ง`)) : '',
    list.length ? h('section.kl-board', { 'data-fbox': 'kl', 'aria-label': mine ? tr`งานเรียงตามที่คุณจัดไว้` : tr`งานเรียงตามวันส่ง` }, cols)
      : !all.length
        ? emptyCard(tr`คลังยังว่าง`, visibleSubjects(), [['camera', tr`ถ่ายรูป`, () => addTask('camera')], ['edit', tr`พิมพ์`, () => addTask('text')]], async () => { await app.store.addSamples(); toast(tr`ใส่งานตัวอย่าง 6 งานแล้ว ลบได้ที่ หน้าฉัน › ตั้งค่า`); })
        : h('div.kl-none', h('b', k ? tr`ไม่เจองานที่มีคำนี้` : tv.filter === 'done' ? tr`ยังไม่มีงานที่ส่งแล้ว` : gone ? tr`เหลือแต่งานที่เลยกำหนด` : tr`ไม่มีงานค้างเลย`), h('small', k ? tr`ลองคำอื่น หรือชื่อวิชา` : tv.filter === 'done' ? tr`ส่งงานแล้วกดติ๊ก ✓ ที่การ์ด` : gone ? tr`ดูได้ที่แท็บ เลยกำหนด` : tr`ส่งครบทุกงานแล้ว`))));
  lastF = fIdx;
  const tabBox = root.querySelector('.kl-tabs'); if (tabBox && chipScroll) tabBox.scrollLeft = chipScroll; // 0.64 แถบใหม่เริ่มที่ 0 อยู่แล้ว · ไม่ตั้ง = ไม่บังคับคำนวณหน้ากลางคัน
  requestAnimationFrame(() => { { const b = tabBox?.querySelector('[aria-pressed="true"]'); if (b) { const L = b.offsetLeft, R = L + b.offsetWidth; if (L < tabBox.scrollLeft) tabBox.scrollLeft = L - 8; else if (R > tabBox.scrollLeft + tabBox.clientWidth) tabBox.scrollLeft = R - tabBox.clientWidth + 8; } } /* 0.70 เลื่อนแค่แถบแท็บ (scrollIntoView ดึงทั้งหน้าลงมาที่แท็บ ซึ่งตอนนี้อยู่ใต้ปก) */ lastCols.forEach(c => place(c)); if (tv.back) { tv.back = false; root.scrollTop = tv.y; } });
  let i = firstN;
  const more = () => {
    if (tok !== drawTok || !cols.isConnected) return; // วาดหน้าใหม่ไปแล้ว / ออกจากหน้า = เลิก
    const from = i; i = Math.min(items.length, i + (phone ? 3 : 6)); seat(cols, items.slice(from, i).map((it, j) => mk(it, from + j))); // 0.97 ทีละ 6 ใบต่อเฟรม (เดิม 24) เครื่องช้าไม่ค้าง · 0.99.89 มือถือทีละ 3
    place(cols, from);
    if (i < items.length) requestAnimationFrame(() => setTimeout(more, 0));
  };
  if (i < items.length) requestAnimationFrame(() => setTimeout(more, phone && !calm() ? 320 : 0));
}
const subjExists = id => !!id && S().subjects.some(s => s.id === id);

/* ── หน้างาน (0.49.1) แบบเปิดพินใน Pinterest: ภาพใหญ่ → วันส่ง · ชื่องาน · วิชา → รายละเอียด/โน้ต → ส่งแล้ว / แก้ไข → งานวิชาเดียวกัน ── */
export function taskView(root, id) {
  const back = h('button.kp-back', { type: 'button', 'aria-label': tr`กลับคลัง`, html: ic('back'), onclick: () => { if (tv.back) history.back(); else location.hash = '#/tasks'; } });
  const x = S().tasks.find(k => k.id === id && isLive(k));
  // 0.61 หน้างานใช้ภาษาเดียวกับบอร์ดคลัง (พื้นม่วงอ่อน · การ์ดโน้ตขาว · พินด้านล่าง) แทนกระดาษเส้นติดเทป
  const wrap = (...kids) => h('div.kl-wrap.kp.kb', { 'data-art': 'pin' }, ...kids);
  if (!x && app.leaving === id && root.querySelector('.kp')) return; // เพิ่งกดลบจากหน้านี้ กำลังกลับคลัง
  if (!x) return put(root, wrap(h('div.kp-top', back), h('div.kl-none', h('b', tr`ไม่เจองานนี้`), h('small', tr`อาจถูกลบไปแล้ว`))));
  const t = today(), s = subj(x.subject_id), c = s.color || '#69778F', ch = dueChip(x, t), done = x.status === 'done';
  const notes = notesOf(x.id), photos = notes.filter(n => n.kind === 'image' && n.blob), texts = notes.filter(n => n.kind === 'text' && n.text?.trim()).map(n => n.text.trim());
  const long = isLong(x), cv = taskCover(x);
  if (!long && x.description?.trim()) texts.unshift(x.description.trim());
  const shots = x.cover === 'none' ? [] : [...(cv ? [cv] : []), ...photos.filter(p => p.id !== cv?.id).map(p => ({ id: p.id, note: p, full: urlOf(p) }))]; // ปกมาก่อน แล้วรูปที่เหลือ
  const swap = h('button.kp-cover', { id: 'kp-cover', type: 'button', onclick: () => coverSheet(x.id) }, h('span', { html: ic('img') }), tr`เปลี่ยนปก`);

  let hero;
  if (shots.length) {
    const count = shots.length > 1 ? h('span.kp-count', `1/${shots.length}`) : '';
    const row = h('div.kp-photos', shots.map((p, i) => h('button.kp-ph', { type: 'button', 'aria-label': tr`ดูรูปที่ ${i + 1} เต็มจอ`, onclick: () => viewPhoto(p.full) },
      h('img', { src: p.full, alt: '', referrerpolicy: 'no-referrer', onerror: () => coverGone(p), decoding: 'async', style: { aspectRatio: String(1 / (aspect.get(p.id) || 1.25)) }, onload: e => { const im = e.target; im.style.aspectRatio = `${im.naturalWidth} / ${im.naturalHeight}`; } }))));
    if (count) row.addEventListener('scroll', () => { count.textContent = `${Math.round(row.scrollLeft / row.clientWidth) + 1}/${shots.length}`; }, { passive: true });
    hero = h('div.kp-hero', row, count, swap);
  } else {
    const n = examLeft(x, t), fs = titleFs(x.title);
    hero = h('div.kp-hero', h('span.kl-media.m-note.kp-note' + (long ? '.brief' : ''),
      n >= 0 ? h('span.kp-cd', n === 0 ? tr`สอบวันนี้` : tr`อีก ${n} วันสอบ`) : '',
      h('span.kl-ntitle.fs-' + fs, x.title),
      !long && texts.length ? h('span.kp-ntext', texts.join('\n')) : ''), swap);
  }

  const d = x.due_date ? fromYMD(x.due_date) : null;
  const facts = [
    ['cal', d ? (dueVerb(x.type) + (isEn ? ' ' : 'วัน') + `${DOW_LONG[d.getDay()]} ${d.getDate()} ${MONTH_SHORT[d.getMonth()]}${x.due_time ? ' · ' + x.due_time + tr` น.` : ''}`).trim() : tr`ยังไม่กำหนดวันส่ง`],
    x.place ? ['pin', tr`ที่ ${/^\d/.test(x.place) ? tr`ห้อง ` : ''}${x.place}`] : null,
    TYPES[x.type] && x.type !== 'homework' ? ['grid', TYPES[x.type]] : null,
  ].filter(Boolean);

  const same = live().filter(k => k.id !== x.id && k.subject_id === x.subject_id && k.status !== 'done').sort((a, b) => dueSortKey(a) - dueSortKey(b)).slice(0, 8);
  const cols = h('div.kl-cols', h('div.kl-col'), h('div.kl-col'));
  same.forEach((k, i) => { const el = pinCard(k, t, false); el.dataset.k = i; cols.firstChild.append(el); });
  lastCols = [cols];

  put(root, wrap(
    h('div.kp-top', back, h('span.kp-tools', h('button.kp-edit', { id: 'kp-slip', type: 'button', onclick: () => slipTask(x.id) }, h('span', { html: ic('share') }), tr`แชร์`), h('button.kp-edit', { type: 'button', onclick: () => editTask(x.id) }, h('span', { html: ic('edit') }), tr`แก้ไข`))),
    hero,
    h('section.kp-info',
      h('div.kp-meta', h('span.kp-due.tn-' + ch.tone, ch.text), h('span.kp-subj', { style: { '--c': c } }, h('i', { html: subjIcon(s) }), nameOf(s) || tr`ไม่ระบุวิชา`)),
      h('h1.kp-title' + (shots.length ? '' : '.sr'), x.title), // งานไม่มีรูป: ชื่อตัวโตอยู่บนการ์ดแล้ว ไม่พิมพ์ซ้ำ (ยังอ่านได้ด้วยโปรแกรมอ่านจอ)
      h('ul.kp-facts', facts.map(([icn, txt]) => h('li', h('span', { html: ic(icn) }), txt))),
      long ? h('div.br', briefOf(x)) : '',
      classroomSource(x),
      !shots.length && photos.length ? h('div.kp-mine', { 'aria-label': tr`รูปของฉัน` }, photos.map((p, i) => h('button', { type: 'button', 'aria-label': tr`ดูรูปที่ ${i + 1} เต็มจอ`, onclick: () => viewPhoto(urlOf(p)) }, h('img', { src: urlOf(p, true), alt: '', decoding: 'async' })))) : '',
      (shots.length || long) && texts.length ? h('div.kp-notes', texts.map(tx => h('p', tx))) : '',
      h('div.kp-acts',
        h('button.kp-done' + (done ? '.is-on' : '') + (kpJust === x.id ? '.just' : ''), { type: 'button', onclick: async e => {
          const btn = e.currentTarget; if (btn.classList.contains('doing')) return;
          if (done) { kpJust = ''; await app.store.patchTask(x.id, { status: 'todo' }); toast(tr`ย้ายกลับเป็นยังไม่ส่ง`); return; }
          // 0.53.72 เจ้าของ: "ทำอนิเมชั่นกดเสร็จงาน" → สีเขียวกวาดเต็มปุ่ม + ติ๊กวาดเส้น + จุดสีกระจาย แล้วค่อยบันทึก (หน้าวาดใหม่หลังบันทึก)
          try { navigator.vibrate?.(14); } catch {}
          btn.classList.add('doing'); btn.lastChild.textContent = tr`ส่งแล้ว!`;
          btn.append(h('span.kp-burst', { 'aria-hidden': 'true' }, Array.from({ length: 12 }, (_, i) => h('i', { style: { '--a': (i * 30 + 8) + 'deg', '--d': (42 + (i % 3) * 14) + 'px', '--k': ['#12805C', '#0A6CF1', '#FFC21A'][i % 3] } }))));
          await new Promise(r => setTimeout(r, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 560));
          kpJust = x.id; setTimeout(() => { if (kpJust === x.id) kpJust = ''; }, 1500); await finish(x.id);
        } }, h('span', { html: ic('check') }), document.createTextNode(done ? tr`ส่งแล้ว · แตะเพื่อย้อน` : tr`ส่งงานนี้แล้ว`)),
        h('button.kp-add', { type: 'button', 'aria-label': tr`เพิ่มรูปหรือโน้ต`, onclick: () => addNote(x.id, 'pick'), html: ic('camera') }))),
    same.length ? h('section.kp-more', h('h2', nameOf(s) ? tr`งานวิชา${nameOf(s)}ที่ยังไม่ส่ง` : tr`งานที่ยังไม่ส่ง`), h('div.kl-board', cols)) : ''));
  requestAnimationFrame(() => lastCols.forEach(c => place(c)));
}

export function subjectView(root, id) {
  const sid = id === 'none' ? '' : id, s = sid ? subj(sid) : NONE;
  const list = live().filter(x => sid ? x.subject_id === sid : !subjExists(x.subject_id))
    .sort((a, b) => (a.status === 'done') - (b.status === 'done') || dueSortKey(a) - dueSortKey(b));
  // 0.11: หน้าวิชา = สมุดของวิชา — หัววิชา + ตัวเลข · แท็บ "โน้ต" (ทุกหน้าของสมุด) / "งาน" (ของเดิม)
  const open = list.filter(x => x.status !== 'done');
  const book = sid ? subjectBook(sid) : null, nPages = book ? app.store.pagesOf(book.id).length : 0;
  const exam = open.filter(x => x.type === 'exam' && x.due_date && daysBetween(today(), x.due_date) >= 0).sort((a, b) => a.due_date.localeCompare(b.due_date))[0];
  const tab = sid ? (app.svTab || 'notes') : 'tasks';
  const setTab = k => { app.svTab = k; app.refresh(); };
  const exLabel = exam && (() => { const n = daysBetween(today(), exam.due_date); return n === 0 ? tr`วันนี้` : n === 1 ? tr`พรุ่งนี้` : tr`${n} วัน`; })();
  put(root,
    h('div.phead', h('button.iconbtn', { 'aria-label': tr`กลับสมุด`, html: ic('back'), onclick: () => { location.hash = '#/notebook'; } })),
    h('div.sv-hero', badge(s),
      h('div', h('small', sid ? tr`วิชา` : tr`งานที่ยังไม่ได้ระบุวิชา`), h('h1', subjText(s.name)))),
    h('div.sv-stats',
      sid ? h('span', h('b', odo('sv-p' + sid, nPages)), tr`หน้าโน้ต`) : '',
      h('span', h('b', odo('sv-o' + sid, open.length)), tr`งานค้าง`),
      exam ? h('span.ex', h('b', exLabel), exam.title) : ''),
    sid ? h('div.sv-tabs', { role: 'tablist' }, [['notes', tr`โน้ต${nPages ? ' ' + nPages : ''}`], ['tasks', tr`งาน${list.length ? ' ' + list.length : ''}`]].map(([k, l]) =>
      h('button', { type: 'button', role: 'tab', 'aria-selected': String(tab === k), onclick: () => setTab(k) }, l))) : '',
    tab === 'notes' ? notesPanel(sid) : h('div.board', list.map(t => h('article.tcard' + (t.status === 'done' ? '.done' : ''),
      h('div.top', h('div', h('b', t.title), h('small.muted.block', t.status === 'done' ? tr`เสร็จแล้ว` : dueLine(t))),
        h('button.iconbtn', { 'aria-label': tr`แก้ไข ${t.title}`, html: ic('edit'), onclick: () => editTask(t.id) })),
      h('div.strip', notesOf(t.id).map(a => miniOf(a)), t.status !== 'done' ? h('button.s-add', { 'aria-label': tr`เพิ่มโน้ต`, onclick: () => addNote(t.id, 'pick') }, '+') : ''),
      t.status !== 'done'
        ? h('div.row-actions', h('button', { onclick: () => app.openNotes(t.id) }, tr`เปิดโน้ตเต็มจอ`), h('button', { onclick: () => finish(t.id) }, tr`ทำเสร็จแล้ว`))
        : h('div.row-actions', h('button', { onclick: () => app.store.patchTask(t.id, { status: 'todo' }) }, tr`ยังไม่เสร็จ`)))),
      h('button.proj.new.slim', { onclick: () => addTask('text', sid ? nameOf(s) + ' ' : '') }, sid ? tr`+ เพิ่มงานวิชานี้` : tr`+ เพิ่มงาน`)),
  );
}
