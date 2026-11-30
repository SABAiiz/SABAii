// แจ้งเตือนรายวิชา (0.16): ข้อความ (supabase/functions/push-reminders/compose.js) + service worker แสดง/แตะแจ้งเตือน (sw.js)
// รัน: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { compose, when, TEST_MESSAGE } from '../supabase/functions/push-reminders/compose.js';

test('ไม่มีงาน = ไม่ส่ง', () => {
  assert.equal(compose({ slot: 's1', subject: 'คณิตศาสตร์', tasks: [] }), null);
  assert.equal(compose(null), null);
  assert.equal(compose({ slot: 's1', tasks: [{ title: '' }] }), null);
});

test('คำบอกวัน: วันนี้/พรุ่งนี้ (มีเวลา) · สอบอีก N วัน · เลยกำหนด', () => {
  assert.equal(when({ days: 0, time: '08:30:00' }), 'ส่งวันนี้ 08:30');
  assert.equal(when({ days: 1 }), 'ส่งพรุ่งนี้');
  assert.equal(when({ days: 1, type: 'exam', time: '09:00' }), 'สอบพรุ่งนี้ 09:00');
  assert.equal(when({ days: 3, type: 'exam' }), 'สอบอีก 3 วัน');
  assert.equal(when({ days: -2, time: '08:00' }), 'เลยกำหนด 2 วัน');
});

// 0.22.9 การ์ด ≤ 2 บรรทัด: หัว = อีโมจิ + ชื่องาน · กำหนด · เนื้อ = บรรทัดเดียว (ไม่มี \n)
const oneLine = m => assert.ok(!m.title.includes('\n') && !m.body.includes('\n'), JSON.stringify(m));

test('งานเดียว (รายวิชา): หัว = ชื่องาน · กำหนด · เนื้อ = วิชา (ตัด "ภาษา") + ชวนเริ่ม · แตะ = หน้าวิชา', () => {
  const m = compose({ slot: 's_th', subject: 'ภาษาไทย', tasks: [{ title: 'เรียงความ', type: 'homework', days: 1, time: '08:30:00' }] });
  oneLine(m);
  assert.equal(m.title, '📝 เรียงความ · ส่งพรุ่งนี้ 08:30');
  assert.match(m.body, /^ไทย · .+ 👉$/);
  assert.equal(m.url, '#/subject/s_th');
  assert.equal(m.tag, 'sabaii-s_th');
  assert.equal(compose({ slot: 's', subject: 'เคมี', tasks: [{ title: 'รายงาน', days: -1 }] }).title, '🧪 รายงาน · เลยกำหนด 1 วัน');
  assert.equal(compose({ slot: 's', subject: 'ฟิสิกส์', tasks: [{ title: 'สอบย่อย', type: 'exam', days: 3 }] }).title, '🧲 สอบย่อย · สอบอีก 3 วัน');
});

test('หลายงาน: หัว = วิชา · N งานรอทำ · เนื้อ = งานด่วนสุดบรรทัดเดียว · งานไม่มีวิชาไปหน้า none', () => {
  const tasks = ['ค', 'ก', 'ข', 'ง', 'จ'].map((t, i) => ({ title: t, type: 'homework', days: [1, -1, 0, 2, 3][i] }));
  const m = compose({ slot: '_none', subject: null, tasks });
  oneLine(m);
  assert.equal(m.title, '📚 งานไม่มีวิชา · 5 งานรอทำ');
  assert.equal(m.body, 'ก · เลยกำหนด 1 วัน 👉');
  assert.equal(m.url, '#/subject/none');
});

test('เตือนรายงาน (ปุ่มนาฬิกา): หัว = อีโมจิวิชา + ชื่องาน · กำหนด · เนื้อ = ชวนเริ่มสั้น ๆ · แตะ = หน้าโน้ตของงาน', () => {
  const k = compose({ slot: 't:t_k@z', subject: null, tasks: [{ id: 't_k', title: 'Teacher karn', days: 0, status: 'todo' }] });
  oneLine(k);
  assert.equal(k.title, '📚 Teacher karn · ส่งวันนี้');
  assert.match(k.body, /^\S.{0,24} 👉$/);
  const m = compose({ slot: 't:t_abc@2026-11-29T13:00:00.000Z', subject: 'ภาษาไทย', tasks: [{ id: 't_abc', title: 'ความทรงจำ', type: 'homework', days: -1, status: 'todo' }] });
  oneLine(m);
  assert.equal(m.title, '📝 ความทรงจำ · เลยกำหนด 1 วัน');
  assert.match(m.body, /^ยังทันเก็บ .+ 👉$/);
  assert.equal(m.url, '#/note/t_abc');
  assert.equal(m.tag, 'sabaii-task-t_abc');
  const p = compose({ slot: 't:t_p@z', subject: 'ฟิสิกส์', tasks: [{ id: 't_p', title: 'แบบฝึกหัดบทที่ 3 ข้อ 1–12 และสรุปบทเรียนทั้งหมด', days: 0, time: '20:00:00', status: 'doing' }] });
  assert.equal(p.title, '🧲 แบบฝึกหัดบทที่ 3 ข้อ… · ส่งวันนี้ 20:00');
  assert.equal(compose({ slot: 't:t_e@z', subject: 'เคมี', tasks: [{ id: 't_e', title: 'สอบย่อย', type: 'exam', days: 1 }] }).body, 'ทบทวนวันนี้ สบายกว่า 👉');
  const d = compose({ slot: 't:t_x@z', subject: null, tasks: [{ id: 't_x', title: 'รายงาน', days: null, status: 'doing' }] });
  assert.equal(d.title, '📚 รายงาน');
  oneLine(d);
  assert.equal(compose({ slot: 't:t_y@z', tasks: [] }), null);
});

function loadSW() {
  const on = {}, shown = [], opened = [], focused = [];
  const win = { url: 'https://sabaii.test/app/#/home', navigate: async u => { win.url = u; }, focus: async () => { focused.push(win.url); } };
  let windows = [];
  const self = {
    location: new URL('https://sabaii.test/app/sw.js'),
    addEventListener: (t, fn) => { on[t] = fn; },
    registration: { scope: 'https://sabaii.test/app/', showNotification: async (title, o) => { shown.push({ title, ...o }); } },
    clients: { matchAll: async () => windows, openWindow: async u => { opened.push(u); }, claim: async () => {} },
    skipWaiting: () => {},
  };
  vm.runInNewContext(readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), { self, caches: {}, fetch: () => {}, location: { origin: 'https://sabaii.test' }, URL, Request: class {}, Promise });
  const fire = async (type, ev) => { let p; on[type]({ ...ev, waitUntil: x => { p = x; } }); await p; };
  return { fire, shown, opened, focused, win, setWindows: w => { windows = w; } };
}

test('service worker: push → แสดงแจ้งเตือนภาษาไทย · ข้อมูลเสียก็ยังแสดง', async () => {
  const sw = loadSW();
  await sw.fire('push', { data: { json: () => TEST_MESSAGE } });
  assert.equal(sw.shown[0].title, TEST_MESSAGE.title);
  assert.equal(sw.shown[0].body, TEST_MESSAGE.body);
  assert.equal(sw.shown[0].tag, 'sabaii-test');
  assert.equal(sw.shown[0].data.url, '#/me');
  await sw.fire('push', { data: { json: () => { throw new Error('x'); }, text: () => 'ข้อความดิบ' } });
  assert.equal(sw.shown[1].title, 'SABAii');
  assert.equal(sw.shown[1].body, 'ข้อความดิบ');
});

test('service worker: แตะแจ้งเตือน → ใช้หน้าต่างแอปที่เปิดอยู่ ไปหน้างาน · ไม่มีหน้าต่าง = เปิดใหม่', async () => {
  const sw = loadSW();
  const note = { close() { this.closed = true; }, data: { url: '#/tasks' } };
  sw.setWindows([sw.win]);
  await sw.fire('notificationclick', { notification: note });
  assert.ok(note.closed);
  assert.deepEqual(sw.focused, ['https://sabaii.test/app/#/tasks']);
  sw.setWindows([]);
  await sw.fire('notificationclick', { notification: { close() {}, data: {} } });
  assert.deepEqual(sw.opened, ['https://sabaii.test/app/#/tasks']);
});
