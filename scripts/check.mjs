// ตรวจทั้งแอปด้วยคำสั่งเดียว ใช้ทุกครั้งก่อนขึ้นเว็บ:  node scripts/check.mjs
//   เทสต์หน่วย (tests/*.test.mjs) + กดและพิมพ์จริงใน Chrome (tests/*e2e.cjs) · มีชุดไหนตก = รันซ้ำคนเดียวอีกครั้ง แยก "ตกจริง" กับ "ไม่นิ่ง"
//   node scripts/check.mjs room chat     = เฉพาะชุดที่ชื่อมีคำนี้
//   --jobs 3 = เปิดเบราว์เซอร์พร้อมกันกี่ตัว (ปกติ 2 กันเครื่องแรมน้อยค้าง) · --logs <โฟลเดอร์> = เก็บผลเต็ม
//   ต้องมี Playwright: npm i --no-save playwright (หรือชี้ SABAII_NODE_MODULES ไปโฟลเดอร์ที่มีอยู่แล้ว)
import { spawn } from 'node:child_process';
import { mkdirSync, readdirSync, statSync, writeFileSync, mkdtempSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url)), T = path.join(ROOT, 'tests');
const args = process.argv.slice(2), opt = (n, d) => { const i = args.indexOf(n); return i < 0 ? d : args.splice(i, 2)[1]; };
const jobs = Math.max(1, +opt('--jobs', 2)), logs = opt('--logs', null) || mkdtempSync(path.join(os.tmpdir(), 'sabaii-check-')), LIMIT = 12 * 60e3;
mkdirSync(logs, { recursive: true });
const want = n => !args.length || args.some(a => n.includes(a));
const suites = [
  ...(want('unit') ? [{ name: 'unit', argv: ['--test', ...readdirSync(T).filter(f => f.endsWith('.test.mjs')).map(f => path.join(T, f))] }] : []),
  ...readdirSync(T).filter(f => /e2e\.cjs$/.test(f) && want(f.replace(/\.?e2e\.cjs$/, '') || 'main')).map(f => ({ name: f.replace(/\.?e2e\.cjs$/, '') || 'main', size: statSync(path.join(T, f)).size, argv: [path.join(T, f)] }))
    .sort((a, b) => b.size - a.size), // ชุดยาวก่อน = จบพร้อม ๆ กัน
];
const env = { ...process.env, ...(process.env.SABAII_NODE_MODULES ? { NODE_PATH: process.env.SABAII_NODE_MODULES } : {}) };
const run = s => new Promise(done => {
  const t = Date.now(), p = spawn(process.execPath, s.argv, { cwd: ROOT, env }); let out = '', late = false;
  try { os.setPriority(p.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch {}
  p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { out += d; });
  const timer = setTimeout(() => { late = true; p.kill(); }, LIMIT);
  p.on('close', code => { clearTimeout(timer); writeFileSync(path.join(logs, s.name + (s.again ? '.again' : '') + '.log'), out);
    const bad = out.split('\n').filter(l => /^ตก|^✖|^not ok|Error:|TimeoutError|รวม \d/.test(l.trim())).map(l => l.trim().slice(0, 260));
    done({ name: s.name, ok: code === 0 && !late, code: late ? 'หมดเวลา' : code, sec: Math.round((Date.now() - t) / 1000), bad }); });
});
const line = r => console.log(`${r.ok ? 'ผ่าน' : 'ตก  '}  ${r.name}  ${r.sec} วิ${r.ok ? '' : `  (${r.code})\n        ` + [...new Set(r.bad)].slice(0, 14).join('\n        ')}`);
const queue = [...suites], first = [];
await Promise.all(Array.from({ length: jobs }, async () => { for (let s; (s = queue.shift());) { const r = await run(s); first.push(r); line(r); } }));
const failed = [];
for (const r of first.filter(r => !r.ok)) { // รันคนเดียว ไม่มีใครแย่งเครื่อง
  const again = await run({ ...suites.find(s => s.name === r.name), again: true });
  if (again.ok) console.log(`ไม่นิ่ง  ${r.name}  รอบสองผ่าน (ดู ${r.name}.log)`); else { failed.push(again); console.log('--- รอบสองยังตก'); line(again); }
}
console.log(`\n${suites.length - failed.length}/${suites.length} ชุดผ่าน · ผลเต็ม ${logs}`);
process.exit(failed.length ? 1 : 0);
