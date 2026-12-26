// 0.99.63 พิมพ์/พูดอังกฤษตอนใช้แอปเป็นอังกฤษ
import test from 'node:test';
import assert from 'node:assert/strict';
import { draftsFromEnglish } from '../src/domain/parse.js';
import { parseRemind } from '../src/domain/remind-parse.js';
import { tasksFromSpeechEn } from '../src/domain/en-parse.js';

const now = new Date(2026, 11, 23, 10, 0); // Wed 23 Dec 2026
const subjects = [
  { id: 'm', name: 'คณิตศาสตร์', aliases: ['คณิต', 'เลข', 'math'] }, { id: 't', name: 'ภาษาไทย', aliases: ['ไทย'] }, { id: 'e', name: 'ภาษาอังกฤษ', aliases: ['อังกฤษ', 'eng', 'english'] },
  { id: 's', name: 'วิทยาศาสตร์', aliases: ['วิทย์', 'science'] }, { id: 'b', name: 'ชีววิทยา', aliases: ['ชีวะ', 'bio'] }, { id: 'o', name: 'สังคมศึกษา', aliases: ['สังคม'] }, { id: 'a', name: 'Art', aliases: [] },
];
const one = t => { const [d, ...more] = draftsFromEnglish(t, { now, subjects }); assert.equal(more.length, 0, t); return [d.title, d.subject_id, d.type, d.due_date, d.due_time]; };
const CASES = [
  ['Maths worksheet 7 due tomorrow', ['Worksheet 7', 'm', 'homework', '2026-12-24', null]],
  ['math worksheet 7 due tomorrow by 4pm', ['Worksheet 7', 'm', 'homework', '2026-12-24', '16:00']],
  ['English essay due Friday', ['Essay', 'e', 'homework', '2026-12-25', null]],
  ['Science quiz next Tue', ['Quiz', 's', 'exam', '2026-12-29', null]],
  ['Biology exam on Monday at 9:30 am', ['Exam', 'b', 'exam', '2026-12-28', '09:30']],
  ['Social studies report due Jan 8', ['Report', 'o', 'homework', '2027-01-08', null]],
  ['Hand in art portfolio 5th of January 2027', ['Hand in art portfolio', 'a', 'homework', '2027-01-05', null]],
  ['Read chapter 3 in 3 days', ['Read chapter 3', null, 'homework', '2026-12-26', null]],
  ['Thai worksheet due 12/30', ['Worksheet', 't', 'homework', '2026-12-30', null]],
  ['Group project due next week', ['Group project', null, 'project', '2026-12-30', null]],
  ["Don't forget lab coat tomorrow", ["Don't forget lab coat", null, 'reminder', '2026-12-24', null]],
  ['maths due Fri', ['Homework', 'm', 'homework', '2026-12-25', null]],
  // คำที่คล้ายวันหรือวิชา แต่ไม่ใช่
  ['Draw the sun and the moon', ['Draw the sun and the moon', null, 'homework', null, null]],
  ['Write a biography', ['Write a biography', null, 'homework', null, null]],
  ['Make a chart', ['Make a chart', null, 'homework', null, null]],
  ['Page 20', ['Page 20', null, 'homework', null, null]],
  // พิมพ์ไทยในโหมดอังกฤษยังแกะได้
  ['คณิต ใบงาน 7 ส่งพรุ่งนี้', ['ใบงาน 7', 'm', 'homework', '2026-12-24', null]],
];
for (const [text, want] of CASES) test(`en: ${text}`, () => assert.deepEqual(one(text), want));

test('en: several tasks in one go', () => {
  const list = t => draftsFromEnglish(t, { now, subjects }).map(d => [d.title, d.subject_id, d.due_date]);
  assert.deepEqual(list('Homework this week:\n- Maths p.20 due Friday\n- English essay due next Monday'), [['P.20', 'm', '2026-12-25'], ['Essay', 'e', '2026-12-28']]);
  assert.deepEqual(list('Tomorrow maths page 20, English essay'), [['Page 20', 'm', '2026-12-24'], ['Essay', 'e', '2026-12-24']]);
});

test('en: reminders', () => {
  const at = t => { const r = parseRemind(t, now, true); return r.at ? `${r.at.getMonth() + 1}/${r.at.getDate()} ${r.at.getHours()}:${String(r.at.getMinutes()).padStart(2, '0')}` : r.error; };
  for (const [t, want] of [['8 pm', '12/23 20:00'], ['in 30 minutes', '12/23 10:30'], ['in half an hour', '12/23 10:30'], ['in an hour', '12/23 11:00'], ['in 2 hours', '12/23 12:00'], ['in 2 and a half hours', '12/23 12:30'],
    ['before bed', '12/23 21:00'], ['after school', '12/23 16:00'], ['tomorrow morning', '12/24 7:00'], ['Friday 6pm', '12/25 18:00'], ['tonight', '12/23 20:00'], ['tomorrow at 4', '12/24 16:00'], ['half past 8 pm', '12/23 20:30'], ['7:15 am', '12/24 7:15'], ['banana', 'unknown']]) assert.equal(at(t), want, t);
});

test('en: the teacher speaks', () => {
  const r = tasksFromSpeechEn("Okay everyone, for homework do worksheet 5 for maths by Friday. Also read chapter 4 of the English book. Don't forget the science test next Monday. That's all for today.", { now, subjects });
  assert.deepEqual(r.map(d => [d.title, d.subject_id, d.type, d.due_date]), [['Do worksheet 5 for maths', 'm', 'homework', '2026-12-25'], ['Read chapter 4 of the English book', 'e', 'homework', null], ['The science test', 's', 'exam', '2026-12-28']]);
});
