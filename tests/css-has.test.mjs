// 0.97 กันแอปกระตุกบนมือถือสเปกต่ำ: กฎ ":has() ที่บรรพบุรุษ แล้วจบด้วย * / :nth-child / :not() / ชื่อแท็กเปล่า"
//   (เช่น .box:has(.x) *) ทำให้ Chrome คำนวณสไตล์ใหม่ทั้งหน้าทุกครั้งที่มีอะไรเปลี่ยน แม้แค่พิมพ์หนึ่งตัว
//   ทางแก้: ใช้คลาสที่โค้ดเปิดปิดเอง (body.pg-on, .modal.m-add) หรือให้ตัวท้ายมีคลาส
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const SINGLE = new Set(['body', 'h2', 'textarea']); // มีชิ้นเดียวต่อที่ = ไม่แพง
/** แบ่งข้อความตรงตัวคั่นที่อยู่นอกวงเล็บ */
const split = (s, isSep) => {
  const out = []; let depth = 0, cur = '';
  for (const ch of s) {
    if ('(['.includes(ch)) depth++;
    if (')]'.includes(ch)) depth--;
    if (!depth && isSep(ch)) { if (cur.trim()) out.push(cur.trim()); cur = ''; } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
};
// ตัดเฉพาะ :not() :nth-child() :has() … ที่ไม่ช่วยเบราว์เซอร์หาชิ้น · :is(.a, .b) มีคลาสอยู่ข้างใน = หาเจอตรงตัว ไม่แพง
const bare = c => { let p; do { p = c; c = c.replace(/:(?!is\(|where\()[\w-]+\([^()]*\)/g, ''); } while (p !== c); return c.replace(/::?(?!is\(|where\()[\w-]+/g, ''); };
export const costly = selector => {
  const parts = split(selector, ch => ' >+~\n'.includes(ch)), last = bare(parts.at(-1) || '');
  return parts.slice(0, -1).some(c => c.includes(':has(')) && !/[.#[]/.test(last) && !SINGLE.has(last);
};

test('ตัวตรวจจับกฎแพงได้จริง', () => {
  for (const s of ['body:has(#page) .pane-home *', '.mseg:has(> button:nth-child(4)) button', '.a:has(.b) > :nth-child(2)', 'html:has(#p:not([hidden])) #n :not(.x)', '.a:has(.b) :nth-child(2):not(.c)']) assert.ok(costly(s), s);
  for (const s of ['.a:has(.b)', '.a:has(.b) .c', 'body.pg-on .pane-home *', '#x:has(.y) [data-k]', 'html:has(.m) body', '.a:has(.b) :is(.c, .d)', '.a .b:has(.c)']) assert.ok(!costly(s), s);
});
for (const f of ['app', 'dark-soft', 'dark-fix', 'dark-glass']) test(`${f}.css ไม่มีกฎ :has() ที่ทำให้คำนวณใหม่ทั้งหน้า`, () => {
  const css = readFileSync(new URL(`../src/styles/${f}.css`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' ')), bad = [];
  for (const m of css.matchAll(/([^{};]+)\{[^{}]*\}/g)) for (const s of split(m[1], ch => ch === ',')) if (costly(s)) bad.push(`บรรทัด ${css.slice(0, m.index + m[1].length).split('\n').length}: ${s}`);
  assert.deepEqual(bad, []);
});
