// 0.99.48 การ์ดของห้องที่เลยวันแล้ว (เจ้าของ: "เมื่อวานสอบไปแล้ว อันไหนที่เลยกำหนดแล้วทำยังไง") · ไม่ลบ ไม่แก้ข้อมูลของห้อง แค่เลือกว่าโชว์ที่ไหน
import { daysBetween, toYMD } from './dates.js';
import { EXAM_WORDS } from './thai-parse.js';

// 0.99.99 ชื่อมีคำว่า "สอบ" แต่มีของต้องส่ง/จ่าย (ส่งแก้สอบ · การบ้านเตรียมสอบ · ค่าสอบ · โครงงาน final) = งาน ไม่ใช่การสอบ · ไม่แน่ใจ = นับเป็นงาน (โชว์ค้างไว้ดีกว่าหาย)
const HAND_IN = /ส่ง(?!ท้าย)|การบ้าน|ใบงาน|แบบฝึก|รายงาน|โครงงาน|ชิ้นงาน|ชีท|ชีต|สมุด|สรุป|ค่าสอบ|สมัครสอบ|แก้สอบ|\b(homework|worksheet|assignment|report|project|essay|draft|submit)\b/i;
/** การ์ดที่เป็นการสอบจริง (การ์ดห้องไม่มีประเภทงาน ดูจากคำในชื่อ) */
export const isExamCard = title => EXAM_WORDS.test(title || '') && !HAND_IN.test(title || '');
/** สอบที่พ้นวันสอบแล้ว = ไม่มีอะไรต้องส่ง */
export const examPassed = (c, today) => c.kind !== 'event' && !!c.due_date && daysBetween(today, c.due_date) < 0 && isExamCard(c.title);
/** 0.99.99 "งานก่อนคุณเข้าห้อง" = วันส่งผ่านไปแล้วตั้งแต่ก่อนวันที่ฉันเข้า · เข้าทันก่อนวันส่งแล้วลืม = งานค้างของฉัน (เดิมดูแค่ว่าโพสต์ก่อนฉันเข้า เลยถูกพับหายไป) */
export const dueBeforeJoin = (c, today, joinedAt) => !!joinedAt && !!c.due_date && !!c.created_at && daysBetween(today, c.due_date) < 0
  && c.due_date < toYMD(new Date(joinedAt)) && Date.parse(c.created_at) < Date.parse(joinedAt);
/** ออกจากฟีด สตอรี่ และเลขแดง: สอบ/นัด = พ้นวันนั้น · งานที่ยังไม่ส่ง = เลยกำหนดครบ 24 ชม. นับจากสิ้นวันส่ง (เท่ากับ isExpired ของงานฉัน)
 *  doing = ฉันกำลังทำอยู่ ยังไม่เอาออก */
export function offFeed(c, today, doing = c.status === 'doing') {
  if (!c.due_date) return false;
  const n = daysBetween(today, c.due_date);
  return n < 0 && (c.kind === 'event' || examPassed(c, today) || (n < -1 && !doing));
}
