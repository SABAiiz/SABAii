// 0.91 โน้ตข้อความใบเดียวกันเปิดแก้สองเครื่อง — รวมทีละบรรทัด ไม่ทับทั้งใบ
import test from 'node:test';
import assert from 'node:assert/strict';
import { memoryDB } from '../src/data/db.js';
import { createStore } from '../src/data/store.js';
import { createSync } from '../src/data/sync.js';

let clock = Date.parse('2026-12-23T10:00:00Z');
const now = () => new Date(clock += 1000);
/** เซิร์ฟเวอร์ปลอมเฉพาะตาราง items (กติกาเดียวกับ sync_push: updated_at ใหม่กว่าหรือเท่ากันถึงทับ) */
function server() {
  const rows = new Map(); let seq = 0;
  const out = r => structuredClone({ kind: r.kind, id: r.id, data: r.data, deleted: r.deleted, updated_at: r.updated_at, seq: r.seq });
  const key = (kind, id) => `${kind}|${id}`;
  return { rows, cloud: () => ({
    user: () => ({ id: 'u1' }), hooks: {}, pushes: 0,
    async pull(after, limit) { return [...rows.values()].filter(r => r.seq > after).sort((a, b) => a.seq - b.seq).slice(0, limit).map(out); },
    async push(items) {
      this.pushes++; await this.hooks.beforePush?.(items); let n = 0;
      for (const it of items) { const cur = rows.get(key(it.kind, it.id)); if (cur && Date.parse(cur.updated_at) > Date.parse(it.updated_at)) continue; rows.set(key(it.kind, it.id), { ...structuredClone(it), data: it.deleted ? null : JSON.parse(JSON.stringify(it.data)), seq: ++seq }); n++; }
      await this.hooks.afterPush?.(items); return n;
    },
    async items(list) { return list.map(i => rows.get(key(i.kind, i.id))).filter(Boolean).map(out); },
    async removeFiles() {},
  }) };
}
async function device(cloud, clockOf = now) {
  const db = memoryDB(), sync = createSync({ db, cloud, now: clockOf, timers: { setTimeout: () => 0, clearTimeout: () => {} } }), store = createStore(sync.trackedDB, { now: clockOf });
  sync.attach(store); await store.load();
  return { db, sync, store, cloud, note: () => store.state.attachments.find(a => a.kind === 'text')?.text, write: t => store.updateAttachment(store.state.attachments.find(a => a.kind === 'text').id, { text: t }) };
}
/** สองเครื่องที่เห็นโน้ต "a" ตรงกันแล้ว */
async function pair(clockB) {
  const srv = server(), A = await device(srv.cloud()), [t] = await A.store.addTasks([{ title: 'งาน' }]);
  await A.store.addAttachment(t.id, { kind: 'text', text: 'a' }); await A.sync.syncNow();
  const B = await device(srv.cloud(), clockB); await B.sync.syncNow(); assert.equal(B.note(), 'a');
  return { A, B, srv };
}

test('both devices add a line to the same note: both lines reach both devices', async () => {
  const { A, B } = await pair();
  await A.write('a\nโทรศัพท์'); await B.write('a\nไอแพด');
  await A.sync.syncNow(); await B.sync.syncNow(); await A.sync.syncNow();
  assert.deepEqual(B.note().split('\n').sort(), ['a', 'โทรศัพท์', 'ไอแพด'].sort());
  assert.equal(A.note(), B.note());
  await B.sync.syncNow(); await A.sync.syncNow();
  assert.equal(A.note(), B.note()); assert.equal(A.note().split('\n').length, 3, 'ซิงก์ซ้ำไม่เพิ่มบรรทัด');
  assert.equal(await A.sync.pendingCount() + await B.sync.pendingCount(), 0);
});

test('the older edit is kept too, even when the other device wrote later', async () => {
  const { A, B } = await pair();
  await B.write('a\nเขียนก่อนตอนออฟไลน์'); await A.write('a2'); await A.sync.syncNow(); await B.sync.syncNow(); await A.sync.syncNow();
  assert.equal(B.note(), 'a2\nเขียนก่อนตอนออฟไลน์'); assert.equal(A.note(), B.note());
});

test('a device whose clock runs behind does not lose what it wrote', async () => {
  let slow = Date.parse('2026-12-20T10:00:00Z');
  const { A, B } = await pair(() => new Date(slow += 1000));
  await A.write('a\nจากเครื่องแรก'); await A.sync.syncNow();
  await B.write('a\nจากเครื่องที่นาฬิกาช้า'); await B.sync.syncNow(); await A.sync.syncNow();
  assert.deepEqual(A.note().split('\n').sort(), ['a', 'จากเครื่องที่นาฬิกาช้า', 'จากเครื่องแรก'].sort());
});

test('typing on while the first version uploads does not double any line', async () => {
  const { A, B } = await pair();
  await A.write('a\nซื้อ');
  A.cloud.hooks.beforePush = async () => { A.cloud.hooks.beforePush = null; await A.write('a\nขาย'); };
  await A.sync.syncNow(); assert.equal(await A.sync.pendingCount(), 1);
  await A.sync.syncNow(); await B.sync.syncNow();
  assert.equal(A.note(), 'a\nขาย'); assert.equal(B.note(), 'a\nขาย');
});

test('another device uploads between our pull and our push: still merged, then sent', async () => {
  const { A, B, srv } = await pair();
  await B.write('a\nของ B'); await A.write('a\nของ A');
  B.cloud.hooks.beforePush = async () => { B.cloud.hooks.beforePush = null; await A.sync.syncNow(); };
  await B.sync.syncNow(); await A.sync.syncNow();
  const both = ['a', 'ของ A', 'ของ B'].sort();
  assert.deepEqual(B.note().split('\n').sort(), both); assert.deepEqual(A.note().split('\n').sort(), both);
  assert.equal([...srv.rows.values()].find(r => r.kind === 'attachment').data.text, A.note());
});

test('a line removed on one device stays removed', async () => {
  const { A, B } = await pair();
  await A.write('a\nb\nc'); await A.sync.syncNow(); await B.sync.syncNow();
  await A.write('a\nc'); await B.write('a\nb\nc\nd'); await A.sync.syncNow(); await B.sync.syncNow(); await A.sync.syncNow();
  assert.equal(A.note(), 'a\nc\nd'); assert.equal(B.note(), 'a\nc\nd');
});
