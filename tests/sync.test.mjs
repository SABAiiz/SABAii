// ซิงก์ระหว่างเครื่อง — ใช้เซิร์ฟเวอร์ปลอมในหน่วยความจำที่ทำตัวเหมือน items + sync_push ใน supabase/migrations
// รัน: node --test tests/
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
        async items(list) { chk(); return list.map(({ kind, id }) => rows.get(`${uid}|${kind}|${id}`)).filter(Boolean).map(r => structuredClone(r)); },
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

let clock = Date.parse('2026-11-24T10:00:00Z');
const now = () => new Date(clock += 1000);
const noTimers = { setTimeout: () => 0, clearTimeout: () => {} };

async function device(cloud) {
  const db = memoryDB();
  const sync = createSync({ db, cloud, now, timers: noTimers });
  const store = createStore(sync.trackedDB, { now });
  sync.attach(store);
  await store.load();
  return { db, sync, store, cloud };
}
const live = s => s.state.tasks.filter(t => !t.deleted_at).map(t => t.title).sort();

test('image thumbnails stay local while the original still reaches other devices', async () => {
  const srv = fakeServer();
  const first = await device(srv.cloudFor('thumb-user'));
  const [task] = await first.store.addTasks([{ title: 'Image fixture' }]);
  const original = new Blob(['original image bytes'], { type: 'image/jpeg' });
  const thumbnail = new Blob(['thumbnail'], { type: 'image/jpeg' });
  const attachment = await first.store.addAttachment(task.id, { kind: 'image', blob: original, thumbnail });
  await first.sync.syncNow();
  const remote = srv.rows.get('thumb-user|attachment|' + attachment.id);
  assert.equal('thumbnail' in remote.data, false);
  assert.equal(await srv.files.get('thumb-user/' + attachment.id).text(), 'original image bytes');
  await first.store.load();
  assert.equal(await first.store.attachmentsOf(task.id)[0].thumbnail.text(), 'thumbnail');
  const second = await device(srv.cloudFor('thumb-user'));
  await second.sync.syncNow();
  const [image] = second.store.attachmentsOf(task.id);
  assert.equal(image.thumbnail, undefined);
  assert.equal(await image.blob.text(), 'original image bytes');
});

test('เครื่อง A เพิ่มงาน → เครื่อง B เห็น · วิชาตั้งต้นไม่ซ้ำ', async () => {
  const srv = fakeServer();
  const A = await device(srv.cloudFor('u1'));
  await A.store.addTasks([{ title: 'การบ้านเลข', subject_name: 'คณิตศาสตร์' }]);
  await A.sync.syncNow();
  assert.equal(A.sync.status().state, 'idle');
  assert.equal(A.sync.status().pending, 0);

  const B = await device(srv.cloudFor('u1'));
  await B.sync.syncNow();
  assert.deepEqual(live(B.store), ['การบ้านเลข']);
  // B สร้างวิชาตั้งต้น 8 วิชาเองตอนเปิดครั้งแรก → ต้องเหลือชุดเดียวกับ A
  assert.equal(B.store.state.subjects.length, 8);
  assert.deepEqual(B.store.state.subjects.map(s => s.id).sort(), A.store.state.subjects.map(s => s.id).sort());
  const t = B.store.state.tasks[0];
  assert.equal(B.store.state.subjects.find(s => s.id === t.subject_id).name, 'คณิตศาสตร์');
});

test('แก้ชนกัน: ใครแก้ทีหลังชนะ · ลบแล้วเครื่องอื่นลบตาม', async () => {
  const srv = fakeServer();
  const A = await device(srv.cloudFor('u1'));
  const [t] = await A.store.addTasks([{ title: 'รายงาน' }]);
  await A.sync.syncNow();
  const B = await device(srv.cloudFor('u1'));
  await B.sync.syncNow();

  await A.store.patchTask(t.id, { title: 'รายงาน (A)' });
  await B.store.patchTask(t.id, { title: 'รายงาน (B ทีหลัง)' });
  await A.sync.syncNow(); await B.sync.syncNow(); await A.sync.syncNow();
  assert.equal(A.store.state.tasks.find(x => x.id === t.id).title, 'รายงาน (B ทีหลัง)');
  assert.equal(B.store.state.tasks.find(x => x.id === t.id).title, 'รายงาน (B ทีหลัง)');

  await A.store.purgeTask(t.id);
  await A.sync.syncNow(); await B.sync.syncNow();
  assert.equal(B.store.state.tasks.some(x => x.id === t.id), false);
});

test('ออฟไลน์: งานค้างในคิว ไม่หาย · ต่อเน็ตแล้วส่งครบ', async () => {
  const srv = fakeServer();
  const cloud = srv.cloudFor('u1');
  const A = await device(cloud);
  cloud.setOffline(true);
  await A.store.addTasks([{ title: 'งาน 1' }, { title: 'งาน 2' }]);
  await A.sync.syncNow();
  assert.equal(A.sync.status().state, 'offline');
  assert.ok(A.sync.status().pending >= 2);
  cloud.setOffline(false);
  await A.sync.syncNow();
  assert.equal(A.sync.status().pending, 0);
  assert.equal([...srv.rows.values()].filter(r => r.kind === 'task').length, 2);
});

test('รูปแนบ: อัปขึ้น Storage แล้วเครื่องอื่นโหลดตาม · แถวไม่มีไฟล์รูปติดไป', async () => {
  const srv = fakeServer();
  const A = await device(srv.cloudFor('u1'));
  const [t] = await A.store.addTasks([{ title: 'จดกระดาน' }]);
  const blob = new Blob(['jpeg-bytes'], { type: 'image/jpeg' });
  const a = await A.store.addAttachment(t.id, { kind: 'image', blob, size: blob.size, mime_type: 'image/jpeg' });
  await A.sync.syncNow();
  const row = srv.rows.get(`u1|attachment|${a.id}`);
  assert.equal(row.data.has_blob, true);
  assert.equal('blob' in row.data, false);
  assert.ok(srv.files.has(`u1/${a.id}`));

  const B = await device(srv.cloudFor('u1'));
  await B.sync.syncNow();
  const got = B.store.state.attachments.find(x => x.id === a.id);
  assert.equal(await got.blob.text(), 'jpeg-bytes');

  await B.store.removeAttachment(a.id);
  await B.sync.syncNow();
  assert.equal(srv.files.has(`u1/${a.id}`), false);
  await A.sync.syncNow();
  assert.equal(A.store.state.attachments.some(x => x.id === a.id), false);
});

test('0.57.13 เลิกทำหลังลบรูป: ซิงก์ลบไปแล้วก็ยังได้รูปคืนครบทุกเครื่อง อยู่ที่เดิม · กดซ้ำไม่ซ้อน', async () => {
  const srv = fakeServer();
  const A = await device(srv.cloudFor('u1')), B = await device(srv.cloudFor('u1'));
  const [t] = await A.store.addTasks([{ title: 'จดกระดาน' }]);
  const blob = new Blob(['jpeg-bytes'], { type: 'image/jpeg' });
  const a = await A.store.addAttachment(t.id, { kind: 'image', blob, size: blob.size, mime_type: 'image/jpeg' });
  await A.sync.syncNow(); await B.sync.syncNow();
  const kept = await A.store.removeAttachment(a.id);
  await A.sync.syncNow(); await B.sync.syncNow();
  assert.equal(srv.files.has(`u1/${a.id}`), false);
  assert.equal(B.store.state.attachments.length, 0);

  assert.equal(await A.store.restoreAttachment(kept), true);
  assert.equal(await A.store.restoreAttachment(kept), false);
  assert.equal(A.store.attachmentsOf(t.id).length, 1);
  await A.sync.syncNow(); await B.sync.syncNow();
  assert.ok(srv.files.has(`u1/${a.id}`));
  const got = B.store.state.attachments.find(x => x.id === a.id);
  assert.equal(await got.blob.text(), 'jpeg-bytes');
  assert.equal(got.created_at, a.created_at);
});

// ticks = กดเลิกทำหลังซิงก์เริ่มไปกี่จังหวะ (0 = ก่อนซิงก์) · ไล่ให้โดนทั้งก่อนส่ง ระหว่างส่ง และระหว่างลบไฟล์
for (const ticks of [0, 1, 3, 6, 10, 15, 20, 30, 45, 60, 90, 150]) test(`0.57.14 เลิกทำลบรูป ${ticks ? `ระหว่างซิงก์ (${ticks})` : 'ก่อนซิงก์'}: ไฟล์ยังอยู่บนคลาวด์ เครื่องอื่นเปิดรูปได้`, async () => {
  const srv = fakeServer();
  const A = await device(srv.cloudFor('u1')), B = await device(srv.cloudFor('u1'));
  const [t] = await A.store.addTasks([{ title: 'จดกระดาน' }]);
  const blob = new Blob(['jpeg-bytes'], { type: 'image/jpeg' });
  const a = await A.store.addAttachment(t.id, { kind: 'image', blob, size: blob.size, mime_type: 'image/jpeg' });
  await A.sync.syncNow();
  const kept = await A.store.removeAttachment(a.id);
  const running = ticks ? A.sync.syncNow() : null;
  for (let i = 0; i < ticks; i++) await Promise.resolve();
  await A.store.restoreAttachment(kept);
  await running; await A.sync.syncNow(); await A.sync.syncNow(); await B.sync.syncNow();
  assert.ok(srv.files.has(`u1/${a.id}`), 'ไฟล์ต้องยังอยู่');
  for (const d of [A, B]) assert.equal(await d.store.state.attachments.find(x => x.id === a.id)?.blob?.text(), 'jpeg-bytes');
});

test('ค่าตั้งซิงก์ (ชื่อ) แต่ "seeded" เป็นของเครื่องเท่านั้น', async () => {
  const srv = fakeServer();
  const A = await device(srv.cloudFor('u1'));
  await A.store.setPref('display_name', 'มายด์');
  await A.sync.syncNow();
  assert.equal(srv.rows.has('u1|pref|seeded'), false);
  const B = await device(srv.cloudFor('u1'));
  await B.sync.syncNow();
  assert.equal(B.store.state.prefs.display_name, 'มายด์');
});

test('บัญชีคนอื่นไม่เห็นข้อมูลกัน · เครื่องที่เคยผูกบัญชีอื่นถูกจับได้', async () => {
  const srv = fakeServer();
  const A = await device(srv.cloudFor('u1'));
  await A.store.addTasks([{ title: 'ของ u1' }]);
  await A.sync.syncNow();
  const C = await device(srv.cloudFor('u2'));
  await C.sync.syncNow();
  assert.deepEqual(live(C.store), []);
  assert.equal(await A.sync.ownerConflict('u2'), true);
  assert.equal(await A.sync.ownerConflict('u1'), false);
});

test('ซิงก์ซ้ำไม่ทำให้จอวาดใหม่เมื่อไม่มีอะไรเปลี่ยน', async () => {
  const srv = fakeServer();
  const A = await device(srv.cloudFor('u1'));
  await A.store.addTasks([{ title: 'x' }]);
  await A.sync.syncNow();
  let emits = 0;
  A.store.subscribe(() => emits++);
  await A.sync.syncNow();
  assert.equal(emits, 0);
});

test('สมุดจด: เล่ม + หน้าไปอีกเครื่อง · เนื้อหาแยกจากแถว · ลบหน้าแล้วเนื้อหาถูกลบ', async () => {
  const srv = fakeServer();
  const A = await device(srv.cloudFor('u1'));
  const b = await A.store.addBook({ title: 'สมุดคณิต' });
  const p0 = A.store.pagesOf(b.id)[0];
  const photo = new Blob(['png-bytes'], { type: 'image/png' });
  await A.store.savePage({ ...p0, strokes: [{ id: 's1', t: 'pen', c: '#000', w: 6, p: [1, 2, 0.5, 3, 4, 0.5] }], texts: [{ id: 't1', x: 1, y: 1, w: 100, s: 30, c: '#000', v: 'สมการ' }],
    imgs: [{ id: 'i1', x: 0, y: 0, w: 10, h: 10, blob: photo }],
    shapes: [{ id: 'h1', k: 'star', x: 10, y: 10, w: 100, h: 100, r: .5, c: '#000', f: 'tint', sw: 6, v: 'จำ', s: 30 }],
    lines: [{ id: 'l1', a: { x: 0, y: 0, to: 'h1', side: 'e' }, b: { x: 300, y: 300 }, c: '#000', w: 6, hd: 1, st: 'curve' }] });
  await A.sync.syncNow();
  assert.equal(A.sync.status().state, 'idle', A.sync.status().error);
  const row = srv.rows.get(`u1|page|${p0.id}`);
  assert.equal(row.data.has_body, true);
  assert.equal('strokes' in row.data, false);
  assert.equal('shapes' in row.data, false); // 0.14: รูปทรง/เส้นเชื่อมไปในไฟล์เนื้อหา ไม่ไปกับแถว
  assert.ok(srv.bodies.has(`u1|page|${p0.id}`) && srv.files.has('u1/i1'));

  const B = await device(srv.cloudFor('u1'));
  await B.sync.syncNow();
  assert.deepEqual(B.store.state.books.map(x => x.title), ['สมุดคณิต']);
  const got = B.store.state.pages.find(x => x.id === p0.id);
  assert.equal(got.need_body, undefined);
  assert.equal(got.strokes.length, 1);
  assert.equal(got.texts[0].v, 'สมการ');
  assert.equal(got.shapes[0].v, 'จำ'); assert.equal(got.shapes[0].r, .5);
  assert.equal(got.lines[0].a.to, 'h1');
  assert.equal(await got.imgs[0].blob.text(), 'png-bytes');

  // B เขียนต่อ → A ได้ของใหม่ · รูปเดิมไม่อัปซ้ำ
  srv.files.delete('u1/i1');
  await B.store.savePage({ ...got, strokes: [...got.strokes, { id: 's2', t: 'pen', c: '#000', w: 6, p: [5, 5, 0.5] }] });
  await B.sync.syncNow();
  await A.sync.syncNow();
  assert.equal(A.store.state.pages.find(x => x.id === p0.id).strokes.length, 2);
  assert.equal(await A.store.state.pages.find(x => x.id === p0.id).imgs[0].blob.text(), 'png-bytes');

  await A.store.deleteBook(b.id);
  await A.sync.syncNow(); await B.sync.syncNow();
  assert.equal(B.store.state.books.length, 0);
  assert.equal(B.store.state.pages.length, 0);
  assert.equal(srv.bodies.has(`u1|page|${p0.id}`), false);
});

test('หน้าที่ยังโหลดเนื้อหาไม่เสร็จ: ดึงใหม่ได้โดยไม่เขียนทับข้อมูล', async () => {
  const srv = fakeServer();
  const A = await device(srv.cloudFor('u1'));
  const b = await A.store.addBook({ title: 'สมุด' });
  const p0 = A.store.pagesOf(b.id)[0];
  await A.store.savePage({ ...p0, strokes: [{ id: 's1', t: 'pen', c: '#000', w: 6, p: [1, 1, 1] }] });
  await A.sync.syncNow();
  const bc = srv.cloudFor('u1'); const B = await device(bc);
  const realDl = bc.readPage; bc.readPage = async () => { throw new Error('500'); }; // เนื้อหาโหลดไม่ได้ชั่วคราว
  await B.sync.syncNow();
  assert.equal(B.store.state.pages.find(x => x.id === p0.id).need_body, true);
  await B.sync.syncNow();
  assert.equal(srv.bodies.get(`u1|page|${p0.id}`).strokes.length, 1); // ไม่โดนทับด้วยหน้าว่าง
  bc.readPage = realDl;
  await B.sync.syncNow();
  assert.equal(B.store.state.pages.find(x => x.id === p0.id).strokes.length, 1);
});

test('ข้อมูลที่มีก่อนรุ่นที่มีบัญชี (ไม่เคยเข้าคิว) ขึ้นบัญชีตอนเข้าสู่ระบบครั้งแรก', async () => {
  const srv = fakeServer();
  const db = memoryDB();
  const old = createStore(db, { now }); await old.load(); // แอปรุ่นเก่า: เขียนตรง ไม่มีคิว
  await old.addTasks([{ title: 'งานเก่า', subject_name: 'เคมี' }]);
  await old.addBook({ title: 'สมุดเก่า' });
  const sync = createSync({ db, cloud: srv.cloudFor('u1'), now, timers: noTimers });
  const store = createStore(sync.trackedDB, { now }); sync.attach(store); await store.load();
  await sync.syncNow();
  const kinds = [...srv.rows.values()].map(r => r.kind + ':' + (r.data?.title || r.data?.name || r.id));
  assert.ok(kinds.includes('task:งานเก่า') && kinds.includes('book:สมุดเก่า') && kinds.some(k => k === 'subject:เคมี'), kinds.join(' '));
  assert.ok(kinds.some(k => k.startsWith('page:')));
  assert.equal(srv.rows.has('u1|pref|seeded'), false);
});

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

const strokeIds = page => page.strokes.map(s => s.id).sort();

test('two editors on the same revision retain additions, edits and deletions on a third device', { timeout: 3000 }, async () => {
  const srv = fakeServer();
  const a = await device(srv.cloudFor('u'));
  const book = await a.store.addBook({ title: 'Notebook' });
  const page = a.store.pagesOf(book.id)[0];
  await a.store.savePage({ ...page, strokes: [{ id: 'erased' }], texts: [{ id: 'text', v: 'original' }] });
  await a.sync.syncNow();
  const b = await device(srv.cloudFor('u'));
  await b.sync.syncNow();
  const first = a.store.pagesOf(book.id)[0], second = b.store.pagesOf(book.id)[0];
  await a.store.savePage({ ...first, strokes: [{ id: 'A' }] });
  await b.store.savePage({ ...second, strokes: [...second.strokes, { id: 'B' }], texts: [{ id: 'text', v: 'edited' }] });

  const bothWriting = deferred(), allowWrite = deferred();
  let writes = 0, conflicts = 0;
  for (const { cloud } of [a, b]) {
    const writePage = cloud.writePage;
    cloud.writePage = async (...args) => {
      writes++;
      if (writes === 2) bothWriting.resolve();
      if (writes <= 2) await allowWrite.promise;
      const result = await writePage(...args);
      if (result === null) conflicts++;
      return result;
    };
  }
  const syncing = Promise.all([a.sync.syncNow(), b.sync.syncNow()]);
  await bothWriting.promise;
  allowWrite.resolve();
  await syncing;
  const c = await device(srv.cloudFor('u'));
  await c.sync.syncNow();
  assert.equal(conflicts, 1);
  assert.equal(await a.sync.pendingCount(), 0);
  assert.equal(await b.sync.pendingCount(), 0);
  const merged = c.store.pagesOf(book.id)[0];
  assert.deepEqual(strokeIds(merged), ['A', 'B']);
  assert.equal(merged.texts[0].v, 'edited');
});

test('network failure after saving keeps the outbox and retries without rewriting the page', async () => {
  const srv = fakeServer(), cloud = srv.cloudFor('u');
  const a = await device(cloud);
  const book = await a.store.addBook({ title: 'Notebook' });
  const page = a.store.pagesOf(book.id)[0];
  await a.store.savePage({ ...page, strokes: [{ id: 'A' }] });
  const writePage = cloud.writePage;
  let writes = 0;
  cloud.writePage = async (...args) => {
    writes++;
    await writePage(...args);
    throw Object.assign(new Error('connection interrupted'), { offline: true });
  };
  await a.sync.syncNow();
  assert.equal(a.sync.status().state, 'offline');
  assert.equal(await a.sync.pendingCount(), 1);
  const restarted = createSync({ db: a.db, cloud, now, timers: noTimers });
  const store = createStore(restarted.trackedDB, { now });
  await store.load();
  restarted.attach(store);
  await restarted.syncNow();
  assert.equal(restarted.status().state, 'idle');
  assert.equal(await restarted.pendingCount(), 0);
  assert.equal(writes, 1);
  const b = await device(srv.cloudFor('u'));
  await b.sync.syncNow();
  assert.deepEqual(strokeIds(b.store.pagesOf(book.id)[0]), ['A']);
});

test('converting a legacy page preserves its Storage snapshot and unsynced objects', async () => {
  const srv = fakeServer(), cloud = srv.cloudFor('u');
  const a = await device(cloud);
  const book = await a.store.addBook({ title: 'Notebook' });
  const { id } = a.store.pagesOf(book.id)[0];
  await a.sync.syncNow();
  const key = `u|page|${id}`, row = srv.rows.get(key);
  const { body_revision, ...legacyData } = row.data;
  srv.rows.set(key, { ...row, data: legacyData });
  srv.bodies.delete(key);
  srv.files.set(`u/page-${id}.json`, JSON.stringify({ strokes: [{ id: 'legacy' }] }));
  const b = await device(srv.cloudFor('u'));
  await b.sync.syncNow();
  const old = b.store.pagesOf(book.id)[0];
  assert.deepEqual(strokeIds(old), ['legacy']);
  await b.store.savePage({ ...old, strokes: [...old.strokes, { id: 'edited' }] });
  await b.sync.syncNow();
  const c = await device(srv.cloudFor('u'));
  await c.sync.syncNow();
  assert.deepEqual(strokeIds(c.store.pagesOf(book.id)[0]), ['edited', 'legacy']);
  assert.ok(srv.files.has(`u/page-${id}.json`));
});

test('an acknowledged operation cannot restore an object that another device erased', async () => {
  const srv = fakeServer(), cloud = srv.cloudFor('u');
  const a = await device(cloud);
  const book = await a.store.addBook({ title: 'Notebook' });
  const page = a.store.pagesOf(book.id)[0];
  await a.store.savePage({ ...page, strokes: [{ id: 'A' }] });
  const writePage = cloud.writePage;
  cloud.writePage = async (...args) => {
    await writePage(...args);
    throw Object.assign(new Error('connection interrupted'), { offline: true });
  };
  await a.sync.syncNow();
  const b = await device(srv.cloudFor('u'));
  await b.sync.syncNow();
  await b.store.savePage({ ...b.store.pagesOf(book.id)[0], strokes: [{ id: 'kept' }] });
  await b.sync.syncNow();
  cloud.writePage = writePage;
  await a.sync.syncNow();
  assert.equal(await a.sync.pendingCount(), 0);
  assert.deepEqual(strokeIds(a.store.pagesOf(book.id)[0]), ['kept']);
  const c = await device(srv.cloudFor('u'));
  await c.sync.syncNow();
  assert.deepEqual(strokeIds(c.store.pagesOf(book.id)[0]), ['kept']);
});

test('editing a previous display while its page refreshes keeps the new remote stroke', async () => {
  const srv = fakeServer();
  const a = await device(srv.cloudFor('u'));
  const book = await a.store.addBook({ title: 'Notebook' });
  const original = a.store.pagesOf(book.id)[0];
  await a.store.savePage({ ...original, texts: [{ id: 'text', v: 'original' }] });
  await a.sync.syncNow();
  const b = await device(srv.cloudFor('u'));
  await b.sync.syncNow();
  const displayed = b.store.pagesOf(book.id)[0];
  await a.store.savePage({ ...a.store.pagesOf(book.id)[0], strokes: [{ id: 'A' }] });
  await a.sync.syncNow();
  const reached = deferred(), resume = deferred();
  const readPage = b.cloud.readPage;
  b.cloud.readPage = async (...args) => {
    reached.resolve();
    await resume.promise;
    return readPage(...args);
  };
  const refresh = b.sync.syncNow();
  await reached.promise;
  await b.store.savePage({ ...displayed, texts: [{ id: 'text', v: 'edited' }] }, false, displayed);
  resume.resolve();
  await refresh;
  await b.sync.syncNow();
  const c = await device(srv.cloudFor('u'));
  await c.sync.syncNow();
  const final = c.store.pagesOf(book.id)[0];
  assert.deepEqual(strokeIds(final), ['A']);
  assert.equal(final.texts[0].v, 'edited');
});

test('a second tab publishes the pending page from the shared local database', async () => {
  const srv = fakeServer(), cloud = srv.cloudFor('u');
  const a = await device(cloud);
  const book = await a.store.addBook({ title: 'Notebook' });
  await a.sync.syncNow();
  const staleTab = createSync({ db: a.db, cloud, now, timers: noTimers });
  const tabStore = createStore(staleTab.trackedDB, { now });
  await tabStore.load();
  staleTab.attach(tabStore);
  const page = a.store.pagesOf(book.id)[0];
  await a.store.savePage({ ...page, strokes: [{ id: 'newer' }] });
  await staleTab.syncNow();
  const b = await device(srv.cloudFor('u'));
  await b.sync.syncNow();
  assert.equal(await staleTab.pendingCount(), 0);
  assert.deepEqual(strokeIds(b.store.pagesOf(book.id)[0]), ['newer']);
});

test('upgrading a legacy offline edit preserves later text and the queued stroke', async () => {
  const srv = fakeServer();
  const cloud = srv.cloudFor('u');
  const original = { strokes: [{ id: 'before' }], texts: [{ id: 'text', v: 'before' }], imgs: [], shapes: [], lines: [] };
  await cloud.push([
    { kind: 'book', id: 'legacy-book', data: { id: 'legacy-book', title: 'Legacy' }, updated_at: now().toISOString() },
    { kind: 'page', id: 'legacy-page', data: { id: 'legacy-page', book_id: 'legacy-book', has_body: true }, updated_at: now().toISOString() },
  ]);
  srv.files.set('u/page-legacy-page.json', JSON.stringify(original));
  const a = await device(srv.cloudFor('u')), b = await device(srv.cloudFor('u'));
  await a.sync.syncNow(); await b.sync.syncNow();
  const originalA = a.store.pagesOf('legacy-book')[0];
  await a.db.put('pages', { ...originalA, strokes: [...original.strokes, { id: 'offline-A' }] });
  await a.db.put('outbox', { key: 'page:legacy-page', kind: 'page', id: 'legacy-page', at: now().toISOString() });
  await b.store.savePage({ ...b.store.pagesOf('legacy-book')[0], texts: [{ id: 'text', v: 'new-B' }] });
  await b.sync.syncNow();
  srv.files.set('u/page-legacy-page.json', JSON.stringify({ ...original, texts: [{ id: 'text', v: 'stale-legacy-upload' }] }));
  await a.store.load();
  await a.sync.syncNow();
  const c = await device(srv.cloudFor('u'));
  await c.sync.syncNow();
  const result = c.store.pagesOf('legacy-book')[0];
  assert.deepEqual(strokeIds(result), ['before', 'offline-A']);
  assert.equal(result.texts[0].v, 'new-B');
  assert.equal(await a.sync.pendingCount(), 0);
});

test('the first upload preserves all edits made while the new page was offline', async () => {
  const srv = fakeServer(), cloud = srv.cloudFor('u');
  const a = await device(cloud);
  cloud.setOffline(true);
  const book = await a.store.addBook({ title: 'Offline notebook' });
  const [page] = a.store.pagesOf(book.id);
  const first = await a.store.savePage({ ...page, strokes: [{ id: 'first' }] });
  await a.store.savePage({ ...first, strokes: [...first.strokes, { id: 'second' }] });
  cloud.setOffline(false);
  await a.sync.syncNow();
  const b = await device(srv.cloudFor('u'));
  await b.sync.syncNow();
  assert.deepEqual(strokeIds(b.store.pagesOf(book.id)[0]), ['first', 'second']);
});

// 0.53.64 แถวเดียวที่เซิร์ฟเวอร์ไม่รับ (items: data < 64 KB) เคยทำให้ทั้งชุดล้ม → ไม่มีอะไรขึ้นบัญชีอีกเลยตลอดไป
test('one oversized row does not block every other upload; it stays queued and the status says why', async () => {
  const srv = fakeServer();
  const cloud = srv.cloudFor('u1'), push = cloud.push;
  cloud.push = async items => { // like the real check constraint: one bad row fails the whole call
    if (items.some(it => it.data && new TextEncoder().encode(JSON.stringify(it.data)).length >= 65536)) { const e = new Error('new row violates check constraint'); e.code = '23514'; throw e; }
    return push(items);
  };
  const A = await device(cloud);
  await A.store.addTasks([{ title: 'ใหญ่มาก', place: 'ก'.repeat(30000) }, { title: 'งานปกติ' }]);
  await A.sync.syncNow();
  const B = await device(srv.cloudFor('u1'));
  await B.sync.syncNow();
  assert.ok(live(B.store).includes('งานปกติ'), 'the normal task still reaches the other device');
  assert.equal(A.sync.status().state, 'error');
  assert.match(A.sync.status().error, /ยาวเกินไป/);
  assert.equal(A.sync.status().pending, 1, 'the big one is kept, not dropped');
});

// 0.53.64 รอบ 2: พื้นที่เก็บไฟล์เต็ม (เพดานต่อบัญชีใน 0027) → อัปรูปไม่ได้ · เดิม error นี้ทำให้ทั้งรอบล้มทุกครั้ง = งาน/โน้ตอื่นไม่ขึ้นบัญชีอีกเลย
test('a full storage quota skips only the photo; other rows still upload and the status says storage is full', async () => {
  const srv = fakeServer();
  const cloud = srv.cloudFor('u1');
  let tries = 0;
  cloud.upload = async () => { tries++; const e = new Error('new row violates row-level security policy'); e.status = 400; e.code = 'Unauthorized'; throw e; };
  const A = await device(cloud);
  const [task] = await A.store.addTasks([{ title: 'มีรูป' }]);
  for (const n of [1, 2, 3]) await A.store.addAttachment(task.id, { kind: 'image', blob: new Blob(['img' + n]), thumbnail: new Blob(['t']) });
  await A.store.addTasks([{ title: 'งานปกติ' }]);
  await A.sync.syncNow();
  assert.equal(tries, 1, 'after one refusal for space, the other photos are not sent just to be refused (mobile data)');
  await A.sync.syncNow();
  assert.equal(tries, 1, 'later runs wait a while before trying again');
  const B = await device(srv.cloudFor('u1'));
  await B.sync.syncNow();
  assert.ok(live(B.store).includes('งานปกติ'), 'other tasks still reach the other device');
  assert.equal(B.store.state.attachments.length, 0, 'no row for a photo whose file never uploaded');
  assert.equal(A.sync.status().state, 'error');
  assert.match(A.sync.status().error, /พื้นที่/);
  assert.equal(A.sync.status().pending, 3, 'the photos stay queued for when space frees up');
});

test('a photo refused for its size or type is held with its own message (not "storage full")', async () => {
  const srv = fakeServer();
  const cloud = srv.cloudFor('u1');
  cloud.upload = async () => { const e = new Error('The object exceeded the maximum allowed size'); e.status = 413; e.code = 'Payload too large'; throw e; };
  const A = await device(cloud);
  const [task] = await A.store.addTasks([{ title: 'มีรูป' }]);
  await A.store.addAttachment(task.id, { kind: 'image', blob: new Blob(['img']), thumbnail: new Blob(['t']) });
  await A.sync.syncNow();
  assert.match(A.sync.status().error, /ใหญ่เกินหรือชนิดไฟล์/);
  assert.doesNotMatch(A.sync.status().error, /ลบรูปเก่า/);
  assert.equal(A.sync.status().pending, 1);
});

test('0.91 กู้จากไฟล์สำรอง: สมุดที่ลบไปแล้วกลับมาพร้อมลายมือทุกเครื่อง ไม่โดนคลาวด์ลบซ้ำ', async () => {
  const srv = fakeServer(), A = await device(srv.cloudFor('u1')), [t] = await A.store.addTasks([{ title: 'งาน' }]);
  const b = await A.store.addBook({ title: 'ฟิสิกส์' }), [p] = A.store.pagesOf(b.id), stroke = { id: 'k1', t: 'pen', c: '#000', w: 3, p: [1, 2, .5, 3, 4, .5] };
  await A.store.savePage({ ...p, strokes: [stroke] }, false); await A.store.linkPage(t.id, p.id); await A.sync.syncNow();
  const json = A.store.exportJSON(); await A.store.deleteBook(b.id); await A.sync.syncNow();
  await A.store.restoreBackup(json); await A.sync.syncNow(); await A.sync.syncNow();
  const B = await device(srv.cloudFor('u1')); await B.sync.syncNow(); await B.sync.syncNow();
  for (const d of [A, B]) {
    const pages = d.store.pagesOf(b.id); assert.equal(d.store.state.books.find(x => x.id === b.id)?.title, 'ฟิสิกส์'); assert.equal(pages.length, 1); assert.deepEqual(pages[0].strokes, [stroke]);
    assert.equal(d.store.state.books[0].last_page, pages[0].id); assert.equal(d.store.attachmentsOf(t.id).find(a => a.kind === 'page')?.page_id, pages[0].id, 'โน้ตของงานยังชี้หน้าเดิม');
  }
  assert.equal(await A.sync.pendingCount(), 0); assert.equal(A.sync.status().state, 'idle');
});
test('0.91 กู้จากไฟล์สำรองในเครื่องใหม่ก่อนซิงก์: หน้าสมุดที่ยังอยู่บนคลาวด์ไม่กลายเป็นสองหน้า', async () => {
  const srv = fakeServer(), A = await device(srv.cloudFor('u1')), b = await A.store.addBook({ title: 'เคมี' }), [p] = A.store.pagesOf(b.id);
  await A.store.savePage({ ...p, strokes: [{ id: 'k1', t: 'pen', c: '#000', w: 3, p: [1, 2, .5] }] }, false); await A.sync.syncNow();
  const B = await device(srv.cloudFor('u1')); await B.store.restoreBackup(A.store.exportJSON()); await B.sync.syncNow(); await B.sync.syncNow(); await A.sync.syncNow();
  for (const d of [A, B]) { assert.deepEqual(d.store.pagesOf(b.id).map(x => x.id), [p.id]); assert.equal(d.store.pagesOf(b.id)[0].strokes.length, 1); assert.equal('back' in d.store.pagesOf(b.id)[0], false); }
});
test('0.91 กู้ไฟล์เก่าในเครื่องใหม่ก่อนซิงก์: ของที่แก้หลังสำรองบนคลาวด์ไม่โดนของเก่าทับ รูปในสมุดอยู่ครบ', async () => {
  const srv = fakeServer(), A = await device(srv.cloudFor('u1')), [t] = await A.store.addTasks([{ title: 'ชื่อตอนสำรอง' }]);
  const b = await A.store.addBook({ title: 'ชีวะ' }), [p] = A.store.pagesOf(b.id), k = id => ({ id, t: 'pen', c: '#000', w: 3, p: [1, 2, .5] }), now = () => A.store.state.pages.find(x => x.id === p.id);
  await A.store.savePage({ ...p, paper: 'grid', strokes: [k('k1'), k('k2')], texts: [{ id: 't1', text: 'ร่างแรก' }], imgs: [{ id: 'i1', x: 0, y: 0, w: 9, h: 9, blob: new Blob(['x'], { type: 'image/jpeg' }) }] }, false);
  const n = await A.store.addAttachment(t.id, { kind: 'text', text: 'โน้ตเก่า' });
  await A.sync.syncNow(); const json = A.store.exportJSON(); await new Promise(r => setTimeout(r, 5));
  await A.store.savePage({ ...now(), paper: 'dot', strokes: [k('k1'), k('k3')], texts: [{ id: 't1', text: 'แก้แล้ว' }] }, false); await A.store.patchTask(t.id, { title: 'ชื่อใหม่' }); await A.store.updateAttachment(n.id, { text: 'โน้ตแก้แล้ว' }); await A.sync.syncNow();
  const B = await device(srv.cloudFor('u1')); await B.store.restoreBackup(json);
  await B.store.savePage({ ...B.store.pagesOf(b.id)[0], strokes: [...B.store.pagesOf(b.id)[0].strokes, k('k9')] }, false); // เขียนต่อทันทีหลังกู้
  await B.sync.syncNow(); await B.sync.syncNow(); await A.sync.syncNow(); await A.sync.syncNow();
  for (const d of [A, B]) {
    const x = d.store.pagesOf(b.id); assert.equal(x.length, 1); assert.equal(x[0].paper, 'dot'); assert.deepEqual(x[0].texts.map(v => v.text), ['แก้แล้ว']);
    assert.deepEqual(x[0].strokes.map(v => v.id).sort(), ['k1', 'k3', 'k9']); assert.deepEqual(x[0].imgs.map(v => v.id), ['i1']); assert.equal(d.store.state.tasks.find(v => v.id === t.id).title, 'ชื่อใหม่');
    assert.deepEqual(d.store.attachmentsOf(t.id).filter(v => v.kind === 'text').map(v => v.text), ['โน้ตแก้แล้ว']);
  }
});
test('0.91 กู้ไฟล์เก่า: งาน/โน้ต/หน้าที่ลบไปหลังสำรองกลับมาทุกเครื่อง · งานที่ทำเสร็จแล้วไม่กลับเป็นยังไม่เสร็จ (ทั้งเครื่องใหม่และเครื่องเดิม)', async () => {
  for (const fresh of [true, false]) {
    const srv = fakeServer(), A = await device(srv.cloudFor('u1')), [gone, done, noted] = await A.store.addTasks([{ title: 'ลบทีหลัง' }, { title: 'เสร็จทีหลัง' }, { title: 'โน้ตถูกลบ' }]);
    const n = await A.store.addAttachment(noted.id, { kind: 'text', text: 'สูตร' }), b = await A.store.addBook({ title: 'เล่มที่ลบ' }); await A.sync.syncNow(); const json = A.store.exportJSON();
    await A.store.removeTask(gone.id); await A.store.patchTask(done.id, { status: 'done' }); await A.store.removeAttachment(n.id); await A.store.deleteBook(b.id); await A.sync.syncNow();
    const R = fresh ? await device(srv.cloudFor('u1')) : A; await R.store.restoreBackup(json); await R.sync.syncNow(); await R.sync.syncNow();
    const C = await device(srv.cloudFor('u1')); await C.sync.syncNow(); await A.sync.syncNow();
    for (const d of [A, R, C]) {
      const t = id => d.store.state.tasks.find(v => v.id === id); assert.equal(t(gone.id).deleted_at ?? null, null, 'งานที่ลบกลับมา'); assert.equal(t(done.id).status, 'done', 'เสร็จแล้วยังเสร็จอยู่');
      assert.deepEqual(d.store.attachmentsOf(noted.id).map(v => v.text), ['สูตร']); assert.equal(d.store.state.books.length, 1); assert.equal(d.store.pagesOf(b.id).length, 1);
    }
    assert.equal(await R.sync.pendingCount(), 0); assert.equal(R.sync.status().state, 'idle');
  }
});
