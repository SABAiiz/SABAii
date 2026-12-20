// แจ้งเตือนรายวิชา (0.16): ข้อความ (supabase/functions/push-reminders/compose.js) + service worker แสดง/แตะแจ้งเตือน (sw.js)
// รัน: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { compose, when, TEST_MESSAGE, testMessage, deliver, withTimeout } from '../supabase/functions/push-reminders/compose.js';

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

// 0.23.1 การ์ด = บรรทัดเดียว: หัว = ชื่องาน + กำหนด + อีโมจิความด่วน · ไม่มีเนื้อ
test('งานเดียว (รายวิชา): "ชื่องาน กำหนด🔥" บรรทัดเดียว · แตะ = หน้าวิชา', () => {
  const m = compose({ slot: 's_th', subject: 'ภาษาไทย', tasks: [{ title: 'เรียงความ', type: 'homework', days: 1, time: '08:30:00' }] });
  assert.equal(m.title, 'เรียงความ ส่งพรุ่งนี้ 08:30⏰');
  assert.equal(m.body, '');
  assert.equal(m.url, '#/subject/s_th');
  assert.equal(m.tag, 'sabaii-s_th');
  assert.equal(compose({ slot: 's', subject: 'เคมี', tasks: [{ title: 'รายงาน', days: -1 }] }).title, 'รายงาน เลยกำหนด 1 วัน🔥');
  assert.equal(compose({ slot: 's', subject: 'ฟิสิกส์', tasks: [{ title: 'สอบย่อย', type: 'exam', days: 3 }] }).title, 'สอบย่อย สอบอีก 3 วัน');
});

test('หลายงาน: "วิชา N งานรอทำ" + อีโมจิตามงานด่วนสุด · งานไม่มีวิชาไปหน้า none', () => {
  const tasks = ['ค', 'ก', 'ข'].map((t, i) => ({ title: t, days: [1, -1, 0][i] }));
  const m = compose({ slot: '_none', subject: null, tasks });
  assert.equal(m.title, 'งานไม่มีวิชา 3 งานรอทำ🔥');
  assert.equal(m.body, '');
  assert.equal(m.url, '#/subject/none');
  assert.equal(compose({ slot: 's', subject: 'ภาษาอังกฤษ', tasks: [{ title: 'a', days: 2 }, { title: 'b', days: 1 }] }).title, 'อังกฤษ 2 งานรอทำ⏰');
});

test('เตือนรายงาน (ปุ่มนาฬิกา): "Teacher karn ส่งวันนี้🔥" · ชื่อยาวตัด · แตะ = หน้าโน้ตของงาน', () => {
  const k = compose({ slot: 't:t_k@z', subject: null, tasks: [{ id: 't_k', title: 'Teacher karn', days: 0, status: 'todo' }] });
  assert.equal(k.title, 'Teacher karn ส่งวันนี้🔥');
  assert.equal(k.body, '');
  assert.equal(k.url, '#/note/t_k');
  assert.equal(k.tag, 'sabaii-task-t_k');
  const p = compose({ slot: 't:t_p@z', subject: 'ฟิสิกส์', tasks: [{ id: 't_p', title: 'แบบฝึกหัดบทที่ 3 ข้อ 1–12 และสรุปบทเรียนทั้งหมด', days: 0, time: '20:00:00' }] });
  assert.equal(p.title, 'แบบฝึกหัดบทที่ 3 ข้อ… ส่งวันนี้ 20:00🔥');
  assert.equal(compose({ slot: 't:t_e@z', subject: 'เคมี', tasks: [{ id: 't_e', title: 'สอบย่อย', type: 'exam', days: 1 }] }).title, 'สอบย่อย สอบพรุ่งนี้⏰');
  assert.equal(compose({ slot: 't:t_x@z', subject: null, tasks: [{ id: 't_x', title: 'รายงาน', days: null }] }).title, 'รายงาน ถึงเวลาแล้ว⏰');
  assert.equal(compose({ slot: 't:t_y@z', tasks: [] }), null);
});

test('ปุ่มลองส่ง: หน้าตาจริงของงานที่ด่วนสุด · ข้ามงานเสร็จ/ลบ/ไม่มีกำหนด · ไม่มีงาน = ข้อความทดสอบ', () => {
  const items = [
    { id: 'a', data: { title: 'เรียงความ', due_date: '2026-12-01' } },
    { id: 'b', data: { title: 'Teacher karn', due_date: '2026-11-30', due_time: '20:00' } },
    { id: 'c', data: { title: 'เสร็จแล้ว', due_date: '2026-11-29', status: 'done' } },
    { id: 'd', data: { title: 'ลบแล้ว', due_date: '2026-11-29', deleted_at: 'x' } },
    { id: 'e', data: { title: 'ไม่มีกำหนด' } },
    { id: 'f', data: { title: 'ค้างนาน', due_date: '2026-11-20' } },
  ];
  assert.deepEqual(testMessage(items, '2026-11-30'), { title: 'Teacher karn ส่งวันนี้ 20:00🔥', body: '', tag: 'sabaii-test', url: '#/note/b' });
  assert.equal(testMessage([items[5], { id: 'g', data: { title: 'ค้างเมื่อวาน', due_date: '2026-11-29' } }], '2026-11-30').title, 'ค้างเมื่อวาน เลยกำหนด 1 วัน🔥');
  assert.equal(testMessage([], '2026-11-30'), TEST_MESSAGE);
  assert.equal(testMessage(null, '2026-11-30'), TEST_MESSAGE);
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

// 0.32 แจ้งเตือนของห้อง (push_room_due): "ชื่อห้อง · เรื่อง" บรรทัดเดียว · แตะ = เปิดห้องนั้น
test('ห้อง: งานใหม่ · นัดใหม่ · มอบงาน · พรุ่งนี้ส่ง (หนึ่ง/หลายอย่าง)', () => {
  const R = 'room-1';
  const nw = compose({ slot: 'rn:c1', subject: '4/16', tasks: [{ type: 'new', room: R, card: 'c1', title: 'แบบฝึกหัด 3.2', kind: 'task', days: 2 }] });
  assert.equal(nw.title, 'ห้อง 4/16 · งานใหม่ แบบฝึกหัด 3.2 ส่งอีก 2 วัน');
  assert.equal(nw.url, '#/room/room-1');
  assert.equal(nw.tag, 'sabaii-room-rn:c1');
  assert.equal(compose({ slot: 'rn:c2', subject: 'ชมรมดนตรี', tasks: [{ room: R, title: 'ซ้อมใหญ่', kind: 'event', time: '16:00', days: 3 }] }).title, 'ชมรมดนตรี · นัดใหม่ ซ้อมใหญ่ อีก 3 วัน 16:00');
  assert.equal(compose({ slot: 'rn:c3', subject: 'ชมรมดนตรี', tasks: [{ room: R, title: 'ค่าเสื้อ', kind: 'task', days: null }] }).title, 'ชมรมดนตรี · งานใหม่ ค่าเสื้อ');
  assert.equal(compose({ slot: 'ra:c4', subject: 'โปรเจกต์ฟิสิกส์', tasks: [{ room: R, title: 'เขียนบทนำ', by: 'ต้น', days: 1 }] }).title, 'โปรเจกต์ฟิสิกส์ · ต้นให้คุณทำ เขียนบทนำ ส่งพรุ่งนี้');
  assert.equal(compose({ slot: 'rd:' + R, subject: 'ม.4/2', tasks: [{ room: R, title: 'รายงานชีวะ', kind: 'task', days: 1 }] }).title, 'ห้อง ม.4/2 · รายงานชีวะ ส่งพรุ่งนี้⏰');
  assert.equal(compose({ slot: 'rd:' + R, subject: 'ชมรมดนตรี', tasks: [{ room: R, title: 'ซ้อมใหญ่', kind: 'event', time: '16:00', days: 1 }] }).title, 'ชมรมดนตรี · ซ้อมใหญ่ นัดพรุ่งนี้ 16:00⏰');
  assert.equal(compose({ slot: 'rd:' + R, subject: '4/16', tasks: [{ room: R, title: 'ก', days: 1 }, { room: R, title: 'ข', days: 1 }] }).title, 'ห้อง 4/16 · พรุ่งนี้มี 2 อย่าง⏰');
  assert.equal(compose({ slot: 'rd:' + R, subject: '4/16', tasks: [] }), null);
});

// 0.40 แจ้งเตือนแชท + งานใหม่รวมต่อห้อง (กันปั่น) · ไม่มีเนื้อข้อความในแจ้งเตือน
test('ห้อง: งานใหม่หลายใบ = เด้งเดียว · tag ต่อห้อง', () => {
  const R = 'room-1', slot = `rn:${R}@1796296775`;
  const one = compose({ slot, subject: '4/16', tasks: [{ room: R, title: 'ใบงาน 7', kind: 'task', days: 1 }] });
  assert.equal(one.title, 'ห้อง 4/16 · งานใหม่ ใบงาน 7 ส่งพรุ่งนี้');
  assert.equal(one.tag, `sabaii-room-rn:${R}`);
  const many = Array.from({ length: 20 }, (_, i) => ({ room: R, title: 'สแปม ' + i, kind: 'task' }));
  assert.equal(compose({ slot, subject: '4/16', tasks: many }).title, 'ห้อง 4/16 · งานใหม่ 20 อย่าง');
  assert.equal(compose({ slot, subject: 'ชมรม', tasks: [{ room: R, title: 'ก', kind: 'event' }, { room: R, title: 'ข', kind: 'event' }] }).title, 'ชมรม · นัดใหม่ 2 อย่าง');
  assert.equal(compose({ slot, subject: 'ชมรม', tasks: [{ room: R, title: 'ก', kind: 'event' }, { room: R, title: 'ข', kind: 'task' }] }).title, 'ชมรม · ของใหม่ 2 อย่าง');
});

test('แชท: เรียกฉัน · ตอบฉัน · ประกาศ · หลายข้อความ · คุยใต้งาน · ไม่มีเนื้อข้อความ', () => {
  const R = 'room-1', C = 'ch-1', slot = `rc:${R}@1796296775`;
  const m = (t) => compose({ slot, subject: '4/16', tasks: [{ type: 'chat', room: R, chan: C, chan_name: 'ทั่วไป', by: 'ต้น', n: 1, nchan: 1, ...t }] });
  const at = m({ why: 'at', body: 'คำหยาบ' });
  assert.equal(at.title, 'ห้อง 4/16 · ต้น เรียกคุณใน #ทั่วไป');
  assert.equal(at.body, '');
  assert.ok(!JSON.stringify(at).includes('คำหยาบ'));
  assert.equal(at.url, `#/room/${R}/chat/${C}`);
  assert.equal(at.tag, `sabaii-chat-${R}`);
  assert.equal(m({ why: 're' }).title, 'ห้อง 4/16 · ต้น ตอบคุณใน #ทั่วไป');
  assert.equal(m({ why: 'ann', chan_name: 'ประกาศ' }).title, 'ห้อง 4/16 · 📢 ประกาศใหม่ใน #ประกาศ');
  assert.equal(m({}).title, 'ห้อง 4/16 · ต้น ส่งข้อความใน #ทั่วไป');
  assert.equal(m({ n: 37 }).title, 'ห้อง 4/16 · 37 ข้อความใหม่ใน #ทั่วไป');
  const multi = m({ n: 5, nchan: 3 });
  assert.equal(multi.title, 'ห้อง 4/16 · 5 ข้อความใหม่');
  assert.equal(multi.url, `#/room/${R}/chat`);
  const card = m({ why: 'at', card: 'k1', card_title: 'ใบงาน 7' });
  assert.equal(card.title, 'ห้อง 4/16 · ต้น เรียกคุณใน งาน ใบงาน 7');
  assert.equal(card.url, `#/room/${R}/talk/k1`);
  assert.equal(m({ why: 'at', by: 'ชื่อยาวมากเกินไปสำหรับแจ้งเตือน' }).title, 'ห้อง 4/16 · ชื่อยาวมากเ… เรียกคุณใน #ทั่วไป');
});

// 0.53.64 เครื่องรับแจ้งเตือน = บริการ push จริงเท่านั้น (ฐานข้อมูล private.push_endpoint_ok ใช้รายชื่อเดียวกัน)
test('pushHostOk: only real browser push services', async () => {
  const { pushHostOk } = await import('../supabase/functions/push-reminders/compose.js');
  for (const ok of ['https://fcm.googleapis.com/fcm/send/abc', 'https://updates.push.services.mozilla.com/wpush/v2/x',
    'https://web.push.apple.com/QAbc', 'https://wns2-par02p.notify.windows.com/w/?token=1', 'https://android.googleapis.com/gcm/send/x'])
    assert.equal(pushHostOk(ok), true, ok);
  for (const bad of ['http://fcm.googleapis.com/x', 'https://fcm.googleapis.com.evil.com/x', 'https://evil.com/fcm.googleapis.com/',
    'https://169.254.169.254/latest', 'https://localhost:5432/', 'https://push.apple.com.evil.io/', '', null, 'https://x.notify.windows.com@evil.com/'])
    assert.equal(pushHostOk(bad), false, String(bad));
  const sql = readFileSync('supabase/migrations/20261211_0026_security_hardening.sql', 'utf8');
  for (const host of ['fcm\\.googleapis\\.com', 'android\\.googleapis\\.com', 'updates\\.push\\.services\\.mozilla\\.com', 'push\\.apple\\.com', 'notify\\.windows\\.com'])
    assert.ok(sql.includes(host), `SQL allowlist has ${host}`);
});

// 11 ธ.ค. 2026: รอบส่งของ Edge Function — เครื่องเดียวค้าง/ล้มต้องไม่ถ่วงทั้งรอบ · จด "ส่งแล้ว" ทีละชุดระหว่างทาง
const row = (i, subs = [{ endpoint: `e${i}` }]) => ({ user_id: `u${i}`, slot: `t:x${i}@z`, local_date: '2026-12-11', subs, tasks: [{ id: `x${i}`, title: `งาน ${i}`, days: 0 }] });

test('deliver: ส่งได้ = จด · gone = ลบเครื่อง + จด · ล้มชั่วคราว = ไม่จด · ไม่มีอะไรเตือน = จด', async () => {
  const marked = [], dropped = [];
  const send = async s => ({ ok: 'sent', dead: 'gone', flaky: 'error 500 boom' })[s.endpoint];
  const out = await deliver([row(1, [{ endpoint: 'ok' }, { endpoint: 'flaky' }]), row(2, [{ endpoint: 'dead' }]), row(3, [{ endpoint: 'flaky' }]),
    { user_id: 'u4', slot: 't:y@z', local_date: '2026-12-11', tasks: [], subs: [{ endpoint: 'ok' }] }],
    { send, mark: async r => { marked.push(...r); }, drop: async e => { dropped.push(...e); } });
  assert.deepEqual(marked.map(r => r.user_id).sort(), ['u1', 'u2', 'u4']);
  assert.deepEqual(dropped, ['dead']);
  assert.equal(out.sent, 1); assert.equal(out.gone, 1); assert.equal(out.checked, 4);
  assert.equal(out.errors.length, 2);
});

test('deliver: จดทีละชุดระหว่างทาง (ไม่รอจบรอบ) และ mark ล้มไม่ลาก drop', async () => {
  const calls = [];
  const rows = Array.from({ length: 7 }, (_, i) => row(i, [{ endpoint: i === 0 ? 'gone0' : `e${i}` }]));
  const out = await deliver(rows, { batch: 3, concurrency: 2, send: async s => s.endpoint === 'gone0' ? 'gone' : 'sent',
    mark: async r => { calls.push(['mark', r.length]); throw new Error('db down'); }, drop: async e => { calls.push(['drop', e.length]); } });
  assert.ok(calls.filter(c => c[0] === 'mark').length >= 2, 'หลายชุด');
  assert.equal(calls.filter(c => c[0] === 'mark').reduce((a, c) => a + c[1], 0), 7);
  assert.deepEqual(calls.filter(c => c[0] === 'drop'), [['drop', 1]]);
  assert.ok(out.errors.some(e => /db down/.test(e)));
});

test('deliver: เครื่องที่ค้าง (timeout) ไม่ถ่วงแถวอื่น · send ที่ throw = error ไม่ล้มทั้งรอบ', async () => {
  const marked = [];
  const send = s => s.endpoint === 'hang' ? withTimeout(new Promise(() => {}), 30, 'push timeout') : s.endpoint === 'throw' ? Promise.reject(new Error('x')) : Promise.resolve('sent');
  const t0 = Date.now();
  const out = await deliver([row(1, [{ endpoint: 'hang' }]), row(2), row(3, [{ endpoint: 'throw' }]), row(4)],
    { send, concurrency: 2, mark: async r => { marked.push(...r.map(x => x.user_id)); }, drop: async () => {} });
  assert.ok(Date.now() - t0 < 1000);
  assert.deepEqual(marked.sort(), ['u2', 'u4']);
  assert.ok(out.errors.some(e => /push timeout/.test(e)));
});

test('deliver: เลย deadline = ไม่เริ่มแถวใหม่ (ไม่จด รอบหน้าส่ง) · เครื่องเกิน 10 ต่อแถวไม่ส่ง', async () => {
  let t = 0, n = 0;
  const subs = Array.from({ length: 15 }, (_, i) => ({ endpoint: `e${i}` }));
  const out = await deliver([row(1, subs), row(2), row(3)], { concurrency: 1, deadline: 2, now: () => t++,
    send: async () => { n++; return 'sent'; }, mark: async () => {}, drop: async () => {} });
  assert.equal(n, 10 + 1);
  assert.equal(out.skipped, 1);
});

test('withTimeout: ผ่านค่าเดิมถ้าทัน', async () => {
  assert.equal(await withTimeout(Promise.resolve('sent'), 50), 'sent');
  await assert.rejects(withTimeout(new Promise(() => {}), 10, 'late'), /late/);
});

// 0.72 แยกประเภท: กิจกรรม/เตือนอื่นๆ ไม่มีคำว่า "ส่ง" · ผ่านไปแล้วไม่ใช่ "เลยกำหนด"
test('คำบอกวันตามประเภท: กิจกรรม · เตือนอื่นๆ', () => {
  assert.equal(when({ days: 1, type: 'activity', time: '16:00' }), 'พรุ่งนี้ 16:00');
  assert.equal(when({ days: 0, type: 'reminder' }), 'วันนี้');
  assert.equal(when({ days: 3, type: 'activity' }), 'อีก 3 วัน');
  assert.equal(when({ days: -1, type: 'reminder' }), 'ผ่านไปแล้ว 1 วัน');
});
