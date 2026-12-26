// 0.99.46 การ์ดของห้องที่เลยวันแล้ว (เจ้าของ: "เมื่อวานสอบไปแล้ว อันไหนที่เลยกำหนดแล้วทำยังไง") · ไม่ลบ ไม่แก้ข้อมูลของห้อง แค่เลือกว่าโชว์ที่ไหน
import { daysBetween } from './dates.js';
import { EXAM_WORDS } from './thai-parse.js';

/** สอบที่พ้นวันสอบแล้ว = ไม่มีอะไรต้องส่ง (การ์ดห้องไม่มีประเภทงาน ดูจากคำในชื่อ) */
export const examPassed = (c, today) => c.kind !== 'event' && !!c.due_date && daysBetween(today, c.due_date) < 0 && EXAM_WORDS.test(c.title || '');
/** ออกจากฟีด สตอรี่ และเลขแดง: สอบ/นัด = พ้นวันนั้น · งานที่ยังไม่ส่ง = เลยกำหนดครบ 24 ชม. นับจากสิ้นวันส่ง (เท่ากับ isExpired ของงานฉัน)
 *  doing = ฉันกำลังทำอยู่ ยังไม่เอาออก */
export function offFeed(c, today, doing = c.status === 'doing') {
  if (!c.due_date) return false;
  const n = daysBetween(today, c.due_date);
  return n < 0 && (c.kind === 'event' || examPassed(c, today) || (n < -1 && !doing));
}
