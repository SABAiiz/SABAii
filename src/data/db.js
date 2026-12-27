// ที่เก็บข้อมูลในเครื่อง — IndexedDB เป็นหลัก ถ้าเบราว์เซอร์ไม่ให้ใช้ (โหมดส่วนตัวบางตัว) ตกไปใช้หน่วยความจำ
// แล้วแจ้งผู้ใช้ตรง ๆ ว่าปิดแอปแล้วข้อมูลจะหาย
import { tr } from '../i18n.js';
export const DB_NAME = 'sabaii';
export const DB_VERSION = 3; // 2 = สมุดจด (books · pages) · 3 = ซิงก์ (outbox · meta)
export const STORES = ['tasks', 'subjects', 'attachments', 'prefs', 'books', 'pages'];
// ของระบบซิงก์ (ไม่ใช่ข้อมูลผู้ใช้): outbox = รายการที่ยังไม่ขึ้นคลาวด์ · meta = ตำแหน่งที่ดึงล่าสุด เจ้าของเครื่อง
export const SYNC_STORES = ['outbox', 'meta'];

/** 0.99.68 ที่เก็บของเครื่องเต็ม: เบราว์เซอร์ให้ข้อความอังกฤษดิบ → บอกเป็นคำที่ทำตามได้ · ชื่อ error คงเดิม (store เช็กชื่อนี้) */
export const FULL = 'QuotaExceededError';
export const isFull = e => e?.name === FULL;
export function readable(e) {
  if (!isFull(e)) return e;
  const out = new Error(tr`ที่เก็บในเครื่องเต็ม เลยยังไม่ได้บันทึก ลบรูปหรือแอปที่ไม่ใช้ในเครื่อง แล้วลองอีกครั้ง`);
  out.name = FULL; out.cause = e; if (e.stack) out.stack = e.stack;
  return out;
}
const done = (tx, value) => new Promise((res, rej) => { const bad = () => rej(readable(tx.error)); tx.oncomplete = () => res(value()); tx.onerror = bad; tx.onabort = bad; });

function req(r) {
  return new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
}

/** 0.99.78 Safari (iPhone) อ่านไฟล์ฐานข้อมูลพลาดเป็นครั้งคราว ทั้งที่ข้อมูลยังอยู่ (UnknownError · WebKit bug 282093)
 *  หรือตัดการเชื่อมต่อฐานทิ้ง (InvalidStateError ตอนเปิดธุรกรรม) → ลองใหม่ได้ */
export const isShaky = e => e?.name === 'UnknownError' || e?.name === 'InvalidStateError';
const RETRY_MS = [120, 500]; // ครั้งแรกใช้การเชื่อมต่อเดิม · ครั้งสุดท้ายเชื่อมต่อใหม่

/** again = เชื่อมต่อใหม่กลางทาง: ฐานหายไปแล้ว (ออกจากระบบ/เครื่องล้าง) ห้ามสร้างฐานเปล่าขึ้นมาแทน */
function connect(idb, again = false) {
  const r = idb.open(DB_NAME, DB_VERSION);
  r.onupgradeneeded = () => {
    if (again) { r.transaction.abort(); return; }
    const db = r.result;
    if (!db.objectStoreNames.contains('tasks')) {
      const s = db.createObjectStore('tasks', { keyPath: 'id' });
      s.createIndex('due_date', 'due_date');
      s.createIndex('subject_id', 'subject_id');
    }
    if (!db.objectStoreNames.contains('subjects')) db.createObjectStore('subjects', { keyPath: 'id' });
    if (!db.objectStoreNames.contains('attachments')) {
      const s = db.createObjectStore('attachments', { keyPath: 'id' });
      s.createIndex('task_id', 'task_id');
    }
    if (!db.objectStoreNames.contains('prefs')) db.createObjectStore('prefs', { keyPath: 'key' });
    if (!db.objectStoreNames.contains('books')) db.createObjectStore('books', { keyPath: 'id' });
    if (!db.objectStoreNames.contains('pages')) {
      const s = db.createObjectStore('pages', { keyPath: 'id' });
      s.createIndex('book_id', 'book_id');
    }
    for (const n of SYNC_STORES) if (!db.objectStoreNames.contains(n)) db.createObjectStore(n, { keyPath: 'key' });
  };
  return req(r);
}

export async function openIDB(idb = globalThis.indexedDB, { wait = ms => new Promise(res => setTimeout(res, ms)) } = {}) {
  if (!idb) throw new Error('no-indexeddb');
  let db = await connect(idb), gone = false, reopening = null;
  // แท็บอื่นออกจากระบบ (ลบฐานข้อมูล) หรืออัปเกรดรุ่นฐานข้อมูล → ปิดของแท็บนี้แล้วโหลดใหม่ ไม่ขวางเขา
  //   (ไม่งั้นแท็บที่ออกจากระบบค้างหน้าโหลด และแท็บนี้ยังโชว์งานของบัญชีเดิม)
  const watch = conn => { conn.onversionchange = () => { gone = true; conn.close(); globalThis.location?.reload(); }; return conn; };
  watch(db);
  /** เชื่อมต่อใหม่ (อ่านพร้อมกันหลายชุด = เชื่อมครั้งเดียว) · ไม่ได้ = ใช้ของเดิมต่อ */
  const reopen = () => (reopening ||= connect(idb, true).then(next => {
    if (gone) return next.close();
    const old = db; db = watch(next); old.close(); // close รอธุรกรรมที่ค้างให้จบเอง
  }, () => {}).finally(() => { reopening = null; }));
  /** ทุกการอ่านผ่านที่นี่: พลาดชั่วคราว = ลองใหม่ (อ่านซ้ำไม่เปลี่ยนข้อมูล) · การเขียนไม่ลองซ้ำเอง */
  async function read(fn) {
    for (let i = 0; ; i++) {
      try { return await fn(db); }
      catch (e) {
        if (!isShaky(e) || gone || i >= RETRY_MS.length) throw e;
        await wait(RETRY_MS[i]);
        if (i === RETRY_MS.length - 1) await reopen();
      }
    }
  }
  return {
    kind: 'indexeddb',
    all: store => read(db => req(db.transaction(store).objectStore(store).getAll())),
    outboxEntry: key => read(db => req(db.transaction('outbox').objectStore('outbox').get(key))),
    pageSnapshot: id => read(async db => {
      const tx = db.transaction(['pages', 'outbox']);
      const [page, entry] = await Promise.all([
        req(tx.objectStore('pages').get(id)), req(tx.objectStore('outbox').get(`page:${id}`)),
      ]);
      return { page, entry };
    }),
    pageChange(id, page, pending, expected) {
      const tx = db.transaction(['pages', 'outbox'], 'readwrite');
      const pages = tx.objectStore('pages'), outbox = tx.objectStore('outbox');
      const key = `page:${id}`;
      let applied = false;
      function write() {
        if (page) pages.put(page); else pages.delete(id);
        if (pending) outbox.put(pending); else outbox.delete(key);
        applied = true;
      }
      if (expected === undefined) write();
      else {
        const request = outbox.get(key);
        request.onsuccess = () => {
          const current = request.result;
          if ((current?.mutation ?? current?.at ?? null) === expected) write();
        };
      }
      return done(tx, () => applied);
    },
    async put(store, value) {
      const tx = db.transaction(store, 'readwrite');
      try { tx.objectStore(store).put(value); } catch (e) { throw readable(e); }
      return done(tx, () => value);
    },
    async del(store, key) {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).delete(key);
      return done(tx, () => undefined); // 0.53.68 tx ถูกยกเลิก (ที่เต็ม/ปิดฐาน) ต้องไม่ค้างรอตลอดไป
    },
    /** 0.99.85 ล้างทุกตารางในธุรกรรมเดียว (สลับบัญชี/ออกจากระบบ) — ไม่ติดแท็บอื่นที่เปิดฐานค้างไว้ ต่างจากการลบฐานทั้งก้อน */
    async clear() {
      const all = [...STORES, ...SYNC_STORES], tx = db.transaction(all, 'readwrite');
      for (const s of all) tx.objectStore(s).clear();
      return done(tx, () => undefined);
    },
    get: (store, key) => read(db => req(db.transaction(store).objectStore(store).get(key))),
    /** 0.53.68 เขียนแถว + คิวส่งในธุรกรรมเดียว (หลายแท็บใช้ฐานเดียวกัน ห้ามเห็นข้อมูลใหม่ที่ยังไม่มีคิว)
     *  value null = ลบ · pending: object = ใส่คิว, null = เอาออกจากคิว, undefined = ไม่แตะ
     *  expected (ถ้าให้มา) = at ของคิวตอนตัดสินใจ — คิวเปลี่ยนไปแล้ว (แท็บอื่นเพิ่งแก้) = ไม่เขียน คืน false */
    apply(store, key, value, okey, pending, expected) {
      const tx = db.transaction([store, 'outbox'], 'readwrite');
      const rows = tx.objectStore(store), outbox = tx.objectStore('outbox');
      let applied = false;
      function write() {
        try { if (value) rows.put(value); else rows.delete(key); } catch (e) { throw readable(e); }
        if (pending) outbox.put(pending); else if (pending === null) outbox.delete(okey);
        applied = true;
      }
      if (expected === undefined) write();
      else { const r = outbox.get(okey); r.onsuccess = () => { if ((r.result?.at ?? null) === expected) write(); }; }
      return done(tx, () => applied);
    },
  };
}

/** ที่เก็บในหน่วยความจำ — ใช้ในเทสต์ และเป็นทางสำรองเมื่อ IndexedDB ใช้ไม่ได้ */
export function memoryDB() {
  const data = Object.fromEntries([...STORES, ...SYNC_STORES].map(s => [s, new Map()]));
  const key = (store, v) => store === 'prefs' || SYNC_STORES.includes(store) ? v.key : v.id;
  return {
    kind: 'memory',
    async outboxEntry(key) { return structuredClone(data.outbox.get(key)); },
    async pageSnapshot(id) {
      return structuredClone({ page: data.pages.get(id), entry: data.outbox.get(`page:${id}`) });
    },
    async pageChange(id, page, pending, expected) {
      const key = `page:${id}`, current = data.outbox.get(key);
      if (expected !== undefined && (current?.mutation ?? current?.at ?? null) !== expected) return false;
      if (page) data.pages.set(id, structuredClone(page)); else data.pages.delete(id);
      if (pending) data.outbox.set(key, structuredClone(pending)); else data.outbox.delete(key);
      return true;
    },
    async all(store) { return [...data[store].values()].map(v => structuredClone(v)); },
    async put(store, value) { data[store].set(key(store, value), structuredClone(value)); return value; },
    async del(store, k) { data[store].delete(k); },
    async clear() { for (const m of Object.values(data)) m.clear(); },
    async get(store, k) { return structuredClone(data[store].get(k)); },
    async apply(store, k, value, okey, pending, expected) {
      if (expected !== undefined && (data.outbox.get(okey)?.at ?? null) !== expected) return false;
      if (value) data[store].set(k, structuredClone(value)); else data[store].delete(k);
      if (pending) data.outbox.set(okey, structuredClone(pending)); else if (pending === null) data.outbox.delete(okey);
      return true;
    },
  };
}

export async function openBestDB() {
  try { return await openIDB(); } catch { return memoryDB(); }
}
