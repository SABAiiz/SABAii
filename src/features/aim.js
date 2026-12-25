// 0.99.19 แถวล่างของการ์ดหน้าฉัน: นับถอยหลัง | เป้าหมาย — กดเลือกจากของที่มีอยู่แล้ว ไม่ต้องพิมพ์
//   นับถอยหลัง: ปกติ = สอบที่ใกล้ที่สุด (คิดเอง) · เลือกงานที่จดไว้เองได้ (prefs.count_id) · งานที่เลือกเสร็จ/ลบ/ผ่านวันไปแล้ว = กลับไปคิดเอง
//   เป้าหมาย (prefs.goal = { k, n } | { k: 'text', text }): เลือกแล้วแอปนับความคืบหน้าให้จากงานจริง · เขียนเองก็ได้
import { h, ic, openModal, closeModal, floatLabel, counter } from '../ui/kit.js';
import { isLive } from '../domain/tasks.js';
import { awayText } from '../domain/dates.js';
import { app, S, subj, today, dueInfo } from './shared.js';
import { addTask } from './add.js';
import { pickDate } from './pickers.js';
import { subjIcon } from '../ui/subject-icon.js';
import { fireOf, nextToSend, onTimeRate } from './recap.js';

/* ---------- นับถอยหลัง ---------- */
const byDate = (a, b) => (a.due_date || '9').localeCompare(b.due_date || '9') || (a.due_time || '99').localeCompare(b.due_time || '99');
/** งานที่เลือกมานับได้: ยังไม่เสร็จ และยังไม่ผ่านวัน (ไม่มีวัน = เลือกได้ แล้วค่อยใส่วัน) */
export const countable = (tasks, td) => tasks.filter(t => isLive(t) && t.source !== 'sample' && t.status !== 'done' && (!t.due_date || t.due_date >= td)).sort(byDate);
export function countTask(tasks, td, id) {
  const list = countable(tasks, td).filter(t => t.due_date);
  return list.find(t => t.id === id) || list.find(t => t.type === 'exam') || null;
}
const later = fn => setTimeout(fn, 320); // รอกล่องเดิมถอยประวัติเสร็จก่อนเปิดกล่องใหม่

function countSheet() {
  const td = today(), all = countable(S().tasks, td), now = countTask(S().tasks, td, S().prefs.count_id), pinned = now?.id === S().prefs.count_id ? now : null;
  const auto = countTask(S().tasks, td, '');
  const choose = async t => {
    closeModal();
    if (t.due_date) return app.store.setPref('count_id', t.id);
    later(async () => {
      const d = await pickDate({ value: '', min: td, title: t.type === 'exam' ? 'สอบวันไหน' : 'วันไหน' }); if (!d) return;
      await app.store.patchTask(t.id, { due_date: d }); await app.store.setPref('count_id', t.id);
    });
  };
  const row = (on, box, title, sub, end, onclick) => h('button.list-btn.am-row', { 'aria-pressed': String(on), onclick }, box, h('span.lk', title, sub ? h('small', sub) : ''), end ? h('span.lv', end) : '', on ? h('span.am-ok', { html: ic('check') }) : '');
  const taskRow = t => { const s = subj(t.subject_id); return row(pinned === t, h('span.mi', { style: { background: s.color || '#69778F', color: '#fff' }, html: subjIcon(s) }), t.title, [s.id ? s.name : '', t.due_date ? dueInfo(t).text : ''].filter(Boolean).join(' · '), t.due_date ? awayText(t.due_date, td) : 'ใส่วัน', () => choose(t)); };
  const exams = all.filter(t => t.type === 'exam'), rest = all.filter(t => t.type !== 'exam');
  openModal({ title: 'นับถอยหลังถึงอะไร', body: h('div.am-list',
    auto ? h('div.mlist', row(!pinned, h('span.mi', { style: { '--mb': '#E7F0FE', '--mc': '#0A6CF1' }, html: ic('cal') }), 'สอบที่ใกล้ที่สุด', 'เปลี่ยนให้เองเมื่อสอบเสร็จ', '', () => { closeModal(); app.store.setPref('count_id', null); })) : '',
    exams.length ? [h('h2.msec', 'สอบที่จดไว้'), h('div.mlist', exams.map(taskRow))] : '',
    rest.length ? [h('h2.msec', 'งานที่จดไว้'), h('div.mlist', rest.map(taskRow))] : '',
    all.length ? '' : h('p.muted.am-none', 'ยังไม่มีงานที่จดไว้')),
    foot: h('button.btn' + (all.length ? '.ghost' : '.primary'), { id: 'am-new', onclick: () => { closeModal(); later(() => addTask('text', 'สอบ')); } }, 'จดวันสอบใหม่') });
}

/* ---------- เป้าหมาย ---------- */
const lateN = () => nextToSend().late.length;
const GOALS = {
  rate: { name: 'ส่งตรงเวลา', opts: [60, 70, 80, 90, 100], fmt: n => n + '%', now: () => onTimeRate(), nowText: v => v == null ? 'ยังไม่เคยส่ง' : `ตอนนี้ ${v}%`, ok: (v, n) => v != null && v >= n },
  fire: { name: 'ส่งตรงเวลาติดกัน', opts: [3, 5, 10, 20], fmt: n => n + ' งาน', now: () => fireOf().n, nowText: v => `ตอนนี้ ${v} งาน`, ok: (v, n) => v >= n },
  clear: { name: 'งานเลยกำหนด', opts: [0], fmt: () => 'เคลียร์ให้หมด', now: lateN, nowText: v => v ? `เหลือ ${v} งาน` : 'ไม่มีค้าง', ok: v => v === 0 },
};
/** → { label, val, ok } ที่โชว์บนการ์ด · null = ยังไม่ตั้ง (หรือค่าที่ซิงก์มาอ่านไม่ออก) */
export function goalView(g) {
  if (g?.k === 'text') return g.text ? { label: 'เป้าหมาย', val: String(g.text), ok: false } : null;
  const d = Object.hasOwn(GOALS, g?.k || '') ? GOALS[g.k] : null; if (!d || !d.opts.includes(g.n)) return null;
  const v = d.now(), ok = d.ok(v, g.n);
  return { label: g.k === 'clear' ? 'เคลียร์งานเลยกำหนด' : `${d.name} ${d.fmt(g.n)}`, val: ok ? 'ถึงเป้าแล้ว' : d.nowText(v), ok };
}
function goalSheet() {
  const g = S().prefs.goal, set = v => { closeModal(); app.store.setPref('goal', v); };
  const chip = (on, label, onclick) => h('button.qchip', { type: 'button', 'aria-pressed': String(on), onclick }, label);
  const inp = h('input.field', { id: 'am-text', maxlength: 30, value: g?.k === 'text' ? g.text : '', autocomplete: 'off', enterkeyhint: 'done' });
  const save = () => set(inp.value.trim() ? { k: 'text', text: inp.value.trim() } : null);
  inp.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) save(); };
  const own = h('div.am-own', { hidden: g?.k !== 'text' }, floatLabel(inp, 'เป้าหมายของฉัน'), counter(inp), h('button.btn.primary', { id: 'am-save', onclick: save }, 'บันทึก'));
  openModal({ title: 'ตั้งเป้าหมาย', body: h('div.am-goals',
    Object.entries(GOALS).map(([k, d]) => h('section', { 'data-goal': k }, h('div.am-h', h('b', d.name), h('small', d.nowText(d.now()))),
      h('div.am-chips', { role: 'group', 'aria-label': d.name }, d.opts.map(n => chip(g?.k === k && g.n === n, d.fmt(n), () => set({ k, n })))))),
    h('section', h('div.am-h', h('b', 'อย่างอื่น')), h('div.am-chips', chip(g?.k === 'text', 'เขียนเอง', () => { own.hidden = false; inp.focus(); }), goalView(g) ? chip(false, 'เอาเป้าหมายออก', () => set(null)) : ''), own)) });
}

/* ---------- แถวบนการ์ด ---------- */
export function aimRow() {
  const t = countTask(S().tasks, today(), S().prefs.count_id), s = t && subj(t.subject_id), g = goalView(S().prefs.goal);
  const cell = (id, label, val, empty, onclick, cls = '') => h('button' + (val ? cls : '.none'), { id, onclick, 'aria-haspopup': 'dialog' }, h('small', label), h('b', val || empty));
  return h('div.me6-row',
    cell('me-exam', !t ? 'นับถอยหลัง' : t.type === 'exam' && s.id ? `สอบ${s.name}` : t.title, t && awayText(t.due_date, today()), 'เลือกงาน', countSheet),
    cell('me-goal', g?.label || 'เป้าหมาย', g?.val, 'เลือกเป้าหมาย', goalSheet, g?.ok ? '.ok' : ''));
}
