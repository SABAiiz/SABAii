// กฎสรุปของหน้าผู้ใช้ · การใช้งาน · ระบบ (ตัวเลขจาก hub_people / hub_person / hub_usage / hub_system · migration 0034)
//   กฎตายตัวล้วน ไม่ใช้ AI · ต่างกันนิดเดียวไม่เรียกว่าเพิ่ม/ลด · ข้อมูลไม่พอ = บอกว่าไม่พอ
import { cmp, when, dayName, jobName, allowed } from './brain.js';
import { Q, isApp, SHOTS, FEEL, WHY as BECAUSE } from '../study/questions.js';

const MB = 1024 * 1024;
/** แผนฟรีของ Supabase (supabase.com/pricing · ตรวจ 26 ธ.ค. 69) */
export const PLAN = { db: 500 * MB, files: 1024 * MB, mau: 50_000 };
export const num = n => Number(n).toLocaleString('th-TH', { maximumFractionDigits: 1 });
export const size = b => (b >= 1024 * MB ? `${num(b / 1024 / MB)} GB` : b >= MB ? `${num(Math.round(b / MB * 10) / 10)} MB` : `${num(Math.round(b / 1024))} KB`);
export const pct = (a, b) => (b > 0 ? Math.round(100 * a / b) : null);
export const WAY = { google: 'Google', facebook: 'Facebook', apple: 'Apple', email: 'อีเมล', '?': 'ไม่ทราบ' };
export const DEV = { app: 'แอป Android', apple: 'iPhone, iPad, Mac', chrome: 'Chrome และ Android', firefox: 'Firefox', windows: 'Windows', other: 'อื่น ๆ' };

/** เทียบกับช่วงก่อนหน้า · dir: 1 มากขึ้น · -1 น้อยลง · 0 พอ ๆ กัน · null เทียบไม่ได้ */
export function change(now, prev, { days = 7, from = null } = {}) {
  const before = days === 1 ? 'เมื่อวานเวลานี้' : `${days} วันก่อนหน้า`, gap = days === 1 ? '' : ' ';
  if (now === null || now === undefined) return { dir: null, text: 'ยังไม่ได้เก็บข้อมูล' };
  if (prev === null || prev === undefined) return { dir: null, text: from ? `เทียบได้ตั้งแต่ ${dayName(from)}` : 'กำลังเก็บช่วงก่อนหน้าไว้เทียบ' };
  const d = now - prev, big = Math.abs(d) >= Math.max(3, Math.max(prev, now) * 0.15);
  if (!big) return { dir: 0, text: `พอ ๆ กับ${gap}${before} (${num(prev)})`, word: 'พอ ๆ กับ' };
  const p = prev >= 10 ? ` ${num(Math.round(Math.abs(d) / prev * 100))}%` : '';
  return { dir: Math.sign(d), text: `${d > 0 ? 'มากกว่า' : 'น้อยกว่า'}${gap}${before}${p} (${num(prev)})`, word: d > 0 ? 'มากกว่า' : 'น้อยกว่า', p };
}
const say = (c, days = 7) => (c.dir === null ? '' : c.dir === 0 ? ` พอ ๆ กับ ${days} วันก่อน` : ` ${c.word} ${days} วันก่อน${c.p}`);

/* ---------- ผู้ใช้ ---------- */
/** รวมสัปดาห์ที่นับจบแล้ว 4 สัปดาห์ล่าสุด เทียบ 4 สัปดาห์ก่อนหน้านั้น */
function rate(weeks, key, ok) {
  const w = weeks.filter(ok), sum = a => ({ n: a.reduce((x, y) => x + y.n, 0), hit: a.reduce((x, y) => x + y[key], 0) }), a = sum(w.slice(0, 4)), b = sum(w.slice(4, 8));
  return a.n ? { p: pct(a.hit, a.n), n: a.n, hit: a.hit, from: w[Math.min(3, w.length - 1)].from, prev: w.length >= 8 && b.n >= 10 ? pct(b.hit, b.n) : null } : null;
}
export function people(d) {
  const w = n => d.windows.find(x => x.n === n), w7 = w(7), nw = change(w7.new, w7.new_prev), first = rate(d.weeks, 'first', x => x.first_done), back = rate(d.weeks, 'back', x => x.back_done && x.back_kept), notes = [];
  if (first && first.n >= 10) {
    const gap = first.prev === null ? 0 : first.p - first.prev, t = `คนที่สมัคร ${num(first.n)} คนใน 4 สัปดาห์ที่นับจบแล้ว จดงานจริงภายใน 7 วันแรก ${first.p}%`;
    notes.push({ k: 'จดงานแรก', t: gap <= -10 ? `${t} ลดจาก ${first.prev}% ของ 4 สัปดาห์ก่อนหน้า น่าจะมีอะไรติดหลังสมัคร ลองสมัครใหม่ดูเองหนึ่งรอบ` : first.p < 50 ? `${t} เกินครึ่งสมัครแล้วยังไม่ได้เริ่มใช้ จุดนี้น่าปรับก่อนหาคนเพิ่ม` : gap >= 10 ? `${t} ดีขึ้นจาก ${first.prev}%` : t, tone: gap <= -10 || first.p < 50 ? 'low' : '' });
  } else notes.push({ k: 'จดงานแรก', t: 'คนสมัครที่ครบ 7 วันยังไม่ถึง 10 คน เลยยังบอกเป็น % ไม่ได้' });
  if (back && back.n >= 10) notes.push({ k: 'กลับมาใช้', t: `สัปดาห์ถัดไปยังกลับมาเปิดแอป ${back.p}% จาก ${num(back.n)} คน${back.prev === null ? '' : back.p - back.prev <= -10 ? ` ลดจาก ${back.prev}%` : back.p - back.prev >= 10 ? ` ดีขึ้นจาก ${back.prev}%` : ''}`, tone: back.prev !== null && back.p - back.prev <= -10 ? 'low' : '' });
  else { const next = d.weeks.filter(x => x.back_kept).at(-1); notes.push({ k: 'กลับมาใช้', t: d.started ? `เริ่มเก็บ ${dayName(d.started)} ${next && !next.back_done ? `สัปดาห์แรกที่บอกได้จะขึ้นราว ${dayName(new Date(Date.parse(next.from) + 20 * 864e5).toISOString())}` : 'คนยังไม่พอจะบอกเป็น %'}` : 'ยังไม่ได้เก็บข้อมูล' }); }
  if (d.total) notes.push({ k: 'เงียบไป', t: `${num(d.quiet)} จาก ${num(d.total)} บัญชี (${pct(d.quiet, d.total)}%) ไม่ได้เปิดแอปมาเกิน 30 วัน` });
  if (d.gone.fresh >= 3 && d.gone.fresh / d.gone.n >= 0.4) notes.push({ k: 'ลบบัญชี', t: `${d.gone.fresh} จาก ${d.gone.n} คนที่ลบใน 30 วัน ลบภายใน 1 วันหลังสมัคร น่าจะเข้ามาแล้วไม่ใช่อย่างที่คิด`, tone: 'low' });
  return { title: w7.new ? `7 วันนี้มีคนใหม่ ${num(w7.new)} คน${say(nw)}` : '7 วันนี้ยังไม่มีคนสมัครใหม่', notes, first, back,
    rows: [1, 7, 30].map(n => { const x = w(n); return { label: n === 1 ? 'คนใช้วันนี้' : `คนใช้ใน ${n} วัน`, value: x.active, unit: 'คน', ...judge(change(x.active, x.active_prev, { days: n, from: x.prev_from })), extra: `คนเก่า ${num(x.back)} คน` }; })
      .concat([7, 30].map(n => { const x = w(n); return { label: `สมัครใหม่ใน ${n} วัน`, value: x.new, unit: 'คน', ...judge(change(x.new, x.new_prev, { days: n })) }; })) };
}
const judge = c => ({ judge: c.text, tone: c.dir === 1 ? 'good' : c.dir === -1 ? 'low' : '', soft: c.dir === null || c.dir === 0 });

/** หาสาเหตุให้บัญชีเดียว: อะไรในบัญชีนี้ที่น่าจะทำให้มีปัญหา */
export function person(p, latest) {
  const now = Date.parse(p.now), out = [], via = p.providers?.length ? p.providers.map(x => WAY[x] || x).join(' และ ') : '';
  if (p.bugs.length) out.push({ k: 'เจอบั๊ก', t: `${p.bugs.reduce((a, b) => a + b.n, 0)} ครั้งใน 7 วัน ล่าสุด ${when(p.bugs[0].at, now)}`, tone: 'low' });
  if (!p.devices.length) out.push({ k: 'แจ้งเตือน', t: `ไม่มีเครื่องไหนเปิดรับแจ้งเตือน${p.items.remind ? ` ทั้งที่ตั้งเตือนไว้ ${num(p.items.remind)} งาน` : ''} ถ้าบอกว่าแจ้งเตือนไม่ขึ้น ให้กดเปิดในหน้าฉันอีกครั้ง`, tone: p.items.remind ? 'low' : '' });
  else out.push({ k: 'แจ้งเตือน', t: `เปิดรับไว้ ${p.devices.length} เครื่อง ${p.pushed ? `ส่งถึงล่าสุด ${when(p.pushed, now)}` : 'แต่ใน 30 วันยังไม่มีแจ้งเตือนส่งออกไปหา'}` });
  if (p.version && latest && cmp(p.version.v, latest) < 0) out.push({ k: 'รุ่นแอป', t: `ใช้รุ่น ${p.version.v} อยู่ รุ่นบนเว็บคือ ${latest} ให้ปิดแอปแล้วเปิดใหม่`, tone: 'low' });
  else if (p.version) out.push({ k: 'รุ่นแอป', t: `${p.version.v}${latest ? ' เป็นรุ่นล่าสุดแล้ว' : ''}` });
  if (p.ai >= 40) out.push({ k: 'AI', t: `วันนี้ใช้ครบ 40 ครั้งแล้ว ใช้ได้อีกหลังเที่ยงคืน`, tone: 'low' });
  if (p.files.bytes >= 450 * MB) out.push({ k: 'รูป', t: `เก็บรูปไป ${size(p.files.bytes)} จาก 500 MB รูปใหม่จะเริ่มขึ้นไม่ได้`, tone: 'low' });
  if (!p.items.tasks && p.created) out.push({ k: 'งาน', t: 'ยังไม่มีงานบนเซิร์ฟเวอร์เลย ถ้าบอกว่างานหาย อาจเคยจดไว้ในอีกบัญชี', tone: 'low' });
  if (via) out.push({ k: 'วิธีเข้า', t: `เข้าด้วย${/^[A-Z]/.test(via) ? ' ' : ''}${via}${p.providers.length === 1 && p.providers[0] !== 'email' ? ` ถ้าเข้าด้วยวิธีอื่นแล้วไม่เจองาน ให้ออกแล้วเข้าด้วย ${via}` : ''}` });
  const bad = out.filter(x => x.tone === 'low');
  return { title: bad.length ? `เจอ ${bad.length} อย่างที่น่าจะเกี่ยว` : 'บัญชีนี้ไม่เจออะไรผิดปกติ', notes: [...bad, ...out.filter(x => x.tone !== 'low')] };
}

/* ---------- ใครจดงานบ้าง (hub_writers · hub_person_work · migration 0045) ---------- */
/** วิธีจด · gc กับ took ไม่ใช่การจดเอง */
export const HOW = { text: 'พิมพ์', photo: 'รูป', voice: 'พูด', teacher: 'ฟังครู', note: 'เขียนโน้ต', room: 'จดลงห้อง', other: 'ไม่ทราบวิธี' };
export const GIVEN = { gc: 'Classroom ส่งมา', took: 'รับจากห้อง' };
export const SPANS = [['วันนี้', 'วันนี้'], ['7 วัน', '7 วันนี้'], ['30 วัน', '30 วันนี้']];
/** วิธีจดเรียงจากมากไปน้อย [{ k, name, n }] เฉพาะที่จดเอง */
export const hows = ways => Object.entries(HOW).map(([k, name]) => ({ k, name, n: ways?.[k] || 0 })).filter(x => x.n).sort((a, b) => b.n - a.n);
const howText = (ways, show = 5) => { const w = hows(ways), all = w.reduce((a, x) => a + x.n, 0); return w.slice(0, show).map(x => { const p = pct(x.n, all); return `${x.name} ${p < 1 ? 'ไม่ถึง 1' : p}%`; }).join(' ') + (w.length > show ? ' ที่เหลือวิธีอื่น' : ''); };
/** สรุปของช่วงที่เลือก · i = 0 วันนี้ · 1 7 วัน · 2 30 วัน */
export function writers(d, i) {
  const s = d.spans[i], span = SPANS[i][1], all = s.self + s.open, notes = [], given = (s.ways.gc || 0) + (s.ways.took || 0);
  if (s.self) notes.push({ k: 'จดด้วย', t: howText(s.ways) });
  if (i === 1 && s.self) notes.push({ k: 'จดเป็นนิสัย', t: `${num(s.steady)} จาก ${num(s.self)} คน จด 3 วันขึ้นไปใน 7 วัน` });
  if (s.self >= 10 && s.top5 / s.tasks >= 0.3) notes.push({ k: 'กระจุก', t: `5 คนแรกจดรวมกัน ${pct(s.top5, s.tasks)}% ของงานทั้งหมด ยอดรวมจึงขึ้นลงตามคนกลุ่มเล็ก`, tone: 'low' });
  if (s.never) notes.push({ k: 'ยังไม่เริ่ม', t: `${num(s.never)} คนเปิดแอปแล้วแต่ยังไม่เคยจดเองเลยสักงาน`, tone: all && s.never / all >= 0.3 ? 'low' : '' });
  if (i && s.stopped) notes.push({ k: 'หยุดจด', t: `${num(s.stopped)} คนเคยจดใน ${i === 1 ? 7 : 30} วันก่อนหน้า แต่ช่วงนี้ไม่จดเลย` });
  if (given) notes.push({ k: 'ไม่นับ', t: `${num(given)} งานที่ Classroom ส่งมาหรือกดรับจากห้อง` });
  return { title: s.self ? `${span}จดเอง ${num(s.self)} คน จาก ${num(all)} คนที่เปิดแอป` : all ? `${span}เปิดแอป ${num(all)} คน ยังไม่มีใครจดเอง` : `${span}ยังไม่มีใครเปิดแอป`, notes,
    groups: [['self', 'จดเอง', s.self], ['open', 'เปิดแอปแต่ไม่จด', s.open], i && ['stopped', 'เคยจดแล้วหยุด', s.stopped]].filter(Boolean) };
}
const DAY = 864e5, at = x => (x ? Date.parse(x) : 0);
/** แถวของกลุ่มที่เลือก · จดเอง = จดมากก่อน · เปิดแต่ไม่จด = เปิดล่าสุดก่อน · หยุดจด = เคยจดมากก่อน */
export function writerRows(d, i, group) {
  const t0 = Date.parse(d.today + 'T00:00:00+07:00') - [0, 6, 29][i] * DAY;
  if (group === 'self') return d.rows.filter(r => r.n[i]).sort((a, b) => b.n[i] - a.n[i] || at(b.last) - at(a.last));
  if (group === 'stopped') return d.rows.filter(r => !r.n[i] && r.prev[i]).sort((a, b) => b.prev[i] - a.prev[i] || at(b.last) - at(a.last));
  return d.rows.filter(r => !r.n[i] && at(r.seen) >= t0).sort((a, b) => at(b.seen) - at(a.seen));
}
/** ใบเช็กชื่อ 14 วัน: n = จดกี่งาน · open = true เปิดแอป · false ไม่ได้เปิด · null ยังไม่ได้เก็บ */
export function register(d, r) {
  const t0 = Date.parse(d.today), from = d.started ? Date.parse(d.started) : Infinity, opens = new Set(r.opens);
  return Array.from({ length: 14 }, (_, k) => { const t = t0 - (13 - k) * DAY, n = r.days[k] || 0; return { d: new Date(t).toISOString().slice(0, 10), n, open: n > 0 || opens.has(k) || (t > from ? false : null) }; });
}
/** ช่วง 3 ชั่วโมงที่จดมากสุด · น้อยกว่า 5 งาน = ไม่บอก */
export function busy(hours) {
  const all = hours.reduce((a, b) => a + b, 0); if (all < 5) return null;
  const sum = h => hours[h] + hours[h + 1] + hours[h + 2]; let top = 0; for (let h = 1; h < 22; h++) if (sum(h) > sum(top)) top = h;
  const p = pct(sum(top), all), hh = h => String(h).padStart(2, '0'); return p < 30 ? { p, text: `กระจายทั้งวัน ช่วง ${hh(top)}:00 ถึง ${hh(top + 3)}:00 มากสุดแค่ ${p}%` } : { p, text: `ส่วนใหญ่ช่วง ${hh(top)}:00 ถึง ${hh(top + 3)}:00 (${p}% ใน 60 วัน)` };
}
export function work(w) {
  const now = Date.parse(w.now), notes = [], d = w.due, done = d.ontime + d.late, days = w.days.filter(x => x.n).length, given = Object.entries(GIVEN).filter(([k]) => w.ways[k]).map(([k, l]) => `${l} ${num(w.ways[k])} งาน`).join(' ');
  if (w.n) notes.push({ k: 'บ่อยแค่ไหน', t: `จด ${num(days)} วันใน 30 วัน จำนวนงาน${change(w.n, w.prev, { days: 30 }).text}` }, { k: 'จดด้วย', t: hows(w.ways).map(x => `${x.name} ${num(x.n)}`).join(' ') });
  else if (w.total) notes.push({ k: 'ก่อนหน้านี้', t: `จดไว้ ${num(w.total)} งาน ครั้งล่าสุด ${when(w.last, now)}` });
  const b = busy(w.hours); if (b) notes.push({ k: 'ช่วงเวลา', t: b.text });
  if (done) notes.push({ k: 'ส่งทันไหม', t: `กดเสร็จทันกำหนด ${num(d.ontime)} จาก ${num(done)} งาน${d.over ? ` เลยกำหนดแล้วยังไม่กด ${num(d.over)} งาน` : ''}`, tone: d.over > done ? 'low' : '' });
  else if (d.over) notes.push({ k: 'ส่งทันไหม', t: `เลยกำหนดแล้วยังไม่กดเสร็จ ${num(d.over)} งาน ยังไม่เคยกดเสร็จเลย`, tone: 'low' });
  if (given) notes.push({ k: 'ไม่ได้จดเอง', t: given });
  if (w.first) notes.push({ k: 'เริ่มจด', t: when(w.first, now) });
  return { title: w.n ? `จดเอง ${num(w.n)} งานใน 30 วัน` : w.total ? '30 วันนี้ไม่ได้จดเองเลย' : 'ยังไม่เคยจดเองเลย', notes };
}

/* ---------- การใช้งาน ---------- */
export function usage(d) {
  const { tasks: t, rooms: r, ai, push } = d, ct = change(t.n, t.prev), notes = [], full = t.days.slice(0, -1);
  if (t.people) notes.push({ k: 'จดงาน', t: `คนจดงาน ${num(t.people)} คน เฉลี่ยคนละ ${num(Math.round(t.n / t.people * 10) / 10)} งานใน 7 วัน` });
  if (full.some(x => x.n)) { // วันในสัปดาห์ที่จดมากสุดใน 4 สัปดาห์ → ควรเลี่ยงออกรุ่นใหม่
    const by = Array(7).fill(0); full.slice(-28).forEach(x => { by[new Date(x.d).getUTCDay()] += x.n; }); const top = by.indexOf(Math.max(...by)), all = by.reduce((a, b) => a + b, 0);
    if (full.length >= 28 && all >= 50 && by[top] / all >= 0.19) notes.push({ k: 'วันที่ใช้มาก', t: `วัน${['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัส', 'ศุกร์', 'เสาร์'][top]}จดมากสุด ${pct(by[top], all)}% ของทั้งสัปดาห์ เลี่ยงออกรุ่นใหม่วันนั้น` });
  }
  if (ai.hit) notes.push({ k: 'AI', t: `${num(ai.hit)} คนใช้ครบ ${ai.limit} ครั้งใน 1 วันแล้วโดนหยุด${ai.people ? ` คิดเป็น ${pct(ai.hit, ai.people)}% ของคนใช้ AI` : ''}`, tone: ai.people && ai.hit / ai.people >= 0.1 ? 'low' : '' });
  else notes.push({ k: 'AI', t: ai.people ? `ไม่มีใครใช้ครบ ${ai.limit} ครั้งต่อวัน เพดานตอนนี้พอ` : 'ใน 7 วันนี้ยังไม่มีคนใช้ AI' });
  if (push.active) { const p = pct(push.active_on, push.active); notes.push({ k: 'แจ้งเตือน', t: `คนที่ใช้แอปใน 30 วัน เปิดรับแจ้งเตือน ${p}%${p < 30 ? ' คนส่วนใหญ่จึงไม่ได้รับเตือนก่อนส่งงาน' : ''}`, tone: p < 30 ? 'low' : '' }); }
  if (r.total) notes.push({ k: 'ห้อง', t: `มี ${num(r.total)} ห้อง ใช้จริงใน 7 วัน ${num(r.n)} ห้อง${r.quiet ? ` เงียบเกิน 30 วัน ${num(r.quiet)} ห้อง` : ''}` });
  const row = (label, value, unit, prev) => ({ label, value, unit, ...judge(change(value, prev)) });
  return { title: t.n ? `7 วันนี้จดงานไป ${num(t.n)} งาน${say(ct)}` : '7 วันนี้ยังไม่มีใครจดงาน', notes,
    rows: [row('งานที่จด', t.n, 'งาน', t.prev), row('คนที่จดงาน', t.people, 'คน', t.people_prev), row('ห้องที่มีคนใช้', r.n, 'ห้อง', r.prev), row('ข้อความในห้อง', r.msgs, 'ข้อความ', r.msgs_prev)],
    ai: `ใช้ ${num(ai.n)} ครั้งจาก ${num(ai.people)} คนใน 7 วัน ${change(ai.n, ai.prev).text}`, push: `ของ ${num(push.people)} คน ${change(push.n, push.prev).text}` };
}

/* ---------- ระบบ ---------- */
export function every(c) {
  let m; if ((m = /^\*\/(\d+) \* \* \* \*$/.exec(c))) return `ทุก ${m[1]} นาที`; if (/^\d+ \* \* \* \*$/.test(c)) return 'ทุกชั่วโมง';
  if ((m = /^(\d+) (\d+) \* \* \*$/.exec(c))) return `ทุกวัน ${String((+m[2] + 7) % 24).padStart(2, '0')}:${m[1].padStart(2, '0')}`; return c;
}
/** สถานะงาน 1 ตัว: ok · wait (ยังไม่ถึงรอบแรก) · off · late · bad */
export function jobState(j, now) {
  if (!j.on) return 'off'; if (!j.last_at) return 'wait'; if (now - Date.parse(j.last_at) > allowed(j.every) * 6e4) return 'late'; return j.status === 'failed' ? 'bad' : 'ok';
}
export const WHY = { 'fcm-key': 'ยังไม่ได้ตั้งกุญแจส่งเข้าแอป Android', timeout: 'บริการแจ้งเตือนตอบช้าเกินไป', compose: 'สร้างข้อความไม่ได้', other: 'สาเหตุอื่น' };
export const whyText = w => WHY[w] || (/^web 4(00|01|03)/.test(w) ? `บริการแจ้งเตือนของเบราว์เซอร์ไม่รับ (${w.slice(4)})` : /^(web|fcm) 429/.test(w) ? 'ส่งถี่เกินไป (429)' : /^(web|fcm) 5/.test(w) ? `บริการแจ้งเตือนล่ม (${w.slice(4)})` : /^fcm/.test(w) ? `Google ไม่รับ (${w.slice(4)})` : /^web/.test(w) ? `เบราว์เซอร์ไม่รับ (${w.slice(4)})` : w);

/** โควตา: ใช้ไปเท่าไร โตเท่าไร จะเต็มเมื่อไร */
export function quotas(s) {
  const all = s.sizes || [], last = all.at(-1); if (!last) return [];
  return [['db', 'ฐานข้อมูล', size], ['files', 'รูปและไฟล์', size], ['mau', 'คนใช้ใน 30 วัน (ประมาณ)', n => `${num(n)} คน`]].map(([key, label, show]) => {
    const now = last[key] ?? null, limit = PLAN[key], past = all.filter(x => x[key] !== null), a = past[0], days = a ? Math.round((Date.parse(last.d) - Date.parse(a.d)) / 864e5) : 0;
    if (now === null) return { key, label, now, limit, p: null, text: 'ยังไม่ได้เก็บข้อมูล', tone: '' };
    const p = 100 * now / limit, grow = days >= 7 ? (now - a[key]) / days : null, left = grow > 0 ? Math.floor((limit - now) / grow) : null, tone = p >= 90 || (left !== null && left <= 14 && p >= 50) ? 'full' : p >= 70 || (left !== null && left <= 45 && p >= 50) ? 'warn' : '';
    const text = now >= limit ? 'เต็มแล้ว' : grow === null ? `กำลังเก็บข้อมูล ${days} จาก 7 วัน แล้วจะบอกได้ว่าเต็มเมื่อไร` : left !== null && left <= 365 ? `ถ้าโตเท่านี้ต่อไป จะเต็มในราว ${num(left)} วัน` : grow > 0 ? 'โตช้า อีกเกิน 1 ปีกว่าจะเต็ม' : `ไม่ได้โตขึ้นใน ${days} วันที่ผ่านมา`;
    return { key, label, now, limit, p, tone, left, used: `${show(now)} จาก ${show(limit)}`, text, grew: grow === null ? null : now - a[key], days, show };
  });
}
/** ผลส่งแจ้งเตือนของ 7 วัน เทียบ 7 วันก่อนหน้า · null = ยังไม่มีข้อมูล */
export function pushed(s) {
  const all = s.push || [], sum = a => { const h = a.filter(x => x.rounds !== null); return h.length ? h.reduce((o, x) => ({ sent: o.sent + x.sent, failed: o.failed + x.failed, bad: o.bad + x.bad, rounds: o.rounds + x.rounds, gone: o.gone + x.gone }), { sent: 0, failed: 0, bad: 0, rounds: 0, gone: 0 }) : null; };
  const now = sum(all.slice(-7)), prev = all.slice(0, 7).every(x => x.rounds !== null) && all.length === 14 ? sum(all.slice(0, 7)) : null, recent = sum(all.slice(-2));
  return { now, prev, recent, p: now && now.sent + now.failed ? pct(now.sent, now.sent + now.failed) : null };
}
/** เรื่องที่ต้องบอกในหน้าวันนี้ + หน้าระบบ (รูปแบบเดียวกับ think ใน brain.js) */
/* ---------- แบบสอบถาม (hub_study · migration 0042) · คำตอบมาจากใครก็ได้ → เชื่อเฉพาะคีย์ที่อยู่ในคำถาม ---------- */
const ask = id => Q.find(q => q.id === id), has = (q, k) => q.o && Object.hasOwn(q.o, k);
const picks = (q, x) => (q.t === 'many' ? [...new Set(Array.isArray(x) ? x : [])] : [x]).filter(k => typeof k === 'string' && has(q, k));
export function survey(all, group) {
  const rows = all.filter(r => isApp(r.source, r.answers) === (group === 'app')), n = rows.length;
  const count = id => { const q = ask(id), got = rows.map(r => picks(q, r.answers[id])).filter(x => x.length), by = Object.keys(q.o).map(k => ({ k, name: q.o[k], v: got.filter(x => x.includes(k)).length })); return { n: got.length, by, of: k => by.find(x => x.k === k).v }; };
  const charts = (group === 'app' ? ['best', 'miss', 'less', 'annoy', 'wtp', 'level'] : ['best', 'pains', 'late', 'quit', 'wtp', 'level']).map(id => { const c = count(id), q = ask(id), rowsOf = q.t === 'many' || id === 'best' ? [...c.by].sort((a, b) => b.v - a.v) : c.by;
    return { id, q: q.q, n: c.n, many: q.t === 'many', rows: rowsOf.map(x => ({ name: x.name, v: x.v, text: `${pct(x.v, c.n)}% (${num(x.v)})` })) }; }).filter(c => c.n);
  // ชอบหน้าไหน: % คิดจากคนที่มีความเห็น (ไม่นับ "ไม่เคยใช้") · เรียงจากชอบมาก
  const word = group === 'app' ? 0 : 1, val = (o, id, set) => { const k = o && typeof o === 'object' && Object.hasOwn(o, id) ? o[id] : null; return typeof k === 'string' && Object.hasOwn(set, k) ? k : null; };
  const shots = SHOTS.map(s => { const got = rows.map(r => ({ f: val(r.answers.shots, s.id, FEEL), w: val(r.answers.why, s.id, BECAUSE) })).filter(x => x.f), of = k => got.filter(x => x.f === k).length, m = got.length - of('skip');
    const why = Object.keys(BECAUSE).map(k => [BECAUSE[k], got.filter(x => x.f === 'no' && x.w === k).length]).filter(x => x[1]).sort((a, b) => b[1] - a[1]);
    return { id: s.id, name: s.name, n: m, skip: of('skip'), parts: ['love', 'meh', 'no'].map(k => ({ k, name: FEEL[k][word], v: of(k), p: pct(of(k), m) || 0 })), why: why.map(([t, v]) => `${t} ${num(v)}`).join(' ') }; })
    .filter(s => s.n || s.skip).sort((a, b) => b.parts[0].p - a.parts[0].p || b.n - a.n);
  const level = r => ask('level').o[picks(ask('level'), r.answers.level)[0]] || '', texts = get => rows.map(r => ({ text: get(r), at: r.at, level: level(r) })).filter(x => typeof x.text === 'string' && x.text.trim());
  const notes = [], top = (c, skip) => c.by.filter(x => x.k !== skip).sort((a, b) => b.v - a.v)[0], few = n < 10;
  if (n && few) notes.push({ k: 'ระวัง', t: `ตอบแค่ ${num(n)} คน ดูเป็นแนวทาง ยังสรุปไม่ได้` });
  const wtp = count('wtp'), paid = wtp.n - wtp.of('w0');
  if (group === 'app') {
    const bad = shots.filter(x => x.n).sort((x, y) => y.parts[2].p - x.parts[2].p)[0]; if (bad?.parts[2].v) notes.push({ k: 'ไม่ชอบสุด', t: `หน้า${bad.name.replace(/^หน้า/, '')} ${bad.parts[2].p}%${bad.why ? ` เพราะ${bad.why.split(' ')[0]}` : ''}` });
    const miss = count('miss'), less = count('less'), annoy = count('annoy'), m = pct(miss.of('very'), miss.n), known = less.n - less.of('new');
    if (miss.n) notes.push({ k: 'ขาดได้ไหม', t: `${m}% จะเสียดายมากถ้าไม่มีแอป เกณฑ์ที่คนทำแอปใช้กันคือ 40% ขึ้นไป`, tone: !few && m < 40 ? 'low' : '' });
    if (known) notes.push({ k: 'ลืมส่งงาน', t: `${pct(less.of('lots') + less.of('some'), known)}% ลืมน้อยลงหลังใช้แอป (ไม่นับคนเพิ่งเริ่ม)` });
    const w = annoy.n && top(annoy, 'none'); if (w?.v) notes.push({ k: 'กวนใจสุด', t: `${w.name} ${pct(w.v, annoy.n)}%` });
  } else {
    const late = count('late'), p = count('pains'), a = p.n && top(p);
    if (late.n) notes.push({ k: 'ลืมส่งงาน', t: `${pct(late.n - late.of('n0'), late.n)}% ลืมหรือส่งช้าอย่างน้อย 1 ครั้งเดือนที่แล้ว` });
    if (a?.v) notes.push({ k: 'เหนื่อยสุด', t: `${a.name} ${pct(a.v, p.n)}%` });
  }
  if (wtp.n) notes.push({ k: 'ยอมจ่าย', t: `${pct(paid, wtp.n)}% ยอมจ่ายรายเดือน และ ${pct(paid - wtp.of('w29'), wtp.n)}% ยอมจ่าย 30 บาทขึ้นไป` });
  return { n, title: group === 'app' ? 'คนใช้แอปบอกว่ายังไง' : 'คนที่ยังไม่ใช้เจออะไรอยู่', notes, shots, charts, wish: texts(r => r.answers.wish), contact: texts(r => r.contact) };
}
/** ช่องที่ขึ้นต้นด้วย = + - @ ใส่ ' นำ กัน Excel รันเป็นสูตร */
export function surveyCsv(rows) {
  const ids = Q.filter(q => q.t !== 'contact').map(q => q.id), one = (o, k) => (o && typeof o === 'object' ? o[k] : null), cell = v => `"${String(Array.isArray(v) ? v.join('|') : v ?? '').replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`;
  return '\ufeff' + [['at', 'source', ...SHOTS.map(x => 'shot_' + x.id), ...SHOTS.map(x => 'why_' + x.id), ...ids, 'contact'], ...rows.map(r => [r.at, r.source, ...SHOTS.map(x => one(r.answers.shots, x.id)), ...SHOTS.map(x => one(r.answers.why, x.id)), ...ids.map(k => r.answers[k]), r.contact])].map(r => r.map(cell).join(',')).join('\n');
}
/** การเชื่อม Google Classroom (hub_rooms.classroom) · บอกเฉพาะเรื่องที่มีจริง · แดง = งานของนักเรียนไม่เข้าแอปอยู่ */
export function classroom(c, now) {
  if (!c) return { title: 'ยังไม่ได้ติดตั้ง Google Classroom', notes: [] };
  if (!c.total) return { title: 'ยังไม่มีใครเชื่อม Google Classroom', notes: [] };
  const bad = c.revoked + c.blocked + c.retry + c.late, n = (k, v, t) => v > 0 && { k, t: `${num(v)} คน ${t}`, tone: 'low' };
  return { title: bad ? `Classroom ของ ${num(bad)} จาก ${num(c.total)} คนมีปัญหา` : `Classroom ของทั้ง ${num(c.total)} คนใช้ได้ปกติ`, notes: [
    n('หลุดแล้ว', c.revoked, 'งานใหม่ไม่เข้าจนกว่าจะเชื่อมใหม่เองในแอป'), n('ถูกปิดกั้น', c.blocked, 'โรงเรียนหรือ Google ไม่ให้แอปอ่าน'),
    n('ดึงไม่สำเร็จ', c.retry, 'ระบบจะลองใหม่เอง'), n('ค้าง', c.late, 'ไม่ได้ดึงงานเกิน 1 วัน ตัวดึงอาจหยุดทำงาน'),
    { k: 'ดึงล่าสุด', t: c.last ? when(c.last, now) : 'ยังไม่เคยดึงสำเร็จ' }, { k: 'ใน 7 วัน', t: `งานเข้าจาก Classroom ${num(c.tasks)} งาน เชื่อมใหม่ ${num(c.new)} คน` },
    c.rooms > 0 && { k: 'ห้อง', t: `${num(c.rooms)} ห้องรับงานจาก Classroom` }].filter(Boolean) };
}
export function sysTodos(s) {
  const out = [], push = pushed(s), r = push.recent;
  for (const q of quotas(s)) if (q.tone) out.push({ type: 'plan', id: 'plan-' + q.key, tag: 'sys', urgent: q.tone === 'full', score: q.tone === 'full' ? 90 : 28,
    title: q.now >= q.limit ? `${q.label}เต็มโควตาแผนฟรีแล้ว` : `${q.label}ใช้ไป ${Math.round(q.p)}% ของแผนฟรี`, sub: `${q.used} ${q.text}${q.tone === 'full' && q.key !== 'mau' && q.now < q.limit ? ' ถ้าเต็มแอปจะบันทึกไม่ได้' : ''}` });
  if (r && r.failed >= 10 && r.failed / (r.sent + r.failed) >= 0.3) { const w = s.fails?.[0]; out.push({ type: 'job', id: 'push-fail', tag: 'sys', urgent: true, score: 55, title: 'แจ้งเตือนส่งไม่ถึงหลายเครื่อง', sub: `ตั้งแต่เมื่อวานส่งไม่ถึง ${num(r.failed)} จาก ${num(r.sent + r.failed)} ครั้ง${w ? ` ส่วนใหญ่เพราะ${whyText(w.why)}` : ''}` }); }
  return out.sort((a, b) => b.score - a.score);
}
export function system(s, web) {
  const now = Date.parse(s.now), todos = sysTodos(s), jobs = (s.jobs || []).map(j => ({ ...j, state: jobState(j, now) })), broken = jobs.filter(j => ['off', 'late', 'bad'].includes(j.state));
  const n = (web && !web.ok ? 1 : 0) + broken.length + todos.length;
  const title = web && !web.ok ? 'เว็บเปิดไม่ได้ตอนนี้' : todos.find(x => x.urgent)?.title || (broken.length > 1 ? `งานอัตโนมัติ ${broken.length} ตัวมีปัญหา` : broken.length ? `งาน${jobName(broken[0].name)}มีปัญหา` : todos[0]?.title) || (s.jobs ? 'ระบบทำงานปกติ โควตายังเหลือ' : 'โควตายังเหลือ แต่เช็กงานอัตโนมัติไม่ได้');
  const total = (s.versions || []).reduce((a, v) => a + v.n, 0), top = s.versions?.[0];
  return { title, n, jobs, broken, quotas: quotas(s), push: pushed(s), top, total, share: top ? pct(top.n, total) : null };
}
const TABLE = { items: 'งาน วิชา และโน้ตของผู้ใช้', room_messages: 'ข้อความในห้อง', job_run_details: 'บันทึกงานอัตโนมัติ', audit_log_entries: 'บันทึกการเข้าสู่ระบบของ Supabase', refresh_tokens: 'การเข้าสู่ระบบที่ยังใช้อยู่', sessions: 'เครื่องที่เข้าสู่ระบบอยู่', users: 'บัญชี', profiles: 'โปรไฟล์', objects: 'รายชื่อไฟล์รูป', push_sent: 'ประวัติแจ้งเตือน 30 วัน', _http_response: 'คำตอบของตัวส่งแจ้งเตือน', client_errors: 'บั๊ก', account_events: 'ประวัติบัญชี', room_cards: 'การ์ดในห้อง', daily_activity: 'วันที่เปิดแอป', messages: 'ข้อความเรียลไทม์' };
export const tableName = t => TABLE[t.t] || (/^messages_\d/.test(t.t) ? 'ข้อความเรียลไทม์' : `${t.s}.${t.t}`);

/* ---------- ภาพรวม (หน้าวันนี้ · hub_totals · migration 0036) ---------- */
const TOTAL = [['active', 'คนใช้', 'คน', 'เคยเปิดแอป'], ['signups', 'สมัครใหม่', 'คน', 'บัญชีตอนนี้'], ['tasks', 'งานที่จด', 'งาน', ''], ['writers', 'คนที่จดงาน', 'คน', ''], ['rooms', 'ห้องที่มีคนใช้', 'ห้อง', 'ห้องตอนนี้'],
  ['msgs', 'ข้อความในห้อง', 'ข้อความ', ''], ['ai', 'ใช้ AI', 'ครั้ง', 'เก็บแค่ 30 วัน'], ['safe', 'ใช้ได้โดยไม่เจอบั๊ก', '%', 'เก็บแค่ 90 วัน'], ['gone', 'ลบบัญชี', 'คน', '']];
/** เพิ่ม/ลดจากช่วงก่อนหน้า · % ต่างไม่ถึง 2 จุด = พอ ๆ กัน · ลบบัญชีเพิ่ม = ไม่ดี */
function step(k, unit, now, prev) {
  const show = now === null ? '' : num(now) + (unit === '%' ? '%' : ''), was = prev === null ? '' : num(prev) + (unit === '%' ? '%' : '');
  if (now === null) return { v: null, show, text: 'ยังไม่ได้เก็บ', dir: null, tone: '' };
  if (prev === null) return { v: now, show, text: '', dir: null, tone: '' };
  const dir = unit === '%' ? (Math.abs(now - prev) < 2 ? 0 : Math.sign(now - prev)) : change(now, prev).dir, good = k === 'gone' ? -dir : dir;
  return { v: now, show, dir, text: now === prev ? 'เท่าเดิม' : dir > 0 ? `เพิ่มจาก ${was}` : dir < 0 ? `ลดจาก ${was}` : `เดิม ${was}`, tone: good > 0 ? 'good' : good < 0 ? 'low' : '' };
}
export function totals(d) {
  const rows = TOTAL.map(([key, label, unit, note]) => { const x = d.rows[key];
    return { key, label, unit, cells: x.now.map((n, i) => step(key, unit, n, x.prev[i])), all: { v: x.all, show: x.all === null ? '' : num(x.all), text: note, tone: '' }, days: x.days }; });
  // ประโยคสรุป: ใช้ 7 วันเทียบ 7 วันก่อนหน้า (วันเดียวแกว่ง 30 วันช้าไป)
  const pick = s => rows.filter(r => r.cells[1].dir === s).map(r => r.label).join(' '), up = pick(1), down = pick(-1), quiet = rows.every(r => r.key === 'safe' || !r.cells[1].v);
  const text = quiet ? '7 วันนี้ยังไม่มีการใช้งาน' : up || down ? `เทียบ 7 วันก่อนหน้า${up ? ` ที่เพิ่มคือ ${up}` : ''}${down ? ` ที่ลดคือ ${down}` : ''}` : '7 วันนี้พอ ๆ กับ 7 วันก่อนหน้า';
  const t0 = Date.parse(d.now) + 7 * 3600e3;
  return { text, rows, days: Array.from({ length: 30 }, (_, i) => new Date(t0 - (29 - i) * 864e5).toISOString().slice(0, 10)) };
}
