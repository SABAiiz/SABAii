// 0.99.52 ตัวส่ง error: ไม่มีข้อมูลส่วนตัวหลุด · ไม่ส่งซ้ำ · ไม่ใช่บั๊กไม่ส่ง · ส่งไม่ได้ก็เงียบ
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scrub, errorRow, createErrorLog } from '../src/data/errlog.js';
import { createCloud, CloudError } from '../src/data/cloud.js';

const err = (msg, stack = 'TypeError: x\n    at bind (https://www.sabaii.app/app/src/features/home.js?v=2:812:9)\n    at https://www.sabaii.app/app/src/main.js:10:2', C = TypeError) => Object.assign(new C(msg), { stack });

test('ตัดอีเมล ลิงก์ รหัส เบอร์ และเนื้อหาไทย แต่เหลือชื่อในโค้ด', () => {
  assert.equal(scrub(`Unexpected token 'ส', "สวัสดีครู ส่งงาน"... is not valid JSON`), `Unexpected token '…', "…"... is not valid JSON`);
  assert.equal(scrub("Cannot read properties of null (reading 'getBoundingClientRect')"), "Cannot read properties of null (reading 'getBoundingClientRect')");
  assert.equal(scrub('kid@school.ac.th 0812345678 https://x.supabase.co/a?token=abc 11111111-2222-3333-4444-555555555555'), '[อีเมล] [เลข] x.supabase.co [รหัส]');
  assert.doesNotMatch(scrub('jwt eyJhbGciOi.eyJzdWIi.sig-x'), /eyJ/);
});

test('แถวที่ส่ง: ตำแหน่งในโค้ดไม่มีโดเมน ไม่มีบรรทัดข้อความซ้ำในสแตก', () => {
  const r = errorRow(err('x is null "ความลับ"', 'TypeError: x is null "ความลับ"\n    at bind (https://www.sabaii.app/app/src/features/home.js?v=2:812:9)'), { version: '0.99.52', route: 'home', ua: 'UA' });
  assert.deepEqual(r, { v: '0.99.52', route: 'home', msg: 'TypeError: x is null "…"', stack: 'at bind (src/features/home.js:812:9)', ua: 'UA', online: true });
});

test('ไม่ใช่บั๊กของแอป = ไม่ส่ง · หน้าโหลดไม่ขึ้น = ส่ง', () => {
  for (const m of ['Script error.', 'ResizeObserver loop limit exceeded', 'Failed to fetch', 'Load failed', '']) assert.equal(errorRow(err(m)), null, m);
  assert.equal(errorRow(new CloudError('ต่อเซิร์ฟเวอร์ไม่ได้', { offline: true })), null);
  assert.equal(errorRow(err('x', 'at chrome-extension://abc/x.js:1:1')), null);
  assert.equal(errorRow(null), null); assert.equal(errorRow({ foo: 1 }), null);
  assert.ok(errorRow(err('Failed to fetch dynamically imported module: https://www.sabaii.app/app/src/features/chat.js')));
});

test('บั๊กเดียวกันส่งครั้งเดียว · จำกัดจำนวน · ออฟไลน์รอส่งตอนเน็ตกลับ · ส่งล้มก็เงียบ', async () => {
  const on = {}, sent = [], target = { navigator: { onLine: true }, addEventListener: (k, f) => { on[k] = f; } };
  createErrorLog({ target, max: 3, info: () => ({}), send: async r => { sent.push(r.msg); throw new Error('ล้ม'); } });
  on.error({ error: err('a 1') }); on.error({ error: err('a 2') }); assert.equal(sent.length, 1);
  target.navigator.onLine = false; on.unhandledrejection({ reason: err('b') }); assert.equal(sent.length, 1);
  target.navigator.onLine = true; on.online(); assert.equal(sent.length, 2);
  on.error({ error: err('c') }); on.error({ error: err('d') }); assert.equal(sent.length, 3);
  on.error({}); on.error({ message: 'e', filename: 'https://x/y.js', lineno: 1, colno: 2 });
  await new Promise(r => setTimeout(r, 5)); // promise ที่ล้มต้องไม่หลุดเป็น unhandledRejection
});

test('touch ส่งรุ่น · เซิร์ฟเวอร์รุ่นเก่า (404) ถอยไปแบบเดิม · ส่ง error ได้ทั้งเข้าและไม่เข้าสู่ระบบ', async () => {
  const mem = v => ({ getItem: k => (k === 'sabaii-auth' ? v : null), setItem() {}, removeItem() {} }), calls = [];
  const make = (auth, status) => createCloud({ url: 'https://x', storage: mem(auth && JSON.stringify({ access_token: 'AT', refresh_token: 'RT', expires_at: Date.now() + 3600e3, user: { id: 'u' } })),
    fetchFn: async (u, o) => { calls.push([u.split('/').pop(), o.body, o.headers.Authorization]); const s = status(o.body); return { ok: s < 300, status: s, json: async () => ({}) }; } });
  await make(true, b => (b.includes('p_version') ? 404 : 204)).touch('0.99.52');
  assert.deepEqual(calls.map(c => c.slice(0, 2)), [['app_opened', '{"p_version":"0.99.52"}'], ['touch_last_seen', '{}']]);
  calls.length = 0; await make(false, () => 204).logError({ msg: 'x' }); await make(true, () => 204).logError({ msg: 'x' });
  assert.deepEqual(calls.map(c => [c[0], c[2]]), [['log_client_error', undefined], ['log_client_error', 'Bearer AT']]);
});
