// หน้า "คลัง" (0.47) — แทนหน้า "งาน" เดิม · บอร์ด 2 คอลัมน์แบบ Pinterest ของ "งาน" ทุกชิ้น (รูปโน้ตจริงเป็นหน้าการ์ด)
// เจ้าของ: "กลัวไม่รู้ว่าส่งหรือยัง · เอาอันที่ยังไม่ส่งขึ้นก่อน · ให้วันส่งอยู่ด้านบน" → ยังไม่ส่งเรียงใกล้สุดก่อน แบ่งหมวด เลยกำหนด/วันนี้/พรุ่งนี้… · ส่งแล้วอยู่ท้าย (จางลง + ✓) · ติ๊กส่งได้จากมุมการ์ดเลย
// หน้าวิชา (subjectView) ยังอยู่ท้ายไฟล์เหมือนเดิม
import { h, ic, put, toast, nameOf, subjIcon, NONE } from '../ui/kit.js';
import { toYMD, fromYMD, daysBetween, dueSortKey, DOW_SHORT, DOW_LONG, MONTH_SHORT } from '../domain/dates.js';
import { isLive } from '../domain/tasks.js';
import { app, S, subj, today, dueLine, notesOf, urlOf } from './shared.js';
import { addTask, addNote, editTask, miniOf } from './add.js';
import { finish } from './home.js';
import { notesPanel, subjectBook } from './sketch.js';
import { withAds } from './ads.js';

const tv = { filter: 'all', subj: '', q: '', showDone: false, searchOpen: false, day: '' };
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

/** 7 วันข้างหน้า (วันนี้ + อีก 6 วัน): ส่งแล้วกี่งานจากงานที่ต้องส่งในช่วงนี้ */
const next7 = t => Array.from({ length: 7 }, (_, i) => { const d = fromYMD(t); d.setDate(d.getDate() + i); return toYMD(d); });
function weekStat(all, t) {
  const ds = next7(t), wk = all.filter(x => x.due_date && x.due_date >= ds[0] && x.due_date <= ds[6]);
  return { done: count(wk, x => x.status === 'done'), total: wk.length };
}
/** แถบ 7 วันข้างหน้า: แต่ละวันบอกว่ามีงานส่งกี่งาน · ส่งครบ = ✓ เขียว · เลยแล้วยังไม่ส่ง = แดง · แตะ = ดูเฉพาะวันนั้น */
function weekStrip(all, t) {
  const days = next7(t);
  const st = weekStat(all, t), full = st.total && st.done === st.total;
  return h('div.kl-week', { role: 'group', 'aria-label': 'งาน 7 วันข้างหน้า' },
    h('div.kl-wk-head', h('b', '7 วันข้างหน้า'), st.total ? h('span' + (full ? '.full' : ''), full ? 'ส่งครบแล้ว ✓' : [h('em', String(st.done)), ` / ${st.total} ส่งแล้ว`]) : h('span', 'ว่าง ไม่มีงานต้องส่ง')),
    st.total ? h('i.kl-wk-bar', h('i', { style: { width: (st.done / st.total * 100) + '%' } })) : '',
    h('div.kl-wk-days', days.map(d => {
      const ts = all.filter(x => x.due_date === d), open = ts.filter(x => x.status !== 'done').length, dd = fromYMD(d);
      const state = !ts.length ? 'free' : !open ? 'ok' : d < t ? 'late' : 'due';
      return h('button.kl-day.' + state + (d === t ? '.now' : '') + (tv.day === d ? '.sel' : ''), { type: 'button', 'aria-pressed': String(tv.day === d),
        'aria-label': `${DOW_LONG[dd.getDay()]} ${dd.getDate()} · ${!ts.length ? 'ไม่มีงาน' : !open ? 'ส่งครบ' : `ยังไม่ส่ง ${open} งาน`}`,
        onclick: () => { tv.day = tv.day === d ? '' : d; app.refresh(); } },
        h('small', d === t ? 'วันนี้' : DOW_SHORT[dd.getDay()].replace('.', '')), h('b', String(dd.getDate())),
        h('span.mk', state === 'ok' ? h('i', { html: ic('check') }) : state === 'free' ? '' : String(open)));
    })));
}

/* ── ส่วนบน 5 แบบให้เจ้าของเลือก (เลือกแล้วจะเหลือแบบเดียว) · สลับด้วย /app/?hero=A..E ── */
const HEROES = ['A', 'B', 'C', 'D', 'E'];
const heroKind = () => { try { const v = sessionStorage.getItem('sabaii.klhero'); return HEROES.includes(v) ? v : 'A'; } catch { return 'A'; } };
const photoOf = x => notesOf(x.id).find(n => n.kind === 'image' && n.blob);
const upcoming = (unsent, t) => unsent.filter(x => x.due_date).sort((a, b) => dueSortKey(a) - dueSortKey(b));
const dayLabel = (d, t) => d === t ? 'วันนี้' : DOW_SHORT[fromYMD(d).getDay()].replace('.', '');
const pickDay = d => { tv.day = tv.day === d ? '' : d; app.refresh(); };
function heroBody(all, unsent, t) {
  const k = heroKind();
  return k === 'B' ? heroB(all, unsent, t) : k === 'C' ? heroC(all, unsent, t) : k === 'D' ? heroD(unsent, t) : k === 'E' ? heroE(all, unsent, t) : weekStrip(all, t);
}
/** B: ตัวเลขใหญ่ + วงแหวน + งานถัดไป */
function heroB(all, unsent, t) {
  const st = weekStat(all, t), next = upcoming(unsent, t)[0], R = 30, C = 2 * Math.PI * R, pct = st.total ? st.done / st.total : 0;
  const d = fromYMD(t);
  return h('div.kl-hb',
    h('div.kl-hb-top',
      h('div', h('small', `วัน${DOW_LONG[d.getDay()]} ${d.getDate()} ${MONTH_SHORT[d.getMonth()]}`), h('div.kl-hb-big', h('b', String(unsent.length)), h('span', 'งาน', h('br'), 'รอส่ง'))),
      h('div.kl-hb-ring', { html: `<svg viewBox="0 0 72 72"><circle cx="36" cy="36" r="${R}" class="bg"/><circle cx="36" cy="36" r="${R}" class="fg" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - pct)}"/></svg><span><b>${st.done}/${st.total}</b><small>7 วันนี้</small></span>` })),
    next ? h('button.kl-hb-next', { type: 'button', onclick: () => app.openNotes(next.id) },
      photoOf(next) ? h('img', { src: urlOf(photoOf(next), true), alt: '' }) : h('i', { style: { background: subj(next.subject_id).color || '#69778F' }, html: subjIcon(subj(next.subject_id)) }),
      h('span', h('small', 'ถัดไป · ' + dueChip(next, t).text), h('b', next.title)), h('em', { html: ic('right') })) : '');
}
/** C: วงกลมแบบสตอรี่ — วงสีบอกส่งแล้วกี่ส่วน · ในวงเป็นรูปโน้ตของวันนั้น */
function heroC(all, unsent, t) {
  const lateN = unsent.filter(x => groupOf(x, t) === 'late');
  const ringBg = (done, total, late) => !total ? 'conic-gradient(rgba(255,255,255,.18) 0 100%)' : late ? 'conic-gradient(#FF4D3F 0 100%)'
    : `conic-gradient(#3CCB8E 0 ${done / total * 100}%, #fff ${done / total * 100}% 100%)`;
  const bubble = (key, label, ts, late, sel, onclick) => {
    const ph = ts.map(photoOf).find(Boolean), open = ts.filter(x => x.status !== 'done').length, s0 = ts[0] && subj(ts[0].subject_id);
    return h('button.kl-st' + (sel ? '.sel' : '') + (!ts.length ? '.free' : ''), { type: 'button', onclick, 'aria-label': `${label} · ${ts.length ? `ยังไม่ส่ง ${open} งาน` : 'ไม่มีงาน'}` },
      h('span.ring', { style: { background: ringBg(ts.length - open, ts.length, late) } },
        h('span.in', ph ? h('img', { src: urlOf(ph, true), alt: '' }) : ts.length ? h('span.fill', { style: { background: s0?.color || '#69778F' } }, String(ts.length)) : h('span.fill.none', '–'),
          open && !late && ts.length ? h('i.n', String(open)) : '')),
      h('small', label));
  };
  return h('div.kl-stories', { role: 'group', 'aria-label': 'งานแต่ละวัน' },
    lateN.length ? bubble('late', 'เลยกำหนด', lateN, true, tv.day === 'late', () => pickDay('late')) : '',
    next7(t).map(d => bubble(d, d === t ? 'วันนี้' : `${dayLabel(d, t)} ${fromYMD(d).getDate()}`, all.filter(x => x.due_date === d), false, tv.day === d, () => pickDay(d))));
}
/** D: การ์ดใหญ่ "ใกล้ส่งที่สุด" ปัดข้าง */
function heroD(unsent, t) {
  const list = upcoming(unsent, t).slice(0, 6);
  if (!list.length) return h('div.kl-hd-empty', 'ไม่มีงานค้าง ส่งครบแล้ว');
  return h('section.kl-hd', h('div.kl-hd-h', h('b', 'ใกล้ส่งที่สุด'), h('small', `${list.length} งาน · ปัดดู`)),
    h('div.kl-hd-row', list.map(x => { const ph = photoOf(x), s = subj(x.subject_id), ch = dueChip(x, t);
      return h('button.kl-hd-card.tn-' + ch.tone, { type: 'button', onclick: () => app.openNotes(x.id), style: { '--c': s.color || '#69778F' } },
        ph ? h('img', { src: urlOf(ph, true), alt: '' }) : '', h('span.when', ch.text), h('span.ttl', x.title), h('small', nameOf(s) || 'ไม่ระบุวิชา')); })));
}
/** E: หัววันที่ใหญ่ + กราฟแท่ง 14 วัน (สูง = งานเยอะ) */
function heroE(all, unsent, t) {
  const d = fromYMD(t), days = Array.from({ length: 14 }, (_, i) => { const x = fromYMD(t); x.setDate(x.getDate() + i); return toYMD(x); });
  const tom = days[1], nTom = unsent.filter(x => x.due_date === tom).length, nToday = unsent.filter(x => x.due_date === t).length;
  const line = nToday ? `วันนี้ต้องส่ง ${nToday} งาน` : nTom ? `พรุ่งนี้ต้องส่ง ${nTom} งาน` : 'วันนี้กับพรุ่งนี้ว่าง';
  const max = Math.max(1, ...days.map(x => all.filter(y => y.due_date === x).length));
  return h('div.kl-he',
    h('small', `วัน${DOW_LONG[d.getDay()]}`), h('b.kl-he-date', `${d.getDate()} ${MONTH_SHORT[d.getMonth()]}`), h('p', line),
    h('div.kl-he-bars', days.map(x => { const ts = all.filter(y => y.due_date === x), open = ts.filter(y => y.status !== 'done').length;
      return h('button' + (x === t ? '.now' : '') + (tv.day === x ? '.sel' : ''), { type: 'button', onclick: () => pickDay(x), 'aria-label': `${fromYMD(x).getDate()} · ${ts.length} งาน` },
        h('span.bar', h('i', { style: { height: ts.length ? (24 + ts.length / max * 76) + '%' : '8%', background: !ts.length ? 'rgba(255,255,255,.12)' : !open ? '#3CCB8E' : x === t || x === tom ? '#FF8A4C' : '#fff' } })),
        h('small', String(fromYMD(x).getDate()))); })));
}

export function tasksView(root) {
  const t = today(), all = live(), k = norm(tv.q).trim(), fresh = !root.querySelector('.kl-wrap');
  const unsent = all.filter(x => x.status !== 'done'), sent = all.filter(x => x.status === 'done');
  const late = count(unsent, x => groupOf(x, t) === 'late');
  const first = unsent.filter(x => x.due_date).sort((a, b) => dueSortKey(a) - dueSortKey(b))[0], glow = first ? (subj(first.subject_id).color || '#4C6FFF') : '#4C6FFF';

  const FILTERS = [['all', 'ทั้งหมด', all.length], ['todo', 'ยังไม่ส่ง', unsent.length], ['done', 'ส่งแล้ว', sent.length]];
  const subs = [...new Map(all.map(x => subj(x.subject_id)).filter(s => s.id).map(s => [s.id, s])).values()];
  if (tv.subj && !subs.some(s => s.id === tv.subj)) tv.subj = '';

  let list = all.filter(x => (!tv.subj || x.subject_id === tv.subj) && (!tv.day || (tv.day === 'late' ? groupOf(x, t) === 'late' : x.due_date === tv.day)) && matches(x, k));
  list = list.filter(x => tv.filter === 'all' ? true : tv.filter === 'todo' ? x.status !== 'done' : x.status === 'done');
  // ยังไม่ส่งก่อน (เลยกำหนด → วันนี้ → พรุ่งนี้ → … → ไม่มีกำหนด) · ส่งแล้วท้ายสุด
  const order = GROUPS.map(g => g.k), rank = x => order.indexOf(groupOf(x, t));
  list.sort((p, q) => rank(p) - rank(q) || (p.status === 'done' ? String(q.completed_at || q.updated_at).localeCompare(String(p.completed_at || p.updated_at)) : dueSortKey(p) - dueSortKey(q)));
  let hidden = 0;
  if (tv.filter === 'all' && !k && !tv.showDone) { const d = list.filter(x => x.status === 'done'); if (d.length > 6) { hidden = d.length - 6; list = list.filter(x => x.status !== 'done').concat(d.slice(0, 6)); } }

  const cols = h('div.kl-cols' + (fresh ? '.enter' : ''), h('div.kl-col'), h('div.kl-col'));
  withAds(list).forEach((it, i) => { const c = it.ad ? adCard(it.ad) : card(it.x, t, i < 4); c.dataset.k = i; c.style.setProperty('--i', Math.min(i, 12)); cols.firstChild.append(c); });
  lastCols = [cols];

  const searching = tv.searchOpen || !!tv.q;
  const q = h('input', { id: 'kl-q', type: 'search', placeholder: 'ค้นหางาน วิชา หรือข้อความในโน้ต', value: tv.q, enterkeyhint: 'search', 'aria-label': 'ค้นหาในคลัง',
    oninput: e => { tv.q = e.target.value; clearTimeout(q._t); q._t = setTimeout(() => { app.refresh(); const el = document.getElementById('kl-q'); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }, 160); } });
  const closeSearch = () => { tv.searchOpen = false; tv.q = ''; app.refresh(); };

  // เลื่อนลง = ปุ่มกล้องหลบ · เลื่อนขึ้น = โผล่ (เหมือนเมนูล่าง)
  if (!root._klScroll) { root._klScroll = true; let last = 0; root.addEventListener('scroll', () => { const y = root.scrollTop, d = y - last; last = y; if (Math.abs(d) > 4) root.dataset.klDown = String(d > 0 && y > 60); }, { passive: true }); }
  root.dataset.klDown = 'false';

  put(root, h('div.kl-wrap', { style: { '--glow': glow } },
    h('div.kl-hero',
      h('div.kl-row',
        searching
          ? h('label.kl-search', h('span', { html: ic('search') }), q, h('button.kl-x', { type: 'button', 'aria-label': 'ปิดการค้นหา', onclick: closeSearch }, 'ยกเลิก'))
          : [h('h1', 'คลัง'), h('button.kl-sbtn', { type: 'button', 'aria-label': 'ค้นหาในคลัง', html: ic('search'), onclick: () => { tv.searchOpen = true; app.refresh(); requestAnimationFrame(() => document.getElementById('kl-q')?.focus()); } })]),
      all.length ? heroBody(all, unsent, t) : ''),
    h('header.kl-top',
      h('nav.kl-filters', { 'aria-label': 'สถานะงาน' }, FILTERS.map(([key, label, n]) => h('button', { type: 'button', 'aria-pressed': String(tv.filter === key), onclick: () => { tv.filter = key; app.refresh(); } },
        label, h('em', String(n)), key === 'todo' && late ? h('i.kl-dot', { 'aria-label': `เลยกำหนด ${late} งาน` }) : '')))),
    subs.length > 1 ? h('div.kl-chips', { role: 'group', 'aria-label': 'กรองตามวิชา' }, [{ id: '', name: 'ทุกวิชา' }, ...subs].map(s =>
      h('button.chip' + (s.id === tv.subj ? '.on' : ''), { type: 'button', 'aria-pressed': String(s.id === tv.subj), onclick: () => { tv.subj = s.id; app.refresh(); } },
        s.id ? h('i', { style: { background: s.color || '#69778F' } }) : '', s.id ? nameOf(s) : s.name))) : '',
    list.length ? h('section.kl-board', { 'aria-label': 'งานเรียงตามวันส่ง' }, cols,
        hidden ? h('button.kl-more', { type: 'button', onclick: () => { tv.showDone = true; app.refresh(); } }, `ดูที่ส่งแล้วอีก ${hidden} งาน`) : '')
      : !all.length
        ? h('div.tk-empty', h('b', 'คลังยังว่าง'), h('small', 'ครูสั่งอะไร ถ่ายหรือจดไว้ตรงนี้ แอปเตือนก่อนส่งให้เอง'),
          h('div.row2', h('button.btn.primary', { onclick: () => addTask('camera') }, 'ถ่ายโน้ต'), h('button.btn.ghost', { onclick: () => addTask('text') }, 'พิมพ์'),
            h('button.btn.ghost', { onclick: async () => { await app.store.addSamples(); toast('ใส่งานตัวอย่าง 6 งานแล้ว · ลบได้ในหน้าฉัน'); } }, 'ลองงานตัวอย่าง')))
        : h('div.kl-none', h('b', tv.day ? 'วันนี้ไม่มีงานส่ง' : k ? 'ไม่เจองานที่มีคำนี้' : tv.filter === 'done' ? 'ยังไม่มีงานที่ส่งแล้ว' : 'ไม่มีงานค้างเลย'), h('small', k ? 'ลองคำอื่น หรือชื่อวิชา' : tv.filter === 'done' ? 'ส่งงานแล้วกดติ๊ก ✓ ที่การ์ด' : 'ส่งครบทุกงานแล้ว เก่งมาก')),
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
