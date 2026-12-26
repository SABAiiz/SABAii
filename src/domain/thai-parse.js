// ตัวแกะข้อความไทยของ SABAii — "คณิตทำแบบฝึกหัดหน้า 20 ส่งวันศุกร์" → วิชา / ชื่องาน / วัน / เวลา / ประเภท
// หลักการ: เจออะไรชัด ๆ ค่อยใส่ · ไม่เจอให้ว่าง (ห้ามเดาเวลา ห้ามเดาวัน) · หน้าตรวจสอบเป็นคนตัดสินสุดท้าย
import { toYMD } from './dates.js';
import { splitTitle } from './tasks.js';

const DOW = [
  ['อาทิตย์', 0], ['อา.', 0], ['จันทร์', 1], ['จ.', 1], ['อังคาร', 2], ['อ.', 2], ['พุธ', 3], ['พ.', 3],
  ['พฤหัสบดี', 4], ['พฤหัส', 4], ['พฤ.', 4], ['ศุกร์', 5], ['ศ.', 5], ['เสาร์', 6], ['ส.', 6],
];
const MONTHS = [
  ['มกราคม', 0], ['ม.ค.', 0], ['กุมภาพันธ์', 1], ['ก.พ.', 1], ['มีนาคม', 2], ['มี.ค.', 2], ['เมษายน', 3], ['เม.ย.', 3],
  ['พฤษภาคม', 4], ['พ.ค.', 4], ['มิถุนายน', 5], ['มิ.ย.', 5], ['กรกฎาคม', 6], ['ก.ค.', 6], ['สิงหาคม', 7], ['ส.ค.', 7],
  ['กันยายน', 8], ['ก.ย.', 8], ['ตุลาคม', 9], ['ต.ค.', 9], ['พฤศจิกายน', 10], ['พ.ย.', 10], ['ธันวาคม', 11], ['ธ.ค.', 11],
  // 0.99.27 ชื่อย่อที่พูดกัน "12 สิงหา" (ต้องอยู่หลังชื่อเต็ม ไม่งั้นตัดคำไม่หมด)
  ['มกรา', 0], ['กุมภา', 1], ['มีนา', 2], ['เมษา', 3], ['พฤษภา', 4], ['มิถุนา', 5], ['กรกฎา', 6], ['สิงหา', 7], ['กันยา', 8], ['ตุลา', 9], ['พฤศจิกา', 10], ['ธันวา', 11],
];
const THAI_DIGITS = '๐๑๒๓๔๕๖๗๘๙';
const WORD_NUM = { 'หนึ่ง': 1, 'นึง': 1, 'สอง': 2, 'สาม': 3, 'สี่': 4, 'ห้า': 5, 'หก': 6, 'เจ็ด': 7, 'แปด': 8, 'เก้า': 9, 'สิบ': 10, 'สิบเอ็ด': 11, 'สิบสอง': 12 };
const NUM = `(\\d{1,2}|${Object.keys(WORD_NUM).sort((a, b) => b.length - a.length).join('|')})`;
const num = s => /^\d+$/.test(s) ? +s : WORD_NUM[s];
const COUNTER = 'ข้อ|หน้า|คำ|บท|แผ่น|ชุด|เล่ม|ครั้ง|รอบ|ตัว|รูป|ภาพ|นาที|ชม|ชั่วโมง|คะแนน|บรรทัด|ประโยค|เรื่อง';
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// 0.53.68 สอบถาม ≠ สอบ · latest/contest/finally ≠ test/final (ต้องเป็นคำ)
export const EXAM_WORDS = /(สอบ(?!ถาม)|ควิซ|\bquiz|\btests?\b|\bexams?\b|มิดเทอม|ไฟนอล|\bmidterms?\b|\bfinals?\b)/i;
const PROJECT_WORDS = /(งานกลุ่ม|โครงงาน|โปรเจกต์|โปรเจค|project)/i;
const ACTIVITY_WORDS = /(กิจกรรม|ประชุม|ซ้อม|แข่ง|ทัศนศึกษา|ค่าย|กีฬาสี)/i;
// 0.72 "อย่าลืมเอาชุดพละมา" · "เตือนจ่ายค่าบำรุง" = เตือนอื่นๆ
const REMIND_WORDS = /(อย่าลืม|^เตือน)/;

const normalize = t => String(t || '')
  .replace(/[๐-๙]/g, d => THAI_DIGITS.indexOf(d))
  .replace(/\s+/g, ' ')
  .trim();

/** หาเวลา → { hh, mm, text } หรือ null */
export function findTime(t) {
  t = normalize(t);
  const pats = [
    [/(?<!(?:ข้อ|หน้า|แบบฝึกหัด|แบบฝึก|บทที่|บท|ใบงานที่|ใบงาน|\b(?:[Ee][Xx]|[Nn][Oo]|[Pp][Gg]?|[Pp]age))\.?\s?)(?<!\d)(\d{1,2})[:.](\d{2})\s*(?:น\.|นาฬิกา)?/, m => [+m[1], +m[2]]],
    [/เที่ยงคืน/, () => [23, 59]],
    [/เที่ยง(?:วัน)?(?!คืน)/, () => [12, 0]],
    [new RegExp(`บ่าย\\s?${NUM}(?:\\s?โมง)?(?:\\s?ครึ่ง)?`), m => [12 + (num(m[1]) % 12 || 1), /ครึ่ง/.test(m[0]) ? 30 : 0]],
    [/บ่ายโมง(?:\s?ครึ่ง)?/, m => [13, /ครึ่ง/.test(m[0]) ? 30 : 0]],
    [new RegExp(`${NUM}\\s?ทุ่ม(?:\\s?ครึ่ง)?`), m => num(m[1]) === 6 ? [23, 59] : [18 + num(m[1]), /ครึ่ง/.test(m[0]) ? 30 : 0]], // 0.53.68 หกทุ่ม = เที่ยงคืน → 23:59 วันเดียวกัน (เหมือน เที่ยงคืน)
    [/(?<!(?:\d|หนึ่ง|นึง|สอง|สาม|สี่|ห้า|หก)\s?)ทุ่ม(?:นึง|หนึ่ง)?(?:\s?ครึ่ง)?/, m => [19, /ครึ่ง/.test(m[0]) ? 30 : 0]],
    [new RegExp(`(?:ตี)\\s?${NUM}(?:\\s?ครึ่ง)?`), m => [num(m[1]) % 12, /ครึ่ง/.test(m[0]) ? 30 : 0]], // 0.53.68 ตี 12 = 00:00 ไม่ใช่เที่ยง
    [new RegExp(`${NUM}\\s?โมง(?:เช้า|เย็น)?(?:\\s?ครึ่ง)?`), m => {
      let h = num(m[1]);
      if (/เย็น/.test(m[0]) && h < 12) h += 12;
      else if (!/เช้า/.test(m[0]) && h >= 1 && h <= 6) h += 12; // "4 โมง" ในบริบทนักเรียน = 16:00
      return [h, /ครึ่ง/.test(m[0]) ? 30 : 0];
    }],
  ];
  for (const [re, fn] of pats) {
    const m = t.match(re);
    if (!m) continue;
    const [hh, mm] = fn(m);
    if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) return { hh, mm, text: m[0] };
  }
  return null;
}

/** หาวัน → { date: Date, text, fuzzy } หรือ null · now = เวลาปัจจุบันของเครื่อง */
export function findDate(t, now = new Date()) {
  t = normalize(t);
  // มีคำว่า ส่ง/สอบ/ภายใน → วันที่ตามหลังคำนั้นมาก่อน ("ครูสั่งวันนี้ ส่งวันศุกร์" = ศุกร์)
  const cue = t.search(/(?:ส่ง|สอบ(?!ถาม)|ภายใน)(?!.*(?:ส่ง|สอบ(?!ถาม)|ภายใน))/);
  if (cue > 0) { const r = findDate(t.slice(cue), now); if (r) return r; }
  const base = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const plus = n => { const d = new Date(base); d.setDate(d.getDate() + n); return d; };

  // 0.99.25 "อีก 2 อาทิตย์" "ภายใน 3 วัน" "อีกเดือนนึง" = นับจากวันนี้ (เดิม "2 อาทิตย์" ถูกอ่านเป็นวันอาทิตย์นี้)
  const ahead = t.match(new RegExp(`(?:อีก|ภายใน|ใน)\\s?${NUM}\\s?(วัน(?!ที่|นี้|จันทร์|อังคาร|พุธ|พฤหัส|ศุกร์|เสาร์|อาทิตย์)|อาทิตย์|สัปดาห์|เดือน)`))
    || t.match(/อีก()\s?(อาทิตย์|สัปดาห์|เดือน)(?!\s?(?:หน้า|นี้))(?:\s?(?:นึง|หนึ่ง|เดียว))?/);
  if (ahead) {
    const n = ahead[1] ? num(ahead[1]) : 1;
    if (ahead[2] !== 'เดือน') return { date: plus(n * (ahead[2] === 'วัน' ? 1 : 7)), text: ahead[0] };
    const last = new Date(base.getFullYear(), base.getMonth() + n + 1, 0); // 31 ม.ค. + 1 เดือน = สิ้น ก.พ. ไม่ล้นไป มี.ค.
    return { date: new Date(last.getFullYear(), last.getMonth(), Math.min(base.getDate(), last.getDate())), text: ahead[0] };
  }

  // "พน." = พรุ่งนี้ (คำย่อที่นักเรียนพิมพ์บ่อย) — ต้องอยู่เดี่ยว ๆ หรือตามหลัง ส่ง/สอบ กัน "พนักงาน"
  const rel = [[/มะรืน(?:นี้)?/, 2], [/พรุ่งนี้|พรุ้งนี้|(?:(?<=^|\s|ส่ง|สอบ|ภายใน)พน\.?(?=\s|\d|$))/, 1], [/วันนี้|คืนนี้|เย็นนี้|ตอนนี้/, 0]];
  for (const [re, n] of rel) { const m = t.match(re); if (m) return { date: plus(n), text: m[0] }; }

  // วันที่ 20 / 20 พ.ย. / 20/11 / 20 พฤศจิกายน 2569
  const monthAlt = MONTHS.map(([k]) => esc(k)).join('|');
  let m = t.match(new RegExp(`(?:วันที่\\s?|(?:วัน)?(?:อาทิตย์|จันทร์|อังคาร|พุธ|พฤหัสบดี|พฤหัส|ศุกร์|เสาร์)\\s?ที่\\s?)?(\\d{1,2})\\s?(${monthAlt})(?:\\s?(25\\d\\d|20\\d\\d|[6-9]\\d)(?![\\d:]|\\.\\d|\\s?(?:โมง|ทุ่ม|น\\.|นาฬิกา|${COUNTER})))?`)); // 0.53.68 ปีต้องเป็น 60–99 (พ.ศ.) หรือ 25xx/20xx · "15 ธ.ค. 20 ข้อ" ≠ ปี 2020
  if (m) {
    const mon = MONTHS.find(([k]) => k === m[2])[1];
    const d = pickYear(+m[1], mon, m[3], base);
    if (d) return { date: d, text: m[0] };
  }
  m = t.match(/(?<![ก-ฮ]\.|\d|(?:ข้อ|ห้อง|ม\.|ป\.)\s?)(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/); // ไม่ใช่ห้อง "ม.4/2" · 0.53.68 "ข้อ 1/2" "ห้อง 4/2" "ม. 4/2"
  if (m && +m[2] >= 1 && +m[2] <= 12) { const d = pickYear(+m[1], +m[2] - 1, m[3], base); if (d) return { date: d, text: m[0] }; }
  m = t.match(/วันที่\s?(\d{1,2})(?!\s?\d)/);
  if (m) {
    // 0.53.68 ต้อง 1–31 · เดือนนี้เลยแล้ว/ไม่มีวันนั้น (31 ในเดือน 30 วัน) → เดือนถัดไปที่มีวันนั้น ไม่ล้นไปวันที่ 1
    const day = +m[1];
    for (let k = 0; day >= 1 && day <= 31 && k < 12; k++) {
      const d = new Date(base.getFullYear(), base.getMonth() + k, day);
      if (d.getDate() === day && d >= base) return { date: d, text: m[0] };
    }
  }

  // 0.99.27 "วันศุกร์ที่ 27" = วันที่ 27 (เดิมได้ศุกร์นี้ แล้ว "ที่ 27" ค้างในชื่องาน) · วันในสัปดาห์ต้องตรงกับวันที่จริง ไม่ตรง = อ่านเป็นวันในสัปดาห์ตามเดิม
  m = t.match(/(?:วัน)?(?<!ดาว|ดวง|พระ)(อาทิตย์|จันทร์|อังคาร|พุธ|พฤหัสบดี|พฤหัส|ศุกร์|เสาร์)\s?(?:หน้า|นี้)?\s?ที่\s?(\d{1,2})(?!\s?\d)/);
  if (m) {
    const day = +m[2], dow = DOW.find(([k]) => k === m[1])[1];
    for (let k = 0; day >= 1 && day <= 31 && k < 2; k++) {
      const d = new Date(base.getFullYear(), base.getMonth() + k, day);
      if (d.getDate() === day && d >= base && d.getDay() === dow) return { date: d, text: m[0] };
    }
  }

  // "อาทิตย์หน้า" (ไม่มีคำว่า วัน นำ) = สัปดาห์หน้า ไม่ใช่วันอาทิตย์
  m = t.match(/(?:สัปดาห์หน้า|(?<!วัน)อาทิตย์หน้า)/);
  if (m) return { date: plus(7), text: m[0], fuzzy: true };

  // วันในสัปดาห์ — วันเดียวกับวันนี้ = สัปดาห์หน้า (same: true ให้ตัวตั้งเตือนใช้วันนี้ได้ถ้าเวลายังไม่ถึง)
  // 0.53.68 "X หน้า" = วัน X ของสัปดาห์หน้า (สัปดาห์เริ่มจันทร์ เหมือน speech.js) · "X นี้" = สัปดาห์นี้ นับวันนี้ด้วย
  for (const [k, dow] of DOW) {
    const short = k.endsWith('.');
    const re = new RegExp(`(?:วัน)?(?<!ดาว|ดวง|พระ)${esc(k)}(?:\\s?(หน้า(?!\\s?\\d+(?!\\d|\\s?(?:ทุ่ม|โมง|น\\.|นาฬิกา)|[:.]\\d))|ถัดไป)|(\\s?นี้))?`); // ดาวอังคาร ดวงจันทร์ พระอาทิตย์ ≠ วัน · "ศุกร์หน้า 20" = หน้าหนังสือ (แต่ "ศุกร์หน้า 2 ทุ่ม" = สัปดาห์หน้า)
    const mm = t.match(re);
    if (!mm) continue;
    // คำย่อ "จ." "อ." ใช้ได้เฉพาะเมื่ออยู่เดี่ยว ๆ หรือตามหลัง วัน/ส่ง/สอบ และตามด้วยช่องว่าง/ตัวเลข/"หน้า"/ท้ายข้อความ — กัน "อ.สมชาย"
    if (short && !new RegExp(`(?:^|\\s|วัน|ส่ง|สอบ|ภายใน)${esc(k)}(?=\\s|\\d|หน้า|นี้|$)`).test(t)) continue;
    if (mm[1]) return { date: plus(7 - (base.getDay() + 6) % 7 + (dow + 6) % 7), text: mm[0] };
    const diff = (dow - base.getDay() + 7) % 7;
    if (mm[2] || diff) return { date: plus(diff), text: mm[0] };
    return { date: plus(7), text: mm[0], same: true };
  }
  return null;
}

function pickYear(day, mon, yearTxt, base) {
  let y = base.getFullYear();
  if (yearTxt) {
    let n = +yearTxt;
    if (n < 100) n += n >= 50 ? 2500 : 2000; // 69 → 2569 (พ.ศ.)
    y = n > 2400 ? n - 543 : n;
    const d = new Date(y, mon, day);
    return d.getMonth() === mon ? d : null; // 31 พ.ย. / 30 ก.พ. = ไม่มีวันนั้น
  }
  // 0.53.68 เลือกปี y-1 / y / y+1 ที่ใกล้วันนี้สุด: ย้อนไม่เกิน ~2 เดือน = ยังเป็นงานเลยกำหนด · เก่ากว่านั้น = ปีหน้า
  // (ม.ค. พิมพ์ "28 ธ.ค." = ธ.ค. ที่เพิ่งผ่าน ไม่ใช่ ธ.ค. ปีหน้า)
  const lim = new Date(base.getFullYear(), base.getMonth() - 2, 1), key = (yy, mm, dd) => yy * 400 + mm * 32 + dd;
  const lk = key(lim.getFullYear(), lim.getMonth(), base.getDate());
  y = [y - 1, y, y + 1].find(yy => key(yy, mon, day) >= lk);
  const d = new Date(y, mon, day);
  return d.getMonth() === mon ? d : null;
}

/** หาวิชาจากรายชื่อวิชาของผู้ใช้ (ชื่อ + ชื่อเล่น) — คำยาวก่อน กัน "ไทย" แย่ง "ภาษาไทย" */
export function findSubject(t, subjects) {
  const low = t.toLowerCase().replace(/เลขที่|คิดเลข/g, ' ');
  const keys = subjects.flatMap(s => [s.name, ...(s.aliases || [])].map(k => ({ s, k: k.toLowerCase() })))
    .filter(x => x.k.length >= 2).sort((a, b) => b.k.length - a.k.length);
  const hit = keys.find(x => low.includes(x.k));
  if (hit) return { subject: hit.s, text: hit.k };
  // 0.50 ไม่มีชื่อวิชาในประโยค แต่เป็นงานที่บอกวิชาได้ในตัว ("สอบคำศัพท์" = อังกฤษ) — ใช้เมื่อหาตรง ๆ ไม่เจอเท่านั้น ("ศัพท์จีน" ยังไปวิชาจีน)
  const soft = SOFT_HINTS.find(([re]) => re.test(low));
  const s = soft && subjects.find(x => !x.hidden && soft[1].test(x.name));
  return s ? { subject: s, text: '' } : null; // text ว่าง = ไม่ตัดคำออกจากชื่องาน
}
const SOFT_HINTS = [[/ศัพท์|vocab|grammar|แกรมม่า/i, /อังกฤษ|english/i]];

/** ข้อความ 1 งาน → ผลแกะ */
export function parseTask(text, { now = new Date(), subjects = [] } = {}) {
  const t = normalize(text);
  const time = findTime(t);
  const date = findDate(t, now);
  const subj = findSubject(t, subjects);
  const type = EXAM_WORDS.test(t) ? 'exam' : PROJECT_WORDS.test(t) ? 'project' : ACTIVITY_WORDS.test(t) ? 'activity' : REMIND_WORDS.test(t) ? 'reminder' : 'homework';

  // ชื่องาน = ข้อความที่เหลือหลังตัดวิชา วัน เวลา และคำเชื่อม
  let title = t;
  for (const piece of [time?.text, date?.text].filter(Boolean)) title = title.replace(piece, ' ');
  if (subj?.text) title = title.replace(new RegExp(`^\\s*(?:ส่ง\\s*)?(?:วิชา|การบ้าน|งาน)?\\s*${esc(subj.text)}`, 'i'), ' ');
  title = title
    .replace(/(?:ส่ง|ภายใน|กำหนดส่ง|ก่อน|ตอน|เวลา|วัน)\s*$/g, ' ')
    .replace(/(?:^|\s)(?:ส่ง|ภายใน|กำหนดส่ง|เวลา)(?=\s|$)/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s·,:;\-–—]+|[\s·,:;\-–—]+$/g, '')
    .trim();
  // เหลือแค่วิชา/วัน เช่น "คณิต ส่งพรุ่งนี้" → ชื่องานตามประเภท ไม่เอาข้อความทั้งก้อนมาเป็นชื่อ
  if (title.length < 2) title = (subj || date || time) ? { exam: 'สอบ', project: 'งานกลุ่ม', activity: 'กิจกรรม' }[type] || 'การบ้าน' : t;
  const [name, more] = splitTitle(title);

  return {
    title: name,
    description: more, // 0.91 ชื่อยาวเกิน 200 ตัว = ส่วนที่เกินไปอยู่ในรายละเอียด
    subject: subj?.subject || null,
    type,
    due_date: date ? toYMD(date.date) : null,
    due_time: time ? `${String(time.hh).padStart(2, '0')}:${String(time.mm).padStart(2, '0')}` : null,
    flags: { noSubject: !subj, noDate: !date, noTime: !!date && !time, dateFuzzy: !!date?.fuzzy },
  };
}

const HEADER = /^(?:📢|📌|✏️|📝|\s)*(?:(?:การบ้าน|งาน|รายการ)(?:ประจำ)?(?:สัปดาห์|วัน|เดือน)|สรุป(?:งาน|การบ้าน)|งานที่ต้องส่ง|แจ้ง(?:การบ้าน|งาน)|อัปเดต(?:งาน|การบ้าน))/;
// ขีด จุด ตัวเลขข้อ (1. 1) ๑. 1️⃣ ①) และอีโมจินำหน้าที่คนชอบใช้ใน LINE
const BULLET = /^(?:[\s\-–—•·*▪◦●○➤>+~]|[\u2460-\u2473]|\d\uFE0F?\u20E3|\p{Extended_Pictographic}\uFE0F?)+\s*|^\(?[\d๐-๙]{1,2}[.)\]]\s*(?=\S)/u;
// ก๊อปหลายข้อความจาก LINE มาทั้งก้อน: "10:32<tab>ชื่อเพื่อน<tab>ข้อความ" · หัววัน "2026.12.03 Thursday" · "[LINE] ..."
const LINE_STAMP = /^\d{1,2}:\d{2}\t[^\t]*\t/;
const LINE_NOISE = /^(?:\[LINE\].*|Saved on:.*|บันทึกเมื่อ.*|\d{4}[./]\d{1,2}[./]\d{1,2}(?:\s*\(?[A-Za-zก-๙]+\.?\)?)?|(?:วัน)?(?:จันทร์|อังคาร|พุธ|พฤหัสบดี|ศุกร์|เสาร์|อาทิตย์),?\s*\d{1,2}\/\d{1,2}\/\d{2,4})$/;

// ชื่อวิชาที่ใช้ตัดประโยคยาว ๆ เป็นหลายงาน (นอกจากวิชาของผู้ใช้เอง) · [คำ, กลุ่ม]
const COMMON_SUBJECTS = [
  ['คณิตศาสตร์', 'math'], ['คณิต', 'math'], ['เลข', 'math'], ['ภาษาไทย', 'thai'], ['ไทย', 'thai'],
  ['ภาษาอังกฤษ', 'eng'], ['อังกฤษ', 'eng'], ['อิ้ง', 'eng'], ['วิทยาศาสตร์', 'sci'], ['วิทย์', 'sci'],
  ['ฟิสิกส์', 'phy'], ['ฟิสิก', 'phy'], ['เคมี', 'chem'], ['ชีววิทยา', 'bio'], ['ชีวะ', 'bio'],
  ['สังคมศึกษา', 'soc'], ['สังคม', 'soc'], ['ประวัติศาสตร์', 'hist'], ['ประวัติ', 'hist'], ['ภูมิศาสตร์', 'geo'],
  ['พระพุทธศาสนา', 'bud'], ['พุทธ', 'bud'], ['หน้าที่พลเมือง', 'civ'], ['ศิลปะ', 'art'], ['ดนตรี', 'music'],
  ['นาฏศิลป์', 'dance'], ['พละ', 'pe'], ['สุขศึกษา', 'health'], ['การงาน', 'work'], ['คอมพิวเตอร์', 'com'],
  ['คอม', 'com'], ['ภาษาจีน', 'cn'], ['จีน', 'cn'], ['ญี่ปุ่น', 'jp'], ['เกาหลี', 'kr'], ['ฝรั่งเศส', 'fr'],
];
const LEAD = 'การบ้าน|วิชา|งาน';
const JOIN_TAIL = /(?:[\s,;/]|และก็|แล้วก็|และ|กับ|ส่วน|ก็|อีกอัน)+$/;

function subjectHits(t, subjects) {
  const keys = [
    ...subjects.flatMap(s => [s.name, ...(s.aliases || [])].map(k => ({ k: String(k).toLowerCase(), g: 'u:' + s.id }))),
    ...COMMON_SUBJECTS.map(([k, g]) => ({ k, g: 'c:' + g })),
  ].filter(x => x.k.length >= 3).sort((a, b) => b.k.length - a.k.length);
  // ชื่อเดียวกันที่อยู่ทั้งในวิชาผู้ใช้และรายการกลาง = กลุ่มเดียวกัน
  const groupOf = new Map();
  for (const x of keys) { if (!groupOf.has(x.k)) groupOf.set(x.k, x.g); }
  const low = t.toLowerCase();
  const taken = new Array(low.length).fill(false), hits = [];
  for (const { k } of keys) {
    let i = low.indexOf(k);
    while (i >= 0) {
      if (!taken.slice(i, i + k.length).some(Boolean)) {
        for (let j = i; j < i + k.length; j++) taken[j] = true;
        hits.push({ i, k, g: groupOf.get(k) });
      }
      i = low.indexOf(k, i + 1);
    }
  }
  return hits.sort((a, b) => a.i - b.i);
}

/** "พรุ่งนี้ส่งคณิตหน้า 20 ไทยเขียนเรียงความส่งศุกร์ แล้วก็อังกฤษท่องศัพท์" → 3 ท่อน (ตัดตรงชื่อวิชาที่ต่างกัน)
 *  กันตัดผิด: ชื่อวิชาต้องขึ้นต้นคำ (หลังช่องว่าง/ตัวเลข/การบ้าน/วิชา) · ไม่ใช่ "เรื่องอังกฤษ" · ท่อนใหม่ต้องมีเนื้องาน */
export function splitRunOn(seg, subjects = []) {
  const t = String(seg || '').replace(/\s+/g, ' ').trim();
  const hits = subjectHits(t, subjects).filter(x => {
    const before = t.slice(0, x.i), after = t.slice(x.i + x.k.length);
    if (x.k === 'เลข' && /^(?:คี่|คู่|ที่|หน้า|ข้อ)/.test(after)) return false;
    if (/[a-z]/i.test(x.k) && (/[a-z]$/i.test(before) || /^[a-z]/i.test(after))) return false;
    if (/(?:เรื่อง|เกี่ยวกับ|แปล|เป็น|ของ)\s*$/.test(before)) return false;
    return !before || new RegExp(`(?:[\\s\\d,;:.)(/]|${LEAD}|แล้วก็|และก็|และ|กับ|ส่วน|ก็)$`).test(before);
  });
  const cuts = [];
  let lastG = null;
  for (const x of hits) {
    if (lastG && x.g !== lastG) {
      let at = x.i;
      const lead = t.slice(0, at).match(new RegExp(`(?:${LEAD})\\s?$`));
      if (lead) at -= lead[0].length;
      cuts.push(at);
    }
    lastG = x.g;
  }
  if (!cuts.length) return [t];
  const pieces = [0, ...cuts].map((a, i) => t.slice(a, cuts[i] ?? t.length).replace(JOIN_TAIL, '').trim());
  // ท่อนที่มีแค่ชื่อวิชา (ไม่มีเนื้องาน) = ตัดผิด → ไม่ตัดเลย
  if (pieces.some(p => !/[ก-๙a-z0-9]{2,}/i.test(hits.reduce((s, x) => s.replace(x.k, ''), p).replace(new RegExp(LEAD, 'g'), '')))) return [t];
  // วันที่นำหน้าก่อนวิชาแรก ("พรุ่งนี้ส่ง คณิต… ไทย…") ใช้กับทุกท่อนที่ไม่ได้บอกวันเอง
  const head = t.slice(0, hits[0].i);
  const shared = head && findDate(head);
  return pieces.filter(Boolean).map((p, i) => i > 0 && shared && !findDate(p) ? `${p} ${shared.text}` : p);
}

/** ข้อความหลายบรรทัด → หลายท่อน · บรรทัดหัวเรื่องไม่นับเป็นงาน · บรรทัดต่อที่ไม่มีขีดนำหน้า (ในรายการมีขีด) = ต่อข้อก่อน
 *  · ประโยคยาวที่มีหลายวิชาติดกัน = หลายงาน (splitRunOn) */
export function splitLines(text, subjects = []) {
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n')
    .map(l => l.replace(LINE_STAMP, '').trim()).filter(l => l && !LINE_NOISE.test(l));
  const bulleted = lines.filter(l => BULLET.test(l)).length >= 2;
  const out = [];
  for (const l of lines) {
    const hasBullet = BULLET.test(l);
    const clean = l.replace(BULLET, '').trim();
    if (!/[ก-๙a-z0-9]/i.test(clean)) continue; // อีโมจิล้วน
    if (!out.length && HEADER.test(clean) && !/\d/.test(clean) && clean.length <= 40 && !subjectHits(clean, subjects).length) continue;
    if (bulleted && !hasBullet) { if (out.length) out[out.length - 1] += ' ' + clean; continue; }
    out.push(clean);
  }
  const segs = out.length ? out : lines.slice(0, 1);
  return segs.flatMap(s => splitRunOn(s, subjects));
}
