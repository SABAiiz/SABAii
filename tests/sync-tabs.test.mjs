// 0.53.68 หลายแท็บใช้ฐานเดียวกัน · sync_push ไม่รับแถว · แก้ระหว่างดึง · อัปรูปล้มถาวร · หน้าที่ถูกลบจากอีกเครื่อง
// รัน: node --test tests/sync-tabs.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { memoryDB } from '../src/data/db.js';
import { createStore } from '../src/data/store.js';
import { createSync } from '../src/data/sync.js';
function fakeServer() {
  const rows = new Map(); // `${uid}|${kind}|${id}` → row
  const files = new Map(), bodies = new Map(), legacyBodies = new Map(), receipts = new Map();
  let seq = 0;
  return {
    rows, files, bodies,
    cloudFor(uid, email = uid + '@x.test') {
      let signedIn = true, offline = false;
      const chk = () => { if (offline) { const e = new Error('offline'); e.offline = true; throw e; } };
      return {
        user: () => signedIn ? { id: uid, email } : null,
        setOffline(v) { offline = v; },
        signOut() { signedIn = false; },
        async pull(after, limit) {
          chk();
          return [...rows.values()].filter(r => r.user_id === uid && r.seq > after).sort((a, b) => a.seq - b.seq).slice(0, limit)
            .map(r => structuredClone({ kind: r.kind, id: r.id, data: r.data, deleted: r.deleted, updated_at: r.updated_at, seq: r.seq }));
        },
        async push(items) {
          chk();
          let n = 0;
          for (const it of items) {
            const k = `${uid}|${it.kind}|${it.id}`, cur = rows.get(k);
            if (cur && Date.parse(cur.updated_at) > Date.parse(it.updated_at)) continue;
            rows.set(k, { user_id: uid, kind: it.kind, id: it.id, data: it.deleted ? null : JSON.parse(JSON.stringify(it.data)), deleted: !!it.deleted, updated_at: it.updated_at, seq: ++seq });
            n++;
          }
          return n;
        },
        async items(list) { chk(); return list.map(({ kind, id }) => rows.get(`${uid}|${kind}|${id}`)).filter(Boolean).map(r => structuredClone({ kind: r.kind, id: r.id, data: r.data, deleted: r.deleted, updated_at: r.updated_at, seq: r.seq })); },
        async upload(id, blob) { chk(); files.set(`${uid}/${id}`, blob); },
        async download(id) { chk(); const b = files.get(`${uid}/${id}`); if (!b) throw new Error('404'); return b; },
        async removeFiles(ids) { chk(); ids.forEach(id => files.delete(`${uid}/${id}`)); },
        async readPage(id, mutation, includeLegacy) {
          chk();
          const key = `${uid}|page|${id}`, row = rows.get(key);
          return row ? { ...structuredClone(row), seq: String(row.seq), body: structuredClone(bodies.get(key)), legacy_body: includeLegacy ? structuredClone(legacyBodies.get(key)) : null, acknowledged: receipts.has(`${key}|${mutation}`) } : null;
        },
        async writePage(id, expected, mutation, data, body, legacyBody) {
          chk();
          const key = `${uid}|page|${id}`, previous = rows.get(key);
          if (receipts.has(`${key}|${mutation}`)) return receipts.get(`${key}|${mutation}`);
          if ((previous ? String(previous.seq) : null) !== expected) return null;
          const revision = ++seq;
          rows.set(key, {
            user_id: uid, id, kind: 'page', seq: revision, deleted: !body,
            updated_at: new Date().toISOString(),
            data: { ...data, body_revision: String(revision), has_body: !!body },
          });
          if (!previous?.data?.body_revision && legacyBody) {
            const normalized = structuredClone(legacyBody);
            // Postgres jsonb can return the same object with a different key order.
            normalized.texts = normalized.texts.map(item => Object.fromEntries(Object.entries(item).reverse()));
            legacyBodies.set(key, normalized);
          }
          if (body) bodies.set(key, JSON.parse(JSON.stringify(body))); else bodies.delete(key);
          receipts.set(`${key}|${mutation}`, String(revision));
          return String(revision);
        },
        async downloadJSON(name) { chk(); const b = files.get(`${uid}/${name}`); if (!b) throw new Error('404'); return JSON.parse(b); },
      };
    },
  };
}


let clock = Date.parse('2026-12-01T10:00:00Z');
const tick = () => new Date(clock += 1000);
const noTimers = { setTimeout: () => 0, clearTimeout: () => {} };
async function tab(cloud, db = memoryDB(), { now = tick, ...opts } = {}) {
  const sync = createSync({ db, cloud, now, timers: noTimers, ...opts });
  const store = createStore(sync.trackedDB, { now });
  sync.attach(store); await store.load();
  return { db, sync, store };
}
/** BroadcastChannel ปลอม: ส่งถึงทุกช่องชื่อเดียวกันยกเว้นตัวเอง (เหมือนของจริง) */
function channels() {
  const all = new Set();
  return () => { const ch = { onmessage: null, postMessage: m => all.forEach(o => o !== ch && queueMicrotask(() => o.onmessage?.({ data: m }))) }; all.add(ch); return ch; };
}
const flush = () => new Promise(r => setTimeout(r, 10));

test('แท็บเก่าซิงก์ก่อนแท็บที่เพิ่งสร้างงาน → ไม่ส่ง "ลบ" ทับงานใหม่ (อ่านค่าจากเครื่อง ไม่ใช่หน่วยความจำ)', async () => {
  const srv = fakeServer(), cloud = srv.cloudFor('u'), db = memoryDB();
  const A = await tab(cloud, db); await A.sync.syncNow();
  const B = await tab(cloud, db);
  const [t] = await B.store.addTasks([{ title: 'งานจากแท็บ B' }]);
  await A.sync.syncNow();
  assert.equal(srv.rows.get('u|task|' + t.id).deleted, false);
  assert.equal(srv.rows.get('u|task|' + t.id).data.title, 'งานจากแท็บ B');
  await B.sync.syncNow();
  assert.ok((await db.all('tasks')).some(x => x.id === t.id));
});

test('แท็บเก่าไม่ส่งสำเนาเก่าทับการแก้ของอีกแท็บ', async () => {
  const srv = fakeServer(), cloud = srv.cloudFor('u'), db = memoryDB();
  const A = await tab(cloud, db);
  const [t] = await A.store.addTasks([{ title: 'เดิม' }]);
  await A.sync.syncNow();
  const B = await tab(cloud, db);
  await B.store.patchTask(t.id, { title: 'แก้ในแท็บ B' });
  await A.sync.syncNow();
  assert.equal(srv.rows.get('u|task|' + t.id).data.title, 'แก้ในแท็บ B');
});

test('BroadcastChannel: แท็บหนึ่งเขียน → แท็บอื่นโหลดหน่วยความจำใหม่จากเครื่อง · ซิงก์ทีละแท็บด้วย lock', async () => {
  const srv = fakeServer(), cloud = srv.cloudFor('u'), db = memoryDB(), chan = channels();
  const held = [];
  const locks = { async request(name, fn) { held.push(name); const prev = locks.tail || Promise.resolve(); let done; locks.tail = new Promise(r => done = r); await prev; try { return await fn(); } finally { done(); } } };
  const A = await tab(cloud, db, { channel: chan(), locks }), B = await tab(cloud, db, { channel: chan(), locks });
  const [t] = await B.store.addTasks([{ title: 'จาก B' }]);
  await flush();
  assert.ok(A.store.state.tasks.some(x => x.id === t.id));
  await Promise.all([A.sync.syncNow(), B.sync.syncNow()]);
  assert.deepEqual(held, ['sabaii-sync', 'sabaii-sync']);
  assert.equal(srv.rows.get('u|task|' + t.id).data.title, 'จาก B');
});

test('นาฬิกาเครื่องช้า: sync_push ไม่รับ → ดึงของคลาวด์มาแทน ไม่ค้างแบบคิดว่าซิงก์แล้ว', async () => {
  const srv = fakeServer(), cloud = srv.cloudFor('u');
  let real = Date.parse('2026-12-02T10:00:00Z');
  const good = () => new Date(real += 1000), slow = () => new Date((real += 1000) - 3600e3);
  const A = await tab(cloud, memoryDB(), { now: good });
  const [t] = await A.store.addTasks([{ title: 'การบ้าน' }]);
  await A.sync.syncNow();
  const B = await tab(cloud, memoryDB(), { now: slow });
  await B.sync.syncNow();
  await B.store.patchTask(t.id, { status: 'done' });
  await B.sync.syncNow();
  assert.equal(srv.rows.get('u|task|' + t.id).data.status, 'todo');
  assert.equal(B.store.state.tasks.find(x => x.id === t.id).status, 'todo');
  assert.equal((await B.db.all('tasks')).find(x => x.id === t.id).status, 'todo');
  assert.equal(await B.sync.pendingCount(), 0);
});

test('แก้งานระหว่างรอบดึงกำลังเขียน → หน่วยความจำไม่โดนของคลาวด์ทับ (ตรงกับเครื่อง)', async () => {
  const srv = fakeServer(), cloud = srv.cloudFor('u');
  const A = await tab(cloud);
  const [t] = await A.store.addTasks([{ title: 'x' }]);
  await A.sync.syncNow();
  const raw = memoryDB(); let hook = null;
  const db = { ...raw, apply: async (...args) => { const r = await raw.apply(...args); if (hook && args[0] === 'tasks' && args[2]?.title === 'A เปลี่ยนชื่อ') { const h = hook; hook = null; await h(); } return r; } };
  const B = await tab(cloud, db);
  await B.sync.syncNow();
  await A.store.patchTask(t.id, { title: 'A เปลี่ยนชื่อ' });
  await A.sync.syncNow();
  hook = () => B.store.patchTask(t.id, { status: 'done' });
  await B.sync.syncNow();
  assert.equal(hook, null);
  const mem = B.store.state.tasks.find(x => x.id === t.id), idb = (await raw.all('tasks')).find(x => x.id === t.id);
  assert.equal(mem.status, 'done');
  assert.equal(idb.status, 'done');
  await B.sync.syncNow();
  assert.equal(srv.rows.get('u|task|' + t.id).data.status, 'done');
});

test('รูปหนึ่งอัปไม่ผ่านถาวร (413) ไม่ขวางงานอื่น · ครบ 3 ครั้งส่งแถวขึ้นไปไม่มีรูป', async () => {
  const srv = fakeServer(), cloud = srv.cloudFor('u');
  const upload = cloud.upload;
  cloud.upload = async (id, blob) => { if (blob.size > 5) { const e = new Error('ใหญ่เกิน'); e.status = 413; throw e; } return upload(id, blob); };
  const A = await tab(cloud);
  const [t] = await A.store.addTasks([{ title: 'มีรูป' }]);
  const a = await A.store.addAttachment(t.id, { kind: 'image', blob: new Blob(['too big image']) });
  const [t2] = await A.store.addTasks([{ title: 'งานถัดไป' }]);
  await A.sync.syncNow();
  assert.equal(A.sync.status().state, 'error');
  assert.ok(srv.rows.get('u|task|' + t2.id));
  assert.equal(srv.rows.get('u|attachment|' + a.id), undefined);
  await A.sync.syncNow(); await A.sync.syncNow(); await A.sync.syncNow();
  assert.equal(srv.rows.get('u|attachment|' + a.id).data.has_blob, false);
  assert.equal(await A.sync.pendingCount(), 0);
  assert.equal(A.sync.status().state, 'idle');
});

test('หน้าสมุดถูกลบจากอีกเครื่องระหว่างที่เครื่องนี้แก้ → ไม่ค้าง error ตลอดไป', async () => {
  const srv = fakeServer();
  const A = await tab(srv.cloudFor('u')), B = await tab(srv.cloudFor('u'));
  const book = await A.store.addBook({ title: 'สมุด' });
  await A.sync.syncNow(); await B.sync.syncNow();
  const pB = B.store.pagesOf(book.id)[0];
  await B.store.savePage({ ...pB, strokes: [{ id: 's1' }] });
  await A.store.removePage(A.store.pagesOf(book.id)[0].id);
  await A.sync.syncNow();
  await B.sync.syncNow();
  assert.equal(B.sync.status().state, 'idle', B.sync.status().error);
  assert.equal(await B.sync.pendingCount(), 0);
  assert.equal(B.store.state.pages.some(p => p.id === pB.id), false);
});

test('syncNow: ฐานในเครื่องพัง → ไม่ค้างสถานะกำลังซิงก์ (รอบหน้ายังซิงก์ได้)', async () => {
  const srv = fakeServer(), cloud = srv.cloudFor('u');
  const raw = memoryDB(); let broken = true;
  const db = { ...raw, all: async s => { if (broken && s === 'outbox') throw new Error('ฐานพัง'); return raw.all(s); } };
  const A = await tab(cloud, db);
  await A.sync.syncNow(); // 0.99.78 ไม่โยนหลุดออกมาแล้ว (ผู้เรียกไม่มีใครรับ) บอกผ่านสถานะแทน
  assert.equal(A.sync.status().state, 'error');
  broken = false;
  await A.store.addTasks([{ title: 'หลังพัง' }]);
  await A.sync.syncNow();
  assert.equal(A.sync.status().state, 'idle');
});

test('กดบันทึกร่างงานสองทีพร้อมกัน → ได้งานเดียว', async () => {
  const store = createStore(memoryDB()); await store.load();
  const d = [{ title: 'hw', draft_key: 'k1' }];
  await Promise.all([store.addTasks(d), store.addTasks(d)]);
  assert.equal(store.state.tasks.filter(t => t.draft_key === 'k1').length, 1);
});
