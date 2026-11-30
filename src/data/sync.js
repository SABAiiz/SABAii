// ซิงก์ข้อมูลในเครื่อง ⇄ บัญชี — เครื่องเป็นตัวหลักเสมอ (ใช้ออฟไลน์ได้เต็มที่) คลาวด์เป็นสำเนาที่ทุกเครื่องเห็นตรงกัน
//
// 1) ทุกครั้งที่แอปเขียน/ลบ งาน วิชา โน้ต/รูป หรือค่าตั้ง → จดชื่อแถวลงคิว outbox (แม้ยังไม่เข้าสู่ระบบ — เข้าเมื่อไหร่ส่งขึ้นทีเดียว)
// 2) ซิงก์ = ดึงแถวที่เปลี่ยนจากคลาวด์ (seq > ที่เคยดึง) → ส่งคิวขึ้นไป
// 3) แก้ชนกัน: ใครแก้ทีหลังชนะ (เทียบเวลาที่แก้ของแถวนั้น) · ลบ = ส่ง "ลบแล้ว" ขึ้นไปให้เครื่องอื่นลบตาม
// 4) รูปอัปขึ้น Storage ก่อนส่งแถว · เครื่องอื่นดาวน์โหลดตามทีหลัง (has_blob)
//    หน้าสมุด: แถวเก็บหัวหน้า (เล่ม ลำดับ กระดาษ) และชื่อไฟล์เนื้อหารุ่นที่ซิงก์สำเร็จ · รูปในหน้าแยกตาม id รูป
//    แอปรุ่นเดิมยังอ่านไฟล์ page-<id>.json และแอปรุ่นใหม่อ่านไฟล์นั้นเมื่อแถวไม่มีรุ่นที่ตรงกัน
//    เครื่องอื่นได้หัวก่อน (need_body) แล้วโหลดเนื้อหาตาม · แก้หน้าในเครื่องเมื่อไหร่ = เนื้อหาในเครื่องชนะ
// 5) วิชาชื่อซ้ำกัน (เครื่องใหม่สร้างวิชาตั้งต้นเอง) → รวมเหลืออันเดียว ทุกเครื่องเลือกอันเดียวกัน (id น้อยสุด)
import { DEFAULT_SUBJECTS, SUBJECT_COLORS } from './store.js';
import { newId } from '../domain/tasks.js';

export const KIND = { tasks: 'task', subjects: 'subject', attachments: 'attachment', prefs: 'pref', books: 'book', pages: 'page' };
const BODY = ['strokes', 'texts', 'imgs', 'shapes', 'lines'];
const bodyFile = id => `page-${id}.json`;
function pageBodyRef(page) {
  const ref = page?.body_ref;
  if (!ref || typeof ref.at !== 'string' || ref.at !== page.updated_at || typeof ref.file !== 'string') return null;
  const prefix = `page-${page.id}-`;
  return ref.file.startsWith(prefix) && /^[a-z0-9_]+\.json$/i.test(ref.file.slice(prefix.length)) ? ref : null;
}
const pageBodyName = page => pageBodyRef(page)?.file || bodyFile(page.id);
const TABLE = Object.fromEntries(Object.entries(KIND).map(([t, k]) => [k, t]));
/** ค่าตั้งที่เป็นของเครื่องนี้เท่านั้น ไม่ส่งขึ้นบัญชี */
export const LOCAL_PREFS = new Set(['seeded']);
const PAGE = 500, BATCH = 200;
const pick = (o, keys) => o ? Object.fromEntries(keys.filter(k => k in o).map(k => [k, o[k]])) : {};
/** เทียบ JSON แบบไม่สนลำดับคีย์ (Postgres jsonb เรียงคีย์ใหม่) */
const stable = v => v && typeof v === 'object' && !Array.isArray(v)
  ? '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}'
  : Array.isArray(v) ? '[' + v.map(stable).join(',') + ']' : JSON.stringify(v ?? null);
const DEFAULT_ROWS = new Map(DEFAULT_SUBJECTS.map(([name, aliases], order) =>
  [name, stable({ name, aliases, order, hidden: false, color: SUBJECT_COLORS[order % SUBJECT_COLORS.length] })]));
function isDefaultSubject(subject) {
  if (!subject) return false;
  const { id, created_at, ...settings } = subject;
  return DEFAULT_ROWS.get(subject.name) === stable(settings);
}

export function createSync({ db, cloud, now = () => new Date(), debounceMs = 1500, timers = globalThis }) {
  let store = null;
  let running = null, again = false, timer = null;
  const status = { state: cloud.user() ? 'idle' : 'signedout', last: null, error: '', pending: 0 };
  const listeners = new Set();
  const setStatus = patch => { Object.assign(status, patch); listeners.forEach(fn => fn({ ...status })); };
  const iso = () => now().toISOString();

  const entryFor = (kind, id, at = iso()) => ({ key: `${kind}:${id}`, kind, id, at, revision: newId('r') });
  const outboxCondition = (key, expected) => ({
    store: 'outbox', key,
    matches: current => current?.revision === expected?.revision && current?.at === expected?.at,
  });
  const obsolete = key => ({ store: 'outbox', key });
  const syncs = (s, id) => KIND[s] && !(s === 'prefs' && LOCAL_PREFS.has(id));

  // The visible local record and its pending cloud mutation commit together.
  const trackedDB = {
    kind: db.kind,
    all: s => db.all(s),
    async put(s, v) {
      const id = s === 'prefs' ? v.key : v.id;
      if (!syncs(s, id)) return db.put(s, v);
      await db.write([{ store: s, value: v }, { store: 'outbox', value: entryFor(KIND[s], id) }]);
      if (cloud.user()) schedule();
      return v;
    },
    async del(s, id) {
      if (!syncs(s, id)) return db.del(s, id);
      const entry = entryFor(KIND[s], id);
      if (s === 'pages') {
        const ref = pageBodyRef(await db.get(s, id));
        if (ref) entry.file = ref.file;
      }
      await db.write([{ store: s, key: id }, { store: 'outbox', value: entry }]);
      if (cloud.user()) schedule();
    },
  };

  const meta = async k => (await db.get('meta', k))?.value;
  const setMeta = (k, value) => db.put('meta', { key: k, value });
  const requireUser = uid => {
    if (cloud.user()?.id !== uid) throw new Error('บัญชีเปลี่ยนระหว่างซิงก์ กรุณาเปิดแอปใหม่');
  };

  async function claimOwner(uid) {
    const key = 'owner';
    const current = await db.get('meta', key);
    if (current) return current.value === uid;
    const owner = { key, value: uid, needs_migration: true };
    return await db.write([{ store: 'meta', value: owner }], { store: 'meta', key, matches: value => !value })
      || (await meta(key)) === uid;
  }

  /** แถวที่ส่งขึ้นคลาวด์: รูปไม่ไปกับแถว (ไปทาง Storage) แค่บอกว่ามีรูป */
  function wire(kind, v) {
    if (kind === 'page') {
      const { strokes, texts, imgs, shapes, lines, need_body, body_ref, ...head } = v;
      const ref = pageBodyRef(v);
      return { ...head, has_body: true, ...(ref && { body_ref: ref }) };
    }
    if (kind !== 'attachment') return v;
    const { blob, thumbnail, ...rest } = v;
    return { ...rest, has_blob: !!blob || !!v.has_blob };
  }

  // ---------- ดึง ----------
  async function applyPulledRow(row, table) {
    const { kind, id } = row;
    const key = `${kind}:${id}`;
    for (;;) {
      const [pending, local] = await Promise.all([db.get('outbox', key), db.get(table, id)]);
      if (pending && Date.parse(pending.at) >= Date.parse(row.updated_at)) return null;
      let change = null;
      if (row.deleted) {
        if (local) change = { store: table, key: id, value: null };
      } else if (row.data && (!local || stable(wire(kind, local)) !== stable(row.data))) {
        let value = row.data;
        if (kind === 'attachment') {
          value = { ...value, blob: local?.blob || null };
          delete value.thumbnail;
          if (local?.thumbnail) value.thumbnail = local.thumbnail;
        }
        if (kind === 'page') {
          // Keep the current body visible while the new body downloads.
          const { has_body, ...head } = value;
          value = { strokes: [], texts: [], imgs: [], shapes: [], lines: [], ...pick(local, BODY), ...head, need_body: !!has_body };
        }
        change = { store: table, key: id, value };
      }
      const writes = pending ? [obsolete(key)] : [];
      if (change) writes.push(change.value === null ? { store: table, key: id } : { store: table, value: change.value });
      if (!writes.length) return null;
      if (await db.write(writes, outboxCondition(key, pending))) return change;
      // A local edit committed after our read. Re-evaluate it before applying the pull.
    }
  }

  async function pull(uid) {
    const curKey = `cursor:${uid}`;
    let cursor = (await meta(curKey)) || 0;
    const first = !cursor;
    const remoteSubjects = new Set();
    for (;;) {
      requireUser(uid);
      const rows = await cloud.pull(cursor, PAGE);
      requireUser(uid);
      let changed = false;
      try {
        for (const r of rows) {
          cursor = Math.max(cursor, Number(r.seq));
          const table = TABLE[r.kind];
          if (!table) continue;
          if (r.kind === 'subject' && !r.deleted) remoteSubjects.add(r.id);
          if (r.kind === 'pref' && LOCAL_PREFS.has(r.id)) continue;
          const change = await applyPulledRow(r, table);
          if (!change) continue;
          store.applyRemote([change], false);
          changed = true;
        }
      } finally {
        if (changed) store.notify();
      }
      await setMeta(curKey, cursor);
      if (rows.length < PAGE) break;
    }
    if (first) await dropUnusedDefaults(remoteSubjects);
    await mergeSameNameSubjects();
  }

  /** เครื่องใหม่เข้าบัญชีที่มีวิชาอยู่แล้ว: วิชาตั้งต้นที่เครื่องสร้างเองและยังไม่มีงานใช้ ทิ้งไป (ไม่ส่งขึ้น ไม่ทับวิชาในบัญชี) */
  async function dropUnusedDefaults(remoteSubjects) {
    if (!remoteSubjects.size) return;
    const used = new Set([...store.state.tasks, ...store.state.books].map(row => row.subject_id));
    const changes = [];
    for (const s of [...store.state.subjects]) {
      if (remoteSubjects.has(s.id) || used.has(s.id) || !isDefaultSubject(s)) continue;
      const key = `subject:${s.id}`;
      const [pending, current] = await Promise.all([db.get('outbox', key), db.get('subjects', s.id)]);
      if (!isDefaultSubject(current)) continue;
      if (await db.write([{ store: 'subjects', key: s.id }, obsolete(key)], outboxCondition(key, pending))) {
        changes.push({ store: 'subjects', key: s.id, value: null });
      }
    }
    store.applyRemote(changes);
  }
  /** Merge generated duplicates, preserving customized subjects and their settings. */
  async function mergeSameNameSubjects() {
    const byName = new Map();
    for (const s of store.state.subjects) {
      const n = String(s.name).trim();
      byName.set(n, [...(byName.get(n) || []), s]);
    }
    for (const group of byName.values()) {
      if (group.length < 2) continue;
      const sorted = [...group].sort((a, b) => a.id.localeCompare(b.id));
      const keep = sorted.find(s => !isDefaultSubject(s)) || sorted[0];
      for (const d of sorted.filter(s => s.id !== keep.id && isDefaultSubject(s))) {
        for (const t of store.state.tasks.filter(t => t.subject_id === d.id)) await store.patchTask(t.id, { subject_id: keep.id });
        for (const b of store.state.books.filter(b => b.subject_id === d.id)) await store.updateBook(b.id, { subject_id: keep.id });
        await store.deleteSubject(d.id);
      }
    }
  }

  /** เครื่องนี้เข้าสู่ระบบครั้งแรก: งานที่มีก่อนรุ่นที่มีบัญชี (ยังไม่เคยเข้าคิว) → เข้าคิวทั้งหมด ขึ้นบัญชีไปด้วย */
  async function queueEverything() {
    const have = new Set((await db.all('outbox')).map(o => o.key));
    for (const [table, kind] of Object.entries(KIND)) {
      for (const v of await db.all(table)) {
        const id = table === 'prefs' ? v.key : v.id;
        if (table === 'prefs' && LOCAL_PREFS.has(id)) continue;
        if (have.has(`${kind}:${id}`)) continue;
        const entry = entryFor(kind, id, v.updated_at || v.created_at || iso());
        await db.write([{ store: 'outbox', value: entry }], outboxCondition(entry.key, undefined));
      }
    }
  }

  // ---------- ส่ง ----------
  async function push(uid) {
    for (;;) {
      const entries = (await db.all('outbox')).sort((a, b) => a.at.localeCompare(b.at)).slice(0, BATCH);
      if (!entries.length) return;
      const items = [], sent = [], gone = [], pageWrites = new Map();
      for (let e of entries) {
        requireUser(uid);
        if (!e.revision) {
          const upgraded = { ...e, revision: newId('r') };
          if (!(await db.write([{ store: 'outbox', value: upgraded }], outboxCondition(e.key, e)))) continue;
          e = upgraded;
        }
        const v = await db.get(TABLE[e.kind], e.id);
        const current = await db.get('outbox', e.key);
        if (!outboxCondition(e.key, e).matches(current)) continue;
        requireUser(uid);
        sent.push(e);
        if (!v) {
          items.push({ kind: e.kind, id: e.id, deleted: true, data: null, updated_at: e.at });
          if (e.kind === 'attachment') gone.push(e.id);
          if (e.kind === 'page') {
            gone.push(bodyFile(e.id));
            if (e.file) gone.push(e.file);
          }
          continue;
        }
        if (e.kind === 'attachment' && v.blob) await cloud.upload(v.id, v.blob);
        let data = wire(e.kind, v);
        if (e.kind === 'page' && !v.need_body) {
          const body = await uploadPage(v, uid, e.revision);
          pageWrites.set(e.key, body);
          data = wire('page', body.page);
        }
        items.push({ kind: e.kind, id: e.id, deleted: false, data, updated_at: e.at });
      }
      if (!items.length) continue;
      requireUser(uid);
      const accepted = await cloud.push(items);
      requireUser(uid);
      // The RPC only returns a count. Do not remove any file when a tombstone may have been rejected.
      if (accepted !== items.length) again = true;
      else if (gone.length) { try { await cloud.removeFiles(gone); } catch {} }
      for (const e of sent) {
        const writes = [obsolete(e.key)];
        const body = pageWrites.get(e.key);
        if (body) {
          const row = accepted === items.length ? null : await cloud.record('page', e.id);
          requireUser(uid);
          if (accepted === items.length || (!row?.deleted && row?.data?.body_ref?.file === body.page.body_ref.file)) {
            // Serve previously installed clients from the legacy name after this version is accepted.
            await cloud.uploadJSON(bodyFile(e.id), body.content);
            writes.push({ store: 'pages', value: body.page });
          }
        }
        await db.write(writes, outboxCondition(e.key, e));
      }
      if (entries.length < BATCH) return;
    }
  }

  /** รูปในหน้าที่อัปไปแล้ว (id รูปไม่เปลี่ยนเมื่อย้าย/ย่อ — อัปครั้งเดียวพอ) */
  async function uploadPage(p, uid, revision) {
    const key = `files:${uid}`;
    const done = new Set((await meta(key)) || []);
    let added = false;
    for (const i of p.imgs || []) {
      if (!i.blob || done.has(i.id)) continue;
      requireUser(uid);
      await cloud.upload(i.id, i.blob);
      done.add(i.id);
      added = true;
    }
    if (added) await setMeta(key, [...done]);
    const ref = { file: `page-${p.id}-${revision}.json`, at: p.updated_at };
    const content = { strokes: p.strokes || [], texts: p.texts || [], imgs: (p.imgs || []).map(({ blob, ...i }) => i), shapes: p.shapes || [], lines: p.lines || [] };
    requireUser(uid);
    await cloud.uploadJSON(ref.file, content);
    return { page: { ...p, body_ref: ref }, content };
  }
  /** หน้าที่เครื่องอื่นเขียนไว้ → โหลดเนื้อหา + รูปในหน้า (ล้มก็ลองใหม่รอบหน้า · ผู้ใช้แก้หน้าระหว่างโหลด = ของในเครื่องชนะ) */
  async function fetchBodies(uid) {
    for (const p of store.state.pages.filter(p => p.need_body)) {
      const key = `page:${p.id}`;
      requireUser(uid);
      let body;
      try { body = await cloud.downloadJSON(pageBodyName(p)); } catch (e) { if (e.offline) throw e; continue; }
      requireUser(uid);
      const mine = new Map((p.imgs || []).filter(i => i.blob).map(i => [i.id, i.blob]));
      const imgs = [];
      for (const i of body.imgs || []) {
        requireUser(uid);
        let blob = mine.get(i.id) || null;
        if (!blob) { try { blob = await cloud.download(i.id); } catch (e) { if (e.offline) throw e; } }
        imgs.push({ ...i, blob });
      }
      requireUser(uid);
      const [pending, cur] = await Promise.all([db.get('outbox', key), db.get('pages', p.id)]);
      if (!cur?.need_body || cur.updated_at !== p.updated_at || pageBodyName(cur) !== pageBodyName(p)) continue;
      const v = { ...cur, strokes: body.strokes || [], texts: body.texts || [], imgs, shapes: body.shapes || [], lines: body.lines || [] };
      if (imgs.every(i => i.blob)) delete v.need_body;
      if (await db.write([{ store: 'pages', value: v }], outboxCondition(key, pending))) {
        store.applyRemote([{ store: 'pages', key: v.id, value: v }]);
      }
    }
  }

  /** รูปที่เครื่องอื่นแนบไว้ แต่เครื่องนี้ยังไม่มีไฟล์ → โหลดมาเก็บ (ล้มก็ลองใหม่รอบหน้า) */
  async function fetchBlobs(uid) {
    for (const a of store.state.attachments.filter(a => a.has_blob && !a.blob)) {
      const key = `attachment:${a.id}`;
      requireUser(uid);
      let blob;
      try { blob = await cloud.download(a.id); } catch (e) { if (e.offline) throw e; continue; }
      requireUser(uid);
      const [pending, cur] = await Promise.all([db.get('outbox', key), db.get('attachments', a.id)]);
      if (!cur?.has_blob || cur.blob) continue;
      const v = { ...cur, blob };
      if (await db.write([{ store: 'attachments', value: v }], outboxCondition(key, pending))) {
        store.applyRemote([{ store: 'attachments', key: v.id, value: v }]);
      }
    }
  }

  async function run() {
    const u = cloud.user();
    if (!u) { setStatus({ state: 'signedout' }); return; }
    setStatus({ state: 'syncing', error: '' });
    try {
      if (!(await claimOwner(u.id))) throw new Error('ข้อมูลในเครื่องเป็นของบัญชีอื่น');
      if ((await db.get('meta', 'owner'))?.needs_migration) {
        await queueEverything();
        await setMeta('owner', u.id);
      }
      await pull(u.id);
      await push(u.id);
      await fetchBodies(u.id);
      await fetchBlobs(u.id);
      await push(u.id); // หน้าที่เพิ่งได้เนื้อหาครบแล้วและถูกแก้ระหว่างรอ
      setStatus({ state: 'idle', last: iso(), pending: (await db.all('outbox')).length });
    } catch (e) {
      const pending = (await db.all('outbox')).length;
      if (!cloud.user()) setStatus({ state: 'signedout', pending, error: 'หมดเวลาเข้าสู่ระบบ เข้าใหม่อีกครั้ง' });
      else setStatus({ state: e.offline ? 'offline' : 'error', error: e.message || String(e), pending });
    }
  }

  /** ซิงก์ตอนนี้ · ถ้ากำลังซิงก์อยู่ รอบนี้จบแล้วจะซิงก์ต่ออีกรอบ (ไม่ซ้อนกัน) */
  function syncNow() {
    if (timer) { timers.clearTimeout(timer); timer = null; }
    if (running) { again = true; return running; }
    running = (async () => {
      do { again = false; await run(); } while (again && cloud.user());
      running = null;
    })();
    return running;
  }
  function schedule() {
    if (timer) timers.clearTimeout(timer);
    timer = timers.setTimeout(() => { timer = null; syncNow(); }, debounceMs);
  }

  return {
    trackedDB, syncNow, schedule, claimOwner,
    attach(s) { store = s; },
    status: () => ({ ...status }),
    onStatus: fn => (listeners.add(fn), () => listeners.delete(fn)),
    pendingCount: async () => (await db.all('outbox')).length,
    /** เครื่องนี้เคยผูกกับบัญชีอื่นมาก่อน? (ต้องล้างเครื่องก่อน ไม่ให้งานของคนอื่นปนเข้าบัญชีนี้) */
    async ownerConflict(uid) { const o = await meta('owner'); return !!o && o !== uid; },
  };
}
