// แจ้งเตือน push: ฝั่งส่งคือ supabase/functions/push-reminders (compose.js) → { title, body: '', tag, url: '#/...' }
// sw.js ต้องแสดงตามนั้น · แตะแล้วพาไปหน้านั้น (อยู่ใน scope ของแอปเท่านั้น) · ไม่มี badge (Android แสดงเป็นก้อนขาว)
// เทสต์โหลด sw.js จริงใน vm (self ปลอม) แล้วยิง push / แตะแจ้งเตือน
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const SCOPE = 'https://app.test/';
function loadSW({ windows = [] } = {}) {
  const on = {}, shown = [], opened = [];
  const self = {
    addEventListener: (t, fn) => { on[t] = fn; },
    registration: { scope: SCOPE, showNotification: (title, opts) => { shown.push({ title, ...opts }); return Promise.resolve(); } },
    clients: { matchAll: async () => windows, openWindow: async u => { opened.push(u); }, claim: async () => {} },
    skipWaiting: () => {}, location: { origin: 'https://app.test', href: SCOPE + 'sw.js' },
  };
  vm.runInNewContext(readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), { self, caches: {}, fetch: () => {}, URL, Response, location: self.location, console });
  const fire = async (type, ev) => { let p; on[type]({ ...ev, waitUntil: x => { p = x; } }); await p; };
  const push = raw => fire('push', { data: raw === undefined ? null : { json: () => JSON.parse(raw), text: () => raw } });
  const click = data => fire('notificationclick', { notification: { data, close() {} } });
  return { shown, opened, push, click };
}

test('push: แบบที่ push-reminders ส่งจริง (compose.js)', async () => {
  const sw = loadSW();
  await sw.push(JSON.stringify({ title: 'สรุปบท 3 ส่งพรุ่งนี้', body: '', tag: 'sabaii-task-t1', url: '#/note/t1' }));
  assert.equal(sw.shown[0].title, 'สรุปบท 3 ส่งพรุ่งนี้');
  assert.equal(sw.shown[0].body, '');
  assert.equal(sw.shown[0].tag, 'sabaii-task-t1');
  assert.equal(sw.shown[0].data.url, '#/note/t1');
  assert.equal(sw.shown[0].badge, undefined);
});

test('push: ข้อความล้วน (ไม่ใช่ JSON) ยังขึ้นเป็นเนื้อความ · ไม่มีข้อมูลเลยก็ยังแจ้ง', async () => {
  const sw = loadSW();
  await sw.push('อย่าลืมส่งงานพรุ่งนี้');
  assert.equal(sw.shown[0].body, 'อย่าลืมส่งงานพรุ่งนี้');
  await sw.push(undefined);
  assert.equal(sw.shown.length, 2);
  assert.equal(sw.shown[1].title, 'SABAii');
  assert.equal(sw.shown[1].data.url, '#/tasks');
});

test('แตะแจ้งเตือน: แอปเปิดอยู่ → พาไปหน้านั้นในหน้าต่างเดิม', async () => {
  const nav = [];
  const win = { url: SCOPE + '#/home', focus: async () => win, navigate: async u => { nav.push(u); return win; } };
  const sw = loadSW({ windows: [win] });
  await sw.click({ url: '#/note/t1' });
  assert.deepEqual(nav, [SCOPE + '#/note/t1']);
  assert.equal(sw.opened.length, 0);
});

test('แตะแจ้งเตือน: หน้าต่างเดิมพาไปไม่ได้ (ไม่อยู่ใต้ sw) → เปิดหน้าต่างใหม่ ไม่ทิ้งลิงก์', async () => {
  const win = { url: SCOPE, focus: async () => win, navigate: () => Promise.reject(new TypeError('not controlled')) };
  const sw = loadSW({ windows: [win] });
  await sw.click({ url: '#/note/t2' });
  assert.deepEqual(sw.opened, [SCOPE + '#/note/t2']);
});

test('แตะแจ้งเตือน: แอปไม่ได้เปิด → เปิดใหม่', async () => {
  const sw = loadSW();
  await sw.click({ url: '#/room/r1' });
  assert.deepEqual(sw.opened, [SCOPE + '#/room/r1']);
});

test('แตะแจ้งเตือน: url นอกแอป (push ปลอม) → บังคับกลับมาในแอป', async () => {
  const sw = loadSW();
  await sw.click({ url: 'https://evil.example/x' });
  assert.deepEqual(sw.opened, [SCOPE + '#/tasks']);
});
