// 0.72 ทำรูปให้ชัด: ทดสอบไฟล์ .wasm ตัวจริงที่ขึ้นเว็บ (build จาก rust/photo)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const module = await WebAssembly.compile(readFileSync(new URL('../assets/wasm/photo.wasm', import.meta.url)));
const run = async (px, w, h) => { const { exports: x } = await WebAssembly.instantiate(module), at = x.alloc(px.length); new Uint8Array(x.memory.buffer, at, px.length).set(px); const ok = x.enhance(at, w, h); return { ok, px: new Uint8Array(x.memory.buffer, at, px.length).slice() }; };
/** หน้ากระดาษ/กระดานจำลอง: light(x,y) = แสง 0–1 · ink(x,y) = ตรงนี้เป็นตัวหนังสือไหม */
const page = (w, h, paper, ink, light) => { const px = new Uint8Array(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, c = y % 30 < 4 && x % 20 < 12 ? ink : paper; for (let k = 0; k < 3; k++) px[i + k] = c[k] * light(x, y); px[i + 3] = 255; } return px; };
const at = (px, w, x, y) => [...px.subarray((y * w + x) * 4, (y * w + x) * 4 + 4)];

test('photo.wasm needs nothing from JavaScript (no imports, CSP-safe)', () => assert.deepEqual(WebAssembly.Module.imports(module), []));
test('shaded paper becomes white and ink stays dark', async () => {
  const w = 480, h = 360, src = page(w, h, [240, 236, 225], [70, 70, 80], x => 1 - .6 * x / w), { ok, px } = await run(src, w, h);
  assert.equal(ok, 1);
  assert.ok(at(src, w, 470, 15)[0] < 110, 'the test page really is in shadow');
  for (const x of [15, 235, 475]) assert.ok(Math.min(...at(px, w, x, 15).slice(0, 3)) > 240, `paper at ${x}: ${at(px, w, x, 15)}`);
  for (const x of [5, 225, 465]) assert.ok(Math.max(...at(px, w, x, 31).slice(0, 3)) < 90, `ink at ${x}: ${at(px, w, x, 31)}`);
});
test('a blackboard stays dark and the chalk gets brighter', async () => {
  const w = 480, h = 360, src = page(w, h, [40, 60, 48], [150, 155, 150], () => 1), { px } = await run(src, w, h);
  assert.ok(at(px, w, 235, 15)[1] < 70); assert.ok(at(px, w, 225, 31)[1] > 180);
});
test('a shaded page on a black desk is treated as paper, not as a blackboard', async () => {
  const w = 720, h = 480, src = page(w, h, [240, 236, 225], [70, 70, 80], () => .42); // กระดาษในเงา กลางโต๊ะดำ (กระดาษกินพื้นที่ราว 1/3)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (x < 200 || x > 560 || y < 70 || y > 410) src.fill(18, (y * w + x) * 4, (y * w + x) * 4 + 3);
  const { px } = await run(src, w, h);
  assert.ok(Math.min(...at(px, w, 375, 225).slice(0, 3)) > 235, `paper: ${at(px, w, 375, 225)}`);
  assert.ok(Math.max(...at(px, w, 365, 241).slice(0, 3)) < 90); assert.ok(at(px, w, 50, 225)[0] < 30, 'the desk stays black');
});
test('any size works and alpha is untouched; a wrong size is refused', async () => {
  for (const [w, h] of [[1, 1], [1, 50], [23, 25], [24, 48], [131, 7]]) { const src = page(w, h, [200, 200, 200], [20, 20, 20], () => 1); src[3] = 77; const r = await run(src, w, h); assert.equal(r.ok, 1); assert.equal(r.px[3], 77); }
  assert.equal((await run(new Uint8Array(16), 0, 4)).ok, 0);
});
