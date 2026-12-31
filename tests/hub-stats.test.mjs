// กฎสรุปของหน้าผู้ใช้ · การใช้งาน · ระบบ (hub/stats.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { change, people, person, usage, quotas, pushed, sysTodos, system, jobState, every, size, whyText, PLAN, totals, writers, writerRows, register, busy, work, hows } from '../hub/stats.js';
import { think } from '../hub/brain.js';

const NOW = Date.parse('2026-12-26T04:00:00Z'), ago = m => new Date(NOW - m * 6e4).toISOString(), d = i => new Date(NOW - i * 864e5).toISOString().slice(0, 10), MB = 1048576;
test('เทียบช่วงก่อน: ต่างนิดเดียวไม่เรียกว่าเพิ่ม · ไม่มีข้อมูลไม่เดา · ฐานเล็กไม่บอก %', () => {
  assert.equal(change(110, 100).dir, 0); assert.equal(change(150, 100).text, 'มากกว่า 7 วันก่อนหน้า 50% (100)'); assert.equal(change(5, 1).text, 'มากกว่า 7 วันก่อนหน้า (1)'); assert.equal(change(2, 1).dir, 0);
  assert.equal(change(5, null).dir, null); assert.match(change(5, null, { from: '2027-01-09' }).text, /9 ม\.ค\./); assert.equal(change(null, 5).text, 'ยังไม่ได้เก็บข้อมูล'); assert.equal(change(4, 40, { days: 1 }).text, 'น้อยกว่าเมื่อวานเวลานี้ 90% (40)');
});

const week = (i, n, first, back, o = {}) => ({ from: d(5 + 7 * i), n, first, back, first_done: i >= 2, back_done: i >= 3, back_kept: true, ...o });
const P = (o = {}) => ({ now: ago(0), started: d(90), total: 400, quiet: 100, windows: [1, 7, 30].map(n => ({ n, new: n * 3, new_prev: n * 3, active: n * 10, back: n * 8, active_prev: n * 10 })), weeks: Array.from({ length: 10 }, (_, i) => week(i, 20, 14, 10)), ways: [], gone: { n: 0, prev: 0, fresh: 0, rows: [] }, log: [], ...o });
test('ผู้ใช้: จดงานแรกตกลงชัด = เตือน · คนน้อย = ไม่บอกเป็น %', () => {
  const v = people(P()); assert.equal(v.first.p, 70); assert.equal(v.notes[0].tone, ''); assert.match(v.title, /คนใหม่ 21 คน พอ ๆ กับ/);
  const low = people(P({ weeks: Array.from({ length: 10 }, (_, i) => week(i, 20, i < 6 ? 8 : 16, 10)) })); assert.match(low.notes[0].t, /ลดจาก 80%/); assert.equal(low.notes[0].tone, 'low');
  assert.match(people(P({ weeks: [week(0, 3, 1, 0), week(2, 4, 4, 4)] })).notes[0].t, /ยังไม่ถึง 10 คน/);
});
test('ผู้ใช้: เพิ่งเริ่มเก็บ = บอกว่าเริ่มเมื่อไรและจะบอกได้เมื่อไร ไม่ใช่ 0%', () => {
  const v = people(P({ started: d(1), weeks: Array.from({ length: 10 }, (_, i) => week(i, 20, 14, 0, { back_kept: i < 1, back_done: false })), windows: [1, 7, 30].map(n => ({ n, new: 5, new_prev: 5, active: 9, back: 8, active_prev: null, prev_from: d(-n) })) }));
  assert.equal(v.back, null); assert.match(v.notes[1].t, /เริ่มเก็บ 25 ธ\.ค\. สัปดาห์แรกที่บอกได้/); assert.match(v.rows[0].judge, /เทียบได้ตั้งแต่/); assert.equal(v.rows[0].tone, '');
});
test('บัญชีเดียว: ชี้สิ่งที่น่าจะเป็นสาเหตุก่อน', () => {
  const p = { now: ago(0), providers: ['google'], bugs: [], devices: [], items: { tasks: 3, remind: 2 }, files: { bytes: 0 }, version: { v: '0.99.40' }, ai: 40, pushed: null, created: ago(9999) }, v = person(p, '0.99.53');
  assert.equal(v.title, 'เจอ 3 อย่างที่น่าจะเกี่ยว'); assert.match(v.notes[0].t, /ตั้งเตือนไว้ 2 งาน/); assert.ok(v.notes.some(n => /0\.99\.53/.test(n.t)));
  assert.equal(person({ ...p, devices: [{ kind: 'apple' }], version: { v: '0.99.53' }, ai: 0 }, '0.99.53').title, 'บัญชีนี้ไม่เจออะไรผิดปกติ');
});
test('การใช้งาน: วันว่างเปล่าไม่พัง', () => {
  const v = usage({ tasks: { n: 0, prev: 0, people: 0, people_prev: 0, days: [{ d: d(1), n: 0 }, { d: d(0), n: 0 }] }, rooms: { total: 0, n: 0, prev: 0, msgs: 0, msgs_prev: 0 }, ai: { limit: 40, n: 0, prev: 0, people: 0, hit: 0 }, push: { n: 0, people: 0, active: 0, active_on: 0, prev: null } });
  assert.equal(v.title, '7 วันนี้ยังไม่มีใครจดงาน'); assert.ok(!/NaN|undefined|null/.test(JSON.stringify(v.notes)));
});

const S = (o = {}) => ({ now: ago(0), jobs: [{ name: 'sabaii-push-reminders', every: '*/5 * * * *', on: true, last_at: ago(3), status: 'succeeded' }], fails: [], versions: [{ v: '0.99.53', n: 8 }, { v: '0.99.52', n: 2 }], push: Array.from({ length: 14 }, (_, i) => ({ d: d(13 - i), rounds: 288, bad: 0, sent: 50, gone: 0, failed: 1 })), sizes: Array.from({ length: 31 }, (_, i) => ({ d: d(30 - i), db: 100 * MB, files: 200 * MB, mau: 300 })), ...o });
const grow = (from, to) => Array.from({ length: 31 }, (_, i) => ({ d: d(30 - i), db: (from + (to - from) * i / 30) * MB, files: 0, mau: 1 }));
test('โควตา: บอกว่าจะเต็มเมื่อไร · ใกล้เต็มขึ้นหน้าวันนี้ · เพิ่งเก็บ = ยังไม่ทำนาย', () => {
  const q = quotas(S({ sizes: grow(340, 400) }))[0]; assert.equal(Math.round(q.p), 80); assert.equal(q.left, 50); assert.equal(q.tone, 'warn'); assert.match(q.text, /ราว 50 วัน/);
  assert.equal(quotas(S())[0].tone, ''); assert.match(quotas(S({ sizes: S().sizes.slice(-3) }))[0].text, /2 จาก 7 วัน/); assert.deepEqual(quotas({}), []);
  const full = sysTodos(S({ sizes: grow(400, 470) })); assert.equal(full[0].urgent, true); assert.match(full[0].title, /ฐานข้อมูลใช้ไป 94%/); assert.match(sysTodos(S({ sizes: grow(400, 501) }))[0].title, /เต็มโควตา/);
  assert.equal(PLAN.db, 500 * MB); assert.equal(size(1.5 * 1024 * MB), '1.5 GB');
});
test('หน้าวันนี้: ใกล้เต็ม = เรื่องด่วน · ยังไม่ได้เช็ก = ไม่พูดถึงโควตา', () => {
  const base = { now: ago(0), started: d(20), days: [{ d: d(0), active: 1 }], bugs: [], versions: [{ v: '0.99.53', at: ago(60), people: 9 }], reports: [], errors: {}, jobs: S().jobs, net: { n: 0, bad: 0 } };
  const t = think(base, sysTodos(S({ sizes: grow(400, 470) }))); assert.equal(t.lead.type, 'plan'); assert.match(t.verdict, /1 เรื่องต้องรีบดู/);
  assert.ok(think(base, []).ok.includes('โควตา Supabase ยังเหลือ')); assert.ok(!JSON.stringify(think(base)).includes('โควตา Supabase'));
});
test('แจ้งเตือน: ส่งไม่ถึงเยอะ = เตือนพร้อมสาเหตุ · ยังไม่เคยเก็บ = ไม่มีค่า ไม่ใช่ 0', () => {
  const bad = S({ push: S().push.map((x, i) => (i > 11 ? { ...x, sent: 5, failed: 20 } : x)), fails: [{ why: 'fcm-key', n: 40 }] }), t = sysTodos(bad); assert.match(t[0].sub, /ส่งไม่ถึง 40 จาก 50 ครั้ง ส่วนใหญ่เพราะยังไม่ได้ตั้งกุญแจ/);
  const none = pushed(S({ push: S().push.map(x => ({ d: x.d, rounds: null, sent: null, failed: null })) })); assert.equal(none.now, null); assert.equal(none.p, null); assert.equal(pushed(S()).p, 98);
  assert.match(whyText('web 403'), /เบราว์เซอร์ไม่รับ/); assert.match(whyText('fcm 503'), /ล่ม/);
});
test('งานอัตโนมัติ: ช้า ปิด ล้มเหลว ยังไม่ถึงรอบ แยกกันถูก', () => {
  const j = o => jobState({ on: true, every: '23 * * * *', last_at: ago(30), status: 'succeeded', ...o }, NOW);
  assert.deepEqual([j(), j({ on: false }), j({ last_at: null }), j({ last_at: ago(200) }), j({ status: 'failed' }), jobState({ on: true, every: '17 20 * * *', last_at: ago(600), status: 'succeeded' }, NOW)], ['ok', 'off', 'wait', 'late', 'bad', 'ok']);
  assert.deepEqual(['*/5 * * * *', '23 * * * *', '17 20 * * *'].map(every), ['ทุก 5 นาที', 'ทุกชั่วโมง', 'ทุกวัน 03:17']);
  assert.equal(system(S(), { ok: true }).title, 'ระบบทำงานปกติ โควตายังเหลือ'); assert.equal(system(S(), { ok: false }).title, 'เว็บเปิดไม่ได้ตอนนี้'); assert.equal(system(S(), { ok: true }).share, 80); assert.match(system(S({ jobs: null }), { ok: true }).title, /เช็กงานอัตโนมัติไม่ได้/);
});

const row = (now, prev, all = 99, days = Array(30).fill(1)) => ({ now, prev, all, days }), ROWS = { active: row([5, 9, 20], [null, null, null]), signups: row([0, 1, 4], [0, 0, 2]), tasks: row([2, 40, 90], [0, 20, 95]), writers: row([1, 5, 8], [1, 6, 8]), rooms: row([0, 2, 3], [0, 9, 3]), msgs: row([0, 10, 30], [0, 10, 30]), ai: row([1, 2, 3], [null, 2, null], null), safe: row([100, 97, 99], [99, 100, 99.5], null), gone: row([0, 6, 8], [0, 1, 8]) };
test('ภาพรวม: เพิ่ม/ลด/เท่าเดิมถูก · ลบบัญชีเพิ่ม = สีแดง · ไม่มีให้เทียบ = เว้นว่าง', () => {
  const t = totals({ now: ago(0), rows: ROWS }), r = k => t.rows.find(x => x.key === k).cells;
  assert.deepEqual(r('tasks').map(c => [c.text, c.tone]), [['เดิม 0', ''], ['เพิ่มจาก 20', 'good'], ['เดิม 95', '']]); assert.deepEqual(r('gone').map(c => [c.text, c.tone]), [['เท่าเดิม', ''], ['เพิ่มจาก 1', 'low'], ['เท่าเดิม', '']]);
  assert.deepEqual(r('active').map(c => c.text), ['', '', '']); assert.deepEqual([r('safe')[1].show, r('safe')[1].text, r('safe')[0].text], ['97%', 'ลดจาก 100%', 'เดิม 99%']); assert.equal(t.rows.find(x => x.key === 'ai').all.v, null);
  assert.equal(t.text, 'เทียบ 7 วันก่อนหน้า ที่เพิ่มคือ งานที่จด ลบบัญชี ที่ลดคือ ห้องที่มีคนใช้ ใช้ได้โดยไม่เจอบั๊ก'); assert.deepEqual([t.days.length, t.days.at(-1)], [30, '2026-12-26']);
});
test('ภาพรวม: ไม่มีใครใช้ 7 วัน = บอกตรง ๆ · % ที่ยังไม่ได้เก็บไม่กลายเป็น 0', () => {
  const none = Object.fromEntries(Object.keys(ROWS).map(k => [k, k === 'safe' ? row([null, null, null], [null, null, null], null) : row([0, 0, 5], [0, 0, 5])])), t = totals({ now: ago(0), rows: none });
  assert.equal(t.text, '7 วันนี้ยังไม่มีการใช้งาน'); const c = t.rows.find(x => x.key === 'safe').cells[0]; assert.deepEqual([c.v, c.show, c.text], [null, '', 'ยังไม่ได้เก็บ']);
});

const span = (o = {}) => ({ k: 7, self: 20, open: 30, never: 4, stopped: 3, tasks: 100, top5: 25, steady: 8, ways: { text: 60, photo: 40, gc: 5 }, ...o }), WD = (o = {}) => ({ now: ago(0), today: d(0), started: d(5), spans: [span({ k: 1, stopped: 0 }), span(o), span({ k: 30 })], rows: [] });
test('ใครจดงาน: วิธีจดไม่รวมงานที่ได้มา · กระจุกบอกเมื่อมีคนพอ · วันนี้ไม่มีกลุ่มหยุดจด', () => {
  const v = writers(WD(), 1), t = JSON.stringify(v.notes); assert.equal(v.title, '7 วันนี้จดเอง 20 คน จาก 50 คนที่เปิดแอป'); assert.match(t, /พิมพ์ 60% รูป 40%"/); assert.match(t, /5 งานที่ Classroom/); assert.doesNotMatch(t, /กระจุก/);
  assert.match(JSON.stringify(writers(WD({ top5: 60 }), 1).notes), /5 คนแรกจดรวมกัน 60%/); assert.doesNotMatch(JSON.stringify(writers(WD({ self: 6, top5: 95 }), 1).notes), /กระจุก/); assert.deepEqual(writers(WD(), 0).groups.map(g => g[0]), ['self', 'open']);
  const none = { k: 7, self: 0, open: 0, never: 0, stopped: 0, tasks: 0, top5: 0, steady: 0, ways: {} }, e = writers({ ...WD(), spans: [none, none, none] }, 1); assert.equal(e.title, '7 วันนี้ยังไม่มีใครเปิดแอป'); assert.deepEqual(e.notes, []); assert.deepEqual(hows({ gc: 3 }), []);
});
test('ใครจดงาน: เรียงคนจดมากก่อน · ใบเช็กชื่อแยกไม่ได้เปิดกับไม่รู้', () => {
  const r = (n, prev, seen, days = {}, opens = []) => ({ n: [0, n, n], prev: [0, prev, 0], seen, last: null, days, opens }), D = { ...WD(), rows: [r(1, 0, ago(5)), r(9, 0, ago(9)), r(0, 4, ago(20)), r(0, 0, ago(60 * 24 * 9)), r(0, 0, null)] };
  assert.deepEqual(writerRows(D, 1, 'self').map(x => x.n[1]), [9, 1]); assert.equal(writerRows(D, 1, 'open').length, 1); assert.equal(writerRows(D, 1, 'stopped').length, 1);
  const g = register(D, r(1, 0, ago(1), { 13: 2, 2: 1 }, [11])); assert.equal(g.length, 14); assert.deepEqual([g[13].n, g[11].open, g[10].open, g[8].open, g[2].open], [2, true, false, null, true]); assert.equal(g[13].d, d(0)); assert.equal(register({ ...D, started: null }, r(0, 0, null))[13].open, null);
});
test('คนเดียวจดยังไง: ช่วงเวลา · งานน้อยไม่เดา · ยังไม่เคยจด', () => {
  const H = o => Array.from({ length: 24 }, (_, i) => o[i] || 0); assert.equal(busy(H({ 15: 4 })), null); assert.match(busy(H({ 15: 6, 16: 3, 21: 1 })).text, /ส่วนใหญ่ช่วง 14:00 ถึง 17:00 \(90%/); assert.match(busy(Array(24).fill(1)).text, /กระจายทั้งวัน/); assert.match(busy(H({ 23: 9 })).text, /21:00 ถึง 24:00/);
  const base = { now: ago(0), total: 0, n: 0, prev: 0, first: null, last: null, ways: {}, hours: H({}), days: [], due: { ontime: 0, late: 0, over: 0, left: 0 } }; assert.deepEqual(work(base), { title: 'ยังไม่เคยจดเองเลย', notes: [] });
  const v = work({ ...base, total: 9, n: 6, prev: 2, first: ago(9e4), last: ago(5), ways: { text: 6, gc: 2 }, days: [{ n: 4 }, { n: 0 }, { n: 2 }], due: { ontime: 3, late: 1, over: 9, left: 0 } }); assert.match(v.notes[0].t, /จด 2 วันใน 30 วัน/); assert.equal(v.notes.find(n => n.k === 'ส่งทันไหม').tone, 'low'); assert.match(JSON.stringify(v.notes), /Classroom ส่งมา 2 งาน/);
});
