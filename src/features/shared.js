// ข้อมูลที่ทุกหน้าใช้ร่วมกัน: ที่เก็บข้อมูล · วิชา · ข้อความกำหนดส่ง · ลิงก์รูปโน้ต
import { tr, low, isEn } from '../i18n.js';
import { h, NONE, nameOf } from '../ui/kit.js';
import { toYMD, fromYMD, daysBetween, relDay, DOW_LONG } from '../domain/dates.js';
import { recommend, isLive, isExpired, dueVerb, isDated } from '../domain/tasks.js';

export const app = { store: null, refresh: () => {}, openNotes: () => {} };
export const S = () => app.store.state;
export const today = () => toYMD(new Date());
export const subj = id => S().subjects.find(s => s.id === id) || NONE;
export const task = id => S().tasks.find(t => t.id === id && isLive(t));
/** งานที่ยังต้องทำ เรียงแล้ว · all = รวมงานที่เลยกำหนดเกิน 24 ชม. (ค้นหา/ปฏิทินยังต้องเจอ) */
export const ranked = (all = false) => recommend(all ? S().tasks : S().tasks.filter(t => !isExpired(t)));
export const notesOf = id => app.store.attachmentsOf(id).sort((a, b) => a.created_at.localeCompare(b.created_at));
export const visibleSubjects = () => [...S().subjects].filter(s => !s.hidden).sort((a, b) => a.order - b.order);

/** อังกฤษ: "Due tomorrow 08:00" · "Exam Friday" · "Due next Monday" · กิจกรรมไม่มีคำนำหน้า "Friday" */
const enDay = (pre, n, d, ymd, time) => { const day = n < 2 || n >= 14 ? relDay(ymd, today()) : (n < 7 ? '' : 'Next ') + DOW_LONG[d.getDay()]; return [pre, pre ? low(day) : day, time].filter(Boolean).join(' '); };
/** "ส่งพรุ่งนี้ 08:00" · "สอบจันทร์" · "ส่งศุกร์หน้า" · "เลยกำหนด 3 วัน" · "สอบไปแล้ว 2 วัน" */
export function dueInfo(t) {
  if (!t.due_date) return { text: isDated(t.type) ? tr`ยังไม่กำหนดวัน` : tr`ไม่มีกำหนดส่ง`, urgent: false, n: null };
  const n = daysBetween(today(), t.due_date), d = fromYMD(t.due_date);
  const pre = dueVerb(t.type);
  // 0.50 เลยมาแล้ว = บอกจำนวนวัน ไม่ใช่วันที่ (อ่านแวบเดียวรู้ว่าค้างนานแค่ไหน · แบบเดียวกับแจ้งเตือนบนเครื่อง) · ไม่บอกเวลาแล้ว
  //      สอบที่ผ่านไปแล้วไม่ใช่ "เลยกำหนด" และไม่ต้องแดง
  if (n < 0) return t.type === 'exam' ? { text: tr`สอบไปแล้ว ${-n} วัน`, urgent: false, n }
    : isDated(t.type) ? { text: tr`ผ่านไปแล้ว ${-n} วัน`, urgent: false, n } : { text: tr`เลยกำหนด ${-n} วัน`, urgent: true, n };
  if (isEn) return { text: enDay(pre, n, d, t.due_date, t.due_time), urgent: n <= 1, n };
  const day = n === 0 ? tr`วันนี้` : n === 1 ? tr`พรุ่งนี้`
    : n < 7 ? DOW_LONG[d.getDay()] : n < 14 ? DOW_LONG[d.getDay()] + 'หน้า' : relDay(t.due_date, today());
  return { text: `${pre || (n >= 2 && n < 14 ? 'วัน' : '')}${day}${t.due_time ? ' ' + t.due_time : ''}`, urgent: n <= 1, n };
}
export const dueLine = t => { const d = dueInfo(t); return [d.urgent ? h('em', d.text) : d.text, t.est_min ? tr` · ~${t.est_min} นาที` : '']; };
export const fullTitle = t => { const n = nameOf(subj(t.subject_id)); return (n ? n + ' · ' : '') + t.title; };

/** ลิงก์รูปของโน้ต (เก็บไว้ใช้ซ้ำ · คืนหน่วยความจำเมื่อโน้ตถูกลบ) */
const urls = new Map();
export function urlOf(a, preview = false) {
  const key = preview && a.thumbnail instanceof Blob ? 'thumbnail' : 'blob';
  if (!a[key]) return '';
  const id = a.id + ':' + key;
  const current = urls.get(id);
  if (current?.blob === a[key]) return current.url;
  if (current) URL.revokeObjectURL(current.url);
  const url = URL.createObjectURL(a[key]);
  urls.set(id, { attachment: a.id, blob: a[key], key, url });
  return url;
}
export function gcUrls() {
  if (!urls.size) return;
  const live = new Map(S().attachments.map(a => [a.id, a]));
  for (const [id, entry] of urls) if (live.get(entry.attachment)?.[entry.key] !== entry.blob) {
    URL.revokeObjectURL(entry.url);
    urls.delete(id);
  }
}

/** คลังโน้ต: เปิดให้ทุกคนแล้ว (0.43 · เจ้าของ: "เปลี่ยนเปิดทุกคนเลย") · ยังเป็นฟังก์ชันไว้ ถ้าต้องปิดชั่วคราวแก้ที่เดียว */
export const libOn = () => true;
