// ข้อความแจ้งเตือนรายวิชา (0.16) + รายงาน (0.22 ปุ่มนาฬิกา) — ฟังก์ชันล้วน (เทสต์ใน Node: tests/push.test.mjs · ใช้ใน Edge Function index.ts)
// row = แถวจาก push_due(): { slot: id วิชา | '_none', subject: ชื่อวิชา | null, tasks: [{ title, type, time, days }] }
//   days = วันกำหนดส่ง − วันนี้ (ติดลบ = เลยกำหนด) · ไม่มีงาน = null (ไม่ส่ง)
const short = s => String(s || '').replace(/^ภาษา/, '');

/** "ส่งพรุ่งนี้" · "สอบอีก 3 วัน" · "เลยกำหนด 2 วัน" */
export function when(t) {
  const d = Number(t.days), exam = t.type === 'exam', verb = exam ? 'สอบ' : 'ส่ง';
  const at = t.time && d >= 0 && d <= 1 ? ` ${String(t.time).slice(0, 5)}` : '';
  if (d < 0) return `เลยกำหนด ${-d} วัน`;
  if (d === 0) return `${verb}วันนี้${at}`;
  if (d === 1) return `${verb}พรุ่งนี้${at}`;
  return `${verb}อีก ${d} วัน`;
}

// อีโมจิประจำวิชา: iOS web push ใส่รูปไม่ได้ → อีโมจิคือสีสันเดียวที่มีบนการ์ด
const EMOJI = [[/คณิต/, '📐'], [/ฟิสิกส์/, '🧲'], [/เคมี/, '🧪'], [/ชีว/, '🧬'], [/ไทย/, '📝'], [/อังกฤษ|english/i, '🔤'],
  [/สังคม|ประวัติ/, '🌏'], [/วิทย/, '🔬'], [/คอม|โปรแกรม/, '💻'], [/ศิลป|ดนตรี/, '🎨']];
export const emojiOf = s => (EMOJI.find(([re]) => re.test(String(s || ''))) || [, '📚'])[1];

// ประโยคชวนเริ่ม: หมุนตามงาน+วันที่ (คงที่ในวันเดียวกัน ไม่ซ้ำทุกวัน) · เน้น "เริ่มนิดเดียว" ให้กดง่าย
const START = ['เริ่มแค่ข้อแรกก่อน ที่เหลือจะง่ายขึ้นเอง', 'ขอแค่ 10 นาที แล้วค่อยว่ากันต่อ', 'ลุยเลย ทำเสร็จแล้วสบายใจ', 'เปิดดูแป๊บเดียว เดี๋ยวก็ติดลม'];
const RESUME = ['ทำไว้แล้วส่วนนึง กลับไปต่อจากเดิมได้เลย', 'อีกนิดเดียว อย่าทิ้งไว้ครึ่งทาง', 'ต่อจากที่ค้างไว้ ไม่ต้องเริ่มใหม่'];
const pick = (list, key) => list[[...String(key)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % list.length];

/** เตือนรายงาน (slot 't:<id>@<เวลา>' จากปุ่มนาฬิกาในหน้าโน้ตงาน): หัวสั้นชวนกด · เนื้อ = ชื่องาน + กำหนด + ประโยคชวนเริ่ม · แตะ = เปิดหน้าโน้ตของงานนั้น */
function composeTask(row) {
  const t = (row.tasks || [])[0];
  if (!t || !t.title) return null;
  const name = row.subject ? short(row.subject) : '', e = emojiOf(row.subject || t.title), doing = t.status === 'doing';
  const d = t.days == null ? null : Number(t.days), exam = t.type === 'exam';
  const head = d == null ? (doing ? 'กลับมาทำต่อกัน' : 'ถึงเวลาที่นัดไว้แล้ว')
    : d < 0 ? 'งานค้างอยู่ ยังทันเก็บ'
    : d === 0 ? (exam ? 'สอบวันนี้ ทบทวนรอบสุดท้าย' : doing ? 'โค้งสุดท้าย ส่งวันนี้' : 'วันนี้ต้องส่งแล้ว')
    : d === 1 ? (exam ? 'พรุ่งนี้สอบ ทบทวนกันหน่อย' : 'พรุ่งนี้ส่ง ทำวันนี้สบายกว่า')
    : doing ? 'กลับมาทำต่อกัน' : 'เริ่มก่อน ได้เปรียบ';
  const title = `${e} ${head}${name ? ` · ${name}` : ''}`;
  const meta = d == null ? '' : ` (${when(t)})`;
  const key = String(row.slot || t.id);
  const body = `${t.title}${meta}\n${doing ? pick(RESUME, key) : pick(START, key)} 👉`;
  return { title, body, tag: `sabaii-task-${t.id}`, url: `#/note/${t.id}` };
}

export function compose(row) {
  if (String(row?.slot || '').startsWith('t:')) return composeTask(row);
  const list = (row?.tasks || []).filter(t => t && t.title);
  if (!list.length) return null;
  const name = row.subject ? short(row.subject) : 'งานไม่มีวิชา';
  const exam = list.find(t => t.type === 'exam' && t.days >= 0);
  const title = list.length === 1
    ? (exam ? `${name} · ${when(exam)}` : `${name} · ${list[0].days < 0 ? 'งานค้าง' : 'มีงานต้องส่ง'}`)
    : `${name} · ค้าง ${list.length} งาน`;
  const lines = list.slice(0, 3).map(t => `${t.title} (${when(t)})`);
  if (list.length > 3) lines.push(`และอีก ${list.length - 3} งาน`);
  const slot = row.slot && row.slot !== '_none' ? row.slot : 'none';
  return { title, body: lines.join('\n'), tag: `sabaii-${slot}`, url: `#/subject/${slot}` };
}

export const TEST_MESSAGE = { title: 'แจ้งเตือนของ SABAii ใช้ได้แล้ว', body: 'ถึงเวลาที่ตั้งไว้ของแต่ละวิชา เราจะเตือนงานที่ยังไม่เสร็จที่นี่', tag: 'sabaii-test', url: '#/me' };
