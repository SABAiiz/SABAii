// 0.54.1 หน้าฉัน "ของเราคนเดียว" (mockups/sabaii-me-private.html) — ตัวเลขทั้งหมดคิดจากงานในเครื่อง ไม่ส่งขึ้นเซิร์ฟเวอร์ ไม่มีใครเห็นนอกจากเจ้าของ
//   ไฟ = งานที่ส่งตรงเวลาติดกัน (นับเป็นงาน ไม่ใช่วัน — เสาร์อาทิตย์หรือวันที่ไม่มีงานไม่ทำให้ไฟดับ)
//     ไฟดับเมื่อ: กดส่งหลังวันกำหนด · หรือเลยกำหนดแล้วยังไม่ส่ง · สอบไม่นับ (สอบไม่ต้อง "ส่ง") · งานตัวอย่างไม่นับ
//   สรุปสัปดาห์ = สตอรี่แบบไอจีหลังรูปเรา (4 แผ่น) · วงม่วงรอบรูป = มีสรุปสัปดาห์ที่แล้วที่ยังไม่ได้ดู
import { h, ic, toast, onBack, pushBack, dropBack } from '../ui/kit.js';
import { toYMD, fromYMD, addDaysYMD, daysBetween, dueLabel } from '../domain/dates.js';
import { isLive } from '../domain/tasks.js';
import { app, S, subj, today, urlOf } from './shared.js';

const counts = t => isLive(t) && t.type !== 'exam' && t.source !== 'sample';
const doneDay = t => (t.completed_at ? toYMD(new Date(t.completed_at)) : '');
const onTime = t => !t.due_date || doneDay(t) <= t.due_date;

/** วันจันทร์ของสัปดาห์ที่ ymd อยู่ */
export function weekStart(ymd) { const d = fromYMD(ymd).getDay(); return addDaysYMD(ymd, -((d + 6) % 7)); }

/** ไฟ: งานที่ส่งตรงเวลาติดกันนับจากล่าสุดย้อนไป · best = สถิติสูงสุด · broke = งานที่ทำให้ไฟดับล่าสุด (ถ้ายังไม่มีงานตรงเวลาหลังจากนั้น) */
export function fireOf(tasks = S().tasks, td = today()) {
  const ev = [];
  for (const t of tasks) {
    if (!counts(t)) continue;
    if (t.status === 'done' && t.completed_at) ev.push({ at: t.completed_at, ok: onTime(t), t });
    else if (t.status !== 'done' && t.due_date && daysBetween(td, t.due_date) < 0) ev.push({ at: addDaysYMD(t.due_date, 1) + 'T00:00:00', ok: false, t, late: true });
  }
  ev.sort((a, b) => a.at.localeCompare(b.at));
  let run = 0, best = 0, broke = null;
  for (const e of ev) { if (e.ok) { run++; best = Math.max(best, run); broke = null; } else { run = 0; broke = e; } }
  return { n: run, best, broke };
}

/** 0.59 ส่งตรงเวลากี่ % (งานที่ส่งแล้ว ไม่นับสอบ/ตัวอย่าง) · null = ยังไม่เคยส่ง */
export function onTimeRate(tasks = S().tasks) {
  const done = tasks.filter(t => counts(t) && t.status === 'done' && t.completed_at);
  return done.length ? Math.round(100 * done.filter(onTime).length / done.length) : null;
}

/** 0.61 ภาพรวมการส่งงาน (หน้าฉัน › ภาพรวม) — ไม่นับสอบ/งานตัวอย่าง
 *  week: งานที่กำหนดส่งสัปดาห์นี้ (จ.–อา.) ส่งแล้วกี่งาน + รายวัน · month: เดือนนี้ส่งกี่งาน ตรงเวลา/ช้า
 *  weeks: ส่งแล้วกี่งานใน 6 สัปดาห์ล่าสุด · early: ส่งก่อนกำหนดเฉลี่ยกี่วัน (ติดลบ = ช้า) · late: เลยกำหนดแล้วยังไม่ส่ง */
export function hwStats(tasks = S().tasks, td = today()) {
  const all = tasks.filter(counts), done = all.filter(t => t.status === 'done' && t.completed_at);
  const mon = weekStart(td), sun = addDaysYMD(mon, 6);
  const wk = all.filter(t => t.due_date && t.due_date >= mon && t.due_date <= sun);
  const days = ['จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส', 'อา'].map((l, i) => { const d = addDaysYMD(mon, i), ts = wk.filter(t => t.due_date === d);
    return { l, d, due: ts.length, done: ts.filter(t => t.status === 'done').length, today: d === td, past: d < td }; });
  const m0 = td.slice(0, 7), md = done.filter(t => doneDay(t).startsWith(m0));
  const weeks = Array.from({ length: 6 }, (_, i) => { const from = addDaysYMD(mon, -7 * (5 - i)), to = addDaysYMD(from, 6);
    return { from, to, n: done.filter(t => doneDay(t) >= from && doneDay(t) <= to).length, now: i === 5 }; });
  const withDue = done.filter(t => t.due_date);
  const early = withDue.length ? Math.round(withDue.reduce((a, t) => a + daysBetween(doneDay(t), t.due_date), 0) / withDue.length * 10) / 10 : null;
  return { week: { total: wk.length, done: wk.filter(t => t.status === 'done').length, days },
    month: { n: md.length, on: md.filter(onTime).length, late: md.filter(t => !onTime(t)).length },
    weeks, early, late: all.filter(t => t.status !== 'done' && t.due_date && t.due_date < td).length };
}

/** สัปดาห์นี้ (จ.–อา.): วันไหนมีงานส่งตรงเวลา · วันนี้ */
export function weekMarks(tasks = S().tasks, td = today()) {
  const mon = weekStart(td), on = new Set();
  for (const t of tasks) if (counts(t) && t.status === 'done' && t.completed_at && onTime(t)) on.add(doneDay(t));
  return ['จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส', 'อา'].map((l, i) => { const d = addDaysYMD(mon, i); return { l, d, on: on.has(d), today: d === td, future: d > td }; });
}

/** งานถัดไปที่ต้องส่ง (ไม่นับสอบ) — ใกล้กำหนดสุดก่อน · งานไม่มีกำหนดอยู่ท้าย */
export function nextToSend(tasks = S().tasks, td = today()) {
  const open = tasks.filter(t => counts(t) && t.status !== 'done');
  const due = open.filter(t => t.due_date && t.due_date >= td).sort((a, b) => a.due_date.localeCompare(b.due_date) || (a.due_time || '99').localeCompare(b.due_time || '99'));
  return { next: due[0] || null, open: open.length, late: open.filter(t => t.due_date && t.due_date < td) };
}

/** โน้ตของฉันแยกวิชา: [{ id, name, color, items:[{a,t}], cover }] เรียงตามโน้ตล่าสุด */
export function notesBySubject() {
  const tasks = new Map(S().tasks.filter(isLive).map(t => [t.id, t]));
  const notes = S().attachments.filter(a => tasks.has(a.task_id) && ((a.kind === 'image' && a.blob) || (a.kind === 'text' && a.text?.trim())))
    .sort((a, b) => b.created_at.localeCompare(a.created_at)).map(a => ({ a, t: tasks.get(a.task_id) }));
  const by = new Map();
  for (const n of notes) {
    const k = n.t.subject_id || '';
    if (!by.has(k)) { const s = subj(k); by.set(k, { id: k, name: s.id ? s.name : 'ไม่ระบุวิชา', color: s.color || '#C6CEDC', items: [] }); }
    by.get(k).items.push(n);
  }
  return { total: notes.length, groups: [...by.values()].map(g => ({ ...g, cover: g.items.find(n => n.a.kind === 'image') || g.items[0] })) };
}

/* ---------------------------------------------------------------- สรุปสัปดาห์ */
/** สัปดาห์ที่สรุป: สัปดาห์ที่แล้ว (จ.–อา.) ถ้ามีงานส่ง · ไม่มี = สัปดาห์นี้ถึงวันนี้ */
function recapWeek(td = today()) {
  const thisMon = weekStart(td), lastMon = addDaysYMD(thisMon, -7);
  const sent = (from, to) => S().tasks.filter(t => counts(t) && t.status === 'done' && t.completed_at && doneDay(t) >= from && doneDay(t) <= to);
  const last = sent(lastMon, addDaysYMD(lastMon, 6));
  return last.length ? { from: lastMon, to: addDaysYMD(lastMon, 6), label: 'สัปดาห์ที่แล้ว', sent: last, prev: sent(addDaysYMD(lastMon, -7), addDaysYMD(lastMon, -1)), key: lastMon }
    : { from: thisMon, to: td, label: 'สัปดาห์นี้', sent: sent(thisMon, td), prev: sent(lastMon, addDaysYMD(lastMon, 6)), key: '' };
}
const SEEN = 'sabaii.recap';
/** มีสรุปสัปดาห์ที่แล้วที่ยังไม่ได้เปิดดู → วงม่วงรอบรูป */
export function recapNew() { const w = recapWeek(); try { return !!w.key && localStorage.getItem(SEEN) !== w.key; } catch { return false; } }

const fmt = ymd => { const d = fromYMD(ymd); return `${d.getDate()} ${['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'][d.getMonth()]}`; };
function slides() {
  const w = recapWeek(), td = today(), n = w.sent.length, late = w.sent.filter(t => !onTime(t)).length, diff = n - w.prev.length;
  const pics = w.sent.flatMap(t => S().attachments.filter(a => a.task_id === t.id && a.kind === 'image' && a.blob)).slice(0, 3);
  const bySubj = new Map(); for (const t of w.sent) bySubj.set(t.subject_id || '', (bySubj.get(t.subject_id || '') || 0) + 1);
  const [topId, topN] = [...bySubj.entries()].sort((a, b) => b[1] - a[1])[0] || ['', 0], top = subj(topId);
  const f = fireOf();
  const end = w.key ? addDaysYMD(w.to, 1) : td, ahead = S().tasks.filter(t => counts(t) && t.status !== 'done' && t.due_date && t.due_date >= td && t.due_date <= addDaysYMD(end, 6)).sort((a, b) => a.due_date.localeCompare(b.due_date));
  const range = `${fmt(w.from)} – ${fmt(w.to)}`;
  return [
    { tone: 'a', kicker: `${w.label} · ${range}`, big: String(n), title: n ? 'งานที่ส่งแล้ว' : 'ยังไม่มีงานที่ส่ง', sub: n ? (late ? `ส่งช้า ${late} งาน` : 'ไม่มีงานไหนส่งช้าเลย') : 'ส่งงานแรกของสัปดาห์ แล้วสรุปจะเต็มขึ้น',
      chip: w.prev.length || n ? (diff > 0 ? `↑ มากกว่าสัปดาห์ก่อน ${diff} งาน` : diff < 0 ? `น้อยกว่าสัปดาห์ก่อน ${-diff} งาน` : 'เท่ากับสัปดาห์ก่อน') : '', pics: pics.map(a => urlOf(a, true)).filter(Boolean),
      share: n ? `${w.label}ส่งการบ้านไป ${n} งาน${late ? '' : ' ไม่มีส่งช้าเลย'}` : '' },
    { tone: 'b', kicker: 'วิชาที่ขยันที่สุด', big: topN ? top.name || 'ไม่ระบุวิชา' : '—', bigText: true, color: top.color, title: topN ? `ส่ง ${topN} งาน` : 'ยังไม่มีวิชาไหนส่งงาน', sub: topN && bySubj.size > 1 ? `จากทั้งหมด ${bySubj.size} วิชาที่ส่งงาน` : '' },
    { tone: 'c', kicker: 'ไฟของคุณ', big: String(f.n), fire: true, title: 'งานที่ส่งตรงเวลาติดกัน', sub: f.best > f.n ? `สถิติสูงสุด ${f.best} งาน · อีก ${f.best - f.n + 1} งานทำลายสถิติ` : f.n ? 'เป็นสถิติสูงสุดของคุณ' : 'ส่งงานตรงเวลา 1 งาน ไฟก็ติดแล้ว',
      share: f.n ? `ส่งการบ้านตรงเวลาติดกัน ${f.n} งาน 🔥` : '' },
    { tone: 'd', kicker: w.key ? 'สัปดาห์นี้' : '7 วันข้างหน้า', big: String(ahead.length), title: ahead.length ? 'งานที่ต้องส่ง' : 'ยังไม่มีงานต้องส่ง', list: ahead.slice(0, 3).map(t => [t.title, dueLabel(t, td)]), go: ahead.length ? () => { closeRecap(); location.hash = '#/tasks'; } : null },
  ];
}

let st = null; // { el, i, list, timer }
const DUR = 6000;
onBack(() => { if (!st) return false; closeRecap(true); return true; });
export function closeRecap(fromPop = false) {
  if (!st) return;
  const el = st.el; clearTimeout(st.timer); st = null;
  if (!fromPop) dropBack('recap');
  el.classList.remove('show'); setTimeout(() => el.remove(), 220);
  app.refresh?.();
}
export function openRecap() {
  if (st) return;
  const w = recapWeek(); try { if (w.key) localStorage.setItem(SEEN, w.key); } catch { /* โหมดส่วนตัว */ }
  const el = h('section.rcp', { id: 'recap', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'สรุปสัปดาห์ของคุณ' });
  st = { el, i: 0, list: slides(), timer: 0 };
  document.body.append(el);
  draw();
  requestAnimationFrame(() => el.classList.add('show'));
  pushBack({ recap: 1 });
}
function go(d) {
  if (!st) return;
  const i = st.i + d;
  if (i >= st.list.length) return closeRecap();
  st.i = Math.max(0, i); draw();
}
function draw() {
  if (!st) return;
  const s = st.list[st.i], reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  clearTimeout(st.timer); if (!reduce) st.timer = setTimeout(() => go(1), DUR);
  const name = S().prefs.display_name || '';
  st.el.className = 'rcp show t-' + s.tone;
  st.el.replaceChildren(
    h('div.rcp-bars', st.list.map((_, k) => h('i' + (k < st.i ? '.done' : k === st.i ? '.on' : ''), k === st.i && !reduce ? h('b', { style: { animationDuration: DUR + 'ms' } }) : ''))),
    h('div.rcp-top', h('span.rcp-me', (name || 'ฉ').slice(0, 1)), h('b', 'สรุปสัปดาห์ของคุณ'), h('small', `${st.i + 1}/${st.list.length}`),
      h('button.rcp-x', { 'aria-label': 'ปิด', onclick: e => { e.stopPropagation(); closeRecap(); }, html: ic('close') })),
    h('div.rcp-body', { 'aria-live': 'polite' },
      h('small.rcp-k', s.kicker),
      s.fire ? h('div.rcp-fire' + (s.big === '0' ? '.off' : ''), { 'aria-hidden': 'true' }, '🔥') : '',
      h('div.rcp-big' + (s.bigText ? '.tx' : ''), s.color ? { style: { '--sc': s.color } } : {}, s.big),
      h('h2', s.title), s.sub ? h('p', s.sub) : '', s.chip ? h('span.rcp-chip', s.chip) : '',
      s.pics?.length ? h('div.rcp-fan', s.pics.map((u, k) => h('i', { style: { backgroundImage: `url("${u}")`, '--k': k } }))) : '',
      s.list?.length ? h('div.rcp-list', s.list.map(([t, d]) => h('div', h('b', t), h('small', d)))) : ''),
    h('button.rcp-tap.l', { 'aria-label': 'แผ่นก่อนหน้า', onclick: () => go(-1) }),
    h('button.rcp-tap.r', { 'aria-label': 'แผ่นถัดไป', onclick: () => go(1) }),
    h('div.rcp-foot',
      s.go ? h('button.rcp-btn', { onclick: s.go }, 'ดูงาน') : h('button.rcp-btn.o', { onclick: () => go(1) }, st.i === st.list.length - 1 ? 'ปิด' : 'แตะขวา = แผ่นถัดไป'),
      s.share ? h('button.rcp-btn.w', { id: 'rcp-share', onclick: () => share(s) }, 'แชร์ลงไอจี') : ''));
}

/** แชร์ = รูปสตอรี่ 1080×1920 ไปที่แอปอื่น (ไอจี ฯลฯ) เอง — ไม่มีอะไรโพสต์ในแอป */
async function share(s) {
  clearTimeout(st?.timer);
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1920;
  const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 1080, 1920);
  g.addColorStop(0, '#1C3FE0'); g.addColorStop(.55, '#5B3BEA'); g.addColorStop(1, '#9B4DE8');
  x.fillStyle = g; x.fillRect(0, 0, 1080, 1920);
  try { await document.fonts?.load('800 80px Anuphan'); } catch { /* ใช้ฟอนต์เครื่อง */ }
  x.fillStyle = '#fff'; x.textBaseline = 'alphabetic';
  x.font = '600 46px Anuphan, sans-serif'; x.globalAlpha = .8; x.fillText(s.kicker, 96, 360); x.globalAlpha = 1;
  if (s.fire) { x.font = '200px sans-serif'; x.fillText('🔥', 90, 640); }
  x.font = `800 ${s.bigText ? 150 : 420}px Inter, Anuphan, sans-serif`; x.fillText(s.big, 80, s.fire ? 1000 : 820);
  x.font = '700 84px Anuphan, sans-serif'; x.fillText(s.title, 96, s.fire ? 1130 : 960);
  if (s.sub) { x.font = '500 50px Anuphan, sans-serif'; x.globalAlpha = .85; x.fillText(s.sub, 96, s.fire ? 1220 : 1050); x.globalAlpha = 1; }
  x.font = '700 52px Anuphan, sans-serif'; x.fillText('SABAii.com', 96, 1780);
  x.font = '500 40px Anuphan, sans-serif'; x.globalAlpha = .75; x.fillText('จดการบ้าน ส่งให้ครบ', 96, 1840);
  const blob = await new Promise(r => c.toBlob(r, 'image/png'));
  const file = new File([blob], 'sabaii-week.png', { type: 'image/png' });
  try {
    if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], text: s.share }); return; }
  } catch (e) { if (e?.name === 'AbortError') return; }
  const a = h('a', { href: URL.createObjectURL(blob), download: 'sabaii-week.png' }); document.body.append(a); a.click(); a.remove();
  toast('บันทึกรูปแล้ว เปิดไอจีแล้วลงสตอรี่ได้เลย');
}
