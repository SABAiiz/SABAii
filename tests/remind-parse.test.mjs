// คำพูด → เวลาเตือน (src/domain/remind-parse.js) · รัน: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRemind } from '../src/domain/remind-parse.js';

const NOW = new Date(2026, 10, 29, 17, 47); // อา. 29 พ.ย. 17:47 (เวลาเครื่อง)
const at = s => { const r = parseRemind(s, NOW); return r.at ? `${r.at.getDate()}/${r.at.getMonth() + 1} ${String(r.at.getHours()).padStart(2, '0')}:${String(r.at.getMinutes()).padStart(2, '0')}` : r.error; };

test('ทุ่ม/โมง/บ่าย/ตี (ตัวเลขและคำ) · ไม่บอกวัน = วันนี้ ถ้ายังไม่ถึง', () => {
  assert.equal(at('สองทุ่ม'), '29/11 20:00');
  assert.equal(at('2 ทุ่มครึ่ง'), '29/11 20:30');
  assert.equal(at('เตือนฉัน 6 โมงเย็นนะ'), '29/11 18:00');
  assert.equal(at('20:15'), '29/11 20:15');
  assert.equal(at('๒๑.๐๐'), '29/11 21:00');
});
test('เวลาที่ผ่านไปแล้ววันนี้ = พรุ่งนี้', () => {
  assert.equal(at('บ่าย 3 โมงครึ่ง'), '30/11 15:30');
  assert.equal(at('ตี 5'), '30/11 05:00');
  assert.equal(at('เที่ยง'), '30/11 12:00');
});
test('อีก … นาที/ชั่วโมง (นับจากตอนนี้)', () => {
  assert.equal(at('อีก 30 นาที'), '29/11 18:17');
  assert.equal(at('อีกสามสิบนาที'), '29/11 18:17');
  assert.equal(at('อีกครึ่งชั่วโมง'), '29/11 18:17');
  assert.equal(at('อีกชั่วโมง'), '29/11 18:47');
  assert.equal(at('อีก 2 ชม.'), '29/11 19:47');
  assert.equal(at('อีก 1 ชั่วโมงครึ่ง'), '29/11 19:17');
});
test('ช่วงเวลาไม่มีตัวเลข: ก่อนนอน · คืนนี้ · พรุ่งนี้เช้า · พรุ่งนี้เย็น · เลิกเรียน', () => {
  assert.equal(at('ก่อนนอน'), '29/11 21:00');
  assert.equal(at('คืนนี้'), '29/11 20:00');
  assert.equal(at('พรุ่งนี้เช้า'), '30/11 07:00');
  assert.equal(at('พรุ่งนี้เย็น'), '30/11 18:00');
  assert.equal(at('พรุ่งนี้หลังเลิกเรียน'), '30/11 16:00');
  assert.equal(at('พรุ่งนี้'), '30/11 07:00');
  assert.equal(at('พรุ่งนี้ 3 ทุ่ม'), '30/11 21:00');
});
test('บอกวันแล้วเวลาผ่านไปแล้ว = past · ฟังไม่ออก = unknown', () => {
  assert.equal(at('วันนี้ 7 โมงเช้า'), 'past');
  assert.equal(at('อะไรก็ได้'), 'unknown');
  assert.equal(at(''), 'unknown');
});

// 0.53.68 (ศ. 11 ธ.ค. 2569)
const atN = (s, now) => { const r = parseRemind(s, now); return r.at ? `${r.at.getDate()}/${r.at.getMonth() + 1} ${String(r.at.getHours()).padStart(2, '0')}:${String(r.at.getMinutes()).padStart(2, '0')}` : r.error; };
test('0.53.68 วันในสัปดาห์ตรงกับวันนี้ + เวลายังไม่ถึง = วันนี้', () => {
  const fri10 = new Date(2026, 11, 11, 10, 0);
  assert.equal(atN('ศุกร์ 6 โมงเย็น', fri10), '11/12 18:00');
  assert.equal(atN('ศุกร์นี้ 2 ทุ่ม', fri10), '11/12 20:00');
  assert.equal(atN('ศุกร์ 9 โมงเช้า', fri10), '18/12 09:00');
  assert.equal(atN('ศุกร์หน้า 2 ทุ่ม', fri10), '18/12 20:00');
  assert.equal(atN('จันทร์หน้า', fri10), '14/12 07:00');
});
test('0.53.68 "พรุ่งนี้เช้า" หลังเที่ยงคืน (ยังไม่นอน) = เช้าวันนี้', () => {
  assert.equal(atN('พรุ่งนี้เช้า', new Date(2026, 11, 12, 0, 30)), '12/12 07:00');
  assert.equal(atN('พรุ่งนี้ 9 โมง', new Date(2026, 11, 12, 2, 0)), '12/12 09:00');
  assert.equal(atN('พรุ่งนี้เช้า', new Date(2026, 11, 11, 23, 30)), '12/12 07:00');
  assert.equal(atN('พรุ่งนี้เช้า', new Date(2026, 11, 12, 6, 0)), '13/12 07:00');
  assert.equal(atN('พรุ่งนี้ 3 ทุ่ม', new Date(2026, 11, 12, 1, 0)), '13/12 21:00');
});
test('0.53.68 "คืนนี้"/"เย็นนี้" พูดเลยเวลาแล้ว = อีก ~30 นาที (ไม่ใช่ past)', () => {
  assert.equal(atN('คืนนี้', new Date(2026, 11, 11, 21, 0)), '11/12 21:30');
  assert.equal(atN('เย็นนี้', new Date(2026, 11, 11, 19, 2)), '11/12 19:35');
  assert.equal(atN('คืนนี้ 2 ทุ่ม', new Date(2026, 11, 11, 21, 0)), 'past');
  assert.equal(atN('วันนี้ 2 ทุ่ม', new Date(2026, 11, 11, 21, 0)), 'past');
});
