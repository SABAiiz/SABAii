// หน้าโน้ตงาน (0.18): โครงเดียวตั้งแต่ก่อนเริ่ม → กำลังทำ → ทำเสร็จ (0.70.3 ธีมเดียว "เรียบ" · เลิกให้เลือกธีม)
//   ชั้นหลัง: รูปโน้ต = หน้าปกจัตุรัส (ปัดซ้ายขวาดูโน้ตอื่น · ขึ้นลงดูงานอื่น)
//   แผ่นล่าง: ชื่องาน + วิชา/กำหนดส่ง/สถานะ · เส้นเวลา · ปุ่มหลัก · กระดาษโน้ตของงาน (จดเพิ่มได้)
//   ธีมเปลี่ยนแค่หน้าตา (พื้น กรอบรูป กระดาษ ตัวอักษร ปุ่ม) ด้วยคลาส body.nt-* ใน app.css — โครงและปุ่มอยู่ที่เดิมทุกธีม
// ปุ่ม "รูป" ไม่บังคับกล้อง — มือถือจะถามเองว่าถ่ายใหม่หรือเลือกจากคลัง
import { tr } from '../i18n.js';
import { h, ic, nameOf, tapKeys } from '../ui/kit.js';
import { S, dueInfo } from './shared.js';
import { durText, minText, forgotTimer, TYPES } from '../domain/tasks.js';
import { fromYMD, DOW_SHORT, MONTH_SHORT } from '../domain/dates.js';
import { noteLines, toggleLine, checkCount } from './noteedit.js';
import { classroomUrl } from './classroom.js';
import { isLong, briefOf } from './brief.js';

// 0.70.3 เจ้าของ: เลิกให้เลือกธีมโน้ต ใช้ "เรียบ" (หน้าโน้ตภาพเต็มจอ) อย่างเดียว · ค่า note_theme เดิมของผู้ใช้ไม่มีผลแล้ว
const OLD_THEMES = ['photo', 'book', 'night'];
export const noteTheme = () => 'clean';
export function applyNoteTheme() {
  for (const x of OLD_THEMES) document.body.classList.remove('nt-' + x);
  document.body.classList.add('nt-clean');
  document.body.classList.add('nv-a'); // 0.63 หน้าโน้ตแบบภาพเต็มจอ (มีผลกับธีมเรียบ)
}

const hhmm = iso => { const d = new Date(iso); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };

/** งานที่ตอบแล้วว่า "ยังทำอยู่" (ไม่ถามซ้ำ) */
const asked = new Set();
/** 0.53.37 ตัวเลขนาทีเลื่อนขึ้น (+) / ลง (−) ตอนเปลี่ยน · วาดใหม่ค่าเดิม = นิ่ง */
let lastPlan = null;
const planDir = plan => { const d = lastPlan == null ? 0 : Math.sign(plan - lastPlan); lastPlan = plan; return d > 0 ? '.up' : d < 0 ? '.down' : ''; };

const dayText = ymd => { const d = fromYMD(ymd); return `${DOW_SHORT[d.getDay()]} ${d.getDate()} ${MONTH_SHORT[d.getMonth()]}`; };
/* 0.99.22 โครงของหน้าเต็มจอ เรียงตามที่นักเรียนใช้: งานอะไร (รูป + ชื่อ) → ลงมือ (เริ่มทำ / ส่งแล้ว) → เมื่อไหร่ (วันส่ง / เตือน) → ของในงาน (โน้ต + รูปที่เดียวกัน) → ที่เหลือ
   ของชิ้นหนึ่งขึ้นที่เดียว: วิชากับ "เลยกำหนด" อยู่ใต้ชื่อแล้ว ไม่มีแถวซ้ำ · รูปแรกเป็นปกแล้ว ไม่ขึ้นในโน้ตอีก */
function facts(t, act, due, done) {
  const cell = (icon, label, value, go, cls = '') => h('button.ff' + cls, { type: 'button', onclick: go }, h('span.ff-ic', { 'aria-hidden': 'true', html: ic(icon) }), h('span', h('small', label), h('b', value)));
  const d = t.due_date && fromYMD(t.due_date);
  return h('div.ffacts',
    cell('cal', t.type === 'exam' ? tr`วันสอบ` : tr`วันส่ง`, d ? dayText(t.due_date) + (t.due_time ? ` ${t.due_time}${t.end_time ? '–' + t.end_time : ''}` : '') : tr`ใส่วันส่ง`, act.edit, (due.urgent && !done ? '.urgent' : '') + (d ? '' : '.none')),
    done ? '' : cell('bell', tr`เตือน`, act.remindText || tr`ตั้งเตือน`, act.remind, act.remindText ? '' : '.none'));
}
/** ที่เหลือของงาน (มีเมื่อไหร่ค่อยขึ้น): คำสั่งงาน · ที่ไหน · ในห้องส่งกันไปกี่คน */
function moreDetail(t, act) {
  const row = (icon, label, value, sub, go, cls = '') => h('button.fd-row' + cls, { type: 'button', onclick: go },
    h('span.fd-ic', { 'aria-hidden': 'true', html: ic(icon) }), h('span.fd-tx', h('small', label), h('b', value), sub ? h('span', sub) : ''), h('span.fd-go', { 'aria-hidden': 'true', html: ic('right') }));
  const room = act.room?.(), made = t.created_at ? new Date(t.created_at) : null;
  const rows = [
    t.description?.trim() && !isLong(t) ? row('info', tr`คำสั่งงาน`, t.description.trim(), '', act.edit, '.long') : '',
    classroomUrl(t) ? row('school', tr`งานจาก Classroom`, t.gc.course, tr`แตะเพื่อเปิดใน Classroom`, () => window.open(classroomUrl(t), '_blank', 'noopener')) : '',
    t.place ? row('flag', tr`ที่ไหน`, (/^\d/.test(t.place) ? tr`ห้อง ` : '') + t.place, '', act.edit) : '',
    room ? row('users', tr`ในห้อง ${room.name}`, tr`ส่งแล้ว ${room.done} จาก ${room.all} คน`, room.who, room.open) : ''].filter(Boolean);
  return h('div.fmore', isLong(t) ? h('div.br', briefOf(t)) : '', rows.length ? h('div.fd-list', rows) : '',
    made && !Number.isNaN(+made) ? h('p.fd-made', tr`เพิ่มเมื่อ ${made.getDate()} ${MONTH_SHORT[made.getMonth()]}${t.source === 'teacher' ? tr` · จากฟังครู` : t.source === 'sample' ? tr` · งานตัวอย่าง` : ''}`) : '');
}

/** เนื้อในแผ่นล่างตอนดูโน้ต
 *  act = { edit, add(kind), start, finish, finishAt(sec), pause, resume, elapsed(), plan, onTick(fn), doneToday, next{title,go}, home } */
export function notePane(t, s, notes, timer, act) {
  const doing = t.status === 'doing', done = t.status === 'done', todo = !doing && !done;
  const paused = doing && !!t.paused_at, plan = act.plan, due = dueInfo(t);
  const color = s?.color || '#69778F', subjName = nameOf(s) || tr`ไม่ระบุวิชา`;

  // หัว: ชื่องาน · วิชา · กำหนดส่ง (ก่อนเริ่ม) หรือสถานะ + เวลา
  const state = todo ? h('span.fdue' + (due.urgent ? '.urgent' : ''), due.text)
    : doing ? h('span.fstate' + (paused ? '.paused' : ''), paused ? tr`พักอยู่` : tr`กำลังทำ`)
    : h('span.fstate.ok', { html: ic('check') + tr`เสร็จแล้ว` });
  const head = h('div.fhead',
    h('div.ft', h('h2', h('span.ht', t.title)), h('div.fsub', h('span.fdot', { style: { '--c': color } }), subjName, ' · ', state, doing ? timer : '')),
    h('button.iconbtn.nedit', { 'aria-label': tr`แก้ไขงาน`, onclick: act.edit, html: ic('edit') }));

  // เส้นเวลา: ก่อนเริ่ม = ว่าง · กำลังทำ = ทำไปแล้ว / เหลือ · เสร็จ = เต็ม
  const fill = h('i.ffill'), mfill = h('i'), el = h('span'), left = h('span');
  const spent = sec => t.started_at || sec > 0 ? tr`ใช้เวลา ${minText(sec)}` : tr`ไม่ได้จับเวลา`; // แถบกับสรุปใช้ข้อความเดียวกัน
  const draw = sec => {
    const rem = plan - sec;
    el.textContent = todo ? tr`ยังไม่เริ่ม` : doing ? tr`ตั้งไว้ ${minText(plan)}` : spent(sec);
    left.textContent = todo ? tr`ตั้งไว้ ${minText(plan)}` : doing ? (rem >= 0 ? tr`เหลืออีก ` + durText(rem) : tr`เลยเวลามา ` + durText(-rem)) : tr`เสร็จ ` + (t.completed_at ? hhmm(t.completed_at) : '');
    left.classList.toggle('over', doing && rem < 0);
    fill.classList.toggle('over', doing && rem < 0);
    fill.style.width = (todo ? 0 : doing ? Math.min(100, sec / plan * 100) : 100).toFixed(2) + '%';
    mfill.style.width = fill.style.width;
    // ลืมกดหยุด? ถามครั้งเดียวต่องาน (กด "ยังทำอยู่" แล้วไม่ถามอีกจนปิดแอป)
    const hid = !(doing && !paused && !asked.has(t.id) && forgotTimer(sec, plan));
    if (hid !== ask.hidden) { ask.hidden = hid; act.fit?.(!hid); } // ถามแทนที่ปุ่ม → แผ่นสูงขึ้นพอดีกล่อง
    if (!ask.hidden) askMsg.textContent = tr`จับเวลามา ${minText(sec)} แล้ว`;
  };
  const askMsg = h('small');
  const ask = h('div.fask', { hidden: true, role: 'alert' },
    h('div.fasktx', h('b', tr`ยังทำงานนี้อยู่ไหม?`), askMsg),
    h('div.faskbt',
      h('button', { onclick: () => { asked.add(t.id); ask.hidden = true; act.fit?.(false); } }, tr`ยังทำอยู่`),
      h('button.pri', { onclick: () => act.finishAt(plan) }, tr`เสร็จแล้ว นับ ${minText(plan)}`)));
  if (doing) act.onTick(draw);
  draw(act.elapsed());
  const bar = h('div.fprog', h('div.fbar', { 'aria-hidden': 'true' }, fill), h('div.ftimes', el, left), ask);

  // ปุ่มหลัก (ตำแหน่งเดียวกันทุกสถานะ)
  const ctl = todo
    ? h('div.fctl.one.has-step', // 0.53 ตั้งเวลาโฟกัสก่อนเริ่ม − 25 + (ทีละ 5 นาที) แบบปุ่มเพิ่มลดในแดชบอร์ดกระจกเข้ม
        act.setPlan ? h('div.fstep', { role: 'group', 'aria-label': tr`เวลาโฟกัส` },
          h('button', { onclick: () => act.setPlan(-5), disabled: plan <= 300, 'aria-label': tr`ลด 5 นาที`, html: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12"/></svg>' }),
          h('b' + planDir(plan), { 'aria-live': 'polite' }, String(Math.round(plan / 60)), h('small', tr`นาที`)),
          h('button', { onclick: () => act.setPlan(5), disabled: plan >= 10800, 'aria-label': tr`เพิ่ม 5 นาที`, html: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6v12M6 12h12"/></svg>' })) : '',
        h('button.fstart', { onclick: act.start, html: ic('play') + tr`<span>เริ่มทำ</span>` + (act.setPlan ? '' : `<small>${minText(plan)}</small>`) }))
    : doing
      ? h('div.fctl',
          h('button.fplay', { onclick: paused ? act.resume : act.pause, 'aria-label': paused ? tr`ทำต่อ` : tr`พัก`, html: ic(paused ? 'play' : 'pause') + `<span>${paused ? tr`ทำต่อ` : tr`พัก`}</span>` }),
          h('button.ffinish', { onclick: act.finish, html: ic('check') + tr`<span>ทำเสร็จแล้ว</span>` }))
      : h('div.fctl',
          h('button.fplay', { onclick: act.home, html: ic('home') + tr`<span>หน้าแรก</span>` }),
          act.next
            ? h('button.ffinish.fnextbtn', { onclick: act.next.go, 'aria-label': tr`งานถัดไป ${act.next.title}` }, h('span.fnext', tr`งานถัดไป`, h('small', act.next.title)), h('span', { html: ic('arrow') }))
            : h('button.ffinish', { onclick: act.home }, tr`ไม่มีงานค้างแล้ว`));

  // กระดาษโน้ต: โน้ตข้อความของงาน + ปุ่มจดเพิ่ม · เสร็จแล้ว = สรุป
  const texts = notes.filter(n => n.kind === 'text' && n.text);
  const tool = (kind, icon, label, verb = tr`เพิ่มโน้ต`) => h('button.ftool', { onclick: () => act.add(kind), 'aria-label': `${verb}${label}`, title: label, html: ic(icon) + `<small>${label}</small>` }); // 0.71 ชื่อใต้ไอคอน (ไอคอนสมุดเดาไม่ออก)
  // 0.56.4 ดินสอ = เขียนต่อในโน้ตข้อความเดิม (ไม่สร้างหน้าใหม่) · แตะบรรทัดโน้ต = แก้โน้ตนั้น
  const tools = h('span.ftools', tool('text', 'text', tr`เขียน`, texts.length ? tr`เขียนต่อโน้ต` : tr`เพิ่มโน้ต`), tool('photo', 'camera', tr`รูป`), tool('voice', 'mic', tr`เสียง`), tool('book', 'notebook', tr`สมุด`));
  const line = n => h('p', act.editNote ? { role: 'button', tabindex: '0', onclick: () => act.editNote(n), onkeydown: tapKeys(() => act.editNote(n)) } : {}, n.text.trim());
  const more = moreDetail(t, act);
  const pics = notes.filter(n => n.id !== act.cover?.id && ((n.kind === 'image' && n.blob) || n.kind === 'page'));
  const gal = pics.length ? h('div.fd-pics' + (pics.length > 1 ? '.many' : ''), pics.map(n => act.pic(n, pics.length === 1))) : '';
  const paper = done
    ? h('div.fpaper', h('div.fp-card', h('header', h('span', tr`สรุปงานนี้`)),
        h('p', spent(act.elapsed())), h('p', tr`เสร็จวันนี้ ${act.doneToday} งาน`)),
        texts.length || pics.length ? h('div.fmore.fd-notes', h('div.fp-card', h('header', h('span', tr`โน้ต`)), texts.map(line), gal)) : '', more)
    : h('div.fpaper', h('div.fp-card', h('header', h('span', tr`โน้ต`), tools),
        texts.length ? noteBody(t.id, texts, act) : h('button.fp-add', { onclick: () => act.add('text') }, tr`จดโน้ต…`), gal) /* 0.62 เดิม "ยังไม่มีโน้ตข้อความ · ดูรูปด้านบน" */, more);
  const cc = texts.map(n => checkCount(n.text)).filter(Boolean).reduce((a, c) => ({ n: a.n + c.n, done: a.done + c.done }), { n: 0, done: 0 });
  if (cc.n && !done) paper.querySelector('header > span').append(h('b.fck-n', tr` · ติ๊กแล้ว ${cc.done}/${cc.n}`));

  // 0.99.21 แถบย่อตอนเลื่อนลง (แบบแถบเพลงของ Spotify): ชื่อ + ปุ่มหลักยังกดได้ ไม่ต้องเลื่อนกลับ
  const mb = (cls, label, icon, go) => h('button.' + cls, { type: 'button', 'aria-label': label, title: label, onclick: go, html: ic(icon) });
  const mini = h('div.fmini', h('div.fm-t', h('b', t.title), h('small', h('span.fdot', { style: { '--c': color } }), subjName, ' · ', h('span' + (todo && due.urgent ? '.urgent' : ''), todo ? due.text : doing ? (paused ? tr`พักอยู่` : tr`กำลังทำ`) : tr`เสร็จแล้ว`))),
    done ? '' : mb('fm-ok', doneText(t), 'check', act.finish),
    done ? '' : todo ? mb('fm-go', tr`เริ่มทำ`, 'play', act.start) : mb('fm-go', paused ? tr`ทำต่อ` : tr`พัก`, paused ? 'play' : 'pause', paused ? act.resume : act.pause),
    doing ? h('span.fm-bar', { 'aria-hidden': 'true' }, mfill) : '');
  const hero = act.cover ? h('button.fhero', { type: 'button', 'aria-label': tr`ดูรูปของงานเต็มจอ`, onclick: act.cover.open }, h('img', { src: act.cover.src, alt: '', decoding: 'async' })) : '';
  // กำลังทำอยู่มีปุ่ม "ทำเสร็จแล้ว" ในแถวหลักแล้ว → ปุ่มนี้เฉพาะก่อนเริ่ม
  const sent = todo ? h('button.fd-done', { type: 'button', onclick: act.finish }, h('span', { 'aria-hidden': 'true', html: ic('check') }), doneText(t)) : '';
  return [h('div.fpane.' + (todo ? 'is-todo' : doing ? 'is-doing' : 'is-done') + (act.cover ? '.has-hero' : ''), hero, head, bar, ctl, sent, facts(t, act, due, done), paper), mini];
}
const doneText = t => t.type === 'exam' ? tr`สอบเสร็จแล้ว` : tr`ส่งงานนี้แล้ว`;

/** 0.99.21 โน้ตในหน้ารายละเอียด (แบบการ์ดเนื้อเพลง): สั้น = ตัวใหญ่ · ยาว = เห็นช่วงต้นแล้วกดแสดงทั้งหมด (จำว่ากางไว้จนปิดแอป) */
const opened = new Set();
function noteBody(id, texts, act) {
  const all = texts.map(n => n.text.trim()).join('\n'), long = all.length > 260 || all.split('\n').length > 7 || texts.length > 4;
  const box = h('div.fn-body' + (all.length <= 90 ? '.big' : '') + (long && !opened.has(id) ? '.cut' : ''), texts.map(n => paperNote(n, act)));
  if (!long || opened.has(id)) return box;
  const btn = h('button.fn-more', { type: 'button', onclick: () => { opened.add(id); box.classList.remove('cut'); btn.remove(); } }, tr`แสดงโน้ตทั้งหมด`);
  return [box, btn];
}

/** 0.57 โน้ตข้อความในแผ่นล่าง: แตะช่องติ๊ก = ติ๊กเลย · แตะข้อความ = เปิดหน้าโน้ต */
function paperNote(n, act) {
  const edit = act.editNote ? { role: 'button', tabindex: '0', onclick: () => act.editNote(n), onkeydown: tapKeys(() => act.editNote(n)) } : {};
  const ls = noteLines(n.text.trim());
  if (!ls.some(l => l.ck)) return h('p', edit, n.text.trim());
  return h('div.fnote', ls.map((l, i) => !l.ck ? h('p', edit, l.text || '\u00a0')
    : h('p.fck' + (l.on ? '.on' : ''),
        h('button.fck-b', { type: 'button', 'aria-pressed': String(l.on), 'aria-label': `${l.on ? tr`เลิกติ๊ก` : tr`ติ๊ก`} ${l.text}`, onclick: e => { e.stopPropagation(); toggleLine(n, i); } }),
        h('span', edit, l.text))));
}
