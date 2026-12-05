// หน้า "คลัง" (0.47) — แทนหน้า "งาน" เดิม · บอร์ด 2 คอลัมน์แบบ Pinterest ของ "งาน" ทุกชิ้น (รูปโน้ตจริงเป็นหน้าการ์ด)
// เจ้าของ: "กลัวไม่รู้ว่าส่งหรือยัง · เอาอันที่ยังไม่ส่งขึ้นก่อน · ให้วันส่งอยู่ด้านบน" → ยังไม่ส่งเรียงใกล้สุดก่อน แบ่งหมวด เลยกำหนด/วันนี้/พรุ่งนี้… · ส่งแล้วอยู่ท้าย (จางลง + ✓) · ติ๊กส่งได้จากมุมการ์ดเลย
// หน้าวิชา (subjectView) ยังอยู่ท้ายไฟล์เหมือนเดิม
import { h, ic, put, toast, nameOf, subjIcon, NONE } from '../ui/kit.js';
import { fromYMD, daysBetween, dueSortKey, DOW_SHORT, DOW_LONG, MONTH_SHORT } from '../domain/dates.js';
import { isLive } from '../domain/tasks.js';
import { app, S, subj, today, dueLine, notesOf, urlOf } from './shared.js';
import { addTask, addNote, editTask, miniOf } from './add.js';
import { finish } from './home.js';
import { notesPanel, subjectBook } from './sketch.js';
import { withAds } from './ads.js';

const tv = { filter: 'all', subj: '', q: '', showDone: false };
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
export function groupOf(x, t = today()) {
  if (x.status === 'done') return 'done';
  if (!x.due_date) return 'none';
  const n = daysBetween(t, x.due_date);
  return n < 0 ? 'late' : n === 0 ? 'today' : n === 1 ? 'tomorrow' : n < 7 ? 'week' : 'later';
}
const count = (list, f) => list.filter(f).length;

function matches(x, k) {
  if (!k) return true;
  return [x.title, nameOf(subj(x.subject_id)), ...notesOf(x.id).filter(a => a.kind === 'text').map(a => a.text)].some(v => norm(v).includes(k));
}

async function toggleDone(x) {
  if (x.status === 'done') {
    const prev = { status: 'done', completed_at: x.completed_at || null };
    await app.store.patchTask(x.id, { status: 'todo' });
    toast('ย้ายกลับเป็นยังไม่ส่ง', { label: 'เลิกทำ', run: () => app.store.patchTask(x.id, prev) });
  } else await finish(x.id);
}

function card(x, t, first) {
  const s = subj(x.subject_id), c = s.color || '#69778F', ch = dueChip(x, t), done = x.status === 'done';
  const img = notesOf(x.id).find(n => n.kind === 'image' && n.blob), txt = notesOf(x.id).find(n => n.kind === 'text' && n.text?.trim());
  const chip = h('span.kl-chip.tn-' + ch.tone, ch.tone === 'done' ? [h('span', { html: ic('check') }), ch.text] : ch.text);
  let media;
  if (img) {
    const im = h('img', { src: urlOf(img, true), alt: '', decoding: 'async', loading: first ? 'eager' : 'lazy' });
    media = h('span.kl-media.m-ph', { style: { aspectRatio: String(1 / (aspect.get(img.id) || 1.25)) } }, im, chip);
    im.onload = () => { const r = im.naturalHeight / im.naturalWidth; if (r && Math.abs((aspect.get(img.id) || 0) - r) > .02) { aspect.set(img.id, Math.min(1.7, Math.max(.75, r))); media.style.aspectRatio = String(1 / aspect.get(img.id)); relayout(); } };
    media.dataset.note = img.id;
  } else if (x.type === 'exam' && !done && x.due_date) {
    const n = Math.max(0, daysBetween(t, x.due_date));
    media = h('span.kl-media.m-exam', chip, h('span.cd', n === 0 ? h('b', 'วันนี้') : [h('small', 'อีก'), h('b', String(n)), h('small', 'วัน')]));
  } else if (txt) {
    media = h('span.kl-media.m-tx', { style: { '--c': c } }, chip, h('span.kl-quote', txt.text.trim().slice(0, 110)));
  } else media = h('span.kl-media.m-sub', { style: { '--c': c } }, chip, h('span.kl-ico', { html: subjIcon(s) }));
  const more = notesOf(x.id).filter(n => n.kind === 'image').length;
  const open = h('button.kl-open', { type: 'button', onclick: () => done ? editTask(x.id) : app.openNotes(x.id), 'aria-label': `${x.title} · ${ch.text}` },
    media,
    h('span.kl-cap', h('b', x.title), h('small', h('i', { style: { background: c } }), nameOf(s) || 'ไม่ระบุวิชา', more > 1 ? ` · ${more} รูป` : '')));
  const chk = h('button.kl-chk' + (done ? '.is-on' : ''), { type: 'button', 'aria-pressed': String(done), 'aria-label': done ? `${x.title} ส่งแล้ว (แตะเพื่อย้อนกลับ)` : `ส่ง ${x.title} แล้ว`, html: ic('check'),
    onclick: e => { e.stopPropagation(); toggleDone(x); } });
  return h('div.kl-card' + (done ? '.is-done' : ''), { 'data-id': x.id, 'data-tone': ch.tone }, open, chk);
}

function adCard(a) {
  const c = a.color || '#3b4a6b';
  return h('div.kl-card.kl-ad', { 'data-ad': a.id },
    h('a.kl-open', { href: a.url, target: '_blank', rel: 'sponsored noopener noreferrer', 'aria-label': `โฆษณา · ${a.brand} · ${a.title}` },
      h('span.kl-media.m-ad', { style: { '--c': c }, 'data-ad': '1' }, a.img ? h('img', { src: a.img, alt: '', loading: 'lazy', decoding: 'async' }) : '', h('span.kl-adtag', 'ประชาสัมพันธ์'), h('span.kl-adcta', a.cta || 'ดูเพิ่มเติม', h('i', { html: ic('right') }))),
      h('span.kl-cap', h('b', a.title), h('small', a.brand))));
}
const estH = (el, w) => {
  if (el.classList.contains('kl-ad')) return w * 1.1 + 54;
  const m = el.querySelector('.kl-media');
  const media = m.classList.contains('m-ph') ? w * (aspect.get(m.dataset.note) || 1.25) : m.classList.contains('m-exam') ? 126 : m.classList.contains('m-tx') ? 118 : 104;
  return media + 54;
};
let layoutT = 0, lastCols = [];
function relayout() { clearTimeout(layoutT); layoutT = setTimeout(() => lastCols.forEach(place), 120); }
/** วางทีละใบลงคอลัมน์ที่เตี้ยกว่า → ลำดับอ่านจากบนลงล่าง ซ้าย-ขวา ยังเรียงตามวันส่ง */
function place(cols) {
  if (!cols?.isConnected) return;
  const cards = [...cols.querySelectorAll('.kl-card')].sort((a, b) => a.dataset.k - b.dataset.k), [l, r] = cols.children, w = (Math.min(innerWidth, 560) - 32 - 10) / 2;
  let hl = 0, hr = 0;
  for (const c of cards) { const e = estH(c, w) + 10; if (hl <= hr) { l.append(c); hl += e; } else { r.append(c); hr += e; } }
}

export function tasksView(root) {
  const t = today(), all = live(), k = norm(tv.q).trim();
  const unsent = all.filter(x => x.status !== 'done'), sent = all.filter(x => x.status === 'done');
  const late = count(unsent, x => groupOf(x, t) === 'late');
  const next = unsent.filter(x => x.due_date && daysBetween(t, x.due_date) >= 0).sort((a, b) => dueSortKey(a) - dueSortKey(b))[0];
  const sum = !all.length ? '' : late ? h('p.kl-sum.s-late', h('b', `เลยกำหนด ${late} งาน`), ` · ถ้าส่งแล้วกดติ๊ก ✓ ที่มุมการ์ด`)
    : unsent.length ? h('p.kl-sum', h('b', `ยังไม่ส่ง ${unsent.length} งาน`), next ? ` · ใกล้สุด ${dueChip(next, t).text}` : '')
      : h('p.kl-sum.s-ok', h('b', 'ส่งครบทุกงานแล้ว'), ' · ไม่มีอะไรค้าง');

  const FILTERS = [['all', 'ทั้งหมด', all.length], ['todo', 'ยังไม่ส่ง', unsent.length], ['done', 'ส่งแล้ว', sent.length]];
  const subs = [...new Map(all.map(x => subj(x.subject_id)).filter(s => s.id).map(s => [s.id, s])).values()];
  if (tv.subj && !subs.some(s => s.id === tv.subj)) tv.subj = '';

  let list = all.filter(x => (!tv.subj || x.subject_id === tv.subj) && matches(x, k));
  list = list.filter(x => tv.filter === 'all' ? true : tv.filter === 'todo' ? x.status !== 'done' : x.status === 'done');
  // ยังไม่ส่งก่อน (เลยกำหนด → วันนี้ → พรุ่งนี้ → … → ไม่มีกำหนด) · ส่งแล้วท้ายสุด
  const order = GROUPS.map(g => g.k), rank = x => order.indexOf(groupOf(x, t));
  list.sort((p, q) => rank(p) - rank(q) || (p.status === 'done' ? String(q.completed_at || q.updated_at).localeCompare(String(p.completed_at || p.updated_at)) : dueSortKey(p) - dueSortKey(q)));
  let hidden = 0;
  if (tv.filter === 'all' && !k && !tv.showDone) { const d = list.filter(x => x.status === 'done'); if (d.length > 6) { hidden = d.length - 6; list = list.filter(x => x.status !== 'done').concat(d.slice(0, 6)); } }

  const cols = h('div.kl-cols', h('div.kl-col'), h('div.kl-col'));
  withAds(list).forEach((it, i) => { const c = it.ad ? adCard(it.ad) : card(it.x, t, i < 4); c.dataset.k = i; cols.firstChild.append(c); });
  lastCols = [cols];

  const q = h('input', { id: 'kl-q', type: 'search', placeholder: 'ค้นหางาน · วิชา · ข้อความในโน้ต', value: tv.q, enterkeyhint: 'search', 'aria-label': 'ค้นหาในคลัง',
    oninput: e => { tv.q = e.target.value; clearTimeout(q._t); q._t = setTimeout(() => { app.refresh(); const el = document.getElementById('kl-q'); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }, 160); } });

  put(root, h('div.kl-wrap',
    h('div.kl-phead', h('h1', 'คลัง'), ), sum,
    h('label.kl-search', h('span', { html: ic('search') }), q),
    h('div.kl-filters', FILTERS.map(([key, label, n]) => h('button', { type: 'button', 'aria-pressed': String(tv.filter === key), onclick: () => { tv.filter = key; app.refresh(); } }, label, h('em', String(n))))),
    subs.length > 1 ? h('div.kl-chips', { role: 'group', 'aria-label': 'กรองตามวิชา' }, [{ id: '', name: 'ทุกวิชา' }, ...subs].map(s =>
      h('button.chip' + (s.id === tv.subj ? '.on' : ''), { type: 'button', 'aria-pressed': String(s.id === tv.subj), onclick: () => { tv.subj = s.id; app.refresh(); } },
        s.id ? h('i', { style: { background: s.color || '#69778F' } }) : '', s.id ? nameOf(s) : s.name))) : '',
    list.length ? h('section.kl-board', { 'aria-label': 'งานเรียงตามวันส่ง' }, cols,
        hidden ? h('button.kl-more', { type: 'button', onclick: () => { tv.showDone = true; app.refresh(); } }, `ดูที่ส่งแล้วอีก ${hidden} งาน`) : '')
      : !all.length
        ? h('div.tk-empty', h('b', 'คลังยังว่าง'), h('small', 'ครูสั่งอะไร ถ่ายหรือจดไว้ตรงนี้ แอปเตือนก่อนส่งให้เอง'),
          h('div.row2', h('button.btn.primary', { onclick: () => addTask('camera') }, 'ถ่ายโน้ต'), h('button.btn.ghost', { onclick: () => addTask('text') }, 'พิมพ์'),
            h('button.btn.ghost', { onclick: async () => { await app.store.addSamples(); toast('ใส่งานตัวอย่าง 6 งานแล้ว · ลบได้ในหน้าฉัน'); } }, 'ลองงานตัวอย่าง')))
        : h('div.empty-note', k ? 'ไม่เจองานที่มีคำนี้' : tv.filter === 'done' ? 'ยังไม่มีงานที่ส่งแล้ว' : 'ยังไม่มีงานที่รอส่ง'),
    h('button.kl-fab', { type: 'button', 'aria-label': 'ถ่ายโน้ตใหม่', onclick: () => addTask('camera'), html: ic('camera') })));
  requestAnimationFrame(() => lastCols.forEach(place));
}
const subjExists = id => !!id && S().subjects.some(s => s.id === id);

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
