// 0.53.52 หน้าโหลดไม่ขึ้น: ปุ่ม "ลองอีกครั้ง" มีเฉพาะ error ที่ลองใหม่แล้วอาจหาย
// (เน็ตหลุด/ช้า/เซิร์ฟเวอร์ล่มชั่วคราว) — คำตอบที่แน่นอนจากฐานข้อมูล เช่น "ไม่เจอผู้ใช้นี้" ไม่มีปุ่ม
import test from 'node:test';
import assert from 'node:assert/strict';
import { CloudError } from '../src/data/cloud.js';

test('net: offline / timeout → ลองใหม่ได้', () => {
  assert.equal(new CloudError('ต่อเซิร์ฟเวอร์ไม่ได้', { offline: true }).retryable, true);
});

test('net: เซิร์ฟเวอร์ล่มชั่วคราว (502/503/504, 429) → ลองใหม่ได้', () => {
  for (const status of [429, 502, 503, 504]) assert.equal(new CloudError('x', { status }).retryable, true, String(status));
  assert.equal(new CloudError('เซิร์ฟเวอร์ตอบ 500', { status: 500 }).retryable, true, '500 ไม่มี code');
});

test('net: ฟังก์ชันในฐานข้อมูลตอบชัดเจน (P0001/P0002, 4xx) → ไม่มีปุ่มลองใหม่', () => {
  assert.equal(new CloudError('ไม่เจอผู้ใช้นี้', { status: 500, code: 'P0002' }).retryable, false);
  assert.equal(new CloudError('ไม่มีสิทธิ์', { status: 400, code: 'P0001' }).retryable, false);
  assert.equal(new CloudError('ไม่พบ', { status: 404 }).retryable, false);
});

// 0.53.56 (รีวิว): เวลา 20 วิของการอ่าน ต้องนับรวมการต่ออายุ token และการรับเนื้อข้อมูลด้วย
//   เดิมนับแค่ถึงหัวคำตอบ → เน็ตค้างตอนต่ออายุ/ตอนรับข้อมูล = โครงหน้าวิบวับค้างไม่จบ ไม่มีปุ่มลองใหม่
import { createCloud } from '../src/data/cloud.js';
const store = init => { const m = new Map(Object.entries(init)); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) }; };
const KEY = 'sabaii-auth';
const sess = exp => ({ [KEY]: JSON.stringify({ access_token: 'a', refresh_token: 'r', expires_at: exp, user: { id: 'u1' } }) });
const never = () => new Promise(() => {});
const settle = p => p.then(v => ({ v }), e => ({ e }));
const flush = () => new Promise(r => setImmediate(r));

test('net: อ่าน (READS) รับเนื้อข้อมูลค้าง → หมดเวลา 20 วิ เป็น offline ลองใหม่ได้', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const cloud = createCloud({ storage: store(sess(Date.now() + 3600e3)), fetchFn: async () => ({ ok: true, text: never }) });
  const out = settle(cloud.rpc('room_view', {}));
  await flush(); t.mock.timers.tick(20_001); await flush();
  const r = await Promise.race([out, flush().then(() => 'pending')]);
  assert.notEqual(r, 'pending', 'ยังค้างอยู่หลัง 20 วิ');
  assert.equal(r.e?.offline, true); assert.equal(r.e?.retryable, true);
});

test('net: อ่าน (READS) ต่ออายุ token ค้าง → หมดเวลา 20 วิ และไม่ออกจากระบบ', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const s = store(sess(Date.now() + 10e3)); // ใกล้หมดอายุ → ต้องต่ออายุก่อน
  const cloud = createCloud({ storage: s, fetchFn: never });
  const out = settle(cloud.rpc('room_mine', {}));
  await flush(); t.mock.timers.tick(20_001); await flush();
  const r = await Promise.race([out, flush().then(() => 'pending')]);
  assert.notEqual(r, 'pending', 'ยังค้างอยู่หลัง 20 วิ');
  assert.equal(r.e?.offline, true);
  assert.ok(s.getItem(KEY), 'session ต้องยังอยู่');
});

test('net: เขียน (ไม่อยู่ใน READS) ไม่มีเวลาหมด — ไม่ตัดการส่งงานกลางทาง', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const cloud = createCloud({ storage: store(sess(Date.now() + 3600e3)), fetchFn: async () => ({ ok: true, text: never }) });
  const out = settle(cloud.rpc('room_create', {}));
  await flush(); t.mock.timers.tick(60_000); await flush();
  assert.equal(await Promise.race([out, flush().then(() => 'pending')]), 'pending');
});

// 0.53.61 ฐานข้อมูลตัดคำสั่งที่ช้าเกิน (statement timeout · 57014) หรือคนใช้พร้อมกันเยอะจนชนกัน (40001/40P01)
//   = ชั่วคราว ลองใหม่แล้วมักผ่าน → มีปุ่มลองใหม่ (เดิมมี code จึงถูกนับเป็น "คำตอบแน่นอน" ไม่มีปุ่ม)
test('net: ฐานข้อมูลหมดเวลา/ชนกันชั่วคราว (57014, 40001, 40P01) → ลองใหม่ได้', () => {
  for (const code of ['57014', '40001', '40P01']) assert.equal(new CloudError('x', { status: 500, code }).retryable, true, code);
});
