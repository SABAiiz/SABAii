// หน้า "สมุด" (0.9.9) — ที่เก็บของที่ไม่มีวันส่ง: ค้นในโน้ตทุกงาน · การ์ดวิชาแบบ B (ไอคอนวิชาในวงสีอ่อน) → หน้าวิชา
// ภาพที่ใช้ตัดสินใจ: mockups/sabaii-notebook.jpg · mockups/sabaii-notebook-covers.jpg (เจ้าของเลือกแบบ B)
// 0.11: วิชา = สมุด (แบบ ข ที่เจ้าของเลือก: การ์ดขาวเดิม + หน้าโน้ตจริงซ้อนโผล่มุมขวา · ป้ายสอบใกล้) · โปรเจกต์ของตัวเองเป็นการ์ดยาว · + เพิ่ม = วิชา/โปรเจกต์ใหม่
// ภาพที่ใช้ตัดสินใจ: mockups/sabaii-notebook-subjects.jpg (แบบ ข + ข้อ 4–5)
// 0.24: แบบ A ที่เจ้าของเลือก (mockups/sabaii-notebook-options-0.24.jpg) — "เขียนต่อ" บนสุด · ชั้นสมุดปกใหญ่เห็นหน้าจริง · วิชาว่างย่อเป็นปุ่มเล็ก · ค้นหาเป็นปุ่มกลม
import { h, ic, put, subjIcon, nameOf } from '../ui/kit.js';
import { isLive } from '../domain/tasks.js';
import { app, S, subj, notesOf, visibleSubjects } from './shared.js';
import { searchNotes as search } from '../domain/notebook.js';
import { searchPages, isBlank } from '../domain/pages.js';
import { bookDialog, openSketch, si, thumb, subjectBook, projectBooks, bookFace } from './sketch.js';
import { daysBetween } from '../domain/dates.js';
import { today } from './shared.js';

const nb = { q: '', open: false };
const live = () => S().tasks.filter(isLive);


function results(box) {
  const hits = search(nb.q, live(), id => notesOf(id));
  const pageHits = searchPages(nb.q, S().books, id => app.store.pagesOf(id));
  const n = hits.length + pageHits.length;
  put(box, !nb.q.trim() ? '' : n
    ? [h('p.sec2.nb-rs', `เจอ ${n} รายการ`), pageHits.map(({ book: b, page: p, text }) => {
        const no = p ? app.store.pagesOf(b.id).findIndex(x => x.id === p.id) + 1 : 0;
        const f = bookFace(b);
        return h('button.nb-hit', { onclick: () => { location.hash = f.subject && subjectBook(f.subject.id)?.id === b.id ? '#/subject/' + f.subject.id : '#/book/' + b.id; setTimeout(() => openSketch(b.id, p?.id), 30); } },
          h('span.si-box', { style: { '--c': f.color }, html: si('pen') }),
          h('span.tx', h('b', p ? snippet(text, nb.q) : f.title), h('small', p ? `${f.title} · หน้า ${no}` : 'ชื่อสมุด')));
      }), hits.map(({ task: t, note: n }) => {
        const s = subj(t.subject_id);
        return h('button.nb-hit', { onclick: () => app.openNotes(t.id) },
          h('span.si-box', { style: { '--c': s.color || '#69778F' }, html: subjIcon(s) }),
          h('span.tx', h('b', n ? snippet(n.text, nb.q) : t.title), h('small', [nameOf(s), n ? t.title : 'ชื่องาน'].filter(Boolean).join(' · '))));
      })]
    : h('p.empty-note', `ไม่เจอ "${nb.q.trim()}" ในโน้ต`));
}
const snippet = (text, q) => { const i = text.toLowerCase().indexOf(q.trim().toLowerCase()); const a = Math.max(0, i - 18); return (a ? '…' : '') + text.slice(a, a + 70).replace(/\s+/g, ' '); };

/** สอบที่ใกล้ที่สุดของวิชา (ภายใน 7 วัน) → "สอบพรุ่งนี้" · "สอบ 3 วัน" */
function examSoon(tasks) {
  const n = tasks.filter(t => t.type === 'exam' && t.status !== 'done' && t.due_date).map(t => daysBetween(today(), t.due_date)).filter(d => d >= 0 && d <= 7).sort((a, b) => a - b)[0];
  return n == null ? null : n === 0 ? 'สอบวันนี้' : n === 1 ? 'สอบพรุ่งนี้' : `สอบ ${n} วัน`;
}
const byNew = (a, c) => (c.updated_at || '').localeCompare(a.updated_at || '');
/** หน้าที่เขียนจริงล่าสุดของเล่ม (ไม่นับหน้าปก/หน้าว่าง) */
const lastPage = b => app.store.pagesOf(b.id).filter(p => !p.cover && !isBlank(p)).sort(byNew)[0] || null;
/** สมุดที่โชว์บนชั้น: เล่มของวิชาที่ไม่ได้ซ่อน + โปรเจกต์ · เขียนล่าสุดขึ้นก่อน */
function shelfBooks() {
  const vis = visibleSubjects().map(s => subjectBook(s.id)).filter(Boolean);
  const at = b => lastPage(b)?.updated_at || '';
  return [...vis, ...projectBooks()].sort((a, c) => !at(a) !== !at(c) ? (at(a) ? -1 : 1) : at(a) ? at(c).localeCompare(at(a)) : byNew(a, c)); // เล่มที่เขียนแล้วขึ้นก่อน
}
const ago = iso => {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return 'เมื่อสักครู่';
  if (m < 60) return `${m} นาทีก่อน`;
  if (m < 60 * 24 && iso.slice(0, 10) === new Date().toISOString().slice(0, 10)) return `${Math.round(m / 60)} ชม.ก่อน`;
  return lastDay(iso);
};
/** เปิดเล่ม: สมุดวิชา → หน้าวิชา (แท็บโน้ต) · โปรเจกต์ → หน้าโปรเจกต์ */
const openBook = (b, pageId) => {
  const f = bookFace(b);
  if (f.subject && subjectBook(f.subject.id)?.id === b.id) { app.svTab = 'notes'; location.hash = '#/subject/' + f.subject.id; }
  else location.hash = '#/book/' + b.id;
  if (pageId) setTimeout(() => openSketch(b.id, pageId), 30);
};
const pageTitle = p => (p.texts || []).map(t => (t.v || '').trim()).find(Boolean)?.split('\n')[0] || 'หน้าเขียน';

/** 0.24 แบบ A: "เขียนต่อ" = หน้าที่เขียนค้างไว้ล่าสุด ใหญ่ ๆ บนสุด */
function hero(books) {
  const best = books.map(b => ({ b, p: lastPage(b) })).filter(x => x.p).sort((x, y) => byNew(x.p, y.p))[0];
  if (!best) return null;
  const { b, p } = best, f = bookFace(b), no = app.store.pagesOf(b.id).findIndex(x => x.id === p.id) + 1;
  const name = f.subject ? nameOf(f.subject) : f.title;
  return { book: b, el: h('button.nb-hero', { type: 'button', style: { '--c': f.color }, onclick: () => openBook(b, p.id), 'aria-label': `เขียนต่อ ${name} หน้า ${no}` },
    h('span.nb-hero-pg', thumb(p, 240)),
    h('span.tx',
      h('span.k', f.subject ? h('span', { html: subjIcon(f.subject) }) : h('span.dot'), `${name} · หน้า ${no}`),
      h('b', pageTitle(p)), h('small', 'แก้ล่าสุด ' + ago(p.updated_at || b.updated_at)),
      h('span.go', { html: ic('edit') + 'เขียนต่อ' }))) };
}

function cover(b) {
  const f = bookFace(b), n = app.store.pagesOf(b.id).length, last = lastPage(b);
  const ex = f.subject ? examSoon(live().filter(t => t.subject_id === f.subject.id)) : null;
  const name = f.subject ? nameOf(f.subject) : f.title;
  const meta = f.subject ? `${n} หน้า` : `โปรเจกต์ · ${n} หน้า`;
  return h('button.nb-cover', { type: 'button', style: { '--c': f.color }, onclick: () => openBook(b), 'aria-label': `${name} · ${meta}${ex ? ' · ' + ex : ''}` },
    h('span.nb-cv' + (last ? '' : '.plain'), last ? h('span.pg', thumb(last, 200)) : h('span.lbl', name),
      f.subject ? h('span.ico', { html: subjIcon(f.subject) }) : null),
    h('b', name), ex ? h('small.ex', `${ex} · ${n} หน้า`) : h('small', meta));
}

export function notebookView(root) {
  const res = h('div.nb-results');
  const input = h('input', { id: 'nb-q', type: 'search', placeholder: 'ค้นในโน้ต สมุด และชื่องาน…', value: nb.q, 'aria-label': 'ค้นในสมุด', autocomplete: 'off',
    oninput: e => { nb.q = e.target.value; results(res); body.hidden = !!nb.q.trim(); } });
  const search = h('label.nb-search', { hidden: !nb.open && !nb.q.trim() }, h('span', { html: ic('search') }), input);
  const toggle = () => {
    nb.open = search.hidden;
    if (nb.open) { search.hidden = false; input.focus(); }
    else { nb.q = ''; input.value = ''; search.hidden = true; results(res); body.hidden = false; }
    sbtn.setAttribute('aria-pressed', String(nb.open));
  };
  const sbtn = h('button.iconbtn.nb-sbtn', { type: 'button', 'aria-label': 'ค้นในสมุด', 'aria-pressed': String(!search.hidden), html: ic('search'), onclick: toggle });

  const books = shelfBooks(), top = hero(books);
  const rest = books.filter(b => b !== top?.book);
  const empty = visibleSubjects().filter(s => !subjectBook(s.id));
  const body = h('div.nb-body', { hidden: !!nb.q.trim() },
    top?.el,
    rest.length ? h('section.nb-shelf', { 'aria-label': 'สมุดของฉัน' }, h('h2.sec2', 'สมุดของฉัน', h('small', `${books.length} เล่ม`)), h('div.nb-books', rest.map(cover))) : null,
    h('section.nb-start', { 'aria-label': 'เริ่มเล่มใหม่' }, h('h2.sec2', books.length ? 'เริ่มเล่มใหม่' : 'เริ่มเล่มแรก'),
      books.length ? null : h('p.nb-hint', 'แตะวิชาเพื่อเปิดสมุดของวิชานั้น หรือสร้างโปรเจกต์ของตัวเอง'),
      h('div.nb-chips',
        empty.map(s => h('button.nb-chip', { type: 'button', style: { '--c': s.color || '#69778F' }, onclick: () => { app.svTab = 'notes'; location.hash = '#/subject/' + s.id; }, 'aria-label': `เริ่มสมุด${s.name}` },
          h('i', { html: subjIcon(s) }), nameOf(s))),
        h('button.nb-chip.nb-add', { type: 'button', onclick: () => bookDialog(), 'aria-label': 'เพิ่มวิชาหรือโปรเจกต์' }, h('i', { html: ic('plus') }), 'วิชา/โปรเจกต์'))));

  put(root,
    h('div.phead', h('h1', 'สมุด'), sbtn),
    search, res, body);
  results(res);
}
const lastDay = iso => { const n = daysBetween(iso.slice(0, 10), today()); return n <= 0 ? 'วันนี้' : n === 1 ? 'เมื่อวาน' : `${n} วันก่อน`; };
