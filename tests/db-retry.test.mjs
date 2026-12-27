// 0.99.78 Safari อ่าน IndexedDB พลาดชั่วคราว ("Error looking up record in object store by key range")
// รัน: node --test tests/db-retry.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { openIDB, memoryDB } from '../src/data/db.js';
import { createStore } from '../src/data/store.js';
import { createSync } from '../src/data/sync.js';
import { createProfileSync } from '../src/data/profile.js';

const MSG = 'Error looking up record in object store by key range';
const shaky = () => new DOMException(MSG, 'UnknownError');
/** IndexedDB จำลองเท่าที่การอ่าน/เขียนใช้ · s.fail(conn) คืน error = คำสั่งนั้นพลาด */
function fakeIDB(rows = [{ id: 't1' }]) {
  const s = { opens: 0, reads: 0, writes: 0, wiped: false, aborted: 0, conns: [], fail: () => null };
  const later = (r, fn) => { queueMicrotask(() => { try { r.result = fn(); r.onsuccess?.(); } catch (e) { r.error = e; r.onerror?.(); } }); return r; };
  s.open = () => {
    const n = ++s.opens, r = {};
    const conn = { n, closed: false, close() { this.closed = true; }, transaction() {
      if (conn.closed) throw new DOMException('closing', 'InvalidStateError');
      const get = fn => later({}, () => { s.reads++; const e = s.fail(conn); if (e) throw e; return fn(); });
      const tx = { objectStore: () => ({ getAll: () => get(() => rows), get: id => get(() => rows.find(x => x.id === id)),
        put: () => { s.writes++; queueMicrotask(() => { tx.error = s.fail(conn); tx.error ? tx.onabort?.() : tx.oncomplete?.(); }); } }) };
      return tx;
    } };
    s.conns.push(conn);
    if (s.wiped) {
      r.result = conn; r.transaction = { abort() { s.aborted++; } };
      return later(r, () => { r.onupgradeneeded(); throw new DOMException('aborted', 'AbortError'); });
    }
    return later(r, () => conn);
  };
  return s;
}
const open = idb => openIDB(idb, { wait: async () => {} });

test('อ่านพลาดครั้งเดียว = ลองใหม่แล้วได้ข้อมูล ทุกทางที่ใช้อ่าน', async () => {
  const idb = fakeIDB(), db = await open(idb);
  for (const [name, run, want] of [['all', () => db.all('tasks'), [{ id: 't1' }]], ['get', () => db.get('tasks', 't1'), { id: 't1' }],
    ['outboxEntry', () => db.outboxEntry('t1'), { id: 't1' }], ['pageSnapshot', () => db.pageSnapshot('t1'), { page: { id: 't1' }, entry: undefined }]]) {
    let left = 1; idb.fail = () => (left-- > 0 ? shaky() : null);
    assert.deepEqual(await run(), want, name);
  }
  assert.equal(idb.opens, 1);
});

test('การเชื่อมต่อเสีย = เชื่อมใหม่ครั้งเดียวแม้อ่านพร้อมกัน แล้วใช้อันใหม่ต่อ', async () => {
  const idb = fakeIDB(), db = await open(idb);
  idb.fail = c => (c.n === 1 ? shaky() : null);
  await Promise.all(['tasks', 'subjects', 'prefs'].map(n => db.all(n)));
  assert.equal(idb.opens, 2); assert.equal(idb.conns[0].closed, true);
  await db.put('tasks', { id: 't2' }); assert.equal(idb.opens, 2);
  idb.conns[1].close(); // เบราว์เซอร์ตัดการเชื่อมต่อ
  assert.equal((await db.all('tasks')).length, 1); assert.equal(idb.opens, 3);
});

test('พลาดตลอด = คืน error เดิม ไม่วนไม่จบ · error อื่นและการเขียนไม่ลองซ้ำ', async () => {
  const idb = fakeIDB(), db = await open(idb);
  idb.fail = shaky; await assert.rejects(db.all('tasks'), { name: 'UnknownError', message: MSG }); assert.equal(idb.reads, 3);
  idb.reads = 0; idb.fail = () => new DOMException('x', 'DataError'); await assert.rejects(db.all('tasks'), { name: 'DataError' }); assert.equal(idb.reads, 1);
  idb.fail = shaky; await assert.rejects(db.put('tasks', { id: 'a' })); assert.equal(idb.writes, 1);
});

test('ฐานถูกลบไปแล้ว = ไม่สร้างฐานเปล่ามาแทน (ข้อมูลจะดูเหมือนหายเกลี้ยง)', async () => {
  const idb = fakeIDB(), db = await open(idb);
  idb.fail = c => (c.n === 1 ? shaky() : null); idb.wiped = true;
  await assert.rejects(db.all('tasks'), { message: MSG }); assert.equal(idb.aborted, 1);
  const out = fakeIDB(), db2 = await open(out); // อีกแท็บออกจากระบบ
  out.conns[0].onversionchange();
  await assert.rejects(db2.all('tasks'), { name: 'InvalidStateError' }); assert.equal(out.opens, 1);
});

test('ซิงก์ตอนอ่านฐานไม่ได้เลย: ไม่โยน error หลุด ไม่ค้าง บอกเป็นไทย รายงานหลังบ้าน · อ่านได้แล้วซิงก์ต่อ', async () => {
  const raw = memoryDB(), reported = []; let broken = false;
  const db = { ...raw, all: async s => { if (broken) throw shaky(); return raw.all(s); } };
  const cloud = { user: () => ({ id: 'u' }), pull: async () => [], push: async i => i.length };
  const sync = createSync({ db, cloud, report: e => reported.push(e.message), timers: { setTimeout: () => 0, clearTimeout() {} } });
  const store = createStore(sync.trackedDB); sync.attach(store); await store.load();
  broken = true; await sync.syncNow();
  assert.equal(sync.status().state, 'error'); assert.match(sync.status().error, /^อ่านข้อมูลในเครื่องไม่ได้/); assert.deepEqual(reported, [MSG]);
  broken = false; await sync.syncNow(); assert.equal(sync.status().state, 'idle');
});

test('โปรไฟล์: เช็กเจ้าของเครื่องไม่ได้ = ไม่ส่ง ไม่โยน error หลุด', async () => {
  let sent = 0;
  const p = createProfileSync({ cloud: { user: () => ({ id: 'u' }), touch: async () => {}, updateProfile: async () => { sent++; } }, getPrefs: () => ({ display_name: 'ก' }),
    ready: async () => { throw shaky(); }, storage: { getItem: () => null, setItem() {} }, tz: () => '' });
  await p.start(); assert.equal(sent, 0);
});
