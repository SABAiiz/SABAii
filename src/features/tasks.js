// หน้า "คลัง" (0.47) — แทนหน้า "งาน" เดิม · บอร์ด 2 คอลัมน์แบบ Pinterest ของ "งาน" ทุกชิ้น (รูปโน้ตจริงเป็นหน้าการ์ด)
// เจ้าของ: "กลัวไม่รู้ว่าส่งหรือยัง · เอาอันที่ยังไม่ส่งขึ้นก่อน · ให้วันส่งอยู่ด้านบน" → ยังไม่ส่งเรียงใกล้สุดก่อน แบ่งหมวด เลยกำหนด/วันนี้/พรุ่งนี้… · ส่งแล้วอยู่ท้าย (จางลง + ✓) · ติ๊กส่งได้จากมุมการ์ดเลย
// หน้าวิชา (subjectView) ยังอยู่ท้ายไฟล์เหมือนเดิม
import { h, ic, put, toast, nameOf, subjIcon, NONE, openModal, closeModal } from '../ui/kit.js';
import { openNoteEditor } from './noteedit.js';
import { fromYMD, daysBetween, dueSortKey, DOW_LONG, MONTH_SHORT } from '../domain/dates.js';
import { isLive, TYPES, dueGroup } from '../domain/tasks.js';
import { app, S, subj, today, dueLine, notesOf, urlOf } from './shared.js';
import { addTask, addNote, editTask, miniOf, viewPhoto } from './add.js';
import { finish } from './home.js';
import { notesPanel, subjectBook } from './sketch.js';
import { withAds, adList } from './ads.js';

const tv = { filter: 'all', subj: '', q: '', y: 0, back: false, lateOpen: false };
// 0.50.24 อนิเมชัน: reflow = เพิ่งกดชิปวิชา/ตัวกรอง → การ์ดชุดใหม่เด้งเข้าทีละใบ (ข้อมูลเปลี่ยนเฉย ๆ ไม่เล่น กันกระพริบ) · flip = งานที่เพิ่งติ๊ก/ย้อน → เล่นท่าจบบนการ์ดใบใหม่
let reflow = false, flip = '';
// 0.53.3 อนิเมชันแถบสถานะ + ชิปวิชา (เจ้าของวงสองแถวนี้ "สร้างอนิเมชั่นให้หน่อย"): ทั้งแถวสร้างใหม่ทุกครั้งที่กด
//   จึงจำ "ตำแหน่งเดิม" ไว้ แล้วเล่นจากเดิม → ใหม่ หลังวาดเสร็จ · เม็ดสถานะเลื่อนเด้ง · วงชิปไหลไปชิปใหม่ (ยืดตามความกว้าง)
let lastF = -1, chipPrev = null, chipScroll = 0;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** วงเลือกชิปวิชา: วางใต้ชิปที่เลือก · เพิ่งกดชิปอื่น = ไหลจากชิปเดิม · คงตำแหน่งเลื่อนแถวไว้ (เดิมเด้งกลับต้นแถวทุกครั้ง) */
function chipGlide(box) {
  const on = box.querySelector('.chip.on'); if (!on) { chipPrev = null; return; }
  box.scrollLeft = chipScroll;
  const to = { x: on.offsetLeft, w: on.offsetWidth }, ind = h('span.kl-chipind', { 'aria-hidden': 'true' });
  ind.style.cssText = `left:${to.x}px;top:${on.offsetTop}px;width:${to.w}px;height:${on.offsetHeight}px`;
  box.prepend(ind); box.classList.add('has-ind');
  if (chipPrev && chipPrev.x !== to.x && !calm()) {
    box.classList.add('glide');
    ind.animate([{ transform: `translateX(${chipPrev.x - to.x}px)`, width: `${chipPrev.w}px` }, { transform: 'none', width: `${to.w}px` }], { duration: 460, easing: 'cubic-bezier(.3,1.3,.45,1)' });
    on.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: 'smooth' });
  }
  chipPrev = to;
}
const live = () => S().tasks.filter(isLive);
const norm = x => String(x || '').toLowerCase();
const aspect = new Map(); // id โน้ต → สูง/กว้างของรูปจริง (รู้แล้วจัดคอลัมน์ใหม่ให้พอดี)

/** ป้ายวันส่งบนการ์ด + ชนิดสี (late แดงเข้ม · today แดง · soon เหลือง · later ขาว · none เทา · done เขียว) */
export function dueChip(x, t = today()) {
  if (x.status === 'done') return { tone: 'done', text: 'ส่งแล้ว' };
  if (!x.due_date) return { tone: 'none', text: 'ยังไม่กำหนดส่ง' };
  const n = daysBetween(t, x.due_date), d = fromYMD(x.due_date), pre = x.type === 'exam' ? 'สอบ' : 'ส่ง', time = x.due_time ? ' ' + x.due_time : '';
  if (n < 0) return { tone: 'late', text: `เลยมา ${-n} วัน` };
  if (n === 0) return { tone: 'today', text: `${pre}วันนี้${time}` };
  if (n === 1) return { tone: 'soon', text: `${pre}พรุ่งนี้${time}` };
  if (n < 7) return { tone: n <= 3 ? 'soon' : 'later', text: `${pre}วัน${DOW_LONG[d.getDay()]}${time}` };
  return { tone: 'later', text: `${pre} ${d.getDate()} ${MONTH_SHORT[d.getMonth()]}` };
}
/** หมวดของหน้า: ลำดับนี้ = ลำดับบนหน้าจอ (ยังไม่ส่งก่อน · ส่งแล้วท้ายสุด) */
const GROUPS = [
  { k: 'late', t: 'เลยกำหนด', s: 'ถ้าส่งไปแล้ว กดติ๊ก ✓ มุมการ์ดได้เลย' },
  { k: 'today', t: 'วันนี้' }, { k: 'tomorrow', t: 'พรุ่งนี้' },
  { k: 'week', t: 'สัปดาห์นี้' }, { k: 'later', t: 'หลังจากนี้' },
  { k: 'none', t: 'ยังไม่กำหนดวันส่ง' }, { k: 'done', t: 'ส่งแล้ว' },
];
/** 0.58 หมวดบนบอร์ด (รวมหมวดเล็กให้เหลือ 4 · ป้ายบนการ์ดบอกวันละเอียดอยู่แล้ว) · ใกล้ส่งขึ้นก่อน = สิ่งที่ต้องโฟกัสตอนนี้ */
const SECS = [
  { k: 'soon', t: 'ใกล้ส่ง', of: ['today', 'tomorrow'] },
  { k: 'late', t: 'เลยกำหนด', of: ['late'] },
  { k: 'next', t: 'ถัดไป', of: ['week', 'later', 'none'] },
  { k: 'done', t: 'ส่งแล้ว', of: ['done'] },
];
export function groupOf(x, t = today()) {
  if (x.status === 'done') return 'done';
  if (!x.due_date) return 'none';
  return dueGroup(x.due_date, t); // 0.53.68 "สัปดาห์นี้" = ถึงวันอาทิตย์นี้ (ไม่รวมจันทร์–พฤหัสหน้า)
}
const count = (list, f) => list.filter(f).length;

function matches(x, k) {
  if (!k) return true;
  return [x.title, nameOf(subj(x.subject_id)), ...notesOf(x.id).filter(a => a.kind === 'text').map(a => a.text)].some(v => norm(v).includes(k));
}

/** ติ๊กส่งแล้ว: ปุ่มเด้งเขียว + สั่นเบา ๆ แล้วการ์ดค่อย ๆ หายไปท้ายบอร์ด (ให้รู้สึกว่า "ได้ส่งจริง") */
async function toggleDone(x, el) {
  if (x.status === 'done') {
    const prev = { status: 'done', completed_at: x.completed_at || null };
    flip = x.id;
    await app.store.patchTask(x.id, { status: 'todo' });
    toast('ย้ายกลับเป็นยังไม่ส่ง', { label: 'เลิกทำ', run: () => app.store.patchTask(x.id, prev) });
    return;
  }
  try { navigator.vibrate?.(14); } catch {}
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // ตราปั๊ม "ส่งแล้ว" กระแทกลงบนกระดาษ → การ์ดค่อยจาง แล้วค่อยบันทึก (การ์ดใบใหม่ที่วาดตามมาเล่นป้ายเด้งต่อ ดู .just-done)
  if (el && !reduce) {
    el.querySelector('.kl-media')?.append(h('span.kl-stamp', { 'aria-hidden': 'true' }, h('span', { html: ic('check') }), 'ส่งแล้ว'));
    el.classList.add('is-ticking'); await new Promise(r => setTimeout(r, 640));
  }
  flip = x.id;
  await finish(x.id);
}

/** การ์ดไม่มีรูป: ทรงคงที่ต่องาน (จัตุรัส · 4:5 · 3:4 · 2:3) ให้บอร์ดดูหลากหลายแบบ Pinterest */
const SHAPES = [1, 1.25, 1.333, 1.5];
const shapeOf = id => { let n = 0; for (const ch of String(id)) n = (n * 31 + ch.charCodeAt(0)) >>> 0; return SHAPES[n % SHAPES.length]; };
const PIN_SHAPES = [1.08, 1.2, 1.3, 1.14];
const rotOf = id => ((shapeOf(id) * 7) % 5 - 2) * .6;
/** วันที่เหลือถึงวันสอบ (-1 = ไม่ใช่สอบ / ส่งแล้ว / สอบไปแล้ว → ไม่นับถอยหลัง) */
const examLeft = (x, t) => x.type === 'exam' && x.status !== 'done' && x.due_date ? Math.max(-1, daysBetween(t, x.due_date)) : -1;
/** แผ่นโน้ตลายมือ (การ์ด + หน้างาน) */
function sheet(x, t, lines) {
  const n = examLeft(x, t);
  return h('span.kl-sheet',
    n >= 0 ? h('span.kl-cd', n === 0 ? h('b', 'สอบวันนี้!') : [h('small', 'อีก'), h('b', String(n)), h('small', 'วันสอบ')]) : '',
    h('span.kl-ttl' + (x.title.length > 34 ? '.sm' : ''), x.title),
    lines.map(l => h('span.kl-quote', l)));
}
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
const previewOf = (x, notes) => {
  const tx = notes.find(n => n.kind === 'text' && n.text?.trim())?.text || x.description || '';
  const lines = tx.trim().split(/\n+/).map(l => l.trim()).filter(Boolean);
  const list = lines.length >= 2 && lines.slice(0, 3).every(l => l.length <= 28);
  return { text: list ? lines.slice(0, 3).join('\n') : lines.join(' ').slice(0, 140), list, n: list ? Math.min(3, lines.length) : Math.min(3, Math.ceil(lines.join(' ').length / 22)) };
};
function pinCard(x, t, first) {
  const s = subj(x.subject_id), ch = dueChip(x, t), done = x.status === 'done';
  const notes = notesOf(x.id), img = notes.find(n => n.kind === 'image' && n.blob);
  const sname = nameOf(s) || 'ไม่ระบุวิชา';
  const chip = h('span.kl-chip.tn-' + ch.tone, ch.tone === 'done' ? [h('span', { html: ic('check') }), ch.text] : ch.text);
  let media;
  if (img) {
    const im = h('img', { src: urlOf(img, true), alt: '', decoding: 'async', loading: first ? 'eager' : 'lazy' });
    media = h('span.kl-media.m-ph', { style: { aspectRatio: String(1 / (aspect.get(img.id) || 1.4)) } }, im, chip);
    im.onload = () => { im.classList.add('in'); const r = im.naturalHeight / im.naturalWidth; if (r && Math.abs((aspect.get(img.id) || 0) - r) > .02) { aspect.set(img.id, Math.min(1.75, Math.max(1.2, r))); media.style.aspectRatio = String(1 / aspect.get(img.id)); relayout(); } };
    if (im.complete) im.classList.add('in');
    media.dataset.note = img.id;
  } else {
    const pv = previewOf(x, notes), tl = Math.min(3, Math.ceil(x.title.length / 13));
    // 0.58 การ์ดทรงตั้งแบบพิน Pinterest (เจ้าของ: "การ์ดเราก็เท่าเดิม อยากได้แบบเขาเลย") · สูงต่างกันตามงาน ไม่เตี้ยแบนอีก
    const sh = PIN_SHAPES[Math.round(shapeOf(x.id) * 7) % PIN_SHAPES.length] + (pv.n > 1 ? .18 : pv.text ? .1 : 0);
    const fs = x.title.length <= 10 ? 'xl' : x.title.length <= 20 ? 'l' : x.title.length <= 34 ? 'm' : 's';
    media = h('span.kl-media.m-note', { 'data-lines': tl * 23 + (pv.text ? pv.n * 21 + 6 : 0), 'data-shape': sh, style: { aspectRatio: String(1 / sh) } }, chip,
      h('span.kl-ntitle.fs-' + fs, x.title), pv.text ? h('span.kl-nprev' + (pv.list ? '.list' : ''), pv.text) : '');
  }
  const nn = img ? notes.filter(n => n.kind === 'text' && n.text?.trim()).length : 0;
  const open = () => openTask(x.id);
  const el = h('div.kl-card.kl-pin' + (done ? '.is-done' : '') + (x.id === flip ? (done ? '.just-done' : '.just-undone') : ''), { 'data-id': x.id, 'data-tone': ch.tone });
  const chk = h('button.kl-chk' + (done ? '.is-on' : ''), { type: 'button', 'aria-pressed': String(done),
    'aria-label': done ? `${x.title} ส่งแล้ว (แตะเพื่อย้อนกลับ)` : `ส่ง ${x.title} แล้ว`, html: ic('check'), onclick: e => { e.stopPropagation(); toggleDone(x, el); } });
  el.append(h('button.kl-open', { type: 'button', onclick: open, 'aria-label': `${x.title} · ${ch.text}${nn ? ` · โน้ต ${nn}` : ''}` }, media),
    h('div.kl-pcap', h('button.kl-pmeta', { type: 'button', onclick: open, tabindex: '-1', 'aria-hidden': 'true' },
      h('b', img ? x.title : sname), img ? h('small', sname, nn ? h('span.kl-nt', h('i', { html: ic('edit') }), String(nn)) : '') : ''), chk));
  return el;
}
function card(x, t, first) {
  const s = subj(x.subject_id), c = s.color || '#69778F', ch = dueChip(x, t), done = x.status === 'done';
  const notes = notesOf(x.id), img = notes.find(n => n.kind === 'image' && n.blob), txt = notes.find(n => n.kind === 'text' && n.text?.trim());
  const chip = h('span.kl-chip.tn-' + ch.tone, ch.tone === 'done' ? [h('span', { html: ic('check') }), ch.text] : ch.text);
  const sname = nameOf(s) || 'ไม่ระบุวิชา', photos = notes.filter(n => n.kind === 'image').length;
  let media;
  if (img) {
    const im = h('img', { src: urlOf(img, true), alt: '', decoding: 'async', loading: first ? 'eager' : 'lazy' });
    media = h('span.kl-media.m-ph', { style: { aspectRatio: String(1 / (aspect.get(img.id) || 1.25)) } }, im, chip, photos > 1 ? h('span.kl-count', String(photos)) : '');
    im.onload = () => { im.classList.add('in'); const r = im.naturalHeight / im.naturalWidth; if (r && Math.abs((aspect.get(img.id) || 0) - r) > .02) { aspect.set(img.id, Math.min(1.75, Math.max(1.2, r))); media.style.aspectRatio = String(1 / aspect.get(img.id)); relayout(); } };
    if (im.complete) im.classList.add('in');
    media.dataset.note = img.id;
  } else {
    // 0.49.1 เจ้าของ "ชอบรูปมาก ๆ ไม่ชอบการ์ดข้อความ" → งานที่ไม่มีรูปก็เป็น "ภาพ" โน้ตลายมือ (กระดาษสมุด / โพสต์อิทบนโต๊ะ) ไม่ใช่กล่องตัวหนังสือ
    // นับถอยหลังเฉพาะสอบที่ยังมาไม่ถึง (สอบที่เลยแล้วเคยขึ้น "วันนี้" ตัวโต ขัดกับป้าย "เลยมา N วัน")
    const shp = shapeOf(x.id);
    media = h('span.kl-media.m-type' + (examLeft(x, t) >= 0 ? '.m-exam' : ''), { style: { '--c': c, '--rot': rotOf(x.id) + 'deg', aspectRatio: '1 / ' + shp }, 'data-shape': shp }, chip,
      sheet(x, t, txt ? [txt.text.trim().slice(0, 90)] : []));
  }
  const open = h('button.kl-open', { type: 'button', onclick: () => openTask(x.id), 'aria-label': `${x.title} · ${ch.text}` },
    media, h('span.kl-cap', img ? h('b', x.title) : '', h('small', { style: { '--c': c } }, h('i'), sname)));
  const el = h('div.kl-card' + (done ? '.is-done' : '') + (x.id === flip ? (done ? '.just-done' : '.just-undone') : ''), { 'data-id': x.id, 'data-tone': ch.tone });
  const late = ch.tone === 'late';
  const chk = h('button.kl-chk' + (done ? '.is-on' : '') + (late ? '.ask' : ''), { type: 'button', 'aria-pressed': String(done),
    'aria-label': done ? `${x.title} ส่งแล้ว (แตะเพื่อย้อนกลับ)` : `ส่ง ${x.title} แล้ว`,
    html: ic('check'), onclick: e => { e.stopPropagation(); toggleDone(x, el); } });
  el.append(open, chk);
  return el;
}

function adCard(a) {
  const c = a.color || '#3b4a6b';
  return h('div.kl-card.kl-ad', { 'data-ad': a.id },
    h('a.kl-open', { href: a.url, target: '_blank', rel: 'sponsored noopener noreferrer', 'aria-label': `โฆษณา · ${a.brand} · ${a.title}` },
      h('span.kl-media.m-ad', { style: { '--c': c } }, a.img ? h('img.in', { src: a.img, alt: '', loading: 'lazy', decoding: 'async' }) : '', h('span.kl-chip.kl-adtag', 'ประชาสัมพันธ์'),
        h('span.kl-adcta', a.cta || 'ดูเพิ่มเติม', h('i', { html: ic('right') }))),
      h('span.kl-cap', h('b', a.title), h('small.kl-adby', h('i.kl-adav', { style: { background: c } }, (a.brand || '?').slice(0, 1)), a.brand))));
}
/** ประกาศของแอปเป็นการ์ดในบอร์ด (0.58 · เดิมเป็นสไลด์ใหญ่บนสุด) */
function promoCard(p) {
  return h('div.kl-card.kl-pin.kl-promo', { 'data-promo': p.id },
    h('button.kl-open', { type: 'button', onclick: p.go, 'aria-label': `ประกาศ · ${p.title}` },
      h('span.kl-media.m-ph.m-promo', { style: { aspectRatio: String(1 / 1.45) } }, h('img.in', { src: p.img, alt: '', loading: 'lazy', decoding: 'async' }))),
    h('div.kl-pcap', h('button.kl-pmeta', { type: 'button', onclick: p.go, tabindex: '-1', 'aria-hidden': 'true' }, h('b', p.title), h('small', p.from))));
}
/** ปุ่ม ＋ ในคลัง: เขียนโน้ตยาว · พิมพ์งาน · ถ่ายรูป */
function createMenu() {
  openModal({ title: 'สร้างในคลัง', body: h('div.pills.col',
    h('button.pill', { onclick: async () => { closeModal(); const [x] = await app.store.addTasks([{ title: 'โน้ตใหม่', due_date: null, source: 'text', draft_key: 'note-' + Date.now() }]); if (x) openNoteEditor(x.id, null, { fresh: true }); }, html: ic('edit') + 'เขียนโน้ต' }),
    h('button.pill', { onclick: () => { closeModal(); addTask('text'); }, html: ic('text') + 'พิมพ์งาน' }),
    h('button.pill', { onclick: () => { closeModal(); addTask('camera'); }, html: ic('camera') + 'ถ่ายรูปงาน' })) });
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
function relayout() { clearTimeout(layoutT); layoutT = setTimeout(() => lastCols.forEach(place), 120); }
/** วางทีละใบลงคอลัมน์ที่เตี้ยกว่า → ลำดับอ่านจากบนลงล่าง ซ้าย-ขวา ยังเรียงตามวันส่ง */
function place(cols) {
  if (!cols?.isConnected || cols.classList.contains('kl-hrow')) return;
  const cards = [...cols.querySelectorAll('.kl-card')].sort((a, b) => a.dataset.k - b.dataset.k), [l, r] = cols.children, w = (Math.min(innerWidth, 560) - 10 - 4) / 2;
  let hl = 0, hr = 0;
  for (const c of cards) { const e = estH(c, w) + 6; if (hl <= hr) { l.append(c); hl += e; } else { r.append(c); hr += e; } }
}
/* ── บนสุด: แถบค้นหา + สไลด์ประกาศ (ของแอปเอง · โฆษณาจริงแทรกได้) · ล่าง: แท็บ + ชิปวิชา + บอร์ด 2 คอลัมน์ การ์ดสูงไม่เท่ากัน ── */
const PROMOS = [
  { id: 'room', from: 'จาก SABAii', title: 'ชวนเพื่อน มาทำการบ้าน', cta: 'ไปที่ห้อง', img: 'assets/promo/app-room.webp', color: '#4C6FFF', go: () => { location.hash = '#/room'; } },
  { id: 'shoot', from: 'จาก SABAii', title: 'ถ่ายกระดาน แอปเตือนให้', cta: 'ถ่ายเลย', img: 'assets/promo/app-shoot.webp', color: '#2BB97E', go: () => addTask('camera') },
  { id: 'notify', from: 'จาก SABAii', title: 'เปิดแจ้งเตือน ก่อนวันส่ง', cta: 'ตั้งค่า', img: 'assets/promo/app-notify.webp', color: '#FF8A4C', go: () => { location.hash = '#/me'; } },
  { id: 'book', from: 'จาก SABAii', title: 'สมุดโน้ต ทุกวิชา', cta: 'เปิดสมุด', img: 'assets/promo/app-book.webp', color: '#A35CFF', go: () => { location.hash = '#/notebook'; } },
];
function promoSlide(p) {
  const ext = !!p.url, attrs = ext ? { href: p.url, target: '_blank', rel: 'sponsored noopener noreferrer' } : { type: 'button', onclick: p.go };
  const tag = ext ? 'a' : 'button';
  return h('div.kl-slide' + (ext ? '.kl-slide-ad' : ''), { style: { '--c': p.color || '#3b4a6b' }, 'data-promo': p.id },
    h(tag + '.kl-slide-open', { ...attrs, 'aria-label': `${ext ? 'โฆษณา' : 'ประกาศ'} · ${p.title}` },
      p.img ? h('img', { src: p.img, alt: '', decoding: 'async', onerror: e => e.target.remove() }) : h('span.kl-slide-type', h('b', p.title))),
    h('div.kl-slide-bar', h('div', h('small', ext ? `ได้รับการสนับสนุนจาก ${p.brand}` : p.from), h('b', String(p.title).split(' ').flatMap((w, i) => [i ? ' ' : '', h('span.nw', w)]))),
      h(tag + '.kl-cta', { ...attrs }, p.cta || 'เยี่ยมชม')));
}
/* 0.49.2 สไลด์ประกาศเลื่อนเอง (เจ้าของ: "เลื่อนเองทุก 5 วิ ไปทางขวาตลอดไป")
   ต่อท้ายด้วยสำเนาสไลด์แรก → เลื่อนถึงสำเนาแล้วกระโดดกลับสไลด์แรกเงียบ ๆ = วนขวาไม่มีวันจบ
   นิ้วแตะอยู่ = หยุด · ปล่อยแล้วนับ 5 วิใหม่ · จุดที่เปิดอยู่ค่อย ๆ เติมเต็มใน 5 วิ (รู้ว่าอีกเดี๋ยวจะเลื่อน) · หน้าอัปเดตใหม่ = อยู่สไลด์เดิม */
const PAUSE = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="7" y="5" width="3.6" height="14" rx="1.2"/><rect x="13.4" y="5" width="3.6" height="14" rx="1.2"/></svg>';
const PLAY = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.6v12.8a1 1 0 0 0 1.5.86l10.2-6.4a1 1 0 0 0 0-1.72L9.5 4.74A1 1 0 0 0 8 5.6z"/></svg>';
const PROMO_MS = 5000;
let promoT = 0, promoAt = 0, promoPaused = false; // 0.50 กดหยุดแล้ว = หยุดจนกว่าจะปิดแอป (WCAG 2.2.2 ของที่เลื่อนเองต้องหยุดได้)
function promos() {
  clearTimeout(promoT);
  const list = [...PROMOS], paid = adList();
  paid.forEach((a, i) => list.splice(1 + i * 2, 0, { ...a, url: a.url }));
  const n = list.length, items = list.map(promoSlide);
  // 0.53.8 จุดบอกสไลด์ = ปุ่มจริง (เจ้าของ: "ให้เลื่อนหรือกดได้ · เด่นและใหญ่กว่านี้") แตะจุด = ไปสไลด์นั้น · ลากนิ้วบนแถวจุด = ไล่ดูทีละใบ
  const dots = h('div.kl-dots', { role: 'group', 'aria-label': 'เลือกประกาศ' }, list.map((p, k) => h('button', { type: 'button', 'aria-label': `ประกาศ ${k + 1} จาก ${n} · ${p.title}` }, h('i'))));
  const row = h('div.kl-slides', { role: 'region', 'aria-label': 'ประกาศ' }, items);
  if (n < 2) return h('section.kl-hero2', row);
  const twin = promoSlide(list[0]); twin.inert = true; twin.setAttribute('aria-hidden', 'true'); twin.dataset.promo += '-loop';
  row.append(twin);
  // 0.50 ผู้ใช้ตั้งเครื่องให้ลดการเคลื่อนไหว = ไม่เลื่อนเองเลย (ปัดดูเองได้) · คนทั่วไปยังเลื่อนเองทุก 5 วิตามที่เจ้าของสั่ง แต่มีปุ่มหยุด
  const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const auto = () => smooth && !promoPaused;
  const gap = () => parseFloat(getComputedStyle(row).columnGap) || 0;
  const step = () => (row.firstElementChild?.offsetWidth || row.clientWidth) + gap();
  const at = () => Math.round(row.scrollLeft / step());
  const jump = i => { row.style.scrollSnapType = 'none'; row.scrollLeft = i * step(); row.offsetWidth; row.style.scrollSnapType = ''; };
  const mark = i => { promoAt = i % n; [...dots.children].forEach((d, k) => { d.classList.remove('on'); d.removeAttribute('aria-current'); if (k === promoAt) { void d.offsetWidth; d.classList.add('on'); d.setAttribute('aria-current', 'true'); } }); };
  let held = false, endT = 0;
  const tick = () => {
    if (!row.isConnected) return;
    if (held || document.hidden) return schedule();
    row.scrollTo({ left: (at() + 1) * step(), behavior: smooth ? 'smooth' : 'auto' });
    schedule();
  };
  const schedule = () => { clearTimeout(promoT); if (auto()) promoT = setTimeout(tick, PROMO_MS); };
  const still = () => dots.classList.toggle('still', !auto());
  row.addEventListener('scroll', () => {
    const i = at() % n; if (i !== promoAt) mark(i);
    clearTimeout(endT); endT = setTimeout(() => { if (at() >= n) jump(at() - n); }, 140); // ถึงสำเนาแล้ว → กลับสไลด์แรก (ภาพเหมือนกันเป๊ะ มองไม่เห็นรอยต่อ)
  }, { passive: true });
  const hold = () => { held = true; dots.classList.add('hold'); clearTimeout(promoT); };
  const free = () => { if (!held) return; held = false; dots.classList.remove('hold'); mark(at() % n); schedule(); };
  row.addEventListener('pointerdown', hold); row.addEventListener('touchstart', hold, { passive: true });
  ['pointerup', 'pointercancel', 'touchend', 'touchcancel'].forEach(e => row.addEventListener(e, free, { passive: true }));
  row.addEventListener('focusin', hold); row.addEventListener('focusout', free); // ใช้คีย์บอร์ด/โปรแกรมอ่านจอ: กำลังอ่านสไลด์ไหน สไลด์นั้นไม่หนี
  // แตะจุด / ลากบนแถวจุด: จุดที่อยู่ใต้นิ้ว (ใกล้สุดตามแนวนอน) = สไลด์ที่จะไป · นับ 5 วิใหม่หลังปล่อย
  const go = (k, fast) => { if (k === at() % n && Math.abs(row.scrollLeft - k * step()) < 2) return; mark(k); if (fast) jump(k); else row.scrollTo({ left: k * step(), behavior: smooth ? 'smooth' : 'auto' }); }; // ลากไล่ = กระโดดทันทีตามนิ้ว · แตะ = เลื่อนนุ่ม
  const dotAt = x => { let best = 0, bd = Infinity; [...dots.children].forEach((d, k) => { const r = d.getBoundingClientRect(), dd = Math.abs(x - (r.left + r.width / 2)); if (dd < bd) { bd = dd; best = k; } }); return best; };
  let scrub = false;
  dots.addEventListener('pointerdown', e => { scrub = true; dots.setPointerCapture?.(e.pointerId); hold(); go(dotAt(e.clientX)); });
  dots.addEventListener('pointermove', e => { if (scrub) go(dotAt(e.clientX), true); });
  const endScrub = () => { if (!scrub) return; scrub = false; free(); };
  dots.addEventListener('pointerup', endScrub); dots.addEventListener('pointercancel', endScrub);
  dots.addEventListener('click', e => { const b = e.target.closest('button'); if (b && e.detail === 0) { go([...dots.children].indexOf(b)); schedule(); } }); // คีย์บอร์ด (Enter/Space ไม่มี pointer)
  const pauseBtn = smooth ? h('button.kl-pause', { type: 'button', onclick: () => {
    promoPaused = !promoPaused; paintPause(); still(); if (promoPaused) clearTimeout(promoT); else { mark(at() % n); schedule(); }
  } }) : '';
  const paintPause = () => { if (!pauseBtn) return; pauseBtn.setAttribute('aria-pressed', String(promoPaused)); pauseBtn.setAttribute('aria-label', promoPaused ? 'เลื่อนประกาศต่อ' : 'หยุดเลื่อนประกาศ'); pauseBtn.innerHTML = promoPaused ? PLAY : PAUSE; };
  paintPause(); still();
  requestAnimationFrame(() => {
    // ให้สไลด์สุดท้าย (สำเนา) ชิดซ้ายได้เหมือนใบอื่น → ระยะเว้นท้ายแถว
    const pl = parseFloat(getComputedStyle(row).paddingLeft) || 0;
    row.style.paddingRight = Math.max(pl, row.clientWidth - step() + gap() - pl) + 'px';
    jump(promoAt); mark(promoAt); schedule();
  });
  return h('section.kl-hero2', row, h('div.kl-dotrow', dots, pauseBtn));
}

export function tasksView(root) {
  const t = today(), all = live(), k = norm(tv.q).trim();
  const unsent = all.filter(x => x.status !== 'done'), sent = all.filter(x => x.status === 'done');
  const late = count(unsent, x => groupOf(x, t) === 'late');
  const FILTERS = [['all', 'ทั้งหมด', all.length], ['todo', 'ยังไม่ส่ง', unsent.length], ['done', 'ส่งแล้ว', sent.length]];
  const fIdx = Math.max(0, FILTERS.findIndex(f => f[0] === tv.filter));
  const subs = [...new Map(all.map(x => subj(x.subject_id)).filter(s => s.id).map(s => [s.id, s])).values()];
  if (tv.subj && !subs.some(s => s.id === tv.subj)) tv.subj = '';

  let list = all.filter(x => (!tv.subj || x.subject_id === tv.subj) && matches(x, k));
  list = list.filter(x => tv.filter === 'all' ? true : tv.filter === 'todo' ? x.status !== 'done' : x.status === 'done');
  // ยังไม่ส่งก่อน (เลยกำหนด → วันนี้ → พรุ่งนี้ → … → ไม่มีกำหนด) · ส่งแล้วท้ายสุด
  const order = GROUPS.map(g => g.k), rank = x => order.indexOf(groupOf(x, t));
  list.sort((p, q2) => rank(p) - rank(q2) || (p.status === 'done' ? String(q2.completed_at || q2.updated_at).localeCompare(String(p.completed_at || p.updated_at)) : dueSortKey(p) - dueSortKey(q2)));

  // 0.58 เจ้าของ: "ลายตา ไม่รู้จะโฟกัสอะไร" แล้ว "การ์ดห้ามทิ้งช่องว่าง ต้องเต็ม" (แบบ Pinterest)
  //   → บอร์ดเดียวต่อกันไม่มีหัวหมวด ไม่มีแถบคั่น · ลำดับ = ใกล้ส่ง (วันนี้/พรุ่งนี้) → เลยกำหนด (เพิ่งเลยก่อน = ยังตามทัน) → ถัดไป → ส่งแล้ว
  //   ประกาศของแอปเป็นการ์ดใบหนึ่งในบอร์ด (เดิมเป็นสไลด์ใหญ่ด้านบน)
  const RANK = { today: 0, tomorrow: 1, late: 2, week: 3, later: 4, none: 5, done: 6 };
  list.sort((p, q2) => RANK[groupOf(p, t)] - RANK[groupOf(q2, t)] || (groupOf(p, t) === 'late' ? dueSortKey(q2) - dueSortKey(p) : 0));
  const cols = h('div.kl-cols' + (!root.querySelector('.kl-wrap') ? '.enter' : reflow ? '.enter.swap' : ''), h('div.kl-col'), h('div.kl-col'));
  // 0.53.65 เล่นท่าเข้าเฉพาะการ์ดจอแรก (10 ใบแรก) · ใบที่อยู่นอกจอไม่เล่น (มองไม่เห็นอยู่แล้ว) — เดิมทุกใบเล่นพร้อมกัน งานเยอะ = เปิดหน้าคลังช้า
  const items = withAds(list), tok = ++drawTok;
  if (!k && list.length) PROMOS.forEach((pr, j) => { const at = 3 + j * 8; if (at <= items.length) items.splice(at, 0, { promo: pr }); });
  const mk = (it, i) => { const c = it.promo ? promoCard(it.promo) : it.ad ? adCard(it.ad) : pinCard(it.x, t, i < 4); c.dataset.k = i; if (i < 10) c.style.setProperty('--i', i); else c.classList.add('kl-still'); return c; };
  // 0.53.65 เพิ่งแตะเข้าหน้าคลัง (ไม่ใช่กลับจากหน้างาน/ข้อมูลเปลี่ยน) = วาด 12 ใบแรกก่อน (เต็มจอแล้ว) · ที่เหลือทยอยต่อทีละ 24 ใบหลังจอขึ้น
  //   เดิมสร้าง + จัดหน้าการ์ดทุกใบก่อนจอขึ้น งานร้อยกว่างาน = แตะแล้วค้างเกือบวินาที
  const firstN = !root.querySelector('.kl-wrap') && !tv.back && items.length > 16 ? 12 : items.length;
  items.slice(0, firstN).forEach((it, i) => cols.firstChild.append(mk(it, i)));
  lastCols = [cols]; reflow = false; flip = '';

  const q = h('input', { id: 'kl-q', type: 'search', placeholder: 'ค้นหาในคลัง', value: tv.q, enterkeyhint: 'search', 'aria-label': 'ค้นหาในคลัง',
    oninput: e => { tv.q = e.target.value; clearTimeout(q._t); q._t = setTimeout(() => { app.refresh(); const el = document.getElementById('kl-q'); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }, 160); } });
  // 0.58 หัวแบบ Pinterest: แถวเดียว ชื่อหน้า + ค้นหา + ＋ · แตะค้นหาค่อยมีช่องพิมพ์
  const searching = tv.sopen || !!tv.q;
  const bar = searching
    ? h('header.kl-sbar', h('label.kl-sfield', h('span', { html: ic('search') }), q,
        tv.q ? h('button.kl-sclear', { type: 'button', 'aria-label': 'ล้างคำค้น', html: ic('close'), onclick: () => { tv.q = ''; app.refresh(); } }) : ''),
      h('button.kl-scancel', { type: 'button', onclick: () => { tv.q = ''; tv.sopen = false; app.refresh(); } }, 'ยกเลิก'))
    : h('header.kl-sbar.kl-head', h('h1.kl-htitle', { 'aria-label': 'SABAii · คลัง' }, h('span', 'SABAii')),
      h('button.kl-hbtn', { type: 'button', 'aria-label': 'ค้นหาในคลัง', html: ic('search'), onclick: () => { tv.sopen = true; app.refresh(); requestAnimationFrame(() => document.getElementById('kl-q')?.focus()); } }),
      h('button.kl-hbtn', { type: 'button', 'aria-label': 'สร้างใหม่', html: ic('plus'), onclick: createMenu }));

  // 0.58 แถวเดียวบนสุด (เจ้าของวง "ด้านบนไม่สวย"): สถานะ + วิชา เป็นแท็บตัวหนังสือแถวเดียวกัน ขีดเส้นใต้อันที่เลือก · ไม่มีกล่อง ไม่มีตัวเลข ไม่มีไล่สี
  const tabs = [...FILTERS.map(([key, label]) => ({ on: !tv.subj && tv.filter === key, label, go: () => { tv.filter = key; tv.subj = ''; } })),
    ...subs.map(s2 => ({ on: tv.subj === s2.id, label: nameOf(s2), go: () => { tv.subj = s2.id; tv.filter = 'all'; } }))];
  put(root, h('div.kl-wrap.kb', { 'data-art': 'pin' }, bar,
    h('nav.kl-tabs', { 'aria-label': 'กรองงาน' }, tabs.map(tb => h('button', { type: 'button', 'aria-pressed': String(tb.on),
      onclick: e => { chipScroll = e.currentTarget.parentElement.scrollLeft; if (!tb.on) { reflow = true; tb.go(); app.refresh(); } } }, tb.label))),
    k ? h('p.kl-found', `เจอ ${list.length} งาน สำหรับ “${tv.q.trim()}”`) : '',
    list.length ? h('section.kl-board', { 'aria-label': 'งานเรียงตามวันส่ง' }, cols)
      : !all.length
        ? h('div.tk-empty', h('b', 'คลังยังว่าง'), h('small', 'ครูสั่งอะไร ถ่ายหรือจดไว้ตรงนี้ แอปเตือนก่อนส่งให้เอง'),
          h('div.row2', h('button.btn.primary', { onclick: () => addTask('camera') }, 'ถ่ายโน้ต'), h('button.btn.ghost', { onclick: () => addTask('text') }, 'พิมพ์'),
            h('button.btn.ghost', { onclick: async () => { await app.store.addSamples(); toast('ใส่งานตัวอย่าง 6 งานแล้ว · ลบได้ในหน้าฉัน'); } }, 'ลองงานตัวอย่าง')))
        : h('div.kl-none', h('b', k ? 'ไม่เจองานที่มีคำนี้' : tv.filter === 'done' ? 'ยังไม่มีงานที่ส่งแล้ว' : 'ไม่มีงานค้างเลย'), h('small', k ? 'ลองคำอื่น หรือชื่อวิชา' : tv.filter === 'done' ? 'ส่งงานแล้วกดติ๊ก ✓ ที่การ์ด' : 'ส่งครบทุกงานแล้ว เก่งมาก'))));
  lastF = fIdx;
  const tabBox = root.querySelector('.kl-tabs'); if (tabBox) tabBox.scrollLeft = chipScroll;
  requestAnimationFrame(() => { tabBox?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ inline: 'nearest', block: 'nearest' }); lastCols.forEach(place); if (tv.back) { tv.back = false; root.scrollTop = tv.y; } });
  let i = firstN;
  const more = () => {
    if (tok !== drawTok || !cols.isConnected) return; // วาดหน้าใหม่ไปแล้ว / ออกจากหน้า = เลิก
    for (const end = Math.min(items.length, i + 24); i < end; i++) cols.firstChild.append(mk(items[i], i));
    place(cols);
    if (i < items.length) setTimeout(more, 0);
  };
  if (i < items.length) requestAnimationFrame(() => setTimeout(more, 0));
}
const subjExists = id => !!id && S().subjects.some(s => s.id === id);

/* ── หน้างาน (0.49.1) แบบเปิดพินใน Pinterest: ภาพใหญ่ → วันส่ง · ชื่องาน · วิชา → รายละเอียด/โน้ต → ส่งแล้ว / แก้ไข → งานวิชาเดียวกัน ── */
export function taskView(root, id) {
  const back = h('button.kp-back', { type: 'button', 'aria-label': 'กลับคลัง', html: ic('back'), onclick: () => { if (tv.back) history.back(); else location.hash = '#/tasks'; } });
  const x = S().tasks.find(k => k.id === id && isLive(k));
  const wrap = (...kids) => h('div.kl-wrap.kp', { 'data-art': 'paper' }, ...kids);
  if (!x) return put(root, wrap(h('div.kp-top', back), h('div.kl-none', h('b', 'ไม่เจองานนี้'), h('small', 'อาจถูกลบไปแล้ว'))));
  const t = today(), s = subj(x.subject_id), c = s.color || '#69778F', ch = dueChip(x, t), done = x.status === 'done';
  const notes = notesOf(x.id), photos = notes.filter(n => n.kind === 'image' && n.blob), texts = notes.filter(n => n.kind === 'text' && n.text?.trim()).map(n => n.text.trim());
  if (x.description?.trim()) texts.unshift(x.description.trim());

  let hero;
  if (photos.length) {
    const count = photos.length > 1 ? h('span.kp-count', `1/${photos.length}`) : '';
    const row = h('div.kp-photos', photos.map((p, i) => h('button.kp-ph', { type: 'button', 'aria-label': `ดูรูปที่ ${i + 1} เต็มจอ`, onclick: () => viewPhoto(urlOf(p)) },
      h('img', { src: urlOf(p), alt: '', decoding: 'async', style: { aspectRatio: String(1 / (aspect.get(p.id) || 1.25)) }, onload: e => { const im = e.target; im.style.aspectRatio = `${im.naturalWidth} / ${im.naturalHeight}`; } }))));
    if (count) row.addEventListener('scroll', () => { count.textContent = `${Math.round(row.scrollLeft / row.clientWidth) + 1}/${photos.length}`; }, { passive: true });
    hero = h('div.kp-hero', row, count);
  } else hero = h('div.kp-hero', h('span.kl-media.m-type.kp-note' + (examLeft(x, t) >= 0 ? '.m-exam' : ''), { style: { '--c': c, '--rot': rotOf(x.id) + 'deg' } }, sheet(x, t, texts)));

  const d = x.due_date ? fromYMD(x.due_date) : null;
  const facts = [
    ['cal', d ? `${x.type === 'exam' ? 'สอบ' : 'ส่ง'}วัน${DOW_LONG[d.getDay()]} ${d.getDate()} ${MONTH_SHORT[d.getMonth()]}${x.due_time ? ' · ' + x.due_time + ' น.' : ''}` : 'ยังไม่กำหนดวันส่ง'],
    x.place ? ['pin', `ที่ ${/^\d/.test(x.place) ? 'ห้อง ' : ''}${x.place}`] : null,
    TYPES[x.type] && x.type !== 'homework' ? ['grid', TYPES[x.type]] : null,
  ].filter(Boolean);

  const same = live().filter(k => k.id !== x.id && k.subject_id === x.subject_id && k.status !== 'done').sort((a, b) => dueSortKey(a) - dueSortKey(b)).slice(0, 8);
  const cols = h('div.kl-cols', h('div.kl-col'), h('div.kl-col'));
  same.forEach((k, i) => { const el = card(k, t, false); el.dataset.k = i; cols.firstChild.append(el); });
  lastCols = [cols];

  put(root, wrap(
    h('div.kp-top', back, h('button.kp-edit', { type: 'button', onclick: () => editTask(x.id) }, h('span', { html: ic('edit') }), 'แก้ไข')),
    hero,
    h('section.kp-info',
      h('div.kp-meta', h('span.kp-due.tn-' + ch.tone, ch.text), h('span.kp-subj', { style: { '--c': c } }, h('i', { html: subjIcon(s) }), nameOf(s) || 'ไม่ระบุวิชา')),
      h('h1.kp-title', x.title),
      h('ul.kp-facts', facts.map(([icn, txt]) => h('li', h('span', { html: ic(icn) }), txt))),
      photos.length && texts.length ? h('div.kp-notes', texts.map(tx => h('p', tx))) : '',
      h('div.kp-acts',
        h('button.kp-done' + (done ? '.is-on' : ''), { type: 'button', onclick: async () => {
          if (done) { await app.store.patchTask(x.id, { status: 'todo' }); toast('ย้ายกลับเป็นยังไม่ส่ง'); }
          else { try { navigator.vibrate?.(14); } catch {} await finish(x.id); }
        } }, h('span', { html: ic('check') }), done ? 'ส่งแล้ว · แตะเพื่อย้อน' : 'ส่งงานนี้แล้ว'),
        h('button.kp-add', { type: 'button', 'aria-label': 'เพิ่มรูปหรือโน้ต', onclick: () => addNote(x.id, 'pick'), html: ic('camera') }))),
    same.length ? h('section.kp-more', h('h2', `งาน${nameOf(s) ? 'วิชา' + nameOf(s) : ''}ที่ยังไม่ส่ง`), h('div.kl-board', cols)) : ''));
  requestAnimationFrame(() => lastCols.forEach(place));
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
  const exLabel = exam && (() => { const n = daysBetween(today(), exam.due_date); return n === 0 ? 'วันนี้' : n === 1 ? 'พรุ่งนี้' : `${n} วัน`; })();
  put(root,
    h('div.phead', h('button.iconbtn', { 'aria-label': 'กลับสมุด', html: ic('back'), onclick: () => { location.hash = '#/notebook'; } })),
    h('div.sv-hero', h('span.si-box.lg', { style: { '--c': s.color || '#69778F' }, html: subjIcon(s) }),
      h('div', h('small', sid ? 'วิชา' : 'งานที่ยังไม่ได้ระบุวิชา'), h('h1', s.name))),
    h('div.sv-stats',
      sid ? h('span', h('b', String(nPages)), 'หน้าโน้ต') : '',
      h('span', h('b', String(open.length)), 'งานค้าง'),
      exam ? h('span.ex', h('b', exLabel), exam.title) : ''),
    sid ? h('div.sv-tabs', { role: 'tablist' }, [['notes', `โน้ต${nPages ? ' ' + nPages : ''}`], ['tasks', `งาน${list.length ? ' ' + list.length : ''}`]].map(([k, l]) =>
      h('button', { type: 'button', role: 'tab', 'aria-selected': String(tab === k), onclick: () => setTab(k) }, l))) : '',
    tab === 'notes' ? notesPanel(sid) : h('div.board', list.map(t => h('article.tcard' + (t.status === 'done' ? '.done' : ''),
      h('div.top', h('div', h('b', t.title), h('small.muted.block', t.status === 'done' ? 'เสร็จแล้ว' : dueLine(t))),
        h('button.iconbtn', { 'aria-label': `แก้ไข ${t.title}`, html: ic('edit'), onclick: () => editTask(t.id) })),
      h('div.strip', notesOf(t.id).map(a => miniOf(a)), t.status !== 'done' ? h('button.s-add', { 'aria-label': 'เพิ่มโน้ต', onclick: () => addNote(t.id, 'pick') }, '+') : ''),
      t.status !== 'done'
        ? h('div.row-actions', h('button', { onclick: () => app.openNotes(t.id) }, 'เปิดโน้ตเต็มจอ'), h('button', { onclick: () => finish(t.id) }, 'ทำเสร็จแล้ว'))
        : h('div.row-actions', h('button', { onclick: () => app.store.patchTask(t.id, { status: 'todo' }) }, 'ยังไม่เสร็จ')))),
      h('button.proj.new.slim', { onclick: () => addTask('text', sid ? nameOf(s) + ' ' : '') }, sid ? '+ เพิ่มงานวิชานี้' : '+ เพิ่มงาน')),
  );
}
