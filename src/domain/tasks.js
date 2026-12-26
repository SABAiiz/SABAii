// กฎของงานล้วน ๆ (ไม่แตะ DOM ไม่แตะฐานข้อมูล) — เทสต์ด้วย node ได้ตรง ๆ
import { tr } from '../i18n.js';
import { dueSortKey, daysBetween, addDaysYMD, fromYMD } from './dates.js';

/** 0.99.27 เวลา "เตือนก่อนส่ง": หนึ่งทุ่มของวันก่อนส่ง · เลยไปแล้ว = 7 โมงเช้าวันส่ง · เลยทั้งคู่/ไม่มีวันส่ง = null */
export function remindBefore(due, now = new Date()) {
  if (!due) return null;
  const eve = fromYMD(addDaysYMD(due, -1)); eve.setHours(19, 0, 0, 0);
  const morn = fromYMD(due); morn.setHours(7, 0, 0, 0);
  const at = [eve, morn].find(d => d > now);
  return at ? at.toISOString() : null;
}

export const TYPES = {
  homework: tr`การบ้าน`,
  exam: tr`สอบ`,
  project: tr`งานกลุ่ม/โครงงาน`,
  activity: tr`กิจกรรม`,
  reminder: tr`เตือนความจำ`,
};
/** 0.72 ชิปเลือกประเภทตอนจด/ตั้งเตือน (เจ้าของ: "แยกประเภท เช่น ตั้งเตือนสอบ กิจกรรม หรือเตือนอื่นๆ") · งานกลุ่มยังเลือกได้ในหน้าแก้ไข */
export const QUICK_TYPES = [['homework', tr`การบ้าน`], ['exam', tr`สอบ`], ['activity', tr`กิจกรรม`], ['reminder', tr`เตือนอื่นๆ`]];
/** คำหน้าวัน: การบ้าน/งานกลุ่ม = "ส่ง" · สอบ = "สอบ" · กิจกรรม/เตือน = ไม่มีคำ ("พรุ่งนี้ 16:00") */
export const dueVerb = type => type === 'exam' ? tr`สอบ` : type === 'activity' || type === 'reminder' ? '' : tr`ส่ง`;
/** ประเภทที่ "ผ่านไปแล้ว" ไม่ใช่ "เลยกำหนด" (ไม่ต้องแดง ไม่ต้องตามส่ง) */
export const isDated = type => type === 'exam' || type === 'activity' || type === 'reminder';
export const STATUS = { todo: tr`ยังไม่เริ่ม`, doing: tr`กำลังทำ`, done: tr`เสร็จแล้ว` };

let seq = 0;
export function newId(prefix = 't') {
  seq = (seq + 1) % 1e6;
  const rnd = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}${seq.toString(36)}${rnd}`;
}

/** 0.91 ชื่องานยาวเกินช่อง → [ชื่อ, ส่วนที่เกิน] (ส่วนที่เกินไปอยู่ในรายละเอียด เดิมถูกตัดทิ้งเงียบ ๆ) · ตัดที่เว้นวรรคก่อน ไม่ตัดกลางสระ/วรรณยุกต์ */
export function splitTitle(text, max = 200) {
  const t = String(text || '').trim(); if (t.length <= max) return [t, ''];
  let at = t.lastIndexOf(' ', max); if (at < max * .6) for (at = max; at > 1 && /[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E\uDC00-\uDFFF]/.test(t[at]); at--);
  return [t.slice(0, at).trim(), t.slice(at).trim()];
}

/** สร้างงานใหม่ — ช่องที่ไม่รู้ปล่อยว่าง ไม่เดาให้ */
export function makeTask(input, nowISO = new Date().toISOString()) {
  const [title, more] = splitTitle(input.title);
  if (!title) throw new Error(tr`ต้องมีชื่องาน`);
  return {
    id: input.id || newId('t'),
    title,
    subject_id: input.subject_id || null,
    description: [more, String(input.description || '')].filter(Boolean).join('\n').slice(0, 2000),
    type: TYPES[input.type] ? input.type : 'homework',
    due_date: input.due_date || null,
    due_time: input.due_time || null,
    end_time: input.end_time || null,
    place: input.place || '',
    status: STATUS[input.status] ? input.status : 'todo',
    est_min: Number.isFinite(input.est_min) ? input.est_min : null,
    source: input.source || 'manual',
    created_at: nowISO,
    updated_at: nowISO,
    completed_at: null,
    deleted_at: null,
  };
}

export function updateTask(task, patch, nowISO = new Date().toISOString()) {
  const next = { ...task, ...patch, updated_at: nowISO };
  if (patch.status === 'done' && task.status !== 'done') next.completed_at = patch.completed_at || nowISO; // 0.99.25 เลิกทำ = ได้เวลาส่งเดิมคืน (เดิมกลายเป็นเวลาที่กด งานตรงเวลาถูกนับว่าช้า)
  if (patch.status && patch.status !== 'done') next.completed_at = null;
  // 0.99.27 เวลาเตือนที่แอปตั้งให้ (remind_auto) ขยับตามวันส่ง · เวลาที่ผู้ใช้ตั้งเองไม่แตะ
  if (next.remind_auto && 'due_date' in patch && patch.due_date !== task.due_date) next.remind_at = remindBefore(next.due_date, new Date(nowISO));
  return next;
}

export const isLive = t => !t.deleted_at;
/** 0.99.68 งานที่ลบเก็บไว้กี่วันก่อนลบจริง (store.load) */
export const TRASH_DAYS = 30;
/** งานที่ลบแล้วยังกู้คืนได้ ลบล่าสุดก่อน → [{ t, left: เหลืออีกกี่วัน }]
 *  ไม่รวม: งานที่มีตัวใหม่แทนแล้ว (draft_key เดียวกัน กู้มา = ซ้ำ) · การ์ดโน้ตเปล่าที่แอปเก็บทิ้งเอง */
export function trashOf(tasks, hasNotes = () => true, now = Date.now()) {
  const live = new Set(tasks.filter(t => isLive(t) && t.draft_key).map(t => t.draft_key));
  return tasks.filter(t => t.deleted_at && !live.has(t.draft_key) && !(String(t.draft_key || '').startsWith('note-') && !hasNotes(t.id)))
    .map(t => ({ t, left: Math.ceil(TRASH_DAYS - (now - Date.parse(t.deleted_at)) / 86400000) })).filter(x => x.left > 0)
    .sort((a, b) => String(b.t.deleted_at).localeCompare(String(a.t.deleted_at)));
}
export const isOpen = t => isLive(t) && t.status !== 'done';

/** 0.99.25 เลยกำหนดเกิน 24 ชม. = ออกจากรายการเอง (เจ้าของสั่ง) · ไม่ลบ ไม่แก้ข้อมูล: อยู่ในคลัง › เลยกำหนด เลื่อนวันแล้วกลับมาเอง
 *  ไม่ระบุเวลา = นับจากสิ้นวันนั้น · ปักหมุดไว้หรือกำลังทำอยู่ = ผู้ใช้ตั้งใจเก็บ ไม่เอาออก */
export const LATE_KEEP_MS = 24 * 60 * 60 * 1000;
export const isExpired = (t, now = Date.now()) => isOpen(t) && !!t.due_date && !t.pinned_at && t.status !== 'doing' && now - dueSortKey(t) > LATE_KEEP_MS;

/**
 * ลำดับ "งานแนะนำวันนี้": เลยกำหนด → ใกล้กำหนดก่อน → ไม่มีกำหนดอยู่ท้าย
 * งานที่ผู้ใช้ปักหมุดเอง (pinned) อยู่บนสุดตามลำดับที่ปักไว้ — ลำดับที่เลือกเองต้องไม่หาย (สเปก 2.3)
 */
export function recommend(tasks) {
  const open = tasks.filter(isOpen);
  const pinned = open.filter(t => t.pinned_at).sort((a, b) => a.pinned_at.localeCompare(b.pinned_at));
  const rest = open.filter(t => !t.pinned_at).sort((a, b) =>
    (dueSortKey(a) - dueSortKey(b)) ||
    ((b.status === 'doing') - (a.status === 'doing')) ||
    a.created_at.localeCompare(b.created_at));
  return pinned.concat(rest);
}

export const FILTERS = {
  all: { label: tr`ทั้งหมด`, test: t => isOpen(t) },
  today: { label: tr`วันนี้`, test: (t, today) => isOpen(t) && t.due_date && daysBetween(today, t.due_date) <= 0 },
  doing: { label: tr`กำลังทำ`, test: t => isOpen(t) && t.status === 'doing' },
  soon: { label: tr`ใกล้กำหนด`, test: (t, today) => isOpen(t) && t.due_date && daysBetween(today, t.due_date) <= 3 },
  done: { label: tr`เสร็จแล้ว`, test: t => isLive(t) && t.status === 'done' },
};

export function applyFilter(tasks, key, today) {
  const f = FILTERS[key] || FILTERS.all;
  const list = tasks.filter(t => f.test(t, today));
  if (key === 'done') return list.sort((a, b) => (b.completed_at || '').localeCompare(a.completed_at || ''));
  return recommend(list);
}

/** 0.53.68 หมวดตามวันส่ง: "สัปดาห์นี้" = ถึงอาทิตย์นี้ (สัปดาห์เริ่มจันทร์) — ไม่ใช่ 7 วัน (วันศุกร์จะกินไปถึงพฤหัสหน้า) */
export function dueGroup(due, today) {
  const n = daysBetween(today, due);
  if (n < 0) return 'late';
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  return n < 7 - (fromYMD(today).getDay() + 6) % 7 ? 'week' : 'later';
}

/** ค้นหาจากชื่อวิชา ชื่องาน รายละเอียด — ไม่สนตัวพิมพ์เล็กใหญ่ ช่องว่างหลายคำต้องเจอครบทุกคำ */
export function search(tasks, q, subjectsById = {}) {
  const words = String(q || '').toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return tasks;
  return tasks.filter(t => {
    const hay = `${t.title} ${t.description} ${subjectsById[t.subject_id]?.name || ''}`.toLowerCase();
    return words.every(w => hay.includes(w));
  });
}

/** ตัวเลขสรุปของหน้า "ฉัน" — นับจากงานจริงเท่านั้น */
export function summary(tasks, today) {
  const live = tasks.filter(isLive);
  return {
    total: live.length,
    open: live.filter(t => t.status !== 'done').length,
    done: live.filter(t => t.status === 'done').length,
    soon: live.filter(t => t.status !== 'done' && t.due_date && daysBetween(today, t.due_date) <= 3).length,
  };
}

/** รายการต่อวัน สำหรับปฏิทิน: { 'YYYY-MM-DD': { task: n, exam: n, done: n } } */
export function dayMarks(tasks) {
  const out = {};
  for (const t of tasks.filter(isLive)) {
    if (!t.due_date) continue;
    const m = out[t.due_date] || (out[t.due_date] = { task: 0, exam: 0, done: 0 });
    if (t.status === 'done') m.done++;
    else if (t.type === 'exam') m.exam++;
    else m.task++;
  }
  return out;
}

/** สอบครั้งถัดไปที่ยังไม่ผ่าน */
export function nextExam(tasks, today) {
  return recommend(tasks.filter(t => t.type === 'exam' && t.due_date && daysBetween(today, t.due_date) >= 0))[0] || null;
}

/** วันต่อเนื่องที่ทำงานเสร็จอย่างน้อย 1 งาน · doneDays = Set ของ 'YYYY-MM-DD' (วันนี้ยังไม่มีก็ยังไม่ขาด — นับจากเมื่อวาน) */
export function streakOf(doneDays, today) {
  let d = doneDays.has(today) ? today : addDaysYMD(today, -1), n = 0;
  while (doneDays.has(d)) { n++; d = addDaysYMD(d, -1); }
  return n;
}

/** วินาทีที่ทำงานจริง (โหมดลงมือทำ) — ไม่นับช่วงที่กดพัก · งานเสร็จแล้วใช้ค่าที่จดไว้ตอนกดเสร็จ */
export function focusElapsed(t, now = Date.now()) {
  if (t.status === 'done' && Number.isFinite(t.spent_sec)) return t.spent_sec;
  if (!t.started_at) return 0;
  const end = t.paused_at ? Date.parse(t.paused_at) : now;
  return Math.max(0, Math.floor((end - Date.parse(t.started_at) - (t.paused_ms || 0)) / 1000));
}
/** เวลาที่คนทั่วไปอ่านออกทันที: ไม่ถึงนาที = "45 วินาที" · ไม่ถึงชั่วโมง = "12:05" (เห็นวินาทีเดิน) · ชั่วโมงขึ้นไป = "1 ชม. 20 นาที" */
export function durText(sec) {
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
  if (h) return m ? tr`${h} ชม. ${m} นาที` : tr`${h} ชม.`;
  if (m) return `${m}:${String(s).padStart(2, '0')}`;
  return tr`${s} วินาที`;
}
/** เวลาแบบไม่มีวินาที (ตั้งไว้ / ใช้เวลา): "25 นาที" · "1 ชม. 30 นาที" */
export function minText(sec) {
  const min = Math.max(1, Math.round(sec / 60)), h = Math.floor(min / 60), m = min % 60;
  return h ? (m ? tr`${h} ชม. ${m} นาที` : tr`${h} ชม.`) : tr`${m} นาที`;
}
/** น่าจะลืมกดหยุด: ทำไปเกิน 2 เท่าของเวลาที่ตั้ง (อย่างน้อยเลยมา 30 นาที) */
export const forgotTimer = (sec, plan) => sec >= Math.max(plan * 2, plan + 30 * 60);
/** เวลาที่ตั้งไว้ต่องาน (วินาที) — ไม่ได้ระบุเวลาทำ = 25 นาที */
export const focusPlan = t => (Number.isFinite(t.est_min) && t.est_min > 0 ? t.est_min : 25) * 60;

/* ---------- 0.57.18 ลำดับที่ผู้ใช้จัดเองในคลัง (กดค้างแล้วลาก) ---------- */
/** ids = ลำดับปกติ (ตามวันส่ง) · manual = ลำดับที่จัดไว้ · งานที่ยังไม่เคยจัด (เพิ่งเพิ่ม) แทรกต่อจากงานที่อยู่ก่อนหน้ามันในลำดับปกติ */
export function applyOrder(ids, manual) {
  const all = new Set(ids), out = Array.isArray(manual) ? [...new Set(manual)].filter(id => all.has(id)) : [];
  if (!out.length) return ids;
  const placed = new Set(out);
  ids.forEach((id, i) => { if (placed.has(id)) return; out.splice(i ? out.indexOf(ids[i - 1]) + 1 : 0, 0, id); placed.add(id); });
  return out;
}
/** จัดเฉพาะที่เห็นอยู่ (กรองวิชา/ค้นหา) แล้วใส่กลับลำดับเต็ม: งานที่มองไม่เห็นไม่ขยับ */
export function mergeOrder(full, visible) {
  const all = new Set(full), q = visible.filter(id => all.has(id)), seen = new Set(q);
  return full.map(id => seen.has(id) ? q.shift() : id);
}
export function moveId(ids, id, to) {
  if (!ids.includes(id)) return ids;
  const out = ids.filter(x => x !== id);
  out.splice(Math.max(0, Math.min(out.length, to)), 0, id);
  return out;
}
