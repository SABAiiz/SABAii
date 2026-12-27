// ซิงก์ข้อมูลในเครื่อง ⇄ บัญชี — เครื่องเป็นตัวหลักเสมอ (ใช้ออฟไลน์ได้เต็มที่) คลาวด์เป็นสำเนาที่ทุกเครื่องเห็นตรงกัน
//
// 1) ทุกครั้งที่แอปเขียน/ลบ งาน วิชา โน้ต/รูป หรือค่าตั้ง → จดชื่อแถวลงคิว outbox (แม้ยังไม่เข้าสู่ระบบ — เข้าเมื่อไหร่ส่งขึ้นทีเดียว)
// 2) ซิงก์ = ดึงแถวที่เปลี่ยนจากคลาวด์ (seq > ที่เคยดึง) → ส่งคิวขึ้นไป
// 3) งานและรายการทั่วไปใช้เวลาที่แก้ล่าสุด · หน้าสมุดรวมการแก้ตาม ID แล้วเช็ก revision ก่อนบันทึก
// 4) รูปอัปขึ้น Storage ก่อนส่งแถว · เนื้อหาหน้าสมุดบันทึกพร้อม revision หลังบ้าน
// 5) วิชาชื่อซ้ำกัน (เครื่องใหม่สร้างวิชาตั้งต้นเอง) → รวมเหลืออันเดียว ทุกเครื่องเลือกอันเดียวกัน (id น้อยสุด)
import { tr } from '../i18n.js';
import { DEFAULT_SUBJECTS, mergePageBody, mergePageHead, pageBody, stableJSON } from './store.js';
import { isShaky } from './db.js';
import { mergeText } from '../domain/textmerge.js';

export const KIND = { tasks: 'task', subjects: 'subject', attachments: 'attachment', prefs: 'pref', books: 'book', pages: 'page' };
const bodyFile = id => `page-${id}.json`;
const wirePageBody = body => body && { ...body, imgs: body.imgs.map(({ blob, ...image }) => image) };
const TABLE = Object.fromEntries(Object.entries(KIND).map(([t, k]) => [k, t]));
/** ค่าตั้งที่เป็นของเครื่องนี้เท่านั้น ไม่ส่งขึ้นบัญชี */
export const LOCAL_PREFS = new Set(['seeded', 'card_bg', 'slip_bg']);
const PAGE = 500, BATCH = 200, MAX_ROW = 60_000; // MAX_ROW: เผื่อจาก check (pg_column_size(data) < 65536) ของตาราง items

function mutationId() {
  // getRandomValues also works on non-HTTPS development hosts.
  if (globalThis.crypto.randomUUID) return globalThis.crypto.randomUUID();
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}
const DEFAULT_NAMES = new Set(DEFAULT_SUBJECTS.map(([n]) => n));


// 0.53.68 หลายแท็บ/หน้าต่าง PWA ใช้ IndexedDB เดียวกัน: ซิงก์ทีละแท็บ (Web Locks) · เขียนแล้วบอกแท็บอื่นให้โหลดจากเครื่องใหม่ (BroadcastChannel)
//   ฐานในหน่วยความจำ (memoryDB) ไม่มีแท็บอื่นเห็น → ไม่ต้องใช้ทั้งสองอย่าง
const shared = db => db.kind === 'indexeddb';
const defaultLocks = db => shared(db) ? globalThis.navigator?.locks || null : null;
const defaultChannel = db => { try { return shared(db) && globalThis.BroadcastChannel ? new BroadcastChannel('sabaii-sync') : null; } catch { return null; } };
/** อัปรูปไม่ผ่านแบบถาวร (4xx เช่นไฟล์ใหญ่เกิน) กี่ครั้งแล้วเลิกอัป ส่งแถวขึ้นไปโดยไม่มีรูป */
const MAX_FAILS = 3;
const permanent = e => !e?.offline && !e?.retryable && e?.status >= 400 && e.status < 500 && e.status !== 401;

export function createSync({ db, cloud, now = () => new Date(), debounceMs = 1500, timers = globalThis, locks = defaultLocks(db), channel = defaultChannel(db), report = () => {} }) {
  let store = null;
  let running = null, again = false, timer = null;
  const status = { state: cloud.user() ? 'idle' : 'signedout', last: null, error: '', pending: 0 };
  const listeners = new Set();
  const setStatus = patch => { Object.assign(status, patch); listeners.forEach(fn => fn({ ...status })); };
  const iso = () => now().toISOString();

  /** แถวที่แก้ระหว่างรอบดึงที่กำลังวิ่ง (คิวที่จำไว้ตอนเริ่มดึงไม่มีแถวพวกนี้) → ของในเครื่องต้องชนะ ไม่โดนของคลาวด์ทับ */
  const dirty = new Map();
  // 0.53.68 นับครั้งที่แก้ต่อแถว — ของคลาวด์ที่เขียนลงเครื่องแล้ว แต่ผู้ใช้แก้แถวนั้นซ้ำก่อนอัปเดตหน่วยความจำ → ไม่เอาของคลาวด์ไปทับในหน่วยความจำ
  const edits = new Map();
  const touch = key => { dirty.set(key, iso()); edits.set(key, (edits.get(key) || 0) + 1); };
  const ping = () => { try { channel?.postMessage('changed'); } catch {} };
  async function mark(kind, id) {
    await db.put('outbox', { key: `${kind}:${id}`, kind, id, at: iso() });
    if (cloud.user()) schedule();
  }
  /** 0.91 โน้ตข้อความ: คิวจำข้อความ "ก่อนแก้" ไว้ (base = ตัวที่บัญชีมีอยู่) → อีกเครื่องแก้โน้ตเดียวกัน รวมกันได้ ไม่ทับทั้งใบ
   *  agreed = ข้อความที่เพิ่งส่งขึ้นไปสำเร็จ ทั้งที่แถวนั้นถูกแก้ซ้ำระหว่างส่ง (คิวยังอยู่ แต่ base ขยับแล้ว) */
  const agreed = new Map();
  async function noteBase(key, id, v) {
    if (v?.kind !== 'text') return {};
    const queued = await outboxGet(key);
    if (queued) return 'base' in queued ? { base: queued.base } : {};
    agreed.delete(key);
    const old = await dbValue('attachment', id);
    return old?.kind === 'text' ? { base: String(old.text ?? '') } : {};
  }
  /** เขียน/ลบแถว + คิวส่งพร้อมกัน (ธุรกรรมเดียวถ้าฐานรองรับ — แท็บอื่นจะไม่เห็นแถวใหม่ที่ยังไม่มีคิว) */
  async function write(s, id, v, back) {
    const k = KIND[s], queued = k && !(s === 'prefs' && LOCAL_PREFS.has(id));
    if (k) touch(`${k}:${id}`);
    let r = v;
    if (queued && db.apply) {
      const base = k === 'attachment' ? await noteBase(`${k}:${id}`, id, v) : {};
      await db.apply(s, id, v, `${k}:${id}`, { key: `${k}:${id}`, kind: k, id, at: iso(), ...base, ...back });
      if (cloud.user()) schedule();
    } else {
      if (v) r = await db.put(s, v); else await db.del(s, id);
      if (queued) await mark(k, id);
    }
    ping();
    return v ? r : undefined;
  }
  const pageKey = id => `page:${id}`;
  const entryVersion = entry => entry?.mutation ?? entry?.at ?? null;
  const pendingPage = async id => db.outboxEntry(pageKey(id));
  const pageEntry = (id, at = iso()) => ({ key: pageKey(id), kind: 'page', id, at, mutation: mutationId() });
  async function writeLocalPage(id, page) {
    await db.pageChange(id, page, pageEntry(id));
    ping();
    if (cloud.user()) schedule();
    return page;
  }
  /** ห่อที่เก็บข้อมูลให้ store ใช้: เขียน/ลบแถวไหน → เข้าคิวส่งเอง (ไม่ต้องแก้โค้ดจออื่นเลย) */
  const trackedDB = {
    kind: db.kind,
    all: s => db.all(s),
    // 0.53.65 เขียนเฉพาะในเครื่อง ไม่ส่งขึ้นคลาวด์ (ภาพย่อของรูปโน้ต — ภาพย่อมีเฉพาะในเครื่องอยู่แล้ว ดู wire())
    local: async (s, v) => { const r = await db.put(s, v); ping(); return r; },
    put(s, v) { return s === 'pages' ? writeLocalPage(v.id, v) : write(s, s === 'prefs' ? v.key : v.id, v); },
    /** 0.91 แถวจากไฟล์สำรอง: คิวใช้เวลาแก้เดิมในไฟล์ ไม่ใช่ตอนนี้ → ของใหม่กว่าบนคลาวด์ไม่โดนของเก่าทับ (เดิมกู้ก่อนซิงก์ = ทับหมด)
     *  back = บนคลาวด์ถูกลบไปแล้ว ให้เอากลับมา (ดู pullRow) */
    restore(s, v) {
      const at = Date.parse(v.updated_at || v.created_at);
      return write(s, v.id, v, { at: new Date(Math.min(Number.isFinite(at) ? at : 0, now().getTime())).toISOString(), back: true });
    },
    del(s, id) { return s === 'pages' ? writeLocalPage(id, null) : write(s, id, null); },
  };

  const meta = async k => (await db.all('meta')).find(m => m.key === k)?.value;
  const setMeta = (k, value) => db.put('meta', { key: k, value });

  /** 0.53.68 ค่าปัจจุบันในเครื่อง (IndexedDB) ไม่ใช่หน่วยความจำของแท็บนี้ — แท็บอื่นอาจแก้/สร้างแถวไปแล้ว
   *  (เดิมอ่านจากหน่วยความจำ: แท็บเก่าส่งสำเนาเก่า/ส่ง "ลบ" ทับงานที่แท็บอื่นเพิ่งสร้าง ด้วยเวลาของแท็บนั้น → หายทั้งบัญชี) */
  async function dbValue(kind, id) {
    const table = TABLE[kind];
    if (db.get) return (await db.get(table, id)) || null;
    return (await db.all(table)).find(x => (kind === 'pref' ? x.key : x.id) === id) || null;
  }
  const outboxGet = async key => db.outboxEntry ? db.outboxEntry(key) : (await db.all('outbox')).find(o => o.key === key);
  /** เขียนของคลาวด์ลงเครื่อง — คิวเปลี่ยนจากที่เห็นตอนตัดสินใจ (แก้ระหว่างนั้น ทั้งแท็บนี้และแท็บอื่น) = ไม่เขียน */
  async function adopt(table, id, value, key, pending) {
    if (db.apply) return db.apply(table, id, value, key, pending ? null : undefined, pending?.at ?? null);
    if ((await outboxGet(key))?.at !== pending?.at) return false;
    if (value) await db.put(table, value); else await db.del(table, id);
    if (pending) await db.del('outbox', key);
    return true;
  }
  let touched = false;
  /** อัปเดตหน่วยความจำ · แถวที่ผู้ใช้แก้ซ้ำหลังเราเขียนลงเครื่อง (edits เปลี่ยน) → ข้าม ไม่งั้นหน่วยความจำได้ของคลาวด์แต่เครื่องเก็บของที่แก้ */
  function applyMem(changes, notify) {
    const fresh = changes.filter(c => c.edits === undefined || (edits.get(c.okey) || 0) === c.edits);
    if (fresh.length) touched = true;
    store.applyRemote(fresh.map(({ store: s, key, value }) => ({ store: s, key, value })), notify ?? fresh.length > 0);
  }

  /** แถวที่ส่งขึ้นคลาวด์: รูปไม่ไปกับแถว (ไปทาง Storage) แค่บอกว่ามีรูป */
  function wire(kind, v) {
    if (kind === 'page') {
      const { strokes, texts, imgs, shapes, lines, need_body, body_base, head_base, body_revision, back, ...head } = v;
      return { ...head, has_body: true };
    }
    if (kind !== 'attachment') return v;
    const { blob, thumbnail, ...rest } = v;
    return { ...rest, has_blob: !!blob || !!v.has_blob };
  }

  // ---------- ดึง ----------
  async function pull() {
    const uid = cloud.user().id, curKey = `cursor:v2:${uid}`;
    let cursor = (await meta(curKey)) || 0;
    const first = !cursor;
    dirty.clear();
    const remoteSubjects = new Set();
    for (;;) {
      const rows = await cloud.pull(cursor, PAGE);
      const outbox = new Map((await db.all('outbox')).map(o => [o.key, o])); // อ่านใหม่ทุกชุด (แท็บอื่นอาจเพิ่มคิว)
      const changes = [];
      let pagesChanged = false;
      for (const r of rows) {
        cursor = Math.max(cursor, Number(r.seq));
        const table = TABLE[r.kind];
        if (!table) continue;
        if (r.kind === 'page') {
          await store.withPage(r.id, async () => {
            const { page: local, entry } = await db.pageSnapshot(r.id);
            if (entry || (!r.data && !r.deleted)) return;
            if (!r.deleted && (local?.body_revision
              ? local.body_revision === r.data.body_revision
              : local && stableJSON(wire('page', local)) === stableJSON(r.data))) return;
            if (r.deleted && !local) return;
            const { has_body, ...head } = r.data || {};
            const value = r.deleted ? null : { ...head, ...pageBody(local), need_body: !!has_body };
            if (await db.pageChange(r.id, value, null, null)) {
              applyMem([{ store: table, key: r.id, value }], false);
              pagesChanged = true;
            }
          });
          continue;
        }
        if (r.kind === 'subject' && !r.deleted) remoteSubjects.add(r.id);
        const c = await pullRow(r, outbox);
        if (c) changes.push(c);
      }
      applyMem(changes, pagesChanged || changes.length > 0);
      await setMeta(curKey, cursor);
      if (rows.length < PAGE) break;
    }
    if (first) await dropUnusedDefaults(remoteSubjects);
    await mergeSameNameSubjects();
  }

  /** แถวทั่วไป (ไม่ใช่หน้าสมุด) จากคลาวด์ → เขียนลงเครื่อง คืนรายการที่ต้องอัปเดตหน่วยความจำ */
  async function pullRow(r, outbox) {
    const table = TABLE[r.kind];
    if (!table || r.kind === 'page' || (r.kind === 'pref' && LOCAL_PREFS.has(r.id))) return null;
    const key = `${r.kind}:${r.id}`, pending = outbox.get(key), at = dirty.get(key) || pending?.at;
    if (pending?.back && (r.deleted || r.data?.deleted_at)) { // 0.91 กู้จากไฟล์สำรอง แต่บนคลาวด์ถูกลบแล้ว → นับเป็นแก้ใหม่ จะได้ส่งกลับขึ้นไป
      const mine = await dbValue(r.kind, r.id);
      if (mine && !mine.deleted_at) {
        const { back, ...entry } = pending, again = new Date(Math.max(now().getTime(), Date.parse(r.updated_at) + 1)).toISOString();
        if (await db.apply(table, r.id, mine, key, { ...entry, at: again }, pending.at)) dirty.set(key, again);
        return null;
      }
    }
    if (at) { const both = await mergeNote(r, key); if (both) return both; }
    if (at && Date.parse(at) > Date.parse(r.updated_at)) return null; // ในเครื่องแก้ทีหลัง (รวมแก้ระหว่างดึง) → เครื่องชนะ จะส่งขึ้นไปทับ
    const stamp = edits.get(key) || 0, mine = await dbValue(r.kind, r.id);
    let v = r.deleted ? null : r.data;
    if (!r.deleted && !v) return null;
    if (r.deleted ? !mine : mine && stableJSON(wire(r.kind, mine)) === stableJSON(v)) { // ตรงกันอยู่แล้ว (เช่นแถวที่เครื่องนี้เพิ่งส่งขึ้นไปเอง) แค่เอาออกจากคิว
      if (pending) await adopt(table, r.id, mine, key, pending);
      outbox.delete(key);
      return null;
    }
    if (v && r.kind === 'attachment') {
      v = { ...v, blob: mine?.blob || null };
      delete v.thumbnail; // ภาพย่อมีเฉพาะในเครื่อง
      if (mine?.thumbnail) v.thumbnail = mine.thumbnail;
    }
    if (!await adopt(table, r.id, v, key, pending)) return null; // เพิ่งแก้ในเครื่อง (แท็บไหนก็ได้) → รอส่งขึ้นไป
    outbox.delete(key);
    const c = { store: table, key: r.id, value: v, okey: key, edits: stamp };
    return table === 'attachments' && v?.kind === 'text' ? noteNow(c) : c;
  }
  /** 0.91 โน้ตข้อความจากอีกเครื่อง: หน่วยความจำต้องตรงกับเครื่องทันที (ยังไม่วาดจอ) ไม่รอจบรอบดึง — หน้าโน้ตที่เปิดอยู่บันทึกเองทุกครึ่งวินาที จะได้รวมก่อนเขียนทับ */
  function noteNow(c) { applyMem([c], false); return c; }

  /** 0.91 โน้ตข้อความที่แก้ทั้งสองเครื่อง → รวมทีละบรรทัดแล้วส่งตัวที่รวมขึ้นไป (เดิมเครื่องที่แก้ทีหลังทับของอีกเครื่องทั้งใบ)
   *  คืนแถวที่รวมแล้ว · null = ไม่มีอะไรต้องรวม ใช้กติกาเวลาแก้ล่าสุดตามเดิม */
  async function mergeNote(r, key) {
    if (r.kind !== 'attachment' || r.deleted || r.data?.kind !== 'text' || !db.apply) return null;
    for (let i = 0; i < 4; i++) {
      const entry = await outboxGet(key), stamp = edits.get(key) || 0, mine = await dbValue('attachment', r.id);
      const base = agreed.has(key) ? agreed.get(key) : entry?.base, theirs = String(r.data.text ?? '');
      if (!entry || mine?.kind !== 'text' || base === undefined || theirs === mine.text) return null;
      const later = Date.parse(entry.at) > Date.parse(r.updated_at);
      if (theirs === base && later) return null; // ของที่เครื่องนี้ส่งขึ้นไปเอง / อีกเครื่องไม่ได้แก้ข้อความ
      const value = { ...r.data, ...mine, text: mergeText(base, mine.text, theirs) };
      const at = new Date(Math.max(now().getTime(), Date.parse(r.updated_at) + 1)).toISOString(); // นาฬิกาอีกเครื่องเดินเร็วกว่า ก็ยังส่งขึ้นได้
      if (!await db.apply('attachments', r.id, value, key, { key, kind: 'attachment', id: r.id, at, base: theirs }, entry.at)) continue; // เพิ่งพิมพ์ต่อระหว่างรวม → รวมใหม่
      agreed.delete(key); dirty.set(key, at);
      return noteNow({ store: 'attachments', key: r.id, value, okey: key, edits: stamp });
    }
    return null;
  }

  /** เครื่องใหม่เข้าบัญชีที่มีวิชาอยู่แล้ว: วิชาตั้งต้นที่เครื่องสร้างเองและยังไม่มีงานใช้ ทิ้งไป (ไม่ส่งขึ้น ไม่ทับวิชาในบัญชี) */
  async function dropUnusedDefaults(remoteSubjects) {
    if (!remoteSubjects.size) return;
    const used = new Set(store.state.tasks.map(t => t.subject_id));
    const changes = [];
    for (const s of [...store.state.subjects]) {
      if (remoteSubjects.has(s.id) || used.has(s.id) || !DEFAULT_NAMES.has(s.name)) continue;
      await db.del('subjects', s.id); await db.del('outbox', `subject:${s.id}`);
      changes.push({ store: 'subjects', key: s.id, value: null });
    }
    applyMem(changes);
  }
  /** วิชาชื่อเดียวกันหลายอัน → เก็บ id น้อยสุด ย้ายงานไปอันนั้น ลบที่เหลือ (ส่งขึ้นคลาวด์ตามปกติ) */
  async function mergeSameNameSubjects() {
    const byName = new Map();
    for (const s of store.state.subjects) {
      const n = String(s.name).trim();
      byName.set(n, [...(byName.get(n) || []), s]);
    }
    for (const group of byName.values()) {
      if (group.length < 2) continue;
      const [keep, ...drop] = [...group].sort((a, b) => a.id.localeCompare(b.id));
      for (const d of drop) {
        for (const t of store.state.tasks.filter(t => t.subject_id === d.id)) await store.patchTask(t.id, { subject_id: keep.id });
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
        const at = v.updated_at || v.created_at || iso();
        await db.put('outbox', kind === 'page' ? pageEntry(id, at) : { key: `${kind}:${id}`, kind, id, at });
      }
    }
  }

  // ---------- ส่ง ----------
  // 0.53.64 พื้นที่เก็บไฟล์ของบัญชีเต็ม (เพดานใน 0027 → Storage ตอบ "row-level security") ≠ ไฟล์ใหญ่/ชนิดไม่รับ (413/400 อื่น)
  //   เต็มแล้ว → ไม่ส่งรูปอีก 10 นาที (ส่งไปก็โดนปฏิเสธ = เปลืองเน็ตมือถือ) · ลบรูปในแอปสำเร็จ = ลองใหม่ทันที
  const spaceRefused = e => e.status === 403 || /row-level security/i.test(e.message || '');
  const SPACE_MSG = tr`พื้นที่เก็บไฟล์ของบัญชีเต็ม ลบรูปเก่าที่ไม่ใช้แล้ว แอปจะส่งต่อเอง`;
  const fullKey = () => `full:${cloud.user().id}`;
  const spaceFull = async () => ((await meta(fullKey())) || 0) > now().getTime();
  const markFull = () => setMeta(fullKey(), now().getTime() + 10 * 60e3);
  const canRetryHere = e => e.offline || e.retryable || e.status === 401 || !cloud.user();
  async function push() {
    // 0.52 นับความคืบหน้าจริง (ส่งไปแล้วกี่รายการจากที่ค้าง) → แถบความคืบหน้าในกล่องบัญชี · แจ้งไม่ถี่เกิน 4 ครั้ง/วิ (หน้าฉันวาดใหม่ทุกครั้ง)
    const total = (await db.all('outbox')).length;
    let sent = 0, told = 0;
    const tell = (force = false) => { if (total < 3 || (!force && Date.now() - told < 250)) return; told = Date.now(); setStatus({ sent: Math.min(sent, total), total }); };
    tell(true);
    // 0.53.64 แถวที่ใหญ่เกินที่เซิร์ฟเวอร์รับ (items.data < 64 KB) → ข้ามไว้ในคิว ไม่ส่ง · เดิมทั้งชุดล้มทุกรอบ = ไม่มีอะไรขึ้นบัญชีอีกเลย
    // + รูปที่อัปไม่ได้เพราะพื้นที่เต็ม (เพดานต่อบัญชีใน 0027) → ข้ามแถวนั้น (ไม่มีไฟล์ = เครื่องอื่นเปิดไม่ได้) เก็บไว้ในคิว แถวอื่นส่งต่อ
    const tooBig = new Set(), noRoom = new Set(), badFile = new Set(), held = k => tooBig.has(k) || noRoom.has(k) || badFile.has(k);
    const result = () => ({ big: tooBig.size, full: noRoom.size, bad: badFile.size });
    let full = await spaceFull();
    for (;;) {
      const entries = (await db.all('outbox')).filter(e => e.kind !== 'page' && !held(e.key)).sort((a, b) => a.at.localeCompare(b.at)).slice(0, BATCH);
      if (!entries.length) return result();
      const items = [], gone = [], done = [], was = new Map();
      for (const e of entries) {
        const v = await dbValue(e.kind, e.id); // 0.53.68 อ่านจากเครื่อง ไม่ใช่หน่วยความจำของแท็บนี้ (ดู dbValue)
        if (!v) { items.push({ kind: e.kind, id: e.id, deleted: true, data: null, updated_at: e.at }); if (e.kind === 'attachment') gone.push(e.id); done.push(e); sent++; continue; }
        let data = wire(e.kind, v);
        if (new TextEncoder().encode(JSON.stringify(data)).length > MAX_ROW) { tooBig.add(e.key); continue; } // 0.53.64 แถวเดียวใหญ่เกิน = ไม่ให้ทั้งชุดล้ม
        if (e.kind === 'attachment' && v.blob) {
          // 0.53.68 รูปเดียวอัปไม่ผ่านแบบถาวร (4xx) ต้องไม่ขวางทั้งคิว: ข้ามไว้ลองรอบหน้า · ครบ MAX_FAILS ส่งแถวขึ้นไปโดยไม่มีไฟล์
          // 0.55.1 รวมกับ 0.53.64: พื้นที่ของบัญชีเต็ม ≠ ไฟล์เสีย → ไม่นับเป็นครั้งที่ล้ม · พักส่งรูป 10 นาที (ไม่เปลืองเน็ต) · บอกผู้ใช้ให้ลบรูปเก่า
          if ((e.fails || 0) < MAX_FAILS) {
            if (full) { noRoom.add(e.key); continue; }
            try { await cloud.upload(v.id, v.blob); }
            catch (err) {
              if (!permanent(err) || !cloud.user()) throw err;
              if (spaceRefused(err)) { full = true; await markFull(); noRoom.add(e.key); continue; }
              const cur = await outboxGet(e.key);
              if (cur?.at === e.at) await db.put('outbox', { ...cur, fails: (cur.fails || 0) + 1 });
              badFile.add(e.key); failed++; continue;
            }
          } else data = { ...data, has_blob: false };
        }
        items.push({ kind: e.kind, id: e.id, deleted: false, data, updated_at: e.at });
        done.push(e); sent++; tell();
      }
      if (items.length) {
        const n = await cloud.push(items);
        for (const i of items) if (i.data?.kind === 'text' && i.kind === 'attachment') { const k = `${i.kind}:${i.id}`; was.set(k, agreed.get(k)); agreed.set(k, String(i.data.text ?? '')); }
        // 0.53.68 sync_push ไม่รับแถวที่คลาวด์มีของใหม่กว่า → ดึงแถวเหล่านั้นจากคลาวด์มาแทนของในเครื่อง
        if (typeof n === 'number' && n < items.length && cloud.items) await adoptRejected(items, was);
      }
      if (gone.length) { try { await cloud.removeFiles(gone); await setMeta(fullKey(), 0); full = false; } catch {} } // ลบรูป = มีที่ว่างแล้ว ลองส่งรูปได้อีก
      // แก้ซ้ำระหว่างส่ง (at เปลี่ยน) → เก็บไว้ส่งรอบหน้า
      const now = new Map((await db.all('outbox')).map(o => [o.key, o]));
      for (const e of done) if (now.get(e.key)?.at === e.at) await db.del('outbox', e.key);
      if (entries.length < BATCH || !done.length) return result();
    }
  }
  let failed = 0;
  async function adoptRejected(items, was = new Map()) {
    const sentAt = new Map(items.map(i => [`${i.kind}:${i.id}`, i.updated_at]));
    const rows = (await cloud.items(items.map(({ kind, id }) => ({ kind, id }))))
      .filter(r => Date.parse(r.updated_at) > Date.parse(sentAt.get(`${r.kind}:${r.id}`)));
    if (!rows.length) return;
    const outbox = new Map((await db.all('outbox')).map(o => [o.key, o])), changes = [];
    for (const r of rows) {
      const key = `${r.kind}:${r.id}`;
      dirty.delete(key); // การแก้ที่คลาวด์ไม่รับ ไม่นับว่าใหม่กว่า
      if (was.has(key)) { if (was.get(key) === undefined) agreed.delete(key); else agreed.set(key, was.get(key)); } // ไม่ได้ขึ้นไปจริง
      const c = await pullRow(r, outbox);
      if (c) changes.push(c);
      if (dirty.has(key)) again = true; // รวมโน้ตแล้ว = ส่งตัวที่รวมขึ้นไปอีกรอบ
    }
    applyMem(changes);
  }

  async function loadPageBody(id, remote, existing) {
    if (!remote || remote.deleted) return pageBody();
    const body = remote.data?.body_revision
      ? remote.body
      : remote.data?.has_body ? await cloud.downloadJSON(bodyFile(id)) : pageBody();
    if (!body) throw new Error(tr`โหลดเนื้อหาสมุดไม่สำเร็จ`);
    const cached = new Map((existing?.imgs || []).filter(image => image.blob).map(image => [image.id, image.blob]));
    const imgs = [];
    for (const image of body.imgs || []) {
      let blob = cached.get(image.id) || null;
      if (!blob) {
        try { blob = await cloud.download(image.id); } catch (error) { if (error.offline) throw error; }
      }
      imgs.push({ ...image, blob });
    }
    return pageBody({ ...body, imgs });
  }

  async function pushPages() {
    const entries = (await db.all('outbox')).filter(e => e.kind === 'page');
    const filesKey = `files:${cloud.user().id}`;
    const uploaded = new Set((await meta(filesKey)) || []);
    const room = { full: await spaceFull() };
    let pendingError;
    for (const item of entries) {
      try {
        const draft = await store.withPage(item.id, async () => {
          const { page, entry: current } = await db.pageSnapshot(item.id);
          if (entryVersion(current) !== entryVersion(item)) return null;
          if (item.mutation) return { entry: item, page };
          // Pending writes from older installed versions gain a stable ID before any request.
          const entry = { ...pageEntry(item.id, item.at), legacy: true };
          return await db.pageChange(item.id, page, entry, entryVersion(item)) ? { entry, page } : null;
        });
        if (draft) await publishPage(draft, uploaded, filesKey, room);
      } catch (error) {
        if (error.offline || !cloud.user()) throw error;
        pendingError ??= error;
      }
    }
    return pendingError;
  }

  async function publishPage({ entry, page }, uploaded, filesKey, room = {}) {
    const { id, mutation } = entry;
    for (let attempt = 0; attempt < 4; attempt++) {
      const remote = await cloud.readPage(id, mutation, entry.legacy === true);
      const alreadySaved = remote?.acknowledged === true;
      if (page && remote?.deleted && !alreadySaved) {
        if (page.back && await store.renewPage(id)) again = true; // 0.91 กู้จากไฟล์สำรอง = ตั้งใจเอากลับ ไม่ลบตามคลาวด์
        // 0.53.68 หน้าถูกลบจากอีกเครื่องแล้ว: เดิมโยน error ทุกรอบไม่จบ (คิวค้าง ซิงก์ขึ้นแดงตลอด) → ลบตามคลาวด์ เอาออกจากคิว
        await store.withPage(id, async () => {
          if (await db.pageChange(id, null, null, mutation)) applyMem([{ store: 'pages', key: id, value: null }]);
        });
        return;
      }
      const latest = page ? await loadPageBody(id, remote, page) : null;
      const legacy = page && remote?.data?.has_body && !remote.data.body_revision ? latest : null;
      const base = page?.body_base || (entry.legacy ? remote?.legacy_body : null);
      const body = !page || (alreadySaved && remote.deleted) ? null
        : !remote ? pageBody(page)
        : alreadySaved || (page.need_body && !page.body_base) ? latest
        : mergePageBody(base, page, latest);
      const data = body ? (alreadySaved ? remote.data : mergePageHead(page.head_base, wire('page', page), remote?.data)) : null;
      for (const image of body?.imgs || []) {
        if (image.blob && !uploaded.has(image.id)) {
          if (room.full) throw new Error(tr`รูปในสมุดยังส่งขึ้นบัญชีไม่ได้ — ` + SPACE_MSG);
          try { await cloud.upload(image.id, image.blob); }
          catch (err) {
            if (canRetryHere(err) || !spaceRefused(err)) throw err;
            room.full = true; await markFull();
            throw new Error(tr`รูปในสมุดยังส่งขึ้นบัญชีไม่ได้ — ` + SPACE_MSG);
          }
          uploaded.add(image.id);
          await setMeta(filesKey, [...uploaded]);
        }
      }
      const revision = alreadySaved ? remote.seq : await cloud.writePage(
        id, remote?.seq ?? null, mutation, data, wirePageBody(body), wirePageBody(legacy),
      );
      if (revision === null) continue;

      await store.withPage(id, async () => {
        const { page: current, entry: queued } = await db.pageSnapshot(id);
        let value = null, remaining = null;
        if (entryVersion(queued) === mutation) {
          if (body) {
            const { has_body, ...head } = data;
            value = { ...head, ...body, body_revision: revision };
          }
        } else {
          if (!queued || !current || !page || !body) return;
          value = { ...mergePageHead(page, current, data), ...mergePageBody(page, current, body), body_base: body, head_base: data, body_revision: revision };
          delete value.need_body; delete value.back;
          remaining = queued;
        }
        if (await db.pageChange(id, value, remaining, entryVersion(queued))) {
          applyMem([{ store: 'pages', key: id, value }]);
        }
      });
      if (!page) {
        try { await cloud.removeFiles([bodyFile(id)]); } catch {}
      }
      return;
    }
    throw new Error(tr`สมุดมีการแก้ไขพร้อมกันหลายครั้ง จะซิงก์อีกครั้งเมื่อเชื่อมต่อ`);
  }

  async function fetchBodies() {
    for (const page of store.state.pages.filter(p => p.need_body)) {
      if (await pendingPage(page.id)) continue;
      try {
        const remote = await cloud.readPage(page.id);
        if (!remote) continue;
        const body = await loadPageBody(page.id, remote, page);
        await store.withPage(page.id, async () => {
          const { page: current, entry } = await db.pageSnapshot(page.id);
          if (!current?.need_body || entry) return;
          const { has_body, ...head } = remote.data || {};
          const value = remote.deleted ? null : { ...head, ...body };
          if (await db.pageChange(page.id, value, null, null)) {
            applyMem([{ store: 'pages', key: page.id, value }]);
          }
        });
      } catch (error) { if (error.offline) throw error; }
    }
  }

  /** รูปที่เครื่องอื่นแนบไว้ แต่เครื่องนี้ยังไม่มีไฟล์ → โหลดมาเก็บ (ล้มก็ลองใหม่รอบหน้า) */
  async function fetchBlobs() {
    for (const a of store.state.attachments.filter(a => a.has_blob && !a.blob)) {
      let blob;
      try { blob = await cloud.download(a.id); } catch (e) { if (e.offline) throw e; continue; }
      const cur = await dbValue('attachment', a.id); // จากเครื่อง ไม่ใช่หน่วยความจำ (แท็บอื่นอาจแก้ไปแล้ว)
      if (!cur || cur.blob) continue;
      const v = { ...cur, blob };
      await db.put('attachments', v);
      applyMem([{ store: 'attachments', key: v.id, value: v }]);
    }
  }

  async function run() {
    const u = cloud.user();
    if (!u) { setStatus({ state: 'signedout' }); return; }
    setStatus({ state: 'syncing', error: '', sent: 0, total: 0 });
    touched = false; failed = 0;
    try {
      await refresh(); // แท็บอื่นเพิ่งเขียน → หน่วยความจำต้องตรงกับเครื่องก่อนซิงก์
      // เครื่องนี้ยังเป็นของบัญชีอื่น (รอผู้ใช้ตัดสินใจล้างเครื่อง) → ห้ามซิงก์ ไม่งั้นงานของคนอื่นปนเข้าบัญชีนี้
      const owner = await meta('owner');
      if (owner && owner !== u.id) { setStatus({ state: 'error', error: tr`เครื่องนี้มีงานของบัญชีอื่น`, pending: (await db.all('outbox')).length }); return; }
      if (!owner) await queueEverything();
      await setMeta('owner', u.id);
      await pull();
      const { big, full, bad } = await push();
      const pageError = await pushPages();
      await fetchBodies();
      await fetchBlobs();
      if (pageError) throw pageError;
      if (full) throw new Error(tr`มี ${full} รูปที่ยังส่งขึ้นบัญชีไม่ได้ — ${SPACE_MSG}`);
      if (bad) throw new Error(tr`มี ${bad} รูปที่ส่งขึ้นบัญชีไม่ได้ (ไฟล์ใหญ่เกินหรือชนิดไฟล์ไม่รองรับ) — ลบรูปนั้นแล้วแนบใหม่`);
      if (big) throw new Error(tr`มี ${big} รายการยาวเกินไป ส่งขึ้นบัญชีไม่ได้ — ตัดข้อความให้สั้นลง`);
      setStatus({ state: 'idle', last: iso(), pending: (await db.all('outbox')).length, sent: 0, total: 0 });
    } catch (e) {
      // 0.99.78 ฐานในเครื่องอ่านไม่ได้: นับคิวก็ล้มเหมือนกัน → ใช้เลขเดิม (เดิมล้มซ้ำตรงนี้ สถานะค้างที่ "กำลังซิงก์")
      let dead = isShaky(e);
      const pending = await db.all('outbox').then(q => q.length, () => { dead = true; return status.pending; });
      if (dead) { report(e); e = new Error(tr`อ่านข้อมูลในเครื่องไม่ได้ ปิดแอปแล้วเปิดใหม่อีกครั้ง`); }
      if (!cloud.user()) setStatus({ state: 'signedout', pending, error: tr`หมดเวลาเข้าสู่ระบบ เข้าใหม่อีกครั้ง` });
      else setStatus({ state: e.offline ? 'offline' : 'error', error: e.message || String(e), pending });
    } finally { if (touched) ping(); }
  }

  // ---------- หลายแท็บ ----------
  let stale = false, reloading = null;
  async function refresh() {
    while (stale && store?.reload) { stale = false; try { await store.reload(); } catch (e) { stale = true; throw e; } }
  }
  if (channel) {
    channel.onmessage = () => { stale = true; reloading ||= Promise.resolve().then(refresh).catch(() => {}).finally(() => { reloading = null; }); };
    channel.unref?.();
  }
  const exclusive = fn => locks ? locks.request('sabaii-sync', fn) : fn();

  /** ซิงก์ตอนนี้ · ถ้ากำลังซิงก์อยู่ รอบนี้จบแล้วจะซิงก์ต่ออีกรอบ (ไม่ซ้อนกัน) */
  function syncNow() {
    if (timer) { timers.clearTimeout(timer); timer = null; }
    if (running) { again = true; return running; }
    running = (async () => {
      // 0.53.68 finally: run() โยน error (เช่นฐานในเครื่องพัง) ต้องไม่ทำให้ running ค้าง = ไม่ซิงก์อีกเลย
      try { do { again = false; await exclusive(run); } while (again && cloud.user()); }
      finally { running = null; }
    })();
    return running;
  }
  function schedule() {
    if (timer) timers.clearTimeout(timer);
    timer = timers.setTimeout(() => { timer = null; syncNow(); }, debounceMs);
  }

  return {
    trackedDB, syncNow, schedule,
    attach(s) { store = s; },
    status: () => ({ ...status }),
    onStatus: fn => (listeners.add(fn), () => listeners.delete(fn)),
    clearDevice: () => db.clear(),
    pendingCount: async () => (await db.all('outbox')).length,
    /** เครื่องนี้เคยผูกกับบัญชีอื่นมาก่อน? (ต้องล้างเครื่องก่อน ไม่ให้งานของคนอื่นปนเข้าบัญชีนี้) */
    async ownerConflict(uid) { const o = await meta('owner'); return !!o && o !== uid; },
  };
}
