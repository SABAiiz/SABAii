// ที่เก็บข้อมูลในเครื่อง — IndexedDB เป็นหลัก ถ้าเบราว์เซอร์ไม่ให้ใช้ (โหมดส่วนตัวบางตัว) ตกไปใช้หน่วยความจำ
// แล้วแจ้งผู้ใช้ตรง ๆ ว่าปิดแอปแล้วข้อมูลจะหาย
export const DB_NAME = 'sabaii';
export const DB_VERSION = 3; // 2 = สมุดจด (books · pages) · 3 = ซิงก์ (outbox · meta)
export const STORES = ['tasks', 'subjects', 'attachments', 'prefs', 'books', 'pages'];
// ของระบบซิงก์ (ไม่ใช่ข้อมูลผู้ใช้): outbox = รายการที่ยังไม่ขึ้นคลาวด์ · meta = ตำแหน่งที่ดึงล่าสุด เจ้าของเครื่อง
export const SYNC_STORES = ['outbox', 'meta'];

function req(r) {
  return new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
}

export async function openIDB(idb = globalThis.indexedDB) {
  if (!idb) throw new Error('no-indexeddb');
  const r = idb.open(DB_NAME, DB_VERSION);
  r.onupgradeneeded = () => {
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
  const db = await req(r);
  db.onversionchange = () => db.close();

  // Apply related writes in a single transaction, optionally guarded by a current value.
  function write(operations, condition) {
    const stores = new Set(operations.map(o => o.store));
    if (condition) stores.add(condition.store);
    return new Promise((resolve, reject) => {
      const tx = db.transaction([...stores], 'readwrite');
      let applied = false;
      tx.oncomplete = () => resolve(applied);
      tx.onabort = () => reject(tx.error || new Error('IndexedDB write aborted'));
      function apply() {
        try {
          for (const { store, key, value } of operations) {
            const target = tx.objectStore(store);
            if (value === undefined) target.delete(key); else target.put(value);
          }
          applied = true;
        } catch (error) {
          tx.abort();
          reject(error);
        }
      }
      if (!condition) { apply(); return; }
      const current = tx.objectStore(condition.store).get(condition.key);
      current.onsuccess = () => { if (condition.matches(current.result)) apply(); };
    });
  }

  return {
    kind: 'indexeddb',
    close: () => db.close(),
    async all(store) { return req(db.transaction(store).objectStore(store).getAll()); },
    async get(store, key) { return req(db.transaction(store).objectStore(store).get(key)); },
    write,
    async put(store, value) { await write([{ store, value }]); return value; },
    async del(store, key) { await write([{ store, key }]); },
  };
}

/** ที่เก็บในหน่วยความจำ — ใช้ในเทสต์ และเป็นทางสำรองเมื่อ IndexedDB ใช้ไม่ได้ */
export function memoryDB() {
  const data = Object.fromEntries([...STORES, ...SYNC_STORES].map(s => [s, new Map()]));
  const key = (store, v) => store === 'prefs' || SYNC_STORES.includes(store) ? v.key : v.id;
  async function write(operations, condition) {
    if (condition && !condition.matches(data[condition.store].get(condition.key))) return false;
    const staged = operations.map(o => ({ ...o, value: structuredClone(o.value) }));
    for (const op of staged) {
      if (op.value === undefined) data[op.store].delete(op.key);
      else data[op.store].set(key(op.store, op.value), op.value);
    }
    return true;
  }
  return {
    kind: 'memory',
    close() {},
    async all(store) { return [...data[store].values()].map(v => structuredClone(v)); },
    async get(store, k) { return structuredClone(data[store].get(k)); },
    write,
    async put(store, value) { await write([{ store, value }]); return value; },
    async del(store, k) { await write([{ store, key: k }]); },
  };
}

export async function openBestDB() {
  try { return await openIDB(); } catch { return memoryDB(); }
}
