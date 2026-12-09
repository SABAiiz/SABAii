// 0.53.57 แจ้งเตือน push: sw.js ตัวเดิมหายไปพร้อมโฟลเดอร์ (9 ธ.ค. 69) และไม่มีโค้ดฝั่งส่ง (push-reminders) ในเครื่อง
// จึงไม่รู้แน่ว่าเซิร์ฟเวอร์ส่งข้อมูลรูปแบบไหน → sw.js ต้องอ่านได้ทุกรูปแบบที่ใช้กันทั่วไป และไม่มีวันขึ้นแค่ "SABAii" เปล่า ๆ ถ้ามีข้อความมา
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
    skipWaiting: () => {}, location: { origin: 'https://app.test' },
  };
  vm.runInNewContext(readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), { self, caches: {}, fetch: () => {}, URL, Response, location: self.location, console });
  const fire = async (type, ev) => { let p; on[type]({ ...ev, waitUntil: x => { p = x; } }); await p; };
  const push = raw => fire('push', { data: raw === undefined ? null : { json: () => JSON.parse(raw), text: () => raw } });
  const click = data => fire('notificationclick', { notification: { data, close() {} } });
  return { shown, opened, push, click };
}

test('push: {title, body, url, tag} แบบตรง ๆ', async () => {
  const sw = loadSW();
  await sw.push(JSON.stringify({ title: 'ถึงเวลาทำ สรุปบท 3', body: 'ส่งพรุ่งนี้', url: './#/note/t1', tag: 't1' }));
  assert.equal(sw.shown[0].title, 'ถึงเวลาทำ สรุปบท 3');
  assert.equal(sw.shown[0].body, 'ส่งพรุ่งนี้');
  assert.equal(sw.shown[0].tag, 't1');
  assert.equal(sw.shown[0].data.url, './#/note/t1');
});

test('push: ห่อใน notification (แบบ FCM) + data.url', async () => {
  const sw = loadSW();
  await sw.push(JSON.stringify({ notification: { title: 'เตือนงาน', body: 'รายงานเคมี' }, data: { url: './#/note/t9' } }));
  assert.equal(sw.shown[0].title, 'เตือนงาน');
  assert.equal(sw.shown[0].body, 'รายงานเคมี');
  assert.equal(sw.shown[0].data.url, './#/note/t9');
});

test('push: มีแค่ id งาน → แตะแล้วเปิดโน้ตของงานนั้น · message แทน body', async () => {
  const sw = loadSW();
  await sw.push(JSON.stringify({ title: 'ถึงเวลาทำ', message: 'การบ้านคณิต', task_id: 'abc 1' }));
  assert.equal(sw.shown[0].body, 'การบ้านคณิต');
  assert.equal(sw.shown[0].data.url, './#/note/abc%201');
});

test('push: ข้อความล้วน (ไม่ใช่ JSON) ยังขึ้นเป็นเนื้อความ · ไม่มีข้อมูลเลยก็ยังแจ้ง (กัน iOS/Chrome ตัดสิทธิ์)', async () => {
  const sw = loadSW();
  await sw.push('อย่าลืมส่งงานพรุ่งนี้');
  assert.equal(sw.shown[0].body, 'อย่าลืมส่งงานพรุ่งนี้');
  await sw.push(undefined);
  assert.equal(sw.shown.length, 2);
  assert.equal(sw.shown[1].title, 'SABAii');
});

test('แตะแจ้งเตือน: แอปเปิดอยู่ → พาไปหน้านั้นในหน้าต่างเดิม', async () => {
  const nav = [];
  const win = { url: SCOPE + '#/home', focus: async () => win, navigate: async u => { nav.push(u); return win; } };
  const sw = loadSW({ windows: [win] });
  await sw.click({ url: './#/note/t1' });
  assert.deepEqual(nav, [SCOPE + '#/note/t1']);
  assert.equal(sw.opened.length, 0);
});

test('แตะแจ้งเตือน: หน้าต่างเดิมพาไปไม่ได้ (ไม่อยู่ใต้ sw) → เปิดหน้าต่างใหม่ ไม่ทิ้งลิงก์', async () => {
  const win = { url: SCOPE, focus: async () => win, navigate: () => Promise.reject(new TypeError('not controlled')) };
  const sw = loadSW({ windows: [win] });
  await sw.click({ url: './#/note/t2' });
  assert.deepEqual(sw.opened, [SCOPE + '#/note/t2']);
});

test('แตะแจ้งเตือน: แอปไม่ได้เปิด → เปิดใหม่', async () => {
  const sw = loadSW();
  await sw.click({ url: './#/note/t3' });
  assert.deepEqual(sw.opened, [SCOPE + '#/note/t3']);
});
