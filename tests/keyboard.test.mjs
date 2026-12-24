// 0.99.7 ใช้แอปด้วยแป้นพิมพ์: ของที่ตามองไม่เห็นต้องกดไม่โดน · ของที่เลือกอยู่ต้องมองเห็น
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const css = read('src/styles/app.css'), kit = read('src/ui/kit.js'), tasks = read('src/features/tasks.js'), home = read('src/features/home.js'), ned = read('src/features/noteedit.js');

test('แถบแจ้งเตือนที่หายแล้ว: ปุ่มกดไม่ได้ทันที และถูกล้างหลังจางจบ', () => {
  const f = kit.match(/function hideToast\(\) \{[\s\S]*?\n\}/)[0];
  assert.match(f, /querySelectorAll\('button'\)\.forEach\(b => \{ b\.inert = true; \}\)/);
  assert.match(f, /if \(!toastNow\) el\.replaceChildren\(\)/);
  assert.doesNotMatch(f, /el\.inert|el\.hidden|el\.remove\(\)/); // กล่องแถบคือที่ที่โปรแกรมอ่านจอเฝ้าฟัง ห้ามซ่อน
});
test('ปุ่มที่โฟกัสไม่จมใต้แถบเมนู: กล่องเลื่อนทั้งสองเผื่อที่เท่ากับที่เว้นไว้ให้เมนู', () => {
  assert.match(css, /#page, #sheet\.full \.pane-home \{ scroll-padding-bottom: calc\(110px \+ var\(--safe-b\)\); \}/);
});
test('ปกคลัง: หยุดเลื่อนเองเมื่อแตะหรือเลือก และจำไว้นอก cover() (หน้าวาดใหม่แล้วยังหยุด)', () => {
  assert.match(tasks, /^let coverAt = 0, coverTimer = 0, coverStill = false;/m);
  assert.match(tasks, /\['pointerdown', 'focusin'\][^\n]*coverStill = true/);
  assert.match(tasks, /document\.hidden \|\| coverStill \|\| calm\(\)/);
});
test('ช่องพิมพ์ตัวอย่าง: ครบหนึ่งรอบแล้วหยุดจริง ไม่วน', () => {
  assert.match(home, /e === ex\.length - 1\) \{ clearInterval\(typeTimer\)/);
  assert.doesNotMatch(home, /% ex\.length/);
});
test('ตัวกรองคลังจำไว้ตอนรีเฟรช', () => {
  assert.match(tasks, /tb\.go\(\); keepTab\(\); app\.refresh\(\)/);
});
test('ช่องติ๊กในหน้าเขียน: Tab ถึง และทุกจุดที่แถวเปลี่ยนต้องบอกสถานะใหม่', () => {
  const box = ned.match(/h\('button\.ned-ck', \{[^\n]*/)[0];
  assert.match(box, /role: 'checkbox'/); assert.doesNotMatch(box, /tabindex/);
  for (const line of ned.split('\n').filter(l => /classList\.(remove\('ck', 'on'\)|toggle\('ck')/.test(l))) {
    const at = ned.indexOf(line);
    assert.match(ned.slice(at, at + line.length + 320), /syncTick\(r\)/, line.trim().slice(0, 80));
  }
});
