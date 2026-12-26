// Postgres จริงชั่วคราวสำหรับเทสต์: เปิดเซิร์ฟเวอร์ในโฟลเดอร์ชั่วคราว → ใส่ของที่ Supabase มีให้ (supabase-stub.sql) → รัน migration ทุกไฟล์
//   เครื่องไม่มี Postgres = คืน null (เทสต์ข้าม) · ไม่ต่อฐานข้อมูลจริง
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, chownSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), '../..');
const BIN = ['17', '16', '15'].map(v => `/usr/lib/postgresql/${v}/bin`).find(d => existsSync(d + '/initdb'));

/** live: ใส่ของที่ค้างอยู่บนฐานข้อมูลจริง (live-extra.sql) ก่อนรัน 0033 */
export function startDb({ live = false } = {}) {
  if (!BIN) return null;
  const dir = mkdtempSync('/var/tmp/sabaii-pg-'), root = process.getuid?.() === 0;
  const run = (cmd, args) => execFileSync(root ? 'runuser' : cmd, root ? ['-u', 'postgres', '--', cmd, ...args] : args, { stdio: 'pipe' });
  if (root) { const id = n => Number(execFileSync('id', [n, 'postgres']).toString()); chownSync(dir, id('-u'), id('-g')); }
  run(BIN + '/initdb', ['-D', dir + '/data', '-U', 'postgres', '-A', 'trust', '-E', 'UTF8', '--locale=C.UTF-8']);
  run(BIN + '/pg_ctl', ['-D', dir + '/data', '-o', `-k ${dir} -c listen_addresses='' -c fsync=off`, '-w', '-l', dir + '/log', 'start']);
  const psql = (sql, { as = '', uid = '' } = {}) => {
    const pre = as ? `set role ${as}; select set_config('request.jwt.claims', '${JSON.stringify(uid ? { sub: uid, role: as } : { role: as })}', false) \\g /dev/null\n` : '';
    const r = spawnSync(BIN + '/psql', ['-h', dir, '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=verbose', '-qAt', '-f', '-'], { input: pre + sql, encoding: 'utf8', env: { ...process.env, PGOPTIONS: '-c client_min_messages=warning' } });
    if (r.status) { const e = new Error(r.stderr.trim()); e.code = /ERROR:\s+([0-9A-Z]{5}):/.exec(r.stderr)?.[1] || ''; throw e; }
    return r.stdout.trim();
  };
  const stop = () => { try { run(BIN + '/pg_ctl', ['-D', dir + '/data', '-m', 'immediate', 'stop']); } catch {} rmSync(dir, { recursive: true, force: true }); };
  try {
    psql(readFileSync(join(ROOT, 'tests/db/supabase-stub.sql'), 'utf8'));
    for (const f of readdirSync(join(ROOT, 'supabase/migrations')).filter(f => f.endsWith('.sql')).sort()) {
      // ส่วนขยายของ Supabase (pg_cron, pg_net) มีตัวแทนใน stub แล้ว
      if (live && f.includes('_0033_')) psql(readFileSync(join(ROOT, 'tests/db/live-extra.sql'), 'utf8'));
      try { psql(readFileSync(join(ROOT, 'supabase/migrations', f), 'utf8').replace(/^\s*create extension[^;]*;/gim, '')); }
      catch (e) { throw new Error(f + ': ' + e.message); }
    }
  } catch (e) { stop(); throw e; }
  return { psql, stop, rpc: (who, fn, args = '') => { const t = psql(`select public.${fn}(${args});`, who); try { return JSON.parse(t); } catch { return t || null; } } };
}
