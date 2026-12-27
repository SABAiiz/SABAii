// 0.99.66 Google Classroom → งาน (supabase/functions/classroom/map.js) + แจ้งเตือนงานใหม่
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dueOf, detailOf, wanted, courseName, subjectFor, remindAt, plan, needSubs, taskId } from '../supabase/functions/classroom/map.js';
import { remindBefore } from '../src/domain/tasks.js';
import { compose } from '../supabase/functions/push-reminders/compose.js';

const NOW = Date.parse('2026-12-26T10:00:00+07:00');
const S = [{ id: 's1', name: 'คณิตศาสตร์', aliases: ['คณิต', 'เลข', 'math'] }, { id: 's2', name: 'ภาษาไทย', aliases: ['ไทย'] }, { id: 's3', name: 'วิทยาศาสตร์', aliases: ['วิทย์', 'science'] }, { id: 's4', name: 'ภาษาอังกฤษ', aliases: ['อังกฤษ', 'eng', 'english'] }];
const rowsOf = (...r) => [...S.map((s, i) => ({ kind: 'subject', id: s.id, data: s, deleted: false, seq: i + 1 })), ...r];
const course = { id: '11', name: 'ค31101 คณิตศาสตร์ ม.4/2' };
const work = (o = {}) => ({ id: '77', title: 'แบบฝึกหัด 4.3', state: 'PUBLISHED', description: 'ทำข้อ 1-10', creationTime: '2026-12-26T01:00:00Z', dueDate: { year: 2026, month: 12, day: 28 }, dueTime: { hours: 16, minutes: 59 }, alternateLink: 'https://classroom.google.com/c/MTE/a/Nzc/details', ...o });
const room = (works, states = {}) => [{ course, works, subs: new Map(works.map(w => [w.id, { courseWorkId: w.id, state: states[w.id] || 'NEW', updateTime: '2026-12-26T02:00:00Z' }])) }];
const run = (rooms, rows = rowsOf(), o = {}) => plan({ rooms, rows, now: NOW, ...o });
const saved = (op, patch = {}) => ({ kind: 'task', id: op.id, data: { ...op.data, ...patch }, deleted: false, seq: 50 });

test('กำหนดส่ง: UTC → วันเวลาไทย · 23:59 = ไม่ใส่เวลา · ข้ามวัน · เที่ยงคืน UTC (dueTime ว่าง)', () => {
  assert.deepEqual([dueOf(work()).date, dueOf(work()).time], ['2026-12-28', null]);
  const late = dueOf({ dueDate: { year: 2026, month: 12, day: 31 }, dueTime: { hours: 18, minutes: 30 } });
  assert.deepEqual([late.date, late.time], ['2027-01-01', '01:30']);
  assert.deepEqual([dueOf({ dueDate: { year: 2026, month: 1, day: 5 }, dueTime: {} }).time], ['07:00']);
  assert.deepEqual([dueOf({ dueDate: { year: 2026, month: 1, day: 5 } }).date, dueOf({}).date], ['2026-01-05', null]);
});
test('ดึงเฉพาะงานที่ยังมีความหมาย: ยังไม่ถึงกำหนด/เลยไม่เกิน 7 วัน · ไม่มีกำหนด = โพสต์ใน 14 วัน', () => {
  assert.equal(wanted(work(), NOW), true);
  assert.equal(wanted(work({ dueDate: { year: 2026, month: 12, day: 21 } }), NOW), true);
  assert.equal(wanted(work({ dueDate: { year: 2026, month: 12, day: 10 } }), NOW), false);
  assert.equal(wanted(work({ dueDate: undefined }), NOW), true);
  assert.equal(wanted(work({ dueDate: undefined, creationTime: '2026-08-01T00:00:00Z' }), NOW), false);
  assert.equal(wanted(work({ state: 'DRAFT' }), NOW), false);
});
test('ชื่อห้องเรียน → วิชา: ตัดรหัสวิชากับห้อง · จับคู่วิชาเดิม · ไม่ใช่ = ไม่เดา', () => {
  assert.equal(courseName('ค31101 คณิตศาสตร์ ม.4/2'), 'คณิตศาสตร์');
  assert.equal(courseName('ชีววิทยา (ว30241) ชั้นมัธยมศึกษาปีที่ 4/1'), 'ชีววิทยา');
  assert.equal(courseName('ม.4/2'), 'ม.4/2');
  const of = n => subjectFor(n, S)?.id || null;
  assert.equal(of('ค31101คณิตศาสตร์พื้นฐาน'), 's1'); assert.equal(of('คณิตเพิ่มเติม ม.4'), 's1'); assert.equal(of('English 4/2'), 's4');
  assert.equal(of('ประวัติศาสตร์ไทย'), null); assert.equal(of('วิทยาการคำนวณ'), null); assert.equal(of('โฮมรูม ม.4/2'), null);
  assert.equal(subjectFor('คณิตศาสตร์', [{ ...S[0], hidden: true }]), null);
});
test('งานใหม่: ครบช่องของแอป · วิชาเดิม · รายละเอียด + ไฟล์แนบ · ลิงก์กลับ Classroom เท่านั้น', () => {
  const [op, ...rest] = run(room([work({ materials: [{ driveFile: { driveFile: { title: 'ใบงาน.pdf', alternateLink: 'https://drive.google.com/file/d/1' } } }, { link: { url: 'javascript:alert(1)', title: 'ลิงก์แปลก' } }] })]));
  assert.equal(rest.length, 0);
  assert.equal(op.id, taskId('11', '77')); assert.equal(op.seq, null);
  assert.equal(op.data.subject_id, 's1'); assert.equal(op.data.due_date, '2026-12-28'); assert.equal(op.data.source, 'classroom');
  assert.equal(op.data.description, 'ทำข้อ 1-10');
  assert.deepEqual(op.data.gc.files, [{ n: 'ใบงาน.pdf', u: 'https://drive.google.com/file/d/1', k: 'file' }, { n: 'ลิงก์แปลก', u: '', k: 'link' }]);
  assert.equal(op.data.gc.url, 'https://classroom.google.com/c/MTE/a/Nzc/details');
  assert.equal('remind_at' in op.data, false);
  assert.equal(run(room([work({ alternateLink: 'javascript:alert(1)' })]))[0].data.gc.url, '');
  assert.ok(detailOf({ description: 'ก'.repeat(9000) }).length <= 2000);
});
test('เตือนก่อนส่ง (เปิดแจ้งเตือนไว้): เวลาเดียวกับที่แอปตั้งให้', () => {
  assert.equal(run(room([work()]), rowsOf(), { remind: true })[0].data.remind_at, '2026-12-27T12:00:00.000Z');
  const tz = process.env.TZ; process.env.TZ = 'Asia/Bangkok';
  for (const d of ['2026-12-28', '2026-12-27', '2026-12-26', '2026-12-20', null]) assert.equal(remindAt(d, NOW), remindBefore(d, new Date(NOW)), String(d));
  if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz;
});
test('ส่งใน Classroom แล้ว = ไม่ดึงเข้ามา · รู้สถานะไม่ครบ = รอ ไม่เดา', () => {
  assert.deepEqual(run(room([work()], { 77: 'TURNED_IN' })), []);
  assert.deepEqual(run([{ course, works: [work()], subs: null }]), []);
});
test('วิชาที่ไม่มีในแอป: สร้างครั้งเดียว · เคยลบ = ไม่สร้างกลับ', () => {
  const c = { id: '12', name: 'วิทยาการคำนวณ ม.4/2' }, r = [{ course: c, works: [work(), work({ id: '78' })], subs: new Map() }];
  const ops = run(r);
  assert.deepEqual(ops.map(o => o.kind), ['subject', 'task', 'task']);
  assert.equal(ops[0].data.name, 'วิทยาการคำนวณ'); assert.equal(ops[1].data.subject_id, 's_gc12'); assert.equal(ops[2].data.subject_id, 's_gc12');
  const gone = run(r, rowsOf({ kind: 'subject', id: 's_gc12', data: null, deleted: true, seq: 9 }));
  assert.deepEqual(gone.map(o => o.data.subject_id), [null, null]);
});
test('ดึงซ้ำ: ไม่มีอะไรเปลี่ยน = ไม่เขียน · ผู้ใช้ลบแล้ว = ไม่กลับมา', () => {
  const [op] = run(room([work()]));
  assert.deepEqual(run(room([work()]), rowsOf(saved(op))), []);
  assert.deepEqual(run(room([work({ title: 'ใหม่' })]), rowsOf(saved(op, { deleted_at: '2026-12-26T03:00:00Z' }))), []);
  assert.deepEqual(run(room([work()]), rowsOf({ kind: 'task', id: op.id, data: null, deleted: true, seq: 60 })), []);
});
test('ครูเพิ่มไฟล์ทีหลัง → ได้ไฟล์ · ฐานข้อมูลสลับลำดับช่อง = ไม่นับว่าเปลี่ยน', () => {
  const w = work({ materials: [{ link: { url: 'https://a.example/x', title: 'ก' } }] }), [op] = run(room([work()]));
  const [a] = run(room([w]), rowsOf(saved(op)));
  assert.equal(a.data.gc.files.length, 1);
  const flip = saved(a, { gc: { ...a.data.gc, files: a.data.gc.files.map(({ n, u, k }) => ({ k, n, u })) } });
  assert.deepEqual(run(room([w]), rowsOf(flip)), []);
});
test('ครูเลื่อนวันส่ง/แก้ชื่อ → ตามครู · ช่องที่นักเรียนแก้เองไม่ถูกทับ · เวลาเตือนที่แอปตั้งขยับตาม', () => {
  const [op] = run(room([work()]), rowsOf(), { remind: true });
  const moved = work({ title: 'แบบฝึกหัด 4.4', dueDate: { year: 2026, month: 12, day: 30 } });
  const [a] = run(room([moved]), rowsOf(saved(op)));
  assert.equal(a.seq, 50); assert.equal(a.data.title, 'แบบฝึกหัด 4.4'); assert.equal(a.data.due_date, '2026-12-30'); assert.equal(a.data.remind_at, '2026-12-29T12:00:00.000Z');
  assert.equal(a.data.gc.ok, false); assert.equal(a.data.gc.was, '2026-12-28');
  const [seen] = run(room([work({ title: 'ชื่อใหม่' })]), rowsOf(saved(op, { gc: { ...op.data.gc, ok: true } }))); assert.equal(seen.data.gc.ok, true, 'แก้แค่ชื่อ = ไม่ต้องตรวจซ้ำ');
  const [b] = run(room([moved]), rowsOf(saved(op, { title: 'เลข 4.3', due_date: '2026-12-27' })));
  assert.equal(b.data.title, 'เลข 4.3'); assert.equal(b.data.due_date, '2026-12-27'); assert.equal(b.data.gc.d, '2026-12-30');
});
test('กดส่งใน Classroom → เสร็จในแอป · นักเรียนย้อนกลับเอง = ไม่ฝืน · ยกเลิกการส่ง = กลับมาทำต่อ', () => {
  const [op] = run(room([work()]));
  const [d] = run(room([work()], { 77: 'TURNED_IN' }), rowsOf(saved(op)));
  assert.equal(d.data.status, 'done'); assert.equal(d.data.completed_at, '2026-12-26T02:00:00Z');
  assert.deepEqual(run(room([work()], { 77: 'TURNED_IN' }), rowsOf(saved(d, { status: 'todo' }))), []);
  assert.equal(run(room([work()], { 77: 'RECLAIMED_BY_STUDENT' }), rowsOf(saved(d)))[0].data.status, 'todo');
});
test('ห้องเก่าที่ไม่มีงานให้ดึง = ไม่ต้องถามสถานะการส่ง', () => {
  const old = work({ dueDate: { year: 2026, month: 5, day: 1 } });
  assert.equal(needSubs(course, [old], rowsOf(), NOW), false); assert.equal(needSubs(course, [work()], rowsOf(), NOW), true);
  assert.equal(needSubs(course, [old], rowsOf({ kind: 'task', id: taskId('11', '77'), data: {}, deleted: false }), NOW), true);
});
test('แจ้งเตือน: งานเดียวบอกชื่อ+กำหนด เปิดงานนั้น · หลายงานรวมเป็นอันเดียว', () => {
  const one = compose({ slot: 'gn:@1', tasks: [{ id: 't_gc1_2', title: 'แบบฝึกหัด 4.3', days: 1 }] });
  assert.equal(one.title, 'Classroom · งานใหม่ แบบฝึกหัด 4.3 ส่งพรุ่งนี้'); assert.equal(one.url, '#/note/t_gc1_2');
  assert.equal(compose({ slot: 'gn:@1', tasks: [{ title: 'ก' }, { title: 'ข' }] }).title, 'Classroom · งานใหม่ 2 อย่าง');
  assert.equal(compose({ slot: 'gn:@1', tasks: [{ title: 'ก' }, { title: 'ข' }] }).url, '#/classroom');
  assert.equal(compose({ slot: 'gn:@1', tasks: [] }), null);
});
test('ขอ Google แค่สิทธิ์อ่าน · ฟังก์ชันไม่ส่งข้อมูลให้ AI', () => {
  const src = readFileSync('supabase/functions/classroom/index.ts', 'utf8');
  const scopes = [...new Set(src.match(/auth\/classroom\.[a-z.]+/g))];
  assert.deepEqual(scopes, ['auth/classroom.courses.readonly', 'auth/classroom.coursework.me.readonly']);
  assert.doesNotMatch(src, /gemini|anthropic|ai-task/i);
  assert.match(readFileSync('src/features/ai.js', 'utf8'), /startsWith\('s_gc'\)/, 'ชื่อห้อง Classroom ต้องไม่ไปกับรายชื่อวิชา');
});

test('สิทธิ์ที่ Google ตอบกลับ: รับทั้งชื่อ coursework และ student-submissions · ติ๊กไม่ครบ = ไม่ผ่าน', () => {
  const src = readFileSync(new URL('../supabase/functions/classroom/index.ts', import.meta.url), 'utf8');
  const need = new Function('return ' + src.match(/^const GRANTED = (\[.+\]);$/m)[1])();
  const ok = (...names) => need.every(g => names.some(n => g.test('https://www.googleapis.com/auth/' + n)));
  assert.ok(ok('userinfo.email', 'classroom.courses.readonly', 'classroom.coursework.me.readonly'));
  assert.ok(ok('classroom.student-submissions.me.readonly', 'classroom.courses.readonly'));
  assert.ok(!ok('classroom.courses.readonly'));
  assert.ok(!ok('classroom.student-submissions.me.readonly'));
  assert.ok(!ok('classroom.courses.readonly', 'classroom.student-submissions.students.readonly'));
});
test('gc.all: เฉพาะงานที่ครูสั่งทั้งห้องขึ้นห้องได้ · งานเก่าที่ยังไม่มีค่านี้ได้รับการเติม', () => {
  const all = o => run(room([work(o)]))[0].data.gc.all;
  assert.equal(all({ assigneeMode: 'ALL_STUDENTS' }), true); assert.equal(all({}), true);
  assert.equal(all({ assigneeMode: 'INDIVIDUAL_STUDENTS', individualStudentsOptions: { studentIds: ['1'] } }), false);
  assert.equal(all({ assigneeMode: 'SOMETHING_NEW' }), false);
  const data = run(room([work()]))[0].data; delete data.gc.all;
  const ops = run(room([work()]), [...rowsOf(), { kind: 'task', id: data.id, data, deleted: false, seq: 9 }]);
  assert.equal(ops.length, 1); assert.equal(ops[0].data.gc.all, true); assert.equal(ops[0].data.title, data.title);
});
