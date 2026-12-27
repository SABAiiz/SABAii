// 0.99.73 เตือนอัตโนมัติ: เวลา · หลบที่ตั้งเอง · AI แค่เสนอ กฎตัดสิน (src/domain/remind-plan.js) + ข้อความ/แถวส่งของเซิร์ฟเวอร์ (compose.js)
//   สัปดาห์ที่ใช้: จันทร์ 4 ม.ค. 2027 = วันนี้
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { plan, slotNow, eveTime, cleanHint, hintKey, timesOf, toMin, GAP } from '../src/domain/remind-plan.js';
import { compose, autoRow, autoRows } from '../supabase/functions/push-reminders/compose.js';

const NOW = '2027-01-04T10:00';
const T = (id, due, x = {}) => ({ id, title: 'งาน ' + id, type: 'homework', due, time: null, created: '2027-01-01T12:00', manual: null, ...x });
const P = (tasks, x = {}) => plan({ now: NOW, tasks, rings: tasks.filter(t => t.manual).map(t => ({ at: t.manual, open: true })), ...x });
const flat = p => p.slots.map(s => `${s.at} ${s.items.map(i => i.id + i.days).join(',')}`);
const upto = (p, day) => flat(p).filter(x => x < day);
const hint = (t, x) => ({ [t.id]: { k: hintKey(t), min: 60, lead: [1], morning: false, step: '', ...x } });

test('สำเนาฝั่งเซิร์ฟเวอร์ตรงกับของแอปทุกตัวอักษร', () => {
  assert.equal(readFileSync('supabase/functions/push-reminders/plan.js', 'utf8'), readFileSync('src/domain/remind-plan.js', 'utf8'));
});
test('การบ้าน = คืนก่อนส่ง 19:00 · เลยกำหนดเตือนครั้งเดียว · หลายงานรวมรอบเดียว', () => {
  assert.deepEqual(flat(P([T('a', '2027-01-06'), T('b', '2027-01-06')])), ['2027-01-05T19:00 a1,b1', '2027-01-07T19:00 a-1,b-1']);
});
test('สอบ/โครงงานเตือนล่วงหน้าเพิ่ม · งานที่ใส่เวลาทำนานก็ด้วย', () => {
  assert.deepEqual(flat(P([T('x', '2027-01-08', { type: 'exam' })])), ['2027-01-05T19:00 x3', '2027-01-07T19:00 x1']);
  assert.deepEqual(upto(P([T('p', '2027-01-12', { type: 'project' })]), '2027-01-12'), ['2027-01-07T19:00 p5', '2027-01-10T19:00 p2', '2027-01-11T19:00 p1']);
  assert.deepEqual(upto(P([T('h', '2027-01-08', { est: 60 })]), '2027-01-08'), ['2027-01-06T19:00 h2', '2027-01-07T19:00 h1']);
});
test('จดหลังรอบเย็นของคืนก่อนส่ง → เช้าวันส่งแทน · จดวันนี้ไม่เด้ง "อีก 3 วัน" คืนนี้', () => {
  assert.deepEqual(upto(P([T('a', '2027-01-05', { created: '2027-01-04T20:10' })], { now: '2027-01-04T20:15' }), '2027-01-06'), ['2027-01-05T06:30 a0']);
  assert.deepEqual(flat(P([T('x', '2027-01-07', { type: 'exam', created: '2027-01-04T09:00' })])), ['2027-01-05T19:00 x2', '2027-01-06T19:00 x1']);
});
test('ของที่ต้องหยิบไป = คืนก่อน + เช้าวันนั้น (เสาร์อาทิตย์ 9 โมง) · กำหนดค่ำ = เย็นวันนั้นอีกครั้ง', () => {
  assert.deepEqual(flat(P([T('r', '2027-01-06', { type: 'reminder' })])), ['2027-01-05T19:00 r1', '2027-01-06T06:30 r0']);
  assert.deepEqual(flat(P([T('r', '2027-01-09', { type: 'reminder' })])), ['2027-01-08T19:00 r1', '2027-01-09T09:00 r0']);
  assert.deepEqual(upto(P([T('o', '2027-01-06', { time: '21:00' })]), '2027-01-07'), ['2027-01-05T19:00 o1', '2027-01-06T19:00 o0']);
  assert.deepEqual(flat(P([T('e', '2027-01-06', { type: 'reminder', time: '06:45' })])), ['2027-01-05T19:00 e1']); // เช้าเกินกว่าจะเตือนทัน
});

// ---------- ชนกับที่ตั้งเอง ----------
test('ตั้งเองคืนเดียวกันงานเดียวกัน → อัตโนมัติเงียบ · งานอื่นยังเตือนแต่ห่างอย่างน้อย 45 นาที', () => {
  const p = P([T('a', '2027-01-06', { manual: '2027-01-05T19:10' }), T('b', '2027-01-06')]);
  assert.deepEqual(upto(p, '2027-01-06'), ['2027-01-05T19:55 b1']);
  assert.equal(p.slots[0].moved, true); assert.deepEqual(p.muted, [{ id: 'a', day: '2027-01-05', part: 'e' }]);
});
test('ตั้งเองตอนเช้า → เย็นยังกันพลาดให้ · ตั้งเองคนละวัน → ตัดเตือนล่วงหน้า เหลือคืนก่อนส่ง', () => {
  assert.deepEqual(upto(P([T('a', '2027-01-06', { manual: '2027-01-05T07:00' })]), '2027-01-06'), ['2027-01-05T19:00 a1']);
  assert.deepEqual(flat(P([T('x', '2027-01-08', { type: 'exam', manual: '2027-01-06T18:00' })])), ['2027-01-07T19:00 x1']);
});
test('ตั้งเองไว้หลังกำหนดส่ง หรือผ่านไปแล้วหลายวัน = ไม่ปิดการเตือนก่อนส่ง', () => {
  assert.deepEqual(flat(P([T('x', '2027-01-08', { type: 'exam', manual: '2027-01-20T18:00' })])), ['2027-01-05T19:00 x3', '2027-01-07T19:00 x1']);
  assert.deepEqual(flat(P([T('x', '2027-01-08', { type: 'exam', manual: '2027-01-02T18:00' })])), ['2027-01-05T19:00 x3', '2027-01-07T19:00 x1']);
});
test('ค่ำที่ตั้งเองเต็ม → มาก่อนแทน · ไม่เกิน 21:00 · ไม่ก่อน 17:00', () => {
  const at = rings => P([T('b', '2027-01-06')], { rings: rings.map(h => ({ at: '2027-01-05T' + h, open: true })) }).slots[0].at.slice(11);
  assert.equal(at(['19:00', '20:00', '20:45']), '18:15');
  assert.equal(at(['19:00']), '19:45');
  assert.equal(at(['17:15', '18:15', '19:15', '20:15', '21:00']), '19:00'); // ไม่มีที่ว่างเลย = เวลาเดิม
  // เวลาของงานที่เสร็จไปก่อนถึงเวลา = ไม่เด้ง ไม่ต้องหลบ
  assert.equal(P([T('b', '2027-01-06')], { rings: [{ at: '2027-01-05T19:00', open: false }] }).slots[0].at, '2027-01-05T19:00');
});
test('สุ่ม 400 แบบ: วันละไม่เกิน 2 · ไม่ออกนอกช่วง · งานหนึ่งไม่ซ้ำในรอบเดียว · หลบที่ตั้งเองเมื่อมีที่ว่าง · คำนวณซ้ำได้ผลเดิม', () => {
  let n = 7; const rnd = k => (n = (n * 1103515245 + 12345) & 0x7fffffff) % k, pad = x => String(x).padStart(2, '0');
  for (let r = 0; r < 400; r++) {
    const tasks = Array.from({ length: 1 + rnd(9) }, (_, i) => T('t' + i, `2027-01-${pad(4 + rnd(14))}`, { type: ['homework', 'exam', 'project', 'activity', 'reminder'][rnd(5)],
      time: rnd(3) ? null : `${pad(6 + rnd(17))}:30`, est: rnd(4) ? null : 20 + rnd(200), created: `2027-01-0${1 + rnd(4)}T${pad(8 + rnd(14))}:00`, manual: rnd(3) ? null : `2027-01-${pad(4 + rnd(10))}T${pad(6 + rnd(16))}:${pad(rnd(12) * 5)}` }));
    const rings = tasks.filter(t => t.manual).map(t => ({ at: t.manual, open: true }));
    const p = P(tasks, { rings }), days = {};
    assert.deepEqual(P(tasks, { rings }), p);
    for (const s of p.slots) {
      const day = s.at.slice(0, 10), h = s.at.slice(11); days[day] = (days[day] || 0) + 1;
      assert.ok(days[day] <= 2 && s.key.startsWith(day));
      assert.ok(s.key.endsWith('m') ? h >= '06:00' && h <= '10:30' : h >= '17:00' && h <= '21:00', s.at);
      assert.equal(new Set(s.items.map(i => i.id)).size, s.items.length);
      if (s.moved) assert.ok(rings.every(x => Math.abs(toMin(x.at) - toMin(s.at)) >= GAP), s.at);
    }
  }
});

// ---------- เวลาที่เหมาะกับคนนี้ ----------
test('เรียนรู้เวลา: กดเสร็จราว 18:30 → เตือน 17:45 · ข้อมูลน้อย/ติ๊กรวด/กลางวัน = 19:00 · ตั้งเองนับหนักกว่า', () => {
  const at = (h, n) => Array.from({ length: n }, (_, i) => `2026-12-${String(10 + i)}T${h}`);
  assert.equal(eveTime({ done: at('18:30', 6) }), 17 * 60 + 45);
  assert.equal(eveTime({ done: at('18:30', 4) }), 19 * 60);
  assert.equal(eveTime({ done: Array(9).fill('2026-12-10T18:30') }), 19 * 60);
  assert.equal(eveTime({ done: at('12:10', 9) }), 19 * 60);
  assert.equal(eveTime({ done: at('18:00', 3), rings: at('20:00', 3).map(x => ({ at: x })) }), 20 * 60);
  assert.equal(eveTime({ done: at('22:50', 9) }), 20 * 60 + 30); // ไม่ช้ากว่า 20:30
});
test('คืนที่งานเยอะ = เตือนเร็วขึ้นให้ทำทัน · งานไกลขยับไปคืนที่ว่างกว่า', () => {
  assert.equal(P([1, 2, 3].map(i => T('a' + i, '2027-01-06', { est: 60 }))).slots.find(s => s.key === '2027-01-05e').at, '2027-01-05T18:30');
  const busy = [1, 2].map(i => T('a' + i, '2027-01-07', { est: 60, type: 'activity' })); // คืนวันที่ 6 ต้องทำ 120 นาที
  const p = P([...busy, T('x', '2027-01-09', { type: 'exam' })], { ai: hint(T('x', '2027-01-09', { type: 'exam' }), { lead: [3, 1] }) });
  assert.ok(flat(p).some(x => x.startsWith('2027-01-05T19:00') && x.endsWith('x4')), flat(p).join(' | '));
});

// ---------- AI ----------
test('AI เสนอวันล่วงหน้า/ของที่ต้องหยิบเช้า/ก้าวแรก · งานแก้แล้ว = คำแนะนำเก่าไม่ใช้ · กฎยังคุม', () => {
  const t = T('a', '2027-01-11', { title: 'โมเดลเซลล์พืช' }), ai = hint(t, { lead: [4, 1], morning: true, step: 'หาดินน้ำมัน' });
  assert.deepEqual(upto(P([t], { ai }), '2027-01-12'), ['2027-01-07T19:00 a4', '2027-01-10T19:00 a1', '2027-01-11T06:30 a0']);
  assert.equal(P([t], { ai }).slots[0].items[0].step, 'หาดินน้ำมัน');
  assert.deepEqual(upto(P([{ ...t, title: 'อื่น' }], { ai }), '2027-01-11'), ['2027-01-10T19:00 a1']);
  // AI บอกว่าไม่ต้องเตือนล่วงหน้า: สอบยังได้อย่างน้อย 2 วัน · คืนก่อนส่งยังอยู่เสมอ
  const x = T('x', '2027-01-08', { type: 'exam' });
  assert.deepEqual(flat(P([x], { ai: hint(x, { lead: [] }) })), ['2027-01-06T19:00 x2', '2027-01-07T19:00 x1']);
});
test('cleanHint: ค่าแปลกจาก AI ไม่หลุดเข้าระบบ', () => {
  assert.deepEqual(cleanHint({ min: 99999, lead: [99, 3, 3, -1, '5', 2, 1.5, 1], morning: 'yes', step: 'ก'.repeat(60) + '\n' }), { min: 600, lead: [5, 3, 2], morning: false, step: 'ก'.repeat(24) });
  assert.equal(cleanHint(null), null); assert.deepEqual(cleanHint({ lead: 'x' }), { min: null, lead: [], morning: false, step: '' });
  assert.doesNotThrow(() => P([T('a', '2027-01-06')], { ai: { a: 'x' } })); assert.doesNotThrow(() => plan({ now: NOW, tasks: [T('a', 'พรุ่งนี้')], ai: null }));
});

// ---------- รอบส่งบนเซิร์ฟเวอร์ ----------
test('slotNow: ถึงเวลา/ส่งแล้ว/เพิ่งมีอันอื่นเด้ง/พลาดไปนาน/ดึก', () => {
  const { slots } = P([T('a', '2027-01-05')]), f = (now, x) => slotNow(slots, { now: '2027-01-04T' + now, ...x })?.key || null;
  assert.equal(f('18:55'), null); assert.equal(f('19:00'), '2027-01-04e'); assert.equal(f('19:05', { sent: ['2027-01-04e'] }), null);
  assert.equal(f('19:05', { recent: 5 }), null); assert.equal(f('19:35', { recent: 35 }), '2027-01-04e'); assert.equal(f('20:30', { recent: 5 }), '2027-01-04e'); // รอไม่เกิน 90 นาที
  assert.equal(f('22:01'), null);
});
const U = (x = {}) => ({ user_id: 'u1', now: '2027-01-04T19:00', tasks: [{ ...T('a', '2027-01-05'), title: 'ใบงาน 7', subject: 'คณิตศาสตร์' }], rings: [], done: [], ai: null, recent: null, subs: [{ endpoint: 'e' }], ...x });
test('autoRow → แถวส่ง + ข้อความ · รอบเดียวกันมีอันที่ตั้งเอง = รอ · แชทไม่นับ · ข้อมูลคนหนึ่งเสียไม่ลากคนอื่น', () => {
  const r = autoRow(U());
  assert.equal(r.slot, 'a:2027-01-04e'); assert.equal(r.local_date, '2027-01-04');
  assert.deepEqual(compose(r), { title: 'ใบงาน 7 ส่งพรุ่งนี้⏰', body: '', tag: 'sabaii-auto', url: '#/note/a' });
  assert.equal(autoRows([U()], [{ user_id: 'u1', slot: 't:z@x' }]).length, 0);
  assert.equal(autoRows([U()], [{ user_id: 'u1', slot: 'rc:z@1' }]).length, 1);
  const err = console.error; console.error = () => {}; assert.equal(autoRows([U({ tasks: 5 }), null, U()]).length, 1); console.error = err;
  assert.deepEqual(autoRows(null), []);
});
test('ข้อความรวม: บรรทัดเดียว บอกวิชา · งานไกลมีก้าวแรกจาก AI', () => {
  const say = tasks => compose({ slot: 'a:x', tasks }), t = (title, days, x = {}) => ({ id: title, title, days, type: 'homework', ...x });
  assert.equal(say([t('ก', 1, { subject: 'คณิตศาสตร์' }), t('ข', 1, { subject: 'ภาษาอังกฤษ' })]).title, 'พรุ่งนี้ส่ง 2 งาน · คณิตศาสตร์ อังกฤษ⏰');
  assert.equal(say([t('ก', 1, { subject: 'เคมี' }), t('ข', 1, { subject: 'เคมี', type: 'exam' }), t('ค', 4)]).title, 'พรุ่งนี้มี 2 อย่าง · เคมี⏰ +1 งาน');
  assert.equal(say([t('ใบงาน 7', 1), t('รายงาน', -1)]).title, 'ใบงาน 7 ส่งพรุ่งนี้⏰ +1 งาน');
  assert.equal(say([t('เคมีบท 3', 3, { type: 'exam', step: 'ทวนบทที่ 1' })]).title, 'เคมีบท 3 สอบอีก 3 วัน · ทวนบทที่ 1');
  assert.equal(say([t('เอาชุดพละ', 0, { type: 'reminder' })]).title, 'เอาชุดพละ วันนี้🔥');
  assert.equal(say([t('ก', -1), t('ข', -1)]).title, 'เลยกำหนด 2 งาน · ก ข🔥');
  assert.equal(say([t('ก', 1), t('ข', 1)]).url, '#/tasks'); assert.equal(say([]), null);
});
test('timesOf: รอบต่อไปของงานเดียว', () => {
  const p = P([T('x', '2027-01-08', { type: 'exam' }), T('b', '2027-01-06')]);
  assert.deepEqual(timesOf(p, 'x', NOW).map(i => i.at), ['2027-01-05T19:00', '2027-01-07T19:00']);
});
