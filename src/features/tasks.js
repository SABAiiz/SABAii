// หน้า "คลัง" (0.47) — แทนหน้า "งาน" เดิม · บอร์ด 2 คอลัมน์แบบ Pinterest ของ "งาน" ทุกชิ้น (รูปโน้ตจริงเป็นหน้าการ์ด)
// เจ้าของ: "กลัวไม่รู้ว่าส่งหรือยัง · เอาอันที่ยังไม่ส่งขึ้นก่อน · ให้วันส่งอยู่ด้านบน" → ยังไม่ส่งเรียงใกล้สุดก่อน แบ่งหมวด เลยกำหนด/วันนี้/พรุ่งนี้… · ส่งแล้วอยู่ท้าย (จางลง + ✓) · ติ๊กส่งได้จากมุมการ์ดเลย
// หน้าวิชา (subjectView) ยังอยู่ท้ายไฟล์เหมือนเดิม
import { h, ic, put, toast, nameOf, subjIcon, NONE } from '../ui/kit.js';
import { fromYMD, daysBetween, dueSortKey, DOW_LONG, MONTH_SHORT } from '../domain/dates.js';
import { isLive } from '../domain/tasks.js';
import { app, S, subj, today, dueLine, notesOf, urlOf } from './shared.js';
import { addTask, addNote, editTask, miniOf } from './add.js';
import { finish } from './home.js';
import { notesPanel, subjectBook } from './sketch.js';
import { withAds, adList } from './ads.js';

const tv = { q: '', group: '' };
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

/** ติ๊กส่งแล้ว: ปุ่มเด้งเขียว + สั่นเบา ๆ แล้วการ์ดค่อย ๆ หายไปท้ายบอร์ด (ให้รู้สึกว่า "ได้ส่งจริง") */
async function toggleDone(x, el) {
  if (x.status === 'done') {
    const prev = { status: 'done', completed_at: x.completed_at || null };
    await app.store.patchTask(x.id, { status: 'todo' });
    toast('ย้ายกลับเป็นยังไม่ส่ง', { label: 'เลิกทำ', run: () => app.store.patchTask(x.id, prev) });
    return;
  }
  try { navigator.vibrate?.(14); } catch {}
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (el && !reduce) { el.classList.add('is-ticking'); await new Promise(r => setTimeout(r, 420)); }
  await finish(x.id);
}

/** การ์ดงาน — มีรูปโน้ต = รูปเป็นหน้าการ์ด · ไม่มีรูป = การ์ดตัวหนังสือสีวิชา (ชื่องานอยู่ในการ์ดเลย) */
function card(x, t, first) {
  const s = subj(x.subject_id), c = s.color || '#69778F', ch = dueChip(x, t), done = x.status === 'done';
  const notes = notesOf(x.id), img = notes.find(n => n.kind === 'image' && n.blob), txt = notes.find(n => n.kind === 'text' && n.text?.trim());
  const chip = h('span.kl-chip.tn-' + ch.tone, ch.tone === 'done' ? [h('span', { html: ic('check') }), ch.text] : ch.text);
  const sname = nameOf(s) || 'ไม่ระบุวิชา', photos = notes.filter(n => n.kind === 'image').length;
  let media, cap = true;
  if (img) {
    const im = h('img', { src: urlOf(img, true), alt: '', decoding: 'async', loading: first ? 'eager' : 'lazy' });
    media = h('span.kl-media.m-ph', { style: { aspectRatio: String(1 / (aspect.get(img.id) || 1.25)) } }, im, chip, photos > 1 ? h('span.kl-count', String(photos)) : '');
    im.onload = () => { im.classList.add('in'); const r = im.naturalHeight / im.naturalWidth; if (r && Math.abs((aspect.get(img.id) || 0) - r) > .02) { aspect.set(img.id, Math.min(1.7, Math.max(.75, r))); media.style.aspectRatio = String(1 / aspect.get(img.id)); relayout(); } };
    if (im.complete) im.classList.add('in');
    media.dataset.note = img.id;
  } else {
    cap = false;
    const exam = x.type === 'exam' && !done && x.due_date, n = exam ? Math.max(0, daysBetween(t, x.due_date)) : 0;
    media = h('span.kl-media.m-type' + (exam ? '.m-exam' : ''), { style: { '--c': c } }, chip,
      exam ? h('span.kl-cd', n === 0 ? h('b', 'วันนี้') : [h('b', String(n)), h('small', 'วัน')]) : '',
      h('span.kl-ttl' + (x.title.length > 34 ? '.sm' : ''), x.title),
      txt ? h('span.kl-quote', txt.text.trim().slice(0, 90)) : '',
      h('span.kl-sj', h('i', { html: subjIcon(s) }), sname));
  }
  const open = h('button.kl-open', { type: 'button', onclick: () => done ? editTask(x.id) : app.openNotes(x.id), 'aria-label': `${x.title} · ${ch.text}` },
    media, cap ? h('span.kl-cap', h('b', x.title), h('small', h('i', { style: { background: c } }), sname)) : '');
  const el = h('div.kl-card' + (done ? '.is-done' : '') + (cap ? '' : '.no-cap'), { 'data-id': x.id, 'data-tone': ch.tone });
  const late = ch.tone === 'late';
  const chk = h('button.kl-chk' + (done ? '.is-on' : '') + (late ? '.ask' : ''), { type: 'button', 'aria-pressed': String(done),
    'aria-label': done ? `${x.title} ส่งแล้ว (แตะเพื่อย้อนกลับ)` : `ส่ง ${x.title} แล้ว`,
    html: ic('check') + (late ? '<span>ส่งแล้ว?</span>' : ''), onclick: e => { e.stopPropagation(); toggleDone(x, el); } });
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
const estH = (el, w) => {
  if (el.classList.contains('kl-ad')) return w * 1.2 + 52;
  const m = el.querySelector('.kl-media');
  if (m.classList.contains('m-ph')) return w * (aspect.get(m.dataset.note) || 1.25) + 52;
  const t = m.querySelector('.kl-ttl')?.textContent.length || 10;
  return 96 + Math.ceil(t / 11) * 24 + (m.querySelector('.kl-quote') ? 44 : 0) + (m.classList.contains('m-exam') ? 52 : 0);
};
let layoutT = 0, lastCols = [];
function relayout() { clearTimeout(layoutT); layoutT = setTimeout(() => lastCols.forEach(place), 120); }
/** วางทีละใบลงคอลัมน์ที่เตี้ยกว่า → ลำดับอ่านจากบนลงล่าง ซ้าย-ขวา ยังเรียงตามวันส่ง */
function place(cols) {
  if (!cols?.isConnected) return;
  const cards = [...cols.querySelectorAll('.kl-card')].sort((a, b) => a.dataset.k - b.dataset.k), [l, r] = cols.children, w = (Math.min(innerWidth, 560) - 16 - 6) / 2;
  let hl = 0, hr = 0;
  for (const c of cards) { const e = estH(c, w) + 6; if (hl <= hr) { l.append(c); hl += e; } else { r.append(c); hr += e; } }
}

/* ── โครงแบบหน้าค้นหาของ Pinterest: แถบค้นหา + ภาพใหญ่ปัดข้าง (งานสำคัญสุด) + หมวดเป็นแถวรูปปัดข้าง · แตะหมวด = บอร์ดเต็มของหมวดนั้น ── */
const HERO_MAX = 3;
const photoOf = x => notesOf(x.id).find(n => n.kind === 'image' && n.blob);
const byDue = (p, q) => dueSortKey(p) - dueSortKey(q);
const doneOrder = (p, q) => String(q.completed_at || q.updated_at).localeCompare(String(p.completed_at || p.updated_at));
/** งานที่ขึ้นภาพใหญ่: เลยกำหนดก่อน แล้วใกล้ส่งที่สุด (ที่มีวันส่ง) */
export function heroTasks(unsent) { return unsent.filter(x => x.due_date).sort(byDue).slice(0, HERO_MAX); }

function slide(x, t) {
  const s = subj(x.subject_id), c = s.color || '#69778F', ch = dueChip(x, t), late = ch.tone === 'late', ph = photoOf(x);
  return h('div.kl-slide', { style: { '--c': c }, 'data-id': x.id },
    h('button.kl-slide-open', { type: 'button', onclick: () => app.openNotes(x.id), 'aria-label': `${x.title} · ${ch.text}` },
      ph ? h('img', { src: urlOf(ph, true), alt: '', decoding: 'async' }) : h('span.kl-slide-type' + (late ? '.late' : ''), h('i', { html: subjIcon(s) }), h('b', late ? `เลยกำหนด\nมา ${-daysBetween(t, x.due_date)} วัน` : ch.text), h('small', nameOf(s) || 'ไม่ระบุวิชา'))),
    h('div.kl-slide-bar',
      h('div', h('small' + (late ? '.late' : ''), `${late ? 'เลยกำหนดมา ' + (-daysBetween(t, x.due_date)) + ' วัน' : ch.text} · ${nameOf(s) || 'ไม่ระบุวิชา'}`), h('b', x.title)),
      h('button.kl-cta', { type: 'button', onclick: () => toggleDone(x) }, 'ส่งแล้ว')));
}
function adSlide(a) {
  return h('div.kl-slide.kl-slide-ad', { style: { '--c': a.color || '#3b4a6b' } },
    h('a.kl-slide-open', { href: a.url, target: '_blank', rel: 'sponsored noopener noreferrer', 'aria-label': `โฆษณา · ${a.brand} · ${a.title}` },
      a.img ? h('img', { src: a.img, alt: '' }) : h('span.kl-slide-type', h('b', a.title))),
    h('div.kl-slide-bar', h('div', h('small', `ได้รับการสนับสนุนจาก ${a.brand}`), h('b', a.title)),
      h('a.kl-cta', { href: a.url, target: '_blank', rel: 'sponsored noopener noreferrer' }, a.cta || 'เยี่ยมชม')));
}
function hero(list, t) {
  const ads = adList(), items = list.map(x => slide(x, t));
  if (ads.length && items.length) items.splice(1, 0, adSlide(ads[0]));
  const dots = h('div.kl-dots', { 'aria-hidden': 'true' }, items.map((_, i) => h('i' + (i === 0 ? '.on' : ''))));
  const row = h('div.kl-slides', { role: 'region', 'aria-label': 'งานสำคัญที่สุด' }, items);
  row.addEventListener('scroll', () => { const i = Math.round(row.scrollLeft / row.clientWidth); [...dots.children].forEach((d, k) => d.classList.toggle('on', k === i)); }, { passive: true });
  return h('section.kl-hero2', row, items.length > 1 ? dots : '');
}
function tile(x, t) {
  const s = subj(x.subject_id), ch = dueChip(x, t), done = x.status === 'done', ph = photoOf(x);
  return h('button.kl-tile' + (done ? '.is-done' : '') + (ph ? '' : '.type'), { type: 'button', style: { '--c': s.color || '#69778F' }, 'data-id': x.id,
    onclick: () => done ? editTask(x.id) : app.openNotes(x.id), 'aria-label': `${x.title} · ${ch.text}` },
    ph ? h('img', { src: urlOf(ph, true), alt: '', loading: 'lazy', decoding: 'async' }) : h('span.kl-tile-ic', { html: subjIcon(s) }),
    done ? h('span.kl-tile-ok', { html: ic('check') }) : '',
    h('span.kl-tile-tx', h('small.tn-' + ch.tone, ch.text), h('b', x.title)));
}
const SEC_LABEL = { late: 'ยังไม่ได้ติ๊กว่าส่ง', today: 'ต้องส่ง', tomorrow: 'ต้องส่ง', week: 'ต้องส่ง', later: 'ต้องส่ง', none: 'ยังไม่มีวันส่ง', done: 'เรียบร้อย' };

export function tasksView(root) {
  const t = today(), all = live(), k = norm(tv.q).trim();
  const unsent = all.filter(x => x.status !== 'done');
  const top = heroTasks(unsent), topIds = new Set(top.map(x => x.id));
  const groups = new Map(GROUPS.map(g => [g.k, []]));
  for (const x of all) groups.get(groupOf(x, t)).push(x);
  for (const [g, a] of groups) a.sort(g === 'done' ? doneOrder : byDue);

  const q = h('input', { id: 'kl-q', type: 'search', placeholder: 'ค้นหาในคลัง', value: tv.q, enterkeyhint: 'search', 'aria-label': 'ค้นหาในคลัง',
    oninput: e => { tv.q = e.target.value; clearTimeout(q._t); q._t = setTimeout(() => { app.refresh(); const el = document.getElementById('kl-q'); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }, 160); } });
  const bar = h('header.kl-sbar', h('label.kl-sfield', h('span', { html: ic('search') }), q,
    tv.q ? h('button.kl-sclear', { type: 'button', 'aria-label': 'ล้างคำค้น', html: ic('close'), onclick: () => { tv.q = ''; app.refresh(); } })
      : h('button.kl-scam', { type: 'button', 'aria-label': 'ถ่ายโน้ตใหม่', html: ic('camera'), onclick: () => addTask('camera') })));

  // บอร์ดเต็ม (ผลค้นหา / แตะหมวด)
  const board = (items, title, sub) => {
    const cols = h('div.kl-cols.enter', h('div.kl-col'), h('div.kl-col'));
    withAds(items).forEach((it, i) => { const c = it.ad ? adCard(it.ad) : card(it.x, t, i < 4); c.dataset.k = i; c.style.setProperty('--i', Math.min(i, 12)); cols.firstChild.append(c); });
    lastCols = [cols];
    return [h('div.kl-dh', tv.group && !k ? h('button.kl-back', { type: 'button', 'aria-label': 'กลับ', html: ic('back'), onclick: () => { tv.group = ''; app.refresh(); root.scrollTo({ top: 0 }); } }) : '',
        h('div', h('small', sub), h('b', title))),
      items.length ? h('section.kl-board', { 'aria-label': title }, cols) : h('div.kl-none', h('b', k ? 'ไม่เจองานที่มีคำนี้' : 'ไม่มีงานในหมวดนี้'), h('small', k ? 'ลองคำอื่น หรือชื่อวิชา' : ''))];
  };

  let body;
  if (k) {
    const res = all.filter(x => matches(x, k)).sort((p, q2) => (p.status === 'done') - (q2.status === 'done') || byDue(p, q2));
    body = board(res, `ค้นหา “${tv.q.trim()}”`, `เจอ ${res.length} งาน`);
  } else if (tv.group && groups.get(tv.group)?.length) {
    const g = GROUPS.find(x => x.k === tv.group);
    body = board(groups.get(tv.group), g.t, `${SEC_LABEL[g.k]} · ${groups.get(g.k).length} งาน`);
  } else if (!all.length) {
    tv.group = ''; lastCols = [];
    body = h('div.tk-empty', h('b', 'คลังยังว่าง'), h('small', 'ครูสั่งอะไร ถ่ายหรือจดไว้ตรงนี้ แอปเตือนก่อนส่งให้เอง'),
      h('div.row2', h('button.btn.primary', { onclick: () => addTask('camera') }, 'ถ่ายโน้ต'), h('button.btn.ghost', { onclick: () => addTask('text') }, 'พิมพ์'),
        h('button.btn.ghost', { onclick: async () => { await app.store.addSamples(); toast('ใส่งานตัวอย่าง 6 งานแล้ว · ลบได้ในหน้าฉัน'); } }, 'ลองงานตัวอย่าง')));
  } else {
    tv.group = ''; lastCols = [];
    body = [top.length ? hero(top, t) : h('section.kl-allok', h('small', 'เรียบร้อย'), h('b', unsent.length ? `ค้างอยู่ ${unsent.length} งาน (ยังไม่มีวันส่ง)` : 'ส่งครบทุกงานแล้ว')),
      GROUPS.map(g => {
        const rest = groups.get(g.k).filter(x => !topIds.has(x.id));
        if (!rest.length) return '';
        return h('section.kl-sec.g-' + g.k, { 'aria-label': g.t },
          h('div.kl-sec-h', h('div', h('small', SEC_LABEL[g.k]), h('b', g.t, h('em', String(groups.get(g.k).length)))),
            h('button.kl-sec-all', { type: 'button', 'aria-label': `ดูทั้งหมด ${g.t}`, html: ic('grid'), onclick: () => { tv.group = g.k; app.refresh(); root.scrollTo({ top: 0 }); } })),
          h('div.kl-tiles', rest.slice(0, 12).map(x => tile(x, t))));
      })];
  }
  put(root, h('div.kl-wrap', bar, body));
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
