// วัดความแม่นของตัวแกะข้อความ (พิมพ์ · พูดเอง · ครูพูด) เทียบกับเฉลยใน train.txt / test.txt
// รัน: node tests/accuracy/score.mjs        (เพิ่ม --show train หรือ --show test = ดูข้อที่ผิด)
// "ถูกทั้งข้อ" = จำนวนงาน วิชา ประเภท วัน เวลา และชื่องานถูกหมดทุกช่อง · ผิดช่องเดียว = ผิดทั้งข้อ
// "ไม่พลาดงาน" = เหมือนกันแต่ไม่นับชื่องาน (งานไม่หาย ไปถูกวิชาถูกวัน แม้ชื่อจะรก)
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { draftsFromText } from '../../src/domain/parse.js';
import { tasksFromSpeech } from '../../src/domain/speech.js';
import * as speech from '../../src/domain/speech.js';

export const NOW = new Date(2026, 11, 2, 10, 0); // พ. 2 ธ.ค. 2569
export const SUBJECTS = [['math', 'คณิตศาสตร์', ['คณิต', 'เลข', 'math']], ['thai', 'ภาษาไทย', ['ไทย']], ['eng', 'ภาษาอังกฤษ', ['อังกฤษ', 'eng', 'english']],
  ['sci', 'วิทยาศาสตร์', ['วิทย์', 'science']], ['phy', 'ฟิสิกส์', ['ฟิสิก', 'physics']], ['chem', 'เคมี', ['chem']], ['bio', 'ชีววิทยา', ['ชีวะ', 'bio']], ['soc', 'สังคมศึกษา', ['สังคม']]]
  .map(([id, name, aliases]) => ({ id, name, aliases })); // วิชาตั้งต้นของแอป (DEFAULT_SUBJECTS)
const TYPE = { hw: 'homework', exam: 'exam', project: 'project', activity: 'activity', reminder: 'reminder' };
export const FIELDS = ['subject', 'type', 'date', 'time', 'title'];

export function load(name) {
  return readFileSync(fileURLToPath(new URL(`./${name}.txt`, import.meta.url)), 'utf8').split('\n').filter(l => l.trim() && !l.startsWith('#')).map(l => {
    const [, mode, text, want] = l.match(/^(\w+) \| (.*?) =>\s?(.*)$/);
    return { mode, text: text.replaceAll('\\n', '\n'), want: want.split(';;').map(s => s.trim()).filter(Boolean).map(s => {
      const [subj, type, day, time, ...title] = s.split(/\s+/);
      const date = day === '-' ? null : day.includes('-') ? `${+day.slice(0, 2) < 12 ? 2027 : 2026}-${day}` : `2026-12-${day.padStart(2, '0')}`;
      return { subject: subj === '-' ? null : subj, type: TYPE[type], date, time: time === '-' ? null : time, title: title.join(' ') };
    }) };
  });
}
const flat = s => String(s || '').toLowerCase().replace(/[–—]/g, '-').replace(/[\s,.·:“”"]/g, '');
// ของที่ไม่ควรเหลือในชื่องาน (วัน เวลา คำลงท้าย คำพูดเกริ่น)
const JUNK = /พรุ่งนี้|พรุ้งนี้|มะรืน|วันที่|วันจันทร์|วันอังคาร|วันพุธ|วันพฤ|วันศุกร์|วันเสาร์|วันอาทิตย์|ครับ|ค่ะ|คะ$|นะ$|เอ่อ|อืม|ธันวา|ส่ง$|โมง|ก่อน$/;
/** ชื่องานถูก = มีเนื้องานในเฉลยครบ เกินมาได้ไม่เกิน 14 ตัวอักษร และไม่มีเศษวันเวลาหรือคำลงท้าย */
export function titleOk(got, want) {
  const g = flat(got), w = flat(want), i = g.indexOf(w);
  if (i < 0) return false;
  const rest = g.slice(0, i) + g.slice(i + w.length);
  return rest.length <= 14 && !JUNK.test(rest);
}
export function run({ mode, text }) {
  const opts = { now: NOW, subjects: SUBJECTS };
  const list = mode === 'teacher' ? tasksFromSpeech(text, opts) : (mode === 'voice' && speech.draftsFromVoice || draftsFromText)(text, opts);
  return list.map(d => ({ subject: d.subject_id || null, type: d.type, date: d.due_date || null, time: d.due_time || null, title: d.title }));
}
export function grade(c) {
  const got = run(c), count = got.length === c.want.length;
  const f = Object.fromEntries(FIELDS.map(k => [k, c.want.map((w, i) => !!got[i] && (k === 'title' ? titleOk(got[i].title, w.title) : got[i][k] === w[k]))]));
  return { ...c, got, count, f, ok: count && FIELDS.every(k => f[k].every(Boolean)), core: count && FIELDS.every(k => k === 'title' || f[k].every(Boolean)) };
}
export function score(name) {
  const rows = load(name).map(grade), pct = (a, b) => b ? Math.round(a / b * 1000) / 10 : 100;
  const n = rows.reduce((s, r) => s + r.want.length, 0);
  const by = m => { const x = rows.filter(r => r.mode === m); return pct(x.filter(r => r.ok).length, x.length); };
  return { rows, all: pct(rows.filter(r => r.ok).length, rows.length), core: pct(rows.filter(r => r.core).length, rows.length), type: by('type'), voice: by('voice'), teacher: by('teacher'), count: pct(rows.filter(r => r.count).length, rows.length),
    ...Object.fromEntries(FIELDS.map(k => ['f_' + k, pct(rows.reduce((s, r) => s + r.f[k].filter(Boolean).length, 0), n)])) };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const show = process.argv[process.argv.indexOf('--show') + 1];
  const table = {};
  for (const s of ['train', 'test']) {
    const { rows, ...r } = score(s);
    table[s === 'train' ? 'ชุดฝึก' : 'ชุดสอบ'] = { ข้อ: rows.length, 'ถูกทั้งข้อ%': r.all, 'ไม่พลาดงาน%': r.core, พิมพ์: r.type, พูดเอง: r.voice, ครูพูด: r.teacher, แยกงาน: r.count, วิชา: r.f_subject, ประเภท: r.f_type, วัน: r.f_date, เวลา: r.f_time, ชื่องาน: r.f_title };
    if (process.argv.includes('--show') && show === s) for (const x of rows.filter(x => !x.ok)) {
      console.log(`\n✗ [${x.mode}] ${x.text.replaceAll('\n', ' ⏎ ')}`);
      const line = t => [t.subject || '-', t.type, t.date?.slice(5) || '-', t.time || '-', t.title].join(' ');
      console.log('  เฉลย:', x.want.map(line).join(' ;; ') || '(ไม่มีงาน)', '\n  ได้  :', x.got.map(line).join(' ;; ') || '(ไม่มีงาน)');
    }
  }
  console.table(table);
}
