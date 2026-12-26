// สถานะของแอปทั้งหมด + การบันทึกลงเครื่อง · จอทุกจออ่านจากที่นี่ที่เดียว
import { tr, trText, isEn } from '../i18n.js';
import { makeTask, updateTask, newId, isLive, TRASH_DAYS } from '../domain/tasks.js';
import { toYMD } from '../domain/dates.js';
import { blankPage, pid } from '../domain/pages.js';

export const PAGE_BODY_KEYS = ['strokes', 'texts', 'imgs', 'shapes', 'lines'];
export const pageBody = page => Object.fromEntries(PAGE_BODY_KEYS.map(key => [key, page?.[key] || []]));
const PAGE_HEAD_KEYS = ['paper', 'h', 'order', 'cover'];
const pageHead = page => Object.fromEntries(PAGE_HEAD_KEYS.filter(key => key in page).map(key => [key, page[key]]));
export function mergePageHead(base, draft, latest) {
  const merged = { ...draft };
  if (base && latest) {
    for (const key of PAGE_HEAD_KEYS) {
      if (draft[key] === base[key]) {
        if (key in latest) merged[key] = latest[key]; else delete merged[key];
      }
    }
  }
  return merged;
}
const itemContent = ({ blob, ...item }) => item;
/** เทียบ JSON แบบไม่สนลำดับคีย์ (Postgres jsonb เรียงคีย์ใหม่) */
export const stableJSON = v => v && typeof v === 'object' && !Array.isArray(v)
  ? '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + stableJSON(v[k])).join(',') + '}'
  : Array.isArray(v) ? '[' + v.map(stableJSON).join(',') + ']' : JSON.stringify(v ?? null);
const sameItem = (a, b) => a === b || (a && b && stableJSON(itemContent(a)) === stableJSON(itemContent(b)));

/** Replay only changed IDs, keeping unrelated remote edits and intentional deletions. */
export function mergePageBody(base, draft, latest) {
  return Object.fromEntries(PAGE_BODY_KEYS.map(key => {
    const before = new Map((base?.[key] || []).map(item => [item.id, item]));
    const after = new Map((draft[key] || []).map(item => [item.id, item]));
    const merged = new Map((latest[key] || []).map(item => [item.id, item]));
    for (const id of before.keys()) if (!after.has(id)) merged.delete(id);
    for (const [id, item] of after) if (!sameItem(before.get(id), item)) merged.set(id, item);
    return [key, [...merged.values()]];
  }));
}

export const SUBJECT_COLORS = ['#1769D2', '#E45465', '#16B76A', '#F4A340', '#8B5CF6', '#0EA5B7', '#D9468F', '#64748B'];

// วิชาตั้งต้น — ลบ/ซ่อน/เปลี่ยนชื่อได้ทั้งหมดในหน้า "ฉัน" · เก็บเป็นชื่อไทยทุกภาษา (โหมดอังกฤษแปลตอนโชว์ด้วย subjName)
export const DEFAULT_SUBJECTS = [
  ['คณิตศาสตร์', ['คณิต', 'เลข', 'math']],
  ['ภาษาไทย', ['ไทย']],
  ['ภาษาอังกฤษ', ['อังกฤษ', 'eng', 'english']],
  ['วิทยาศาสตร์', ['วิทย์', 'science']],
  ['ฟิสิกส์', ['ฟิสิก', 'physics']],
  ['เคมี', ['chem']],
  ['ชีววิทยา', ['ชีวะ', 'bio']],
  ['สังคมศึกษา', ['สังคม']],
];

export function createStore(db, { now = () => new Date() } = {}) {
  const state = { tasks: [], subjects: [], attachments: [], prefs: {}, books: [], pages: [], dbKind: db.kind };
  const listeners = new Set();
  let attachmentIndex;
  const iso = () => now().toISOString();
  const emit = () => listeners.forEach(fn => fn(state));
  const pageWrites = new Map();
  async function withPage(id, write) {
    const previous = pageWrites.get(id);
    const next = (previous ? previous.catch(() => {}) : Promise.resolve()).then(write);
    pageWrites.set(id, next);
    try { return await next; } finally { if (pageWrites.get(id) === next) pageWrites.delete(id); }
  }

  // 0.53.68 นับการเขียน — reload() อ่านฐานอยู่แล้วมีการเขียนแทรก = อ่านใหม่ (ไม่เอาของเก่าทับของที่เพิ่งแก้ในหน่วยความจำ)
  let writes = 0;
  const raw = db;
  db = { ...raw, put: (s, v) => raw.put(s, v).finally(() => { writes++; }), del: (s, k) => raw.del(s, k).finally(() => { writes++; }) };
  if (raw.local) db.local = (s, v) => raw.local(s, v).finally(() => { writes++; });
  const readAll = () => Promise.all(['tasks', 'subjects', 'attachments', 'books', 'pages', 'prefs'].map(n => raw.all(n)));
  /** 0.53.68 แท็บอื่นเขียนฐานเดียวกัน → โหลดสถานะในหน่วยความจำใหม่จากเครื่อง (ไม่สร้างวิชาตั้งต้น ไม่ลบอะไร) */
  async function reload() {
    for (let i = 0; i < 5; i++) {
      const n = writes, [tasks, subjects, attachments, books, pages, prefs] = await readAll();
      if (n !== writes && i < 4) continue;
      Object.assign(state, { tasks, subjects, attachments, books, pages, prefs: Object.fromEntries(prefs.map(p => [p.key, p.value])) });
      attachmentIndex = null;
      emit();
      return state;
    }
  }

  async function load() {
    const [tasks, subjects, attachments, books, pages, prefs] =
      await Promise.all(['tasks', 'subjects', 'attachments', 'books', 'pages', 'prefs'].map(n => db.all(n)));
    Object.assign(state, { tasks, subjects, attachments, books, pages, prefs: Object.fromEntries(prefs.map(p => [p.key, p.value])) });
    attachmentIndex = null;
    if (!state.prefs.seeded) {
      for (const [i, [name, aliases]] of DEFAULT_SUBJECTS.entries()) {
        await putSubject({ id: newId('s'), name, aliases, color: SUBJECT_COLORS[i % SUBJECT_COLORS.length], order: i, hidden: false, created_at: iso() }, false);
      }
      await setPref('seeded', true, false);
    }
    // งานที่ลบแล้วเกิน 30 วัน ลบทิ้งจริง (ช่วงกู้คืนหมดแล้ว)
    const cutoff = now().getTime() - TRASH_DAYS * 86400000;
    for (const t of state.tasks.filter(t => t.deleted_at && Date.parse(t.deleted_at) < cutoff)) await purgeTask(t.id, false);
    emit();
    return state;
  }

  async function putTask(t, notify = true) {
    await db.put('tasks', t);
    const i = state.tasks.findIndex(x => x.id === t.id);
    if (i >= 0) state.tasks[i] = t; else state.tasks.push(t);
    if (notify) emit();
    return t;
  }
  async function putSubject(s, notify = true) {
    await db.put('subjects', s);
    const i = state.subjects.findIndex(x => x.id === s.id);
    if (i >= 0) state.subjects[i] = s; else state.subjects.push(s);
    if (notify) emit();
    return s;
  }
  async function setPref(key, value, notify = true) {
    await db.put('prefs', { key, value });
    state.prefs[key] = value;
    if (notify) emit();
  }

  /** บันทึกร่างงานหลายชิ้นพร้อมกัน — กันซ้ำด้วย draft_key (กดบันทึกสองทีต้องไม่ได้งานสองชุด) */
  // 0.53.68 กดบันทึกสองทีติดกัน: สองรอบผ่านด่านเช็กก่อน await พร้อมกัน → จำ draft_key ที่กำลังบันทึกไว้ด้วย
  const savingDrafts = new Set();
  async function addTasks(drafts) {
    const saved = [];
    for (const d of drafts) {
      const k = d.draft_key;
      if (k && (savingDrafts.has(k) || state.tasks.some(t => t.draft_key === k && isLive(t)))) continue;
      if (k) savingDrafts.add(k);
      try {
        let subject_id = d.subject_id || null;
        if (!subject_id && d.subject_name) subject_id = (await ensureSubject(d.subject_name)).id;
        const t = makeTask({ ...d, subject_id }, iso());
        if (k) t.draft_key = k;
        saved.push(await putTask(t, false));
      } finally { if (k) savingDrafts.delete(k); }
    }
    emit();
    return saved;
  }
  async function ensureSubject(name) {
    const clean = String(name).trim();
    // 0.72.2 ชื่อย่อ/ชื่อเล่น ("คณิต", "ไทย", "Math") = วิชาเดิม ไม่สร้างวิชาซ้ำ (เดิมกด "+ งานฉัน" การ์ดห้อง "คณิต" ได้วิชาใหม่ข้าง "คณิตศาสตร์")
    const key = clean.toLowerCase().replace(/^ภาษา/, '');
    const found = state.subjects.find(s => s.name === clean) || state.subjects.find(s => !s.deleted_at && (s.name.toLowerCase().replace(/^ภาษา/, '') === key || (isEn && trText(s.name).toLowerCase() === key) || (s.aliases || []).some(a => String(a).toLowerCase() === key)));
    if (found) return found;
    const order = state.subjects.length;
    return putSubject({ id: newId('s'), name: clean, aliases: [], color: SUBJECT_COLORS[order % SUBJECT_COLORS.length], order, hidden: false, created_at: iso() }, false);
  }
  async function patchTask(id, patch) {
    const t = state.tasks.find(x => x.id === id);
    if (!t) throw new Error(tr`ไม่พบงาน`);
    return putTask(updateTask(t, patch, iso()));
  }
  const removeTask = id => patchTask(id, { deleted_at: iso() });
  const restoreTask = id => patchTask(id, { deleted_at: null });
  async function purgeTask(id, notify = true) {
    for (const a of attachmentsOf(id)) await removeAttachment(a.id, false);
    await db.del('tasks', id);
    state.tasks = state.tasks.filter(t => t.id !== id);
    if (notify) emit();
  }

  async function putAttachment(value) {
    try { await db.put('attachments', value); }
    catch (error) {
      if (!value.thumbnail || error?.name !== 'QuotaExceededError') throw error;
      delete value.thumbnail;
      await db.put('attachments', value);
    }
    state.attachments.push(value);
    attachmentIndex = null;
  }

  /** 0.53.65 ใส่ภาพย่อให้รูปที่ยังไม่มี (รูปจากเครื่องอื่น/รุ่นเก่า) · เก็บในเครื่องอย่างเดียว ไม่ซิงก์ · ไม่วาดจอใหม่ (รอบหน้าใช้ภาพย่อเอง) */
  async function setThumbnail(id, thumbnail) {
    const a = state.attachments.find(x => x.id === id);
    if (!a || a.kind !== 'image' || a.thumbnail || !a.blob || !(thumbnail instanceof Blob)) return false;
    try { await (db.local ? db.local('attachments', { ...a, thumbnail }) : db.put('attachments', { ...a, thumbnail })); } catch { return false; }
    a.thumbnail = thumbnail;
    return true;
  }

  function attachmentsOf(id) {
    if (!attachmentIndex) {
      attachmentIndex = new Map();
      for (const attachment of state.attachments) {
        const list = attachmentIndex.get(attachment.task_id);
        if (list) list.push(attachment);
        else attachmentIndex.set(attachment.task_id, [attachment]);
      }
    }
    return attachmentIndex.get(id)?.slice() || [];
  }

  async function addAttachment(task_id, { kind, blob = null, thumbnail = null, text = '', mime_type = '', size = 0, page_id = null }) {
    const a = { id: newId('a'), task_id, kind, blob, text, mime_type, size, created_at: iso() };
    if (kind === 'image' && thumbnail) a.thumbnail = thumbnail;
    if (page_id) a.page_id = page_id; // kind 'page' = หน้าในสมุดที่ผูกกับงาน (ภาพย่อสด ๆ ไม่ได้ก๊อปมา)
    await putAttachment(a);
    emit();
    return a;
  }
  /** ผูกหน้าในสมุดเข้าโน้ตของงาน (ผูกซ้ำ = ได้อันเดิม) */
  async function linkPage(task_id, page_id) {
    return state.attachments.find(a => a.task_id === task_id && a.kind === 'page' && a.page_id === page_id)
      || addAttachment(task_id, { kind: 'page', page_id });
  }
  /** หน้าถูกลบ → โน้ตงานที่ผูกหน้านั้นหายตาม */
  async function unlinkPages(ids) {
    for (const a of state.attachments.filter(a => a.kind === 'page' && ids.includes(a.page_id))) await removeAttachment(a.id, false);
  }
  /** 0.56.4 แก้โน้ตที่มีอยู่ (ข้อความ) แทนการเพิ่มการ์ดใหม่ทุกครั้ง */
  async function updateAttachment(id, patch) {
    const i = state.attachments.findIndex(x => x.id === id);
    if (i < 0) return null;
    const a = { ...state.attachments[i], ...patch, updated_at: iso() };
    await db.put('attachments', a);
    state.attachments[i] = a;
    attachmentIndex = null;
    emit();
    return a;
  }
  /** คืนโน้ตที่ลบ (ทั้งไฟล์รูป) ให้ผู้เรียกเก็บไว้กด "เลิกทำ" */
  async function removeAttachment(id, notify = true) {
    const gone = state.attachments.find(a => a.id === id) || null;
    await db.del('attachments', id);
    state.attachments = state.attachments.filter(a => a.id !== id);
    attachmentIndex = null;
    if (notify) emit();
    return gone;
  }
  /** 0.57.13 เลิกทำหลังลบโน้ต/รูป: ใส่แถวเดิมกลับ (id + เวลาเดิม = อยู่ที่เดิม) · ซิงก์ลบไฟล์บนคลาวด์ไปแล้วก็อัปขึ้นใหม่เอง */
  async function restoreAttachment(a) {
    if (!a || state.attachments.some(x => x.id === a.id)) return false;
    await putAttachment({ ...a, updated_at: iso() });
    emit();
    return true;
  }

  /* ---------- สมุดจด (0.10): สมุด 1 เล่ม = หลายหน้า · หน้าเก็บเส้นปากกา/ข้อความ/รูปเป็นหน่วยหน้ากระดาษ ---------- */
  const pagesOf = book_id => state.pages.filter(p => p.book_id === book_id).sort((a, b) => a.order - b.order);
  async function putBook(b, notify = true) {
    await db.put('books', b);
    const i = state.books.findIndex(x => x.id === b.id);
    if (i >= 0) state.books[i] = b; else state.books.push(b);
    if (notify) emit();
    return b;
  }
  /** สมุดใหม่ · cover = มีหน้าปก+สารบัญเป็นหน้าแรก (เปิดครั้งแรกเจอหน้าปก) แล้วตามด้วยหน้าเขียน 1 หน้า */
  async function addBook({ title, color = SUBJECT_COLORS[state.books.length % SUBJECT_COLORS.length], paper = 'lined', subject_id = null, cover = false }) {
    const b = { id: newId('b'), title: String(title || '').trim() || tr`สมุดจด`, color, paper, subject_id, created_at: iso(), updated_at: iso(), last_page: null };
    const pages = cover ? [{ ...blankPage(b.id, 0, 'blank', iso()), cover: true }, blankPage(b.id, 1, paper, iso())] : [blankPage(b.id, 0, paper, iso())];
    b.last_page = pages[0].id;
    for (const p of pages) { await db.put('pages', p); state.pages.push(p); }
    return putBook(b);
  }
  const updateBook = (id, patch) => putBook({ ...state.books.find(b => b.id === id), ...patch, updated_at: iso() });
  async function deleteBook(id) {
    await unlinkPages(pagesOf(id).map(p => p.id));
    for (const p of pagesOf(id)) await deleteStoredPage(p.id);
    await db.del('books', id);
    state.books = state.books.filter(b => b.id !== id);
    emit();
  }
  /** บันทึกหน้า — ระหว่างเขียนไม่ต้องวาดทั้งแอปใหม่ (notify=false) แจ้งทีเดียวตอนออกจากหน้าเขียน */
  async function savePage(p, notify = true, displayed = null) {
    const v = await withPage(p.id, async () => {
      const stored = state.pages.find(x => x.id === p.id);
      const { body_base, head_base, body_revision, need_body, ...head } = p;
      const metadata = mergePageHead(displayed, head, stored);
      const body = displayed && stored ? mergePageBody(displayed, p, stored) : pageBody(p);
      const page = { ...metadata, ...body, updated_at: iso() };
      if (stored) page.head_base = stored.head_base || pageHead(stored);
      if (stored?.need_body) page.need_body = true;
      if (stored?.body_revision) page.body_revision = stored.body_revision;
      if (stored?.body_base) page.body_base = stored.body_base;
      else if (stored) page.body_base = pageBody(stored);
      await db.put('pages', page);
      const i = state.pages.findIndex(x => x.id === p.id);
      if (i >= 0) state.pages[i] = page; else state.pages.push(page);
      return page;
    });
    const b = state.books.find(x => x.id === v.book_id);
    if (b) { b.updated_at = v.updated_at; await db.put('books', b); }
    if (notify) emit();
    return v;
  }
  /** เพิ่มหน้าต่อจากหน้า after (ไม่ระบุ = ท้ายเล่ม) — กระดาษแบบเดียวกับหน้าก่อนหน้า */
  async function addPage(book_id, after = null) {
    const list = pagesOf(book_id), at = after ? list.findIndex(p => p.id === after) + 1 : list.length;
    const prev = list[at - 1], book = state.books.find(b => b.id === book_id);
    for (const p of list.slice(at)) await moveStoredPage(p.id, p.order + 1);
    const p = blankPage(book_id, at, (!prev?.cover && prev?.paper) || book?.paper || 'lined', iso());
    await db.put('pages', p); state.pages.push(p);
    return p;
  }
  /** ทำสำเนาหน้า (วางต่อจากหน้าเดิม) */
  async function duplicatePage(id) {
    const src = state.pages.find(x => x.id === id);
    if (!src) return null;
    const p = await addPage(src.book_id, id);
    return savePage({ ...p, paper: src.cover ? (state.books.find(b => b.id === src.book_id)?.paper || 'lined') : src.paper, strokes: src.strokes.slice(), texts: src.texts.map(t => ({ ...t })), imgs: src.imgs.map(i => ({ ...i })), shapes: (src.shapes || []).map(o => ({ ...o })), lines: (src.lines || []).map(l => ({ ...l })) }, false);
  }
  function moveStoredPage(id, order) {
    return withPage(id, async () => {
      const current = state.pages.find(p => p.id === id);
      if (!current) return;
      const updated = { ...current, order, updated_at: iso(), head_base: current.head_base || pageHead(current) };
      if (!updated.body_base && !current.need_body) updated.body_base = pageBody(current);
      await db.put('pages', updated);
      state.pages[state.pages.indexOf(current)] = updated;
    });
  }
  function deleteStoredPage(id) {
    return withPage(id, async () => {
      await db.del('pages', id);
      state.pages = state.pages.filter(p => p.id !== id);
    });
  }
  async function removePage(id) {
    const p = state.pages.find(x => x.id === id);
    if (!p) return;
    await unlinkPages([id]);
    await deleteStoredPage(id);
    for (const [i, x] of pagesOf(p.book_id).entries()) if (x.order !== i) await moveStoredPage(x.id, i);
  }

  const updateSubject = (id, patch) => putSubject({ ...state.subjects.find(s => s.id === id), ...patch });
  /** ลบวิชา — งานที่ผูกอยู่ไม่หาย แค่กลายเป็น "ไม่ระบุวิชา" (หน้าจอถามยืนยันก่อนเรียก) */
  async function deleteSubject(id) {
    for (const t of state.tasks.filter(t => t.subject_id === id)) await putTask(updateTask(t, { subject_id: null }, iso()), false);
    await db.del('subjects', id);
    state.subjects = state.subjects.filter(s => s.id !== id);
    emit();
  }

  /** 0.99.25 เลิกทำหลังลบวิชา: ใส่ตัวเดิมกลับทั้งแถว (id ชื่อย่อ สี ลำดับ) */
  const restoreSubject = s => putSubject({ ...s });

  /** ส่งออกทุกอย่างเป็น JSON (รูปไม่รวม — บอกผู้ใช้ตรง ๆ) */
  function exportJSON() {
    const { slip_bg, ...prefs } = state.prefs; // รูปพื้นหลังการ์ด (Blob) อยู่ในเครื่องเท่านั้น ใส่ใน JSON ไม่ได้
    return JSON.stringify({
      app: 'SABAii.com', version: 1, exported_at: iso(),
      tasks: state.tasks, subjects: state.subjects, prefs,
      notes: state.attachments.filter(a => a.kind === 'text' || a.kind === 'page').map(({ blob, ...a }) => a),
      books: state.books, pages: state.pages.map(({ body_base, head_base, body_revision, back, ...p }) => ({ ...p, imgs: [] })),
    }, null, 2);
  }

  /** งานตัวอย่างให้ลองใช้ — ติดป้าย "ตัวอย่าง" ทุกชิ้น และลบทิ้งได้ทั้งหมดในครั้งเดียว */
  async function addSamples() {
    const day = n => { const d = new Date(now()); d.setDate(d.getDate() + n); return toYMD(d); };
    const sid = name => state.subjects.find(x => x.name === name)?.id || null;
    const rows = [
      [tr`แบบฝึกหัดบทที่ 3 ข้อ 1–12`, 'ฟิสิกส์', 'homework', day(1), '08:00', tr`ครูบอกทำแค่ข้อคี่ ส่งในห้อง`],
      [tr`ใบงานลำดับเลขคณิต`, 'คณิตศาสตร์', 'homework', day(4), null, ''],
      [tr`ท่องศัพท์ Unit 5 (20 คำ)`, 'ภาษาอังกฤษ', 'homework', day(2), null, ''],
      [tr`สอบย่อยไฟฟ้า`, 'ฟิสิกส์', 'exam', day(3), '10:00', tr`ห้อง 412 · บทที่ 2–3`],
      [tr`สรุปเรื่องขุนช้างขุนแผน 1 หน้า`, 'ภาษาไทย', 'homework', day(8), null, ''],
      [tr`รายงานกลุ่มระบบหายใจ`, 'ชีววิทยา', 'project', day(10), '16:00', ''],
    ];
    const saved = [];
    for (const [title, subj, type, due_date, due_time, note] of rows) {
      const t = makeTask({ title, subject_id: sid(subj), type, due_date, due_time, source: 'sample' }, iso());
      if (type === 'exam') t.place = '412';
      await putTask(t, false);
      if (note) await putAttachment({ id: newId('a'), task_id: t.id, kind: 'text', blob: null, text: note, mime_type: '', size: 0, created_at: iso() });
      saved.push(t);
    }
    emit();
    return saved;
  }
  async function removeSamples() {
    const ids = state.tasks.filter(t => t.source === 'sample').map(t => t.id);
    for (const id of ids) await purgeTask(id, false);
    emit();
    return ids.length;
  }

  /** กู้คืนจากไฟล์สำรองของ SABAii เอง — งานที่มีอยู่แล้ว (id เดียวกัน) ข้ามไป ไม่เขียนทับ
   *  0.91 งานที่ลบไปแล้ว = เอากลับมา (เดิมนับว่า "มีอยู่แล้ว" เลยไม่กลับ) · ใช้ตัวในเครื่องที่ใหม่กว่า */
  async function restoreBackup(raw) {
    let data;
    try { data = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { throw new Error(tr`ไฟล์นี้ไม่ใช่ไฟล์สำรองของ SABAii`); }
    if (data?.app !== 'SABAii.com' || !Array.isArray(data.tasks)) throw new Error(tr`ไฟล์นี้ไม่ใช่ไฟล์สำรองของ SABAii`);
    let added = 0, skipped = 0;
    const back = async (table, v) => { await (db.restore ? db.restore(table, v) : db.put(table, v)); state[table].push(v); }; // 0.91 คงเวลาแก้เดิมไว้ ของใหม่กว่าบนคลาวด์ไม่โดนทับ
    for (const sj of data.subjects || []) if (sj?.id && sj.name && !state.subjects.some(x => x.id === sj.id)) await back('subjects', sj);
    for (const t of data.tasks) {
      const here = t?.id && state.tasks.find(x => x.id === t.id);
      if (t?.deleted_at) { if (t.id && t.title && !here) await back('tasks', t); continue; } // ลบไว้ตั้งแต่ก่อนสำรอง = ยังลบอยู่
      if (!t?.id || !t.title || (here && isLive(here))) { skipped++; continue; }
      if (here) await putTask(updateTask(here, { deleted_at: null }, iso()), false); else await back('tasks', t);
      added++;
    }
    for (const n of data.notes || []) if (n?.id && n.task_id && !state.attachments.some(a => a.id === n.id)) { await back('attachments', n); attachmentIndex = null; }
    for (const b of data.books || []) if (b?.id && !state.books.some(x => x.id === b.id)) await back('books', b);
    for (const p of data.pages || []) if (p?.id && p.book_id && Array.isArray(p.strokes) && !state.pages.some(x => x.id === p.id)) {
      // 0.91 จุดเทียบ = ตัวในไฟล์สำรอง → หน้านี้ยังอยู่บนคลาวด์และใหม่กว่า ก็ใช้ของคลาวด์ (เดิมของเก่าในไฟล์ทับ) · ที่เขียนต่อหลังกู้ยังรวมไปด้วย
      const v = { texts: [], imgs: [], ...p }, page = { ...v, back: true, body_base: pageBody(v), head_base: pageHead(v) }; await db.put('pages', page); state.pages.push(page);
    }
    emit();
    return { added, skipped };
  }

  /** 0.91 หน้าที่กู้จากไฟล์สำรอง แต่เลขหน้าเดิมถูกลบไปแล้วบนคลาวด์ (ใช้ซ้ำไม่ได้) → ออกเลขหน้าใหม่ สมุดกับโน้ตของงานชี้ตามมา */
  async function renewPage(id) {
    const old = state.pages.find(p => p.id === id); if (!old) return null;
    const { back, body_base, head_base, body_revision, need_body, ...rest } = old, page = { ...rest, id: pid('p'), updated_at: iso() };
    await db.put('pages', page); state.pages.push(page);
    for (const a of state.attachments.filter(a => a.kind === 'page' && a.page_id === id)) await updateAttachment(a.id, { page_id: page.id });
    const b = state.books.find(b => b.id === page.book_id); if (b?.last_page === id) await putBook({ ...b, last_page: page.id }, false);
    return page;
  }

  /** ระบบซิงก์เขียนลงเครื่องเองแล้ว (ไม่ผ่านที่นี่ จะได้ไม่วนกลับไปเข้าคิวส่ง) — อัปเดตสถานะในหน่วยความจำแล้วแจ้งจอครั้งเดียว */
  function applyRemote(changes, notify = changes.length > 0) {
    if (changes.length) writes++;
    for (const { store: name, key, value } of changes) {
      if (name === 'prefs') { if (value) state.prefs[key] = value.value; else delete state.prefs[key]; continue; }
      const list = state[name], i = list.findIndex(x => x.id === key);
      if (value) { if (i >= 0) list[i] = value; else list.push(value); } else if (i >= 0) list.splice(i, 1);
      if (name === 'attachments') attachmentIndex = null;
    }
    if (notify) emit();
  }

  return {
    state, load, reload, applyRemote, withPage, subscribe: fn => (listeners.add(fn), () => listeners.delete(fn)),
    addTasks, patchTask, removeTask, restoreTask, purgeTask,
    addAttachment, updateAttachment, removeAttachment, restoreAttachment, linkPage, attachmentsOf, setThumbnail,
    ensureSubject, updateSubject, deleteSubject, restoreSubject,
    addBook, updateBook, deleteBook, pagesOf, savePage, addPage, duplicatePage, removePage, renewPage, setPref, exportJSON, restoreBackup, addSamples, removeSamples,
    subjectsById: () => Object.fromEntries(state.subjects.map(s => [s.id, s])),
  };
}
