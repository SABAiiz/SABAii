// 0.99.72 Edge Function จริง (ถอดชนิดข้อมูลของ TypeScript แล้วรันใน vm · Deno/fetch/AI ปลอม)
//   ai-task mode 'remind' = AI เสนอแผนเตือน · push-reminders = รอบส่ง: ที่ตั้งเองกับอัตโนมัติไม่เด้งพร้อมกัน
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import * as composeJs from '../supabase/functions/push-reminders/compose.js';

const res = (body, status = 200) => ({ ok: status < 400, status, json: async () => body, text: async () => JSON.stringify(body) });
/** โหลด index.ts · คืนฟังก์ชันยิงคำขอ */
function load(name, { env = {}, fetch, inject = {} }) {
  const js = stripTypeScriptTypes(readFileSync(`supabase/functions/${name}/index.ts`, 'utf8').replace(/^import .*$/gm, ''), { mode: 'transform' });
  let handler;
  const Deno = { env: { get: k => ({ SUPABASE_URL: 'https://sb', SUPABASE_SERVICE_ROLE_KEY: 'svc', SUPABASE_ANON_KEY: 'anon', ...env })[k] }, serve: f => { handler = f; } };
  const quiet = { ...console, error() {} };
  new Function('Deno', 'fetch', 'console', ...Object.keys(inject), js)(Deno, fetch, quiet, ...Object.values(inject));
  return (body, headers = {}) => handler(new Request('https://fn', { method: 'POST', body: JSON.stringify(body), headers }));
}
const AUTH = { authorization: 'Bearer kid' };

function ai({ reply, quota = true, gemini = 200, env = { GEMINI_API_KEY: 'g' } }) {
  const seen = { rpc: [], prompt: '', system: '' };
  const call = load('ai-task', { env, inject: { Anthropic: class {} }, fetch: async (url, o) => {
    if (url.endsWith('/auth/v1/user')) return res(o.headers.Authorization === 'Bearer kid' ? { id: 'u1' } : {}, o.headers.Authorization === 'Bearer kid' ? 200 : 401);
    if (url.includes('/rpc/')) { seen.rpc.push(url.split('/').pop()); return res(quota); }
    const b = JSON.parse(o.body); seen.prompt = b.contents[0].parts[0].text; seen.system = b.system_instruction.parts[0].text; seen.schema = b.generationConfig.responseSchema;
    return res({ candidates: [{ content: { parts: [{ text: JSON.stringify(reply) }] } }] }, gemini);
  } });
  return { call, seen };
}
const TASK = { id: 't1', title: 'รายงานระบบสุริยะ', type: 'project', subject: 'วิทยาศาสตร์', due: '2027-01-20', time: '', details: '10 หน้า' };

test('ai-task remind: ส่งเฉพาะช่องที่ใช้ → ได้แผนต่องาน · id ที่ AI แต่งเอง = ทิ้ง · ใช้โควตาแยก', async () => {
  const { call, seen } = ai({ reply: { plans: [{ id: 't1', min: 180, lead: [5, 2], morning: true, step: 'หาข้อมูล 3 หัวข้อ' }, { id: 'ผี', min: 1, lead: [], morning: false, step: '' }] } });
  const r = await call({ mode: 'remind', today: '2027-01-04', tasks: [{ ...TASK, secret: 'x' }, { id: 't2', title: '', due: '2027-01-09' }, { id: 't3', title: 'ไม่มีวัน' }], others: [{ title: 'สอบเคมี', type: 'exam', due: '2027-01-19' }] }, AUTH);
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { plans: { t1: { min: 180, lead: [5, 2], morning: true, step: 'หาข้อมูล 3 หัวข้อ' } } });
  assert.deepEqual(seen.rpc, ['ai_take_remind']);
  const sent = JSON.parse(seen.prompt.match(/<student_tasks>\n(.*)\n<\/student_tasks>/s)[1]);
  assert.deepEqual(sent, { plan: [{ id: 't1', title: TASK.title, type: 'project', subject: 'วิทยาศาสตร์', due: '2027-01-20', details: '10 หน้า' }], also_due: [{ title: 'สอบเคมี', type: 'exam', subject: '', due: '2027-01-19' }] });
  assert.match(seen.system, /lead:/); assert.ok(seen.schema.properties.plans);
});
test('ai-task remind: ไม่เข้าระบบ 401 · ไม่มีงาน 400 · โควตาหมด 403 · AI ล้ม 503 · ไม่มีกุญแจ = ไม่กินโควตา', async () => {
  const body = { mode: 'remind', today: '2027-01-04', tasks: [TASK] };
  assert.equal((await ai({}).call(body)).status, 401);
  assert.equal((await ai({}).call({ ...body, tasks: [] }, AUTH)).status, 400);
  assert.equal((await ai({ quota: false }).call(body, AUTH)).status, 403);
  assert.equal((await ai({ gemini: 503 }).call(body, AUTH)).status, 503);
  const none = ai({ env: {} }); assert.equal((await none.call(body, AUTH)).status, 503); assert.deepEqual(none.seen.rpc, []);
});
test('ai-task จดงานแบบเดิมยังเหมือนเดิม', async () => {
  const { call, seen } = ai({ reply: { note: '', tasks: [{ title: 'ใบงานที่ 7', subject: 'คณิตศาสตร์', type: 'homework', due_date: '2027-01-05', due_time: '', details: '' }] } });
  const r = await call({ text: 'ใบงาน7 คณิตพรุ่งนี้', today: '2027-01-04', subjects: ['คณิตศาสตร์'] }, AUTH);
  assert.equal((await r.json()).tasks[0].title, 'ใบงานที่ 7'); assert.deepEqual(seen.rpc, ['ai_take']); assert.ok(seen.schema.properties.tasks);
});

function cron({ manual = [], auto }) {
  const sent = [], marked = [];
  const call = load('push-reminders', { inject: { ...composeJs, webpush: { setVapidDetails() {}, sendNotification: async (s, m) => { sent.push(JSON.parse(m).title); } } }, fetch: async (url, o) => {
    const fn = url.split('/').pop();
    if (fn === 'push_config') return res({ cron_key: 'k', vapid_private: 'v', vapid_public: 'p' });
    if (fn === 'push_due') return res(manual);
    if (fn === 'push_auto_due') return auto ? res(auto) : res({ message: 'no function' }, 404);
    if (fn === 'push_mark_sent') { marked.push(...JSON.parse(o.body).p_rows.map(r => r.slot)); return res(null); }
    return res([]);
  } });
  return { run: async () => { const r = await call({ run: 'cron' }, { 'x-cron-key': 'k' }); assert.equal(r.status, 200); return { sent, marked }; } };
}
const SUBS = [{ endpoint: 'https://fcm.googleapis.com/x', p256dh: 'p', auth: 'a' }];
const USER = { user_id: 'u1', now: '2027-01-04T19:00', tasks: [{ id: 'a', title: 'ใบงาน 7', type: 'homework', due: '2027-01-05', time: null, created: '2027-01-01T10:00' }], rings: [], done: [], ai: null, recent: null, subs: SUBS };
const MANUAL = [{ user_id: 'u1', slot: 't:z@2027-01-04T12:00:00.000Z', subject: null, local_date: '2027-01-04', tasks: [{ id: 'z', title: 'ท่องศัพท์', days: null }], subs: SUBS }];
test('push-reminders: อัตโนมัติเด้งแล้วจด · มีที่ตั้งเองรอบเดียวกัน = ที่ตั้งเองเด้งอย่างเดียว · ฐานข้อมูลยังไม่มีฟังก์ชันใหม่ = ของเดิมยังส่ง', async () => {
  assert.deepEqual(await cron({ auto: [USER] }).run(), { sent: ['ใบงาน 7 ส่งพรุ่งนี้⏰'], marked: ['a:2027-01-04e'] });
  assert.deepEqual((await cron({ manual: MANUAL, auto: [USER] }).run()).sent, ['ท่องศัพท์ ถึงเวลาแล้ว⏰']);
  assert.deepEqual((await cron({ manual: MANUAL }).run()).sent, ['ท่องศัพท์ ถึงเวลาแล้ว⏰']);
});
