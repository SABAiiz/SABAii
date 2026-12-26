import test from 'node:test';
import assert from 'node:assert/strict';
import { COLORS, STICKERS, STAMPS, W, MAX_ST, cleanLook, lookFor, keepLook, slipDue, wrapWords, FORMS, colorsOf, fadeColor, dueParts, cardHead, dueLine, timePlace, glue, stageOf, LOOKS, SPOTS, contrast, wordsOf, PENS, penOf, coverOf, noteLines } from '../src/domain/slip.js';

const len = s => [...s].length;
const lum = hex => { const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };

test('ทุกสีของสลิปอ่านออก: บนหัวสลิป และบนกระดาษขาว', () => {
  for (const [k, [, head, , on, ink]] of Object.entries(COLORS)) {
    assert.ok(ratio(head, on) >= 4.5, `${k} หัว ${ratio(head, on).toFixed(2)}`);
    assert.ok(ratio('#FFFFFF', ink) >= 4.5, `${k} กระดาษ ${ratio('#FFFFFF', ink).toFixed(2)}`);
  }
  for (const [k, c] of Object.entries(STAMPS)) assert.ok(ratio('#FFFFFF', c) >= 4.5, k);
  for (const [k, [, c]] of Object.entries(STICKERS)) assert.ok(ratio('#FFFFFF', c) >= 1.9, `${k} ${ratio('#FFFFFF', c).toFixed(2)}`);
});
test('วันบนสลิปเป็นวันที่เต็ม ไม่ใช่ "พรุ่งนี้"', () => {
  assert.deepEqual(slipDue({ type: 'homework', due_date: '2026-12-25', due_time: '16:00' }), { label: 'กำหนดส่ง', day: 'วันศุกร์ 25 ธันวาคม 2569', time: '16:00 น.' });
  assert.deepEqual(slipDue({ type: 'exam', due_date: null, due_time: '09:00' }), { label: 'วันสอบ', day: 'ยังไม่กำหนดวัน', time: '' });
});
test('ตัดบรรทัดตามคำไทย ไม่มีตัวหาย ไม่เกินความกว้าง', () => {
  const s = 'ทำแบบฝึกหัดคณิตศาสตร์บทที่สามหน้ายี่สิบแล้วส่งครูก่อนเที่ยง', { lines, cut } = wrapWords(s, 18, len);
  assert.equal(cut, false); assert.equal(lines.join(''), s); assert.ok(lines.length > 2 && lines.every(l => len(l) <= 18));
  assert.ok(lines.every(l => !/^[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/.test(l)), 'สระหรือวรรณยุกต์ไม่ขึ้นต้นบรรทัด');
  const url = 'https://classroom.google.com/c/NjQ4MDkxMjM0NTY3/a/details'; assert.equal(wrapWords(url, 20, len).lines.join(''), url);
  assert.deepEqual(wrapWords('ก\n\n\n\nข', 10, len).lines, ['ก', '', 'ข']);
});
test('ข้อความยาวเกินโควตาลงท้ายด้วย … และยังไม่ล้นบรรทัด', () => {
  const { lines, cut } = wrapWords('อ่านหนังสือสอบวิชาชีววิทยาเรื่องเซลล์และการแบ่งเซลล์ให้จบทั้งบท', 14, len, 2);
  assert.equal(cut, true); assert.equal(lines.length, 2); assert.ok(lines[1].endsWith('…') && len(lines[1]) <= 14);
});
test('ค่าตกแต่งแปลก ๆ จากเครื่องอื่นไม่ทำให้สลิปพัง', () => {
  const k = cleanLook({ c: 'nope', p: 5, n: 9, m: 'ก'.repeat(500), pics: 'x', st: [{ i: 'star', x: 'z', y: -4, s: 99, r: 1e9 }, { i: '__proto__' }, null, { t: 'ด่วน', x: 5000, y: 10 }] });
  assert.equal(k.c, 'photo'); assert.equal(k.p, 'plain'); assert.equal(k.n, ''); assert.equal(k.m.length, 120); assert.equal(k.pics, null);
  assert.deepEqual(k.st, [{ i: 'star', x: W / 2, y: 0, s: 2.4, r: 180 }, { t: 'ด่วน', x: W, y: 10, s: 1, r: 0 }]);
  assert.equal(cleanLook({ st: Array(40).fill({ i: 'cat' }) }).st.length, MAX_ST); assert.equal(cleanLook(null).c, 'photo');
});
test('สี ลาย ชื่อ ใช้ต่อกับงานถัดไป · ข้อความกับสติกเกอร์อยู่กับงานเดิม · จำแค่ 24 งาน', () => {
  let s = keepLook(null, 'a', cleanLook({ c: 'pink', p: 'dots', n: 'นัท', m: 'สู้', st: [{ i: 'cat' }], pics: ['1'] }));
  const b = lookFor(s, 'b'); assert.deepEqual([b.c, b.p, b.n, b.m, b.st.length, b.pics], ['pink', 'dots', 'นัท', '', 0, null]);
  assert.deepEqual([lookFor(s, 'a').m, lookFor(s, 'a').st.length, lookFor(s, 'a').pics], ['สู้', 1, ['1']]);
  for (let i = 0; i < 40; i++) s = keepLook(s, 't' + i, lookFor(s, 't' + i));
  assert.equal(Object.keys(s.by).length, 24); assert.ok(s.by.t39 && !s.by.a);
  const full = cleanLook({ m: 'ก'.repeat(120), n: 'ก'.repeat(30), pics: Array(4).fill('x'.repeat(36)), st: Array(12).fill({ t: 'อย่าลืม', x: 1000.55, y: 3000.55, s: 1.25, r: -12 }) });
  let big = null; for (let i = 0; i < 40; i++) big = keepLook(big, 'x'.repeat(34) + i, full); assert.ok(Buffer.byteLength(JSON.stringify(big)) < 55000, String(Buffer.byteLength(JSON.stringify(big))));
});
test('0.99.37 แบบการ์ด: ของใหม่ = ป๊อปอัป สีตามรูป · งานที่แต่งไว้ตั้งแต่มีแต่สลิป = ยังเป็นสลิป', () => {
  assert.deepEqual([lookFor(null, 'a').f, lookFor(null, 'a').c], ['pop', 'photo']);
  const old = { c: 'red', p: 'dots', n: 'นัท', by: { a: { c: 'red', p: 'dots' } } }; assert.deepEqual([lookFor(old, 'a').f, lookFor(old, 'a').c, lookFor(old, 'a').p], ['slip', 'red', 'dots']); assert.deepEqual([lookFor(old, 'b').f, lookFor(old, 'b').c, lookFor(old, 'b').n], ['pop', 'photo', 'นัท']);
  const s = keepLook(null, 'a', cleanLook({ f: 'full', at: 'mid', bg: 'me:x1', to: 'มายด์', n: 'นัท' })), b = lookFor(s, 'b');
  assert.deepEqual([b.f, b.at, b.bg, b.n, b.to], ['full', 'mid', '', 'นัท', '']); assert.deepEqual([lookFor(s, 'a').to, lookFor(s, 'a').bg], ['มายด์', 'me:x1']);
  const bad = cleanLook({ f: 'constructor', at: 'x', bg: 'javascript:1', fy: 'z', c: '__proto__' }); assert.deepEqual([bad.f, bad.at, bad.bg, bad.fy, bad.c], ['pop', 'low', '', 40, 'photo']);
  assert.equal(colorsOf(cleanLook({ f: 'slip' })), COLORS.blue); assert.equal(Object.keys(FORMS).length, 5);
});
test('0.99.37 สีที่รูปจางลงไปหา: ตัวหนังสือขาวอ่านชัดทุกรูป', () => {
  for (const c of [[255, 255, 255], [0, 0, 0], [250, 200, 40], [40, 180, 90], [150, 110, 80]]) { const f = fadeColor(Array(4 * 4).fill([...c, 255]).flat(), 4); assert.match(f, /^#[0-9A-F]{6}$/); assert.ok(ratio(f, '#FFFFFF') >= 12, `${c} ${f}`); assert.equal(colorsOf(cleanLook({ f: 'book' }), f)[1], f); }
});
test('0.99.37 วันแบบใบปฏิทิน', () => {
  assert.deepEqual(dueParts({ type: 'homework', due_date: '2026-12-25', due_time: '16:00' }), { top: 'ส่งวันศุกร์', d: '25', month: 'ธันวาคม', short: 'ธ.ค. 69', year: '2569', time: '16:00 น.' });
  assert.equal(dueParts({ type: 'exam', due_date: '2026-12-25' }).top, 'สอบวันศุกร์'); assert.equal(dueParts({ type: 'activity', due_date: '2026-12-25' }).top, 'วันศุกร์'); assert.equal(dueParts({ due_date: null }), null);
});

test('0.99.49 บรรทัดใหญ่ของการ์ดบอกว่านี่คืออะไร ไม่พูดซ้ำ ไม่ทำชื่องานหาย', () => {
  const at = (type, title, subject) => { const v = cardHead({ type, title }, subject); return [v.head, v.detail]; };
  assert.deepEqual(at('exam', 'Eng. Test: Unit 6 (p. 74, 75)', 'อังกฤษ'), ['สอบอังกฤษ', 'Eng. Test: Unit 6 (p. 74, 75)']);
  assert.deepEqual(at('project', 'รายงาน', 'STEM'), ['งานกลุ่ม STEM', 'รายงาน']);
  assert.deepEqual(at('exam', 'สอบ', 'อังกฤษ'), ['สอบอังกฤษ', '']); assert.deepEqual(at('exam', 'สอบอังกฤษ บทที่ 3', 'อังกฤษ'), ['สอบอังกฤษ', 'บทที่ 3']); assert.deepEqual(at('exam', 'สอบอังกฤษกลางภาค', 'อังกฤษ'), ['สอบอังกฤษ', 'สอบอังกฤษกลางภาค']);
  assert.deepEqual(at('homework', 'หน้า 20', ''), ['หน้า 20', 'การบ้าน']); assert.deepEqual(at('activity', 'กีฬาสี', ''), ['กีฬาสี', '']); assert.equal(cardHead({ type: 'homework', title: 'หน้า 20', due_date: '2026-12-28' }).detail, ''); assert.deepEqual(at('reminder', 'เอาเงินมาจ่าย', ''), ['เอาเงินมาจ่าย', '']);
});
test('0.99.49 วันเป็นประโยค และเลขไม่หลุดไปขึ้นบรรทัดใหม่คนเดียว', () => {
  const exam = { type: 'exam', due_date: '2026-12-28' };
  assert.equal(dueLine(exam, 'สอบอังกฤษ'), 'วันจันทร์ที่ 28 ธันวาคม'); assert.equal(dueLine(exam, 'Unit 6'), 'สอบวันจันทร์ที่ 28 ธันวาคม');
  assert.equal(dueLine({ type: 'homework', due_date: '2027-01-05' }, 'การบ้านไทย'), 'ส่งวันอังคารที่ 5 มกราคม'); assert.equal(dueLine({ type: 'exam', due_date: null }), '');
  assert.deepEqual(wrapWords('Eng. Test: Unit 6', 16, len).lines, ['Eng. Test: Unit', '6']); assert.deepEqual(wrapWords(glue('Eng. Test: Unit 6'), 16, len).lines, ['Eng. Test:', 'Unit\u00A06']);
});
test('0.99.50 เวลากับสถานที่อยู่บรรทัดเดียวกัน · ใบปฏิทินไม่พูดซ้ำหัวข้อ · ช่วงเลขและวงเล็บไม่ขาดบรรทัด', () => {
  assert.equal(timePlace({ type: 'homework', due_date: '2027-01-05', due_time: '16:00' }, 'ห้อง 512'), 'ก่อน 16:00 น.  ห้อง 512'); assert.equal(timePlace({ type: 'exam', due_date: '2027-01-05', due_time: '09:00' }), 'เวลา 09:00 น.'); assert.equal(timePlace({ type: 'exam', due_time: '09:00' }), '');
  assert.equal(dueParts({ type: 'exam', due_date: '2026-12-28' }, 'สอบอังกฤษ').top, 'วันจันทร์'); assert.equal(dueParts({ type: 'exam', due_date: '2026-12-28' }, 'Unit 6').top, 'สอบวันจันทร์');
  const all = (s, n) => wrapWords(glue(s), n, len).lines.map(l => l.replaceAll('\u00A0', ' '));
  assert.deepEqual(all('Unit 6 (p. 74, 75)', 12), ['Unit 6', '(p. 74, 75)']); assert.ok(all('แบบฝึกหัด ข้อ 1-10', 15).some(l => l.endsWith('1-10')));
});
test('0.99.51 ฉากหลังหน้าแชร์: หัวข้ออ่านออกทั้งสองธีม · แบบที่เลือกได้เก็บค่าได้จริง', () => {
  for (const [k, c] of [...Object.entries(COLORS), ['photo', ['', '#20262B']]]) { const [lt, dk] = stageOf(c); assert.ok(contrast(lt, '#0B1B4D') >= 7, `${k} ${lt}`); assert.ok(contrast(dk, '#E6E8EA') >= 7, `${k} ${dk}`); assert.notEqual(lt, c[1]); }
  for (const [f, at] of LOOKS) { const v = cleanLook({ f, at }); assert.equal(v.f, f); if (at) assert.equal(v.at, at); } for (const f of ['book', 'full']) assert.deepEqual(LOOKS.filter(l => l[0] === f).map(l => l[1]).sort(), Object.keys(SPOTS).sort());
});

test('0.99.58 สมุด: รู้ว่าคำไหนห้ามขาดกลาง · งานที่แต่งไว้แล้วยังเป็นแบบเดิม', () => {
  assert.deepEqual(wordsOf('การบ้าน คณิตศาสตร์'), ['การบ้าน', 'คณิตศาสตร์']); assert.deepEqual(wordsOf(''), []);
  const s = keepLook(null, 'a', cleanLook({ f: 'top' })); assert.equal(lookFor(s, 'a').f, 'top'); assert.equal(lookFor(s, 'b').f, 'top'); assert.equal(LOOKS[0][0], cleanLook().f); assert.equal(cleanLook({ f: 'book' }).at, 'mid');
  for (const [, c] of Object.values(PENS)) assert.ok(contrast(c, '#F6F5F1') > 4.5, c); assert.equal(penOf('yellow'), PENS.navy); assert.equal(penOf('photo'), PENS.navy); // หมึกทุกสีอ่านออกบนกระดาษ
});

test('0.99.59 ป๊อปอัป: ทุกสีตัวหนังสืออ่านออกบนพื้น และปกสมุดไม่กลืนพื้น', () => {
  for (const c of Object.keys(COLORS)) { const [bg, cover] = coverOf(c), on = colorsOf(cleanLook({ f: 'pop', c }))[3]; assert.ok(contrast(bg, on) >= 4.5, `${c} ตัวหนังสือ ${contrast(bg, on)}`); assert.ok(contrast(bg, cover) > 1.6, `${c} ปก ${contrast(bg, cover)}`); }
  assert.equal(coverOf('photo'), coverOf('blue')); assert.equal(colorsOf(cleanLook({ f: 'pop' }), '#222222'), COLORS.blue);
});

test('0.99.60 รายละเอียดบนกระดาษ: แยกเลขข้อกับขีด ไม่ตัดเลขบทหรือเวลา', () => {
  const at = s => noteLines(s).map(l => [l.mark, l.text]);
  assert.deepEqual(at('หัวข้อ\n1. เซลล์\n2) หายใจ\n- ดินสอ\n•ยางลบ\nก. ข้อย่อย'), [['', 'หัวข้อ'], ['1', 'เซลล์'], ['2', 'หายใจ'], ['•', 'ดินสอ'], ['•', 'ยางลบ'], ['ก', 'ข้อย่อย']]);
  assert.deepEqual(at('4.3 ข้อ 1-10\n10.30 น.\nม.3 ห้อง 2\n-5 องศา\n---\n1.'), [['', '4.3 ข้อ 1-10'], ['', '10.30 น.'], ['', 'ม.3 ห้อง 2'], ['', '-5 องศา'], ['', '---'], ['', '1.']]);
  assert.deepEqual(at('ก\n\n\n\nข'), [['', 'ก'], ['', ''], ['', 'ข']]); assert.deepEqual(at(''), [['', '']]);
});
