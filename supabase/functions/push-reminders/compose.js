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

// 0.22.9 การ์ดแจ้งเตือน ≤ 2 บรรทัด (เจ้าของ: "บรรทัดเยอะไป ไม่ควรเกิน 2 · น้อยและเข้าใจได้มากที่สุด")
//   หัว = อีโมจิวิชา + ชื่องาน · กำหนด (สิ่งที่ต้องรู้) · เนื้อ = ประโยคสั้นบรรทัดเดียว · ("from SABAii.com" iOS ใส่เอง ตัดไม่ได้)
const MAX = 22; // ชื่องานยาว = ตัด ไม่ให้ดัน "ส่งวันนี้" ตกขอบหัวข้อ
const cut = s => { const a = [...String(s || '').trim()]; return a.length > MAX ? a.slice(0, MAX - 1).join('').trim() + '…' : a.join(''); };
const START = ['เริ่มแค่ข้อแรกก่อน', 'ขอแค่ 10 นาทีพอ', 'เปิดดูแป๊บเดียว'];
const RESUME = ['ทำต่อจากที่ค้างไว้', 'อีกนิดเดียว ไม่ทิ้งครึ่งทาง'];
const pick = (list, key) => list[[...String(key)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % list.length];

/** ประโยคชวนกด (บรรทัดเดียว) ตามสถานะงาน */
function nudge(t, key) {
  const d = t.days == null ? null : Number(t.days), exam = t.type === 'exam';
  if (exam && d != null && d >= 0) return d === 0 ? 'ทบทวนรอบสุดท้าย' : 'ทบทวนวันนี้ สบายกว่า';
  if (t.status === 'doing') return pick(RESUME, key);
  if (d != null && d < 0) return 'ยังทันเก็บ ' + pick(START, key);
  return pick(START, key);
}
const head = t => `${cut(t.title)}${t.days == null ? '' : ` · ${when(t)}`}`;

/** เตือนรายงาน (slot 't:<id>@<เวลา>' จากปุ่มนาฬิกาในหน้าโน้ตงาน) · แตะ = เปิดหน้าโน้ตของงานนั้น */
function composeTask(row) {
  const t = (row.tasks || [])[0];
  if (!t || !t.title) return null;
  const key = String(row.slot || t.id);
  return { title: `${emojiOf(row.subject || t.title)} ${head(t)}`, body: `${nudge(t, key)} 👉`, tag: `sabaii-task-${t.id}`, url: `#/note/${t.id}` };
}

/** เตือนรายวิชา: งานเดียว = เหมือนเตือนรายงาน (+ชื่อวิชา) · หลายงาน = หัววิชา + จำนวน · เนื้อ = งานด่วนสุด */
export function compose(row) {
  if (String(row?.slot || '').startsWith('t:')) return composeTask(row);
  const list = (row?.tasks || []).filter(t => t && t.title);
  if (!list.length) return null;
  const name = row.subject ? short(row.subject) : '', e = emojiOf(row.subject || list[0].title);
  const slot = row.slot && row.slot !== '_none' ? row.slot : 'none';
  const base = { tag: `sabaii-${slot}`, url: `#/subject/${slot}` };
  if (list.length === 1) {
    const t = list[0];
    return { ...base, title: `${e} ${head(t)}`, body: `${name ? `${name} · ` : ''}${nudge(t, slot + t.title)} 👉` };
  }
  const top = [...list].sort((a, b) => (a.days ?? 99) - (b.days ?? 99))[0];
  return { ...base, title: `${e} ${name || 'งานไม่มีวิชา'} · ${list.length} งานรอทำ`, body: `${head(top)} 👉` };
}

export const TEST_MESSAGE = { title: 'แจ้งเตือนของ SABAii ใช้ได้แล้ว', body: 'ถึงเวลาที่ตั้งไว้ของแต่ละวิชา เราจะเตือนงานที่ยังไม่เสร็จที่นี่', tag: 'sabaii-test', url: '#/me' };
