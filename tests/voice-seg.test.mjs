// 0.99.103 ตัดเสียงเป็นท่อน (domain/voice-seg) + ถอดเสียงบนเซิร์ฟเวอร์ (ai-task mode 'hear')
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { segmenter, downsampler, toWav, loudness, rms, RATE } from '../src/domain/voice-seg.js';
import { startDb } from './db/pg.mjs';

let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
/** [วินาที, ความดัง] ต่อกัน + เสียงรอบข้าง · คำพูด = เสียงที่ดังขึ้นลงเป็นพยางค์ */
const make = (list, noise = .0008) => { const out = []; for (const [s, amp] of list) for (let i = 0; i < s * RATE; i++) { const t = i / RATE; out.push(rnd() * noise * 1.7 + amp * Math.sin(2 * Math.PI * 180 * t) * (.45 + .55 * Math.abs(Math.sin(Math.PI * 4 * t)))); } return Float32Array.from(out); };
function run(audio) { const got = [], s = segmenter({ onSegment: a => got.push(a.length / RATE) }); let heard = 0; for (let i = 0; i < audio.length; i += 683) if (s.push(audio.slice(i, i + 683)).voiced) heard++; return { got, s, heard }; }

test('พูดสองประโยค เว้นจังหวะ = สองท่อน · ช่วงเงียบไม่ถูกส่ง', () => {
  const { got } = run(make([[1, 0], [2, .1], [1.5, 0], [1.2, .1], [3, 0]]));
  assert.equal(got.length, 2); assert.ok(got[0] > 2.2 && got[0] < 3.4, String(got)); assert.ok(got[1] > 1.4 && got[1] < 2.6, String(got));
});
test('พูดเบามาก (ครูอยู่ไกล) ยังจับได้ · เสียงห้องอย่างเดียวไม่ถูกส่ง', () => {
  assert.equal(run(make([[1, 0], [2, .009], [1.5, 0]])).got.length, 1);
  assert.equal(run(make([[12, 0]])).got.length, 0);
  assert.equal(run(make([[12, 0]], .002)).got.length, 0);
});
test('ห้องเสียงดัง: ปรับตามเสียงรอบข้าง แล้วแยกคำพูดออกมาได้', () => {
  const { got, s } = run(make([[5, 0], [2, .15], [2, 0], [2, .15], [2, 0]], .02)); s.flush();
  assert.ok(got.length >= 2 && got.length <= 4, String(got)); assert.ok(got.every(x => x <= 15));
});
test('พูดยาวไม่หยุด: ตัดไม่เกิน 15 วิ ต่อท่อน และเสียงไม่หาย', () => {
  const { got, s } = run(make([[.5, 0], [40, .1]])); s.flush();
  assert.ok(got.every(x => x <= 15.1), String(got)); assert.ok(got.reduce((a, b) => a + b) > 39.8, String(got));
});
test('กดหยุดกลางประโยค = ท่อนที่ค้างถูกส่ง · เบากว่าเกณฑ์ทั้งหมด = ยังส่งให้ลองถอด · เงียบสนิท = ไม่ส่ง', () => {
  const a = run(make([[.5, 0], [1, .1]])); assert.equal(a.got.length, 0); a.s.flush(); assert.equal(a.got.length, 1);
  const b = run(make([[3, .0035]], .0003)); if (!b.got.length) b.s.flush(); assert.equal(b.got.length, 1);
  const c = run(new Float32Array(RATE * 5)); c.s.flush(); assert.equal(c.got.length, 0);
});
test('แปลงเสียง: 48/44.1 kHz → 16 kHz ความยาวตรง · WAV ถูกหัวไฟล์ · เสียงเบาถูกขยาย', () => {
  for (const r of [48000, 44100, 16000]) { const d = downsampler(r); let n = 0; for (let i = 0; i < 20; i++) n += d(new Float32Array(2048)).length; assert.ok(Math.abs(n - 40960 * RATE / r) <= 2, `${r} ${n}`); }
  const w = toWav(make([[.5, .04]])), v = new DataView(w.buffer);
  assert.equal(new TextDecoder().decode(w.slice(0, 4)), 'RIFF'); assert.equal(v.getUint32(24, true), 16000); assert.equal(v.getUint32(40, true), w.length - 44);
  let top = 0; for (let i = 44; i < w.length; i += 2) top = Math.max(top, Math.abs(v.getInt16(i, true))); assert.ok(top > 20000);
  assert.ok(loudness(.1) > loudness(.01) && loudness(0) === 0 && rms(Float32Array.of(1, -1)) === 1);
});

const res = (body, status = 200) => ({ ok: status < 400, status, json: async () => body, text: async () => JSON.stringify(body) });
function server({ text = 'คณิต ใบงานที่ 7', quota = true, gemini = 200, env = { GEMINI_API_KEY: 'g' }, finish } = {}) {
  const seen = { rpc: [], sent: null };
  const js = stripTypeScriptTypes(readFileSync('supabase/functions/ai-task/index.ts', 'utf8').replace(/^import .*$/gm, ''), { mode: 'transform' });
  let handler; const Deno = { env: { get: k => ({ SUPABASE_URL: 'https://sb', SUPABASE_SERVICE_ROLE_KEY: 'svc', SUPABASE_ANON_KEY: 'anon', ...env })[k] }, serve: f => { handler = f; } };
  const fetch = async (url, o) => {
    if (url.endsWith('/auth/v1/user')) return res(o.headers.Authorization === 'Bearer kid' ? { id: 'u1' } : {}, o.headers.Authorization === 'Bearer kid' ? 200 : 401);
    if (url.includes('/rpc/')) { seen.rpc.push(url.split('/').pop()); return res(quota); }
    seen.sent = JSON.parse(o.body); return res({ candidates: [{ finishReason: finish, content: { parts: [{ text: JSON.stringify({ text }) }] } }] }, gemini);
  };
  new Function('Deno', 'fetch', 'console', 'Anthropic', js)(Deno, fetch, { ...console, error() {} }, class {});
  return { seen, call: (body, auth = 'Bearer kid') => handler(new Request('https://fn', { method: 'POST', body: JSON.stringify(body), headers: { authorization: auth } })) };
}
const WAV = Buffer.from(toWav(make([[1, .1]]))).toString('base64');
test('ai-task hear: ส่ง WAV ให้ Gemini → ได้ข้อความ · โควตาแยก', async () => {
  const s = server({ text: ' คณิต  ใบงานที่ 7\nส่งศุกร์ ' }), r = await s.call({ mode: 'hear', audio: WAV, subjects: ['คณิตศาสตร์'] });
  assert.equal(r.status, 200); assert.deepEqual(await r.json(), { text: 'คณิต ใบงานที่ 7 ส่งศุกร์' }); assert.deepEqual(s.seen.rpc, ['ai_take_hear']);
  const [a, t] = s.seen.sent.contents[0].parts; assert.deepEqual(a.inline_data, { mime_type: 'audio/wav', data: WAV }); assert.match(t.text, /คณิตศาสตร์/); assert.match(s.seen.sent.system_instruction.parts[0].text, /speech-to-text/);
});
test('ai-task hear: ไม่ใช่เสียง/ใหญ่เกิน 400 · ไม่เข้าระบบ 401 · โควตาหมด 403 · AI ล้ม 503 · ถอดท่อนนี้ไม่ได้ = ว่าง', async () => {
  const b = { mode: 'hear', audio: WAV };
  assert.equal((await server().call({ mode: 'hear', audio: 'aGVsbG8=' })).status, 400); assert.equal((await server().call({ mode: 'hear', audio: 'UklGR' + 'A'.repeat(900_000) })).status, 400);
  assert.equal((await server().call(b, 'x')).status, 401); assert.equal((await server({ quota: false }).call(b)).status, 403); assert.equal((await server({ gemini: 503 }).call(b)).status, 503);
  const none = server({ env: { ANTHROPIC_API_KEY: 'c' } }); assert.equal((await none.call(b)).status, 503); assert.deepEqual(none.seen.rpc, []);
  assert.deepEqual(await (await server({ finish: 'SAFETY' }).call(b)).json(), { text: '' });
});
const db = startDb(); test.after(() => db?.stop());
test('ai_take_hear บน Postgres จริง: 400 ท่อนต่อวัน · ไม่กินโควตาจดงาน · ผู้ใช้เรียกเองไม่ได้', { skip: db ? false : 'เครื่องนี้ไม่มี Postgres' }, () => {
  const u = '00000000-0000-4000-8000-000000000001';
  db.psql(`insert into auth.users (id, email) values ('${u}', 'a@t.t');`);
  assert.equal(db.psql(`select bool_and(public.ai_take_hear('${u}')) from generate_series(1, 400);`).trim(), 't'); assert.equal(db.psql(`select public.ai_take_hear('${u}');`).trim(), 'f');
  assert.equal(db.psql(`select n || ' ' || hear from private.ai_usage where user_id = '${u}';`).trim(), '0 401');
  assert.equal(db.psql(`select has_function_privilege('authenticated', 'public.ai_take_hear(uuid)', 'execute');`).trim(), 'f');
});
