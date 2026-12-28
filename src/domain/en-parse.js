// 0.99.63 ตัวแกะข้อความอังกฤษ — "Maths worksheet 7 due tomorrow by 4pm" → วิชา / ชื่องาน / วัน / เวลา / ประเภท
// วิธี: แปลงเฉพาะคำบอกวันเวลาอังกฤษเป็นคำที่ thai-parse.js รู้จักอยู่แล้ว ("due next Tue" → "ส่ง วันอังคารหน้า") แล้วใช้กฎวันเดือนชุดเดียวกัน
//   ใช้เฉพาะตอนแอปเป็นอังกฤษ (parse.js · remind-parse.js · speech.js เรียก) · พิมพ์ไทยในโหมดอังกฤษก็ยังแกะได้
import { parseTask, splitLines } from './thai-parse.js';

const DAYS = [['วันจันทร์', 'mon(?:day)?'], ['วันอังคาร', 'tue(?:s(?:day)?)?'], ['วันพุธ', 'wed(?:nesday)?'], ['วันพฤหัสบดี', 'thu(?:r(?:s(?:day)?)?)?'], ['วันศุกร์', 'fri(?:day)?'], ['วันเสาร์', 'sat(?:urday)?'], ['วันอาทิตย์', 'sun(?:day)?']];
const MON = ['jan(?:uary)?', 'feb(?:ruary)?', 'mar(?:ch)?', 'apr(?:il)?', 'may', 'june?', 'july?', 'aug(?:ust)?', 'sept?(?:ember)?', 'oct(?:ober)?', 'nov(?:ember)?', 'dec(?:ember)?'];
const TH_MON = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const NUMS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const N = `(\\d{1,3}|${Object.keys(NUMS).join('|')})`, num = s => NUMS[s.toLowerCase()] ?? +s;
const DAY = DAYS.map(d => d[1]).join('|'), MONTH = MON.join('|');
const dayOf = s => DAYS.find(([, re]) => new RegExp(`^(?:${re})$`, 'i').test(s))[0], monOf = s => TH_MON[MON.findIndex(re => new RegExp(`^(?:${re})$`, 'i').test(s))];
const D = '\uE000', T = '\uE001'; // หัวคำที่แปลงแล้ว (วัน · เวลา) ใช้ตัดคำนำหน้า "due / on / by" ทิ้ง
const hm = (h, m) => `${T}${h}:${String(m).padStart(2, '0')} `;
const clock = (h, m = 0, ap = '') => { h = +h; m = +m || 0; if (m > 59 || h > 23) return null; if (/^p/i.test(ap) && h < 12) h += 12; if (/^a/i.test(ap) && h === 12) h = 0; if (!ap && h >= 1 && h <= 6) h += 12; return hm(h, m); };

const RULES = [
  [new RegExp(`\\b(?:in|within)\\s+${N}\\s+(day|week|month)s?\\b`, 'gi'), (_, n, u) => `${D}อีก ${num(n)} ${{ day: 'วัน', week: 'สัปดาห์', month: 'เดือน' }[u.toLowerCase()]} `],
  [/\bthe\s+day\s+after\s+tomorrow\b|\bday\s+after\s+tomorrow\b/gi, () => D + 'มะรืนนี้ '],
  [/\b(?:tomorrow|tmr|tmrw|tomoz)\b/gi, () => D + 'พรุ่งนี้ '],
  [/\btonight\b/gi, () => D + 'คืนนี้ '], [/\btoday\b/gi, () => D + 'วันนี้ '],
  [new RegExp(`\\b(${DAY})\\.?\\s+next\\s+week\\b|\\bnext\\s+week(?:\\s+on|,)?\\s+(${DAY})\\b`, 'gi'), (_, a, b) => `${D}${dayOf(a || b)}หน้า `],
  [/\bnext\s+week\b/gi, () => D + 'สัปดาห์หน้า '], [/\bnext\s+month\b/gi, () => D + 'อีก 1 เดือน '], [/\b(?:this|the)\s+weekend\b/gi, () => D + 'วันเสาร์นี้ '],
  // 20 Dec · 20th of December 2026 · Dec 20 · December 20th, 2026 · 2026-12-20
  [new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${MONTH})\\b\\.?(?:,?\\s+(20\\d\\d)\\b)?`, 'gi'), (_, d, m, y) => `${D}${+d} ${monOf(m)}${y ? ' ' + y : ''} `],
  [new RegExp(`\\b(${MONTH})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?!\\s*(?:pages?|words?|questions?|[:.]\\d))(?:,?\\s+(20\\d\\d)\\b)?`, 'gi'), (_, m, d, y) => `${D}${+d} ${monOf(m)}${y ? ' ' + y : ''} `],
  [/\b(20\d\d)-(\d{1,2})-(\d{1,2})\b/g, (_, y, m, d) => `${D}${+d}/${+m}/${y} `],
  [/\b(due|by|on)\s+(1[0-2]|0?\d)\/(1[3-9]|2\d|3[01])\b/gi, (_, w, m, d) => `${w} ${D}${+d}/${+m} `], // 12/20 แบบอเมริกัน (เดือนขึ้นก่อน) ชัดเมื่อเลขหลังเกิน 12
  // วันในสัปดาห์: ชื่อเต็ม = ที่ไหนก็ได้ · ชื่อย่อ (Sat, Sun, Wed) = ต้องมีคำนำ หรือขึ้นต้นตัวใหญ่ท้ายข้อความ — "draw the sun" ไม่ใช่วันอาทิตย์
  [new RegExp(`\\bnext\\s+(${DAY})\\b\\.?`, 'gi'), (_, d) => `${D}${dayOf(d)}หน้า `], [new RegExp(`\\bthis\\s+(${DAY})\\b\\.?`, 'gi'), (_, d) => `${D}${dayOf(d)}นี้ `],
  [/\b((?:mon|tues|wednes|thurs|fri|satur|sun)day)s?\b/gi, (_, d) => `${D}${dayOf(d)} `],
  [new RegExp(`\\b(due|on|by|for|before|until|exam|test|quiz)\\s+(${DAY})\\b\\.?`, 'gi'), (_, w, d) => `${w} ${D}${dayOf(d)} `],
  [/\b(Mon|Tues?|Wed|Thu(?:rs?)?|Fri|Sat|Sun)\b\.?(?=\s*(?:$|[\uE001,]|\d{1,2}(?::\d\d)?\s*(?:am|pm)))/g, (_, d) => `${D}${dayOf(d)} `],
  // เวลา
  [/\b(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)(?![a-z])/gi, (s, h, m, ap) => (+h <= 12 && clock(h, m, ap)) || s],
  [/\bmidnight\b/gi, () => T + 'เที่ยงคืน '], [/\b(?:noon|midday)\b/gi, () => hm(12, 0)],
];
const REMIND = [
  [new RegExp(`\\b(?:in|after)\\s+(?:${N}\\s+and\\s+a\\s+half|an?\\s+hour\\s+and\\s+a\\s+half)\\s*(?:hours?)?\\b`, 'gi'), (_, n) => `อีก ${n ? num(n) : 1} ชั่วโมงครึ่ง `],
  [/\b(?:in|after)\s+half\s+an?\s+hour\b/gi, () => 'อีกครึ่งชั่วโมง '],
  [new RegExp(`\\b(?:in|after)\\s+${N}\\s*(?:hours?|hrs?|h)\\b(?:\\s+(?:and\\s+)?${N}\\s*(?:minutes?|mins?)\\b)?`, 'gi'), (_, n, m) => `อีก ${num(n)} ชั่วโมง ${m ? num(m) + ' นาที ' : ''}`],
  [new RegExp(`\\b(?:in|after)\\s+${N}\\s*(?:minutes?|mins?|m)\\b`, 'gi'), (_, n) => `อีก ${num(n)} นาที `],
  [/\bhalf\s+past\s+(\d{1,2})\b(?:\s*(am|pm))?/gi, (_, h, ap) => clock(h, 30, ap) || ''],
  [/\bat\s+(\d{1,2})(?::(\d{2}))?(?!\s*(?:am|pm|a\.m|p\.m)|\d|[:.]\d)(?:\s*o'?clock)?/gi, (s, h, m) => clock(h, m) || s], // ไม่บอก am/pm: 1–6 = บ่าย (เหมือน "4 โมง")
  [/\bbefore\s+(?:bed(?:time)?|sleep(?:ing)?)\b|\bat\s+bedtime\b|\bbedtime\b/gi, () => 'ก่อนนอน '], [/\bafter\s+(?:school|class)\b/gi, () => 'หลังเลิกเรียน '],
  [/\b(?:this\s+|in\s+the\s+)?morning\b/gi, () => 'เช้า '], [/\b(?:this\s+|in\s+the\s+)?afternoon\b/gi, () => 'บ่าย '], [/\b(?:this\s+|in\s+the\s+)?evening\b/gi, () => 'เย็น '],
];
/** แปลงคำบอกวันเวลาอังกฤษในข้อความ → คำที่ตัวแกะไทยรู้จัก (คำอื่นคงเดิม) */
export function enWhen(text, remind = false) {
  let t = String(text || '');
  for (const [re, to] of remind ? [...REMIND, ...RULES] : RULES) t = t.replace(re, to);
  return t.replace(/(?:\b(?:is|are|it's|due|deadline|(?:to\s+)?(?:hand(?:ed)?|turn(?:ed)?)\s+in|for|on|by|at|before|until)\b[\s:,]*)+(?=[\uE000\uE001])/gi, (_, i, all) => all[i + _.length] === D ? 'ส่ง' : '')
    .replace(/[\uE000\uE001]/g, ' ').replace(/[^\S\n]+/g, ' ').trim();
}

const TH = /[ก-๙]/;
const EN_NAMES = { คณิตศาสตร์: ['maths', 'math', 'mathematics', 'algebra', 'geometry'], ภาษาไทย: ['thai'], ภาษาอังกฤษ: ['english', 'eng'], วิทยาศาสตร์: ['science'], ฟิสิกส์: ['physics'], เคมี: ['chemistry', 'chem'], ชีววิทยา: ['biology', 'bio'], สังคมศึกษา: ['social studies', 'social'] };
const namesOf = s => [...(TH.test(s.name) ? [] : [s.name]), ...(EN_NAMES[s.name] || []), ...(s.aliases || []).filter(a => !TH.test(a))].filter(k => k.length >= 2);
/** วิชาที่พูดถึงเป็นอังกฤษ (ต้องเป็นคำเต็ม: "bio" ไม่ติดกับ "biography") */
function enSubject(t, subjects) {
  const keys = subjects.flatMap(s => namesOf(s).map(k => ({ s, k }))).sort((a, b) => b.k.length - a.k.length);
  return keys.find(({ k }) => new RegExp(`(?<![a-z0-9])${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![a-z0-9])`, 'i').test(t)) || null;
}
const upper = s => s.replace(/^[a-z]/, c => c.toUpperCase());
const FALLBACK = { สอบ: 'Exam', งานกลุ่ม: 'Group project', กิจกรรม: 'Activity', การบ้าน: 'Homework' };
const EN_TYPE = [[/\b(?:exams?|quiz(?:zes)?|tests?|midterms?|finals?)\b/i, 'exam'], [/\b(?:project|group\s+work)\b/i, 'project'], [/\b(?:field\s+trip|rehearsal|sports?\s+day|competition|camp|club)\b/i, 'activity'], [/\b(?:don'?t\s+forget|remember|remind)\b|^bring\b|^pay\b/i, 'reminder']];

/** เหมือน parseTask แต่รับประโยคอังกฤษ */
export function parseTaskEn(text, { now = new Date(), subjects = [] } = {}) {
  const t = enWhen(text), hit = enSubject(t, subjects);
  const p = parseTask(t, { now, midSubject: false, subjects: hit ? [{ ...hit.s, name: hit.k, aliases: [] }] : subjects.map(s => ({ ...s, aliases: (s.aliases || []).filter(a => TH.test(a)) })).filter(s => TH.test(s.name)) });
  if (p.subject) p.subject = subjects.find(s => s.id === p.subject.id) || p.subject;
  if (p.type === 'homework') p.type = EN_TYPE.find(([re]) => re.test(t))?.[1] || p.type;
  let title = p.title.replace(/^(?:for|in|and|then|also|please)\s+(?=\S)/i, '').replace(/[\s,;:]+(?:and|then|also|due|for|on|by)$/i, '').trim() || p.title;
  if (!TH.test(text)) title = FALLBACK[title] || title; // เหลือแต่วิชากับวัน
  if (title !== String(text).trim()) title = upper(title);
  return { ...p, title };
}

const HEAD = /^(?:(?:this|the)\s+week'?s?\s+)?(?:homework|tasks?|assignments?|to-?\s?do(?:\s+list)?)(?:\s+(?:for\s+)?(?:this|the)\s+week|\s+today)?\s*:?$/i;
/** หลายงานในข้อความเดียว · "Tomorrow: maths p.20, English essay" = วันเดียวกันทุกงานที่ไม่ได้บอกวันเอง */
export function splitLinesEn(text, subjects = []) {
  const lines = String(text || '').split('\n'), many = lines.filter(l => l.trim()).length > 1;
  const src = (many && HEAD.test(lines.find(l => l.trim()).trim()) ? lines.slice(lines.findIndex(l => l.trim()) + 1) : lines).join('\n');
  const segs = splitLines(src, subjects.map(s => ({ ...s, aliases: [...(s.aliases || []), ...namesOf(s)] }))).map(s => s.replace(/[\s,;]+(?:and|then|also|and\s+then)$/i, ''));
  const lead = !many && segs.length > 1 && enWhen(segs[0]).match(/^(?:ส่ง\s?)?(?:พรุ่งนี้|มะรืนนี้|วันนี้|คืนนี้|สัปดาห์หน้า|วัน[ก-๙]+)/) ? segs[0] : '';
  return { segs, lead };
}

const CONNECT = /(?:[.;!?]\s+|\s*,?\s*\b(?:and\s+then|and\s+also|also|another\s+thing(?:\s+is)?|one\s+more\s+thing|after\s+that|as\s+well\s+as|next\s+up|(?:and\s+)?(?=don'?t\s+forget))\b[\s,:]*)/gi;
const TASK_WORD = /\b(?:homework|worksheet|exercises?|assignment|essay|report|project|quiz|test|exam|midterm|final|read|write|finish|complete|memori[sz]e|prepare|bring|review|revise|study|hand\s+in|submit|turn\s+in|due|pages?\s+\d|questions?\s+\d|chapter\s+\d|do)\b/i;
const FILLER = /^(?:(?:ok(?:ay)?|so|all\s+right|alright|now|well|everyone|class|please|and|then|remember\s+to|don'?t\s+forget(?:\s+to)?|you(?:\s+(?:need|have)\s+to)?|i\s+want\s+you\s+to|your\s+homework\s+is(?:\s+to)?|for\s+homework)[\s,:]+)+/i;
/** ครูพูดอังกฤษยาว ๆ → หลายงาน */
export function tasksFromSpeechEn(text, opts = {}) {
  const out = [];
  for (const seg of String(text || '').replace(/\s+/g, ' ').split(CONNECT).map(s => s?.trim()).filter(Boolean)) {
    if (!TASK_WORD.test(seg)) continue;
    const p = parseTaskEn(seg.replace(FILLER, ''), opts), prev = out[out.length - 1];
    if (prev && !p.subject && /^(?:Homework|(?:it'?s|that'?s|this\s+is|hand\s+(?:it|them)\s+in|submit\s+it|due)\b.{0,12})$/i.test(p.title)) { prev.due_date ||= p.due_date; prev.due_time ||= p.due_time; prev.raw += ' ' + seg; continue; }
    out.push({ title: upper(p.title), subject_id: p.subject?.id || null, type: p.type, due_date: p.due_date, due_time: p.due_time, raw: seg, ...(p.description ? { description: p.description } : {}) });
  }
  return out;
}
const ASSIGN = /\b(?:homework|worksheet|exercises?|assignment|essay|report|project|quiz|test|exam|midterm)\b/i;
/** ข้อความทั้งคาบ → เฉพาะประโยคที่สั่งงาน */
export const assignmentPartEn = text => String(text || '').replace(/\s+/g, ' ').split(/(?<=[.!?])\s+|\s+(?=(?:also|and\s+then|for\s+homework|don'?t\s+forget)\b)/i).filter(s => ASSIGN.test(s)).map(s => s.trim().replace(/[.!?]*$/, '')).join('. ');
