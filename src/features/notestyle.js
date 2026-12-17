// หน้าโน้ตงาน (0.18): โครงเดียวตั้งแต่ก่อนเริ่ม → กำลังทำ → ทำเสร็จ + "ธีมโน้ต" 4 แบบให้เลือก (ตอนเข้าแอปครั้งแรก / หน้าฉัน)
//   ชั้นหลัง: รูปโน้ต = หน้าปกจัตุรัส (ปัดซ้ายขวาดูโน้ตอื่น · ขึ้นลงดูงานอื่น)
//   แผ่นล่าง: ชื่องาน + วิชา/กำหนดส่ง/สถานะ · เส้นเวลา · ปุ่มหลัก · กระดาษโน้ตของงาน (จดเพิ่มได้)
//   ธีมเปลี่ยนแค่หน้าตา (พื้น กรอบรูป กระดาษ ตัวอักษร ปุ่ม) ด้วยคลาส body.nt-* ใน app.css — โครงและปุ่มอยู่ที่เดิมทุกธีม
// ปุ่ม "รูป" ไม่บังคับกล้อง — มือถือจะถามเองว่าถ่ายใหม่หรือเลือกจากคลัง
import { h, ic, nameOf } from '../ui/kit.js';
import { S, dueInfo } from './shared.js';
import { durText, minText, forgotTimer } from '../domain/tasks.js';
import { noteLines, toggleLine, checkCount } from './noteedit.js';

export const NOTE_THEMES = [
  { id: 'clean', name: 'เรียบ', desc: 'พื้นสว่างอมสีรูปโน้ต แผ่นขาว ปุ่มฟ้า' },
  { id: 'photo', name: 'ภาพ', desc: 'พื้นสีจากรูปโน้ตไล่ลงเข้ม ตัวหนังสือขาว' },
  { id: 'book', name: 'สมุด', desc: 'กระดาษกราฟ รูปแบบโพลารอยด์ ชื่องานลายมือ ปุ่มสติกเกอร์' },
  { id: 'night', name: 'กลางคืน', desc: 'มืดสนิท แสงน้อย สบายตาตอนทำการบ้านดึก ๆ' },
];
// ผู้ใช้เดิมที่เคยเลือกหน้าตา 6 แบบ (note_style 1–6) → ธีมที่ใกล้ที่สุด
const FROM_OLD = { 1: 'clean', 2: 'night', 3: 'clean', 4: 'book', 5: 'photo', 6: 'clean' };
export const noteTheme = () => {
  const p = S().prefs;
  return NOTE_THEMES.some(x => x.id === p.note_theme) ? p.note_theme : FROM_OLD[Number(p.note_style)] || 'clean';
};
export const themeName = id => NOTE_THEMES.find(x => x.id === id)?.name || NOTE_THEMES[0].name;
export const themePreview = id => `assets/note-styles/nt-${id}.jpg`;
export function applyNoteTheme() {
  const v = noteTheme();
  for (const x of NOTE_THEMES) document.body.classList.toggle('nt-' + x.id, x.id === v);
  // ทดลองหน้าตาหน้าโน้ต (ชั่วคราว ให้เจ้าของเลือก): localStorage sabaii-nv = a | b | c
  let nv = ''; try { nv = localStorage.getItem('sabaii-nv') || ''; } catch {}
  for (const x of ['a', 'b', 'c']) document.body.classList.toggle('nv-' + x, x === nv);
  let nvt = ''; try { nvt = localStorage.getItem('sabaii-nvt') || ''; } catch {}
  document.body.classList.toggle('nvt-d', nvt === 'd');
}

const hhmm = iso => { const d = new Date(iso); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };

/** งานที่ตอบแล้วว่า "ยังทำอยู่" (ไม่ถามซ้ำ) */
const asked = new Set();
/** 0.53.37 ตัวเลขนาทีเลื่อนขึ้น (+) / ลง (−) ตอนเปลี่ยน · วาดใหม่ค่าเดิม = นิ่ง */
let lastPlan = null;
const planDir = plan => { const d = lastPlan == null ? 0 : Math.sign(plan - lastPlan); lastPlan = plan; return d > 0 ? '.up' : d < 0 ? '.down' : ''; };

/** เนื้อในแผ่นล่างตอนดูโน้ต
 *  act = { edit, add(kind), start, finish, finishAt(sec), pause, resume, elapsed(), plan, onTick(fn), doneToday, next{title,go}, home } */
export function notePane(t, s, notes, timer, act) {
  const doing = t.status === 'doing', done = t.status === 'done', todo = !doing && !done;
  const paused = doing && !!t.paused_at, plan = act.plan, due = dueInfo(t);
  const color = s?.color || '#69778F', subjName = nameOf(s) || 'ไม่ระบุวิชา';

  // หัว: ชื่องาน · วิชา · กำหนดส่ง (ก่อนเริ่ม) หรือสถานะ + เวลา
  const state = todo ? h('span.fdue' + (due.urgent ? '.urgent' : ''), due.text)
    : doing ? h('span.fstate' + (paused ? '.paused' : ''), paused ? 'พักอยู่' : 'กำลังทำ')
    : h('span.fstate.ok', { html: ic('check') + 'เสร็จแล้ว' });
  const head = h('div.fhead',
    h('div.ft', h('h2', h('span.ht', t.title)), h('div.fsub', h('span.fdot', { style: { '--c': color } }), subjName, ' · ', state, doing ? timer : '')),
    h('button.iconbtn.nedit', { 'aria-label': 'แก้ไขงาน', onclick: act.edit, html: ic('edit') }));

  // เส้นเวลา: ก่อนเริ่ม = ว่าง · กำลังทำ = ทำไปแล้ว / เหลือ · เสร็จ = เต็ม
  const fill = h('i.ffill'), el = h('span'), left = h('span');
  const draw = sec => {
    const rem = plan - sec;
    el.textContent = todo ? 'ยังไม่เริ่ม' : doing ? `ตั้งไว้ ${minText(plan)}` : `ใช้เวลา ${minText(sec)}`;
    left.textContent = todo ? `ตั้งไว้ ${minText(plan)}` : doing ? (rem >= 0 ? 'เหลืออีก ' + durText(rem) : 'เลยเวลามา ' + durText(-rem)) : 'เสร็จ ' + (t.completed_at ? hhmm(t.completed_at) : '');
    left.classList.toggle('over', doing && rem < 0);
    fill.classList.toggle('over', doing && rem < 0);
    fill.style.width = (todo ? 0 : doing ? Math.min(100, sec / plan * 100) : 100).toFixed(2) + '%';
    // ลืมกดหยุด? ถามครั้งเดียวต่องาน (กด "ยังทำอยู่" แล้วไม่ถามอีกจนปิดแอป)
    const hid = !(doing && !paused && !asked.has(t.id) && forgotTimer(sec, plan));
    if (hid !== ask.hidden) { ask.hidden = hid; act.fit?.(!hid); } // ถามแทนที่ปุ่ม → แผ่นสูงขึ้นพอดีกล่อง
    if (!ask.hidden) askMsg.textContent = `จับเวลามา ${minText(sec)} แล้ว`;
  };
  const askMsg = h('small');
  const ask = h('div.fask', { hidden: true, role: 'alert' },
    h('div.fasktx', h('b', 'ยังทำงานนี้อยู่ไหม?'), askMsg),
    h('div.faskbt',
      h('button', { onclick: () => { asked.add(t.id); ask.hidden = true; act.fit?.(false); } }, 'ยังทำอยู่'),
      h('button.pri', { onclick: () => act.finishAt(plan) }, `เสร็จแล้ว นับ ${minText(plan)}`)));
  if (doing) act.onTick(draw);
  draw(act.elapsed());
  const bar = h('div.fprog', h('div.fbar', { 'aria-hidden': 'true' }, fill), h('div.ftimes', el, left), ask);

  // ปุ่มหลัก (ตำแหน่งเดียวกันทุกสถานะ)
  const ctl = todo
    ? h('div.fctl.one.has-step', // 0.53 ตั้งเวลาโฟกัสก่อนเริ่ม − 25 + (ทีละ 5 นาที) แบบปุ่มเพิ่มลดในแดชบอร์ดกระจกเข้ม
        act.setPlan ? h('div.fstep', { role: 'group', 'aria-label': 'เวลาโฟกัส' },
          h('button', { onclick: () => act.setPlan(-5), disabled: plan <= 300, 'aria-label': 'ลด 5 นาที', html: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12"/></svg>' }),
          h('b' + planDir(plan), { 'aria-live': 'polite' }, String(Math.round(plan / 60)), h('small', 'นาที')),
          h('button', { onclick: () => act.setPlan(5), disabled: plan >= 10800, 'aria-label': 'เพิ่ม 5 นาที', html: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6v12M6 12h12"/></svg>' })) : '',
        h('button.fstart', { onclick: act.start, html: ic('play') + `<span>เริ่มทำ</span>` + (act.setPlan ? '' : `<small>${minText(plan)}</small>`) }))
    : doing
      ? h('div.fctl',
          h('button.fplay', { onclick: paused ? act.resume : act.pause, 'aria-label': paused ? 'ทำต่อ' : 'พัก', html: ic(paused ? 'play' : 'pause') + `<span>${paused ? 'ทำต่อ' : 'พัก'}</span>` }),
          h('button.ffinish', { onclick: act.finish, html: ic('check') + '<span>ทำเสร็จแล้ว</span>' }))
      : h('div.fctl',
          h('button.fplay', { onclick: act.home, html: ic('home') + '<span>หน้าแรก</span>' }),
          act.next
            ? h('button.ffinish.fnextbtn', { onclick: act.next.go, 'aria-label': `งานถัดไป ${act.next.title}` }, h('span.fnext', 'งานถัดไป', h('small', act.next.title)), h('span', { html: ic('arrow') }))
            : h('button.ffinish', { onclick: act.home }, 'ไม่มีงานค้างแล้ว'));

  // กระดาษโน้ต: โน้ตข้อความของงาน + ปุ่มจดเพิ่ม · เสร็จแล้ว = สรุป
  const texts = notes.filter(n => n.kind === 'text' && n.text);
  const tool = (kind, icon, label, verb = 'เพิ่มโน้ต') => h('button.ftool', { onclick: () => act.add(kind), 'aria-label': `${verb}${label}`, title: label, html: ic(icon) });
  // 0.56.4 ดินสอ = เขียนต่อในโน้ตข้อความเดิม (ไม่สร้างหน้าใหม่) · แตะบรรทัดโน้ต = แก้โน้ตนั้น
  const tools = h('span.ftools', tool('text', 'text', 'ข้อความ', texts.length ? 'เขียนต่อโน้ต' : 'เพิ่มโน้ต'), tool('photo', 'camera', 'รูป'), tool('voice', 'mic', 'เสียง'), tool('book', 'notebook', 'สมุด'));
  const paper = done
    ? h('div.fpaper', h('header', h('span', 'สรุปงานนี้')),
        h('p', `ใช้เวลา ${t.started_at ? minText(act.elapsed()) : '–'}`), h('p', `เสร็จวันนี้ ${act.doneToday} งาน`))
    : h('div.fpaper', h('header', h('span', `โน้ตของงานนี้${notes.length ? ` · ${notes.length}` : ''}`), tools),
        texts.length ? texts.slice(0, 4).map(n => paperNote(n, act)) : h('button.fp-add', { onclick: () => act.add('text') }, 'จดโน้ต…') /* 0.62 เดิม "ยังไม่มีโน้ตข้อความ · ดูรูปด้านบน" */);
  const cc = texts.map(n => checkCount(n.text)).filter(Boolean).reduce((a, c) => ({ n: a.n + c.n, done: a.done + c.done }), { n: 0, done: 0 });
  if (cc.n && !done) paper.querySelector('header > span').append(h('b.fck-n', ` · ${cc.done}/${cc.n}`));

  return [h('div.fpane.' + (todo ? 'is-todo' : doing ? 'is-doing' : 'is-done'), head, bar, ctl, paper)];
}

/** 0.57 โน้ตข้อความในแผ่นล่าง: แตะช่องติ๊ก = ติ๊กเลย · แตะข้อความ = เปิดหน้าโน้ต */
function paperNote(n, act) {
  const edit = act.editNote ? { role: 'button', tabindex: '0', onclick: () => act.editNote(n), onkeydown: e => { if (e.key === 'Enter') act.editNote(n); } } : {};
  const ls = noteLines(n.text.trim());
  if (!ls.some(l => l.ck)) return h('p', edit, n.text.trim());
  return h('div.fnote', ls.map((l, i) => !l.ck ? h('p', edit, l.text || '\u00a0')
    : h('p.fck' + (l.on ? '.on' : ''),
        h('button.fck-b', { type: 'button', 'aria-pressed': String(l.on), 'aria-label': `${l.on ? 'เลิกติ๊ก' : 'ติ๊ก'} ${l.text}`, onclick: e => { e.stopPropagation(); toggleLine(n, i); } }),
        h('span', edit, l.text))));
}
