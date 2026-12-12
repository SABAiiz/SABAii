// Compares the live database (JSON from supabase/checks/catalog.sql) with what supabase/migrations builds.
//   node scripts/db-drift.mjs path/to/prod-catalog.json
// Reports: functions/tables/policies/buckets that exist only on one side, function bodies edited outside the migrations
// (md5 of the source), and permission differences (security definer, search_path, who may EXECUTE, RLS on/off).
// Exit code 1 = drift found. Read-only: never connects to the database itself.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { loadCatalog, argSig } from '../tests/sql-catalog.mjs';

const file = process.argv[2];
if (!file) { console.error('usage: node scripts/db-drift.mjs prod-catalog.json'); process.exit(2); }
let raw = readFileSync(file, 'utf8').trim();
let live;
try { live = JSON.parse(raw); } catch { live = JSON.parse(raw.replace(/^"|"$/g, '').replace(/""/g, '"')); } // pasted as a quoted CSV cell
if (live.catalog) live = live.catalog;
if (Array.isArray(live)) live = live[0]?.catalog || live[0];

const cat = loadCatalog('supabase/migrations');
const md5 = s => createHash('md5').update(s).digest('hex');
const ROLES = ['public', 'anon', 'authenticated', 'service_role'];
const execRoles = acl => {
  if (!acl) return ['public']; // NULL acl = default: PUBLIC may execute
  return ROLES.filter(r => acl.some(e => { const [who, rest] = e.split('='); return (who === '' ? 'public' : who) === r && /X/.test(rest.split('/')[0]); }));
};
const report = [];
const add = (section, line) => report.push([section, line]);

// functions
const want = new Map([...cat.fns.values()].map(f => [f.key, f]));
const have = new Map((live.functions || []).map(f => [`${f.schema}.${f.name}(${argSig(f.args)})`, f]));
for (const [k, f] of want) {
  const p = have.get(k);
  if (!p) { add('missing in production (migration not applied?)', k); continue; }
  if (![md5(f.body), md5(f.body.replace(/\n/g, '\r\n'))].includes(p.md5)) add('body differs (edited outside the migrations, or a migration is missing here)', k);
  if (p.definer !== f.definer) add('security definer differs', `${k}: live=${p.definer} repo=${f.definer}`);
  if (f.searchPath && !(p.config || []).some(c => c.startsWith('search_path='))) add('search_path not pinned in production', k);
  const repoRoles = ROLES.filter(r => r === 'public' ? f.acl.has('public') : f.acl.has(r));
  const liveRoles = execRoles(p.acl);
  if (repoRoles.join() !== liveRoles.join()) add('EXECUTE permission differs', `${k}: live=[${liveRoles}] repo=[${repoRoles}]`);
}
for (const k of have.keys()) if (!want.has(k)) add('only in production (not in any migration)', k);

// tables
const wantT = new Map([...cat.tables.values()].map(t => [t.name, t]));
for (const t of live.tables || []) {
  const k = `${t.schema}.${t.name}`, w = wantT.get(k);
  if (!w) { add('table only in production', k); continue; }
  if (t.rls !== w.rls) add('row level security differs', `${k}: live=${t.rls} repo=${w.rls}`);
  const anon = (t.acl || []).filter(e => e.startsWith('anon=')).join(' ');
  if (t.schema === 'public' && anon) add('signed-out visitors (anon) hold table permissions in production', `${k}: ${anon}`);
  wantT.delete(k);
}
for (const k of wantT.keys()) add('table missing in production', k);

// policies (Postgres rewrites the expressions, so compare name/command/roles only)
const wantP = new Map([...cat.policies.values()].map(p => [`${p.table}|${p.name}`, p]));
for (const p of live.policies || []) {
  const k = `${p.table}|${p.name}`.toLowerCase(), w = wantP.get(k);
  if (!w) { add('policy only in production', k); continue; }
  const roles = (Array.isArray(p.roles) ? p.roles : String(p.roles).replace(/[{}]/g, '').split(',')).map(s => s.trim()).sort().join();
  if (String(p.cmd).toLowerCase() !== w.cmd || roles !== [...w.roles].sort().join()) add('policy differs', `${k}: live=${p.cmd} to ${roles} repo=${w.cmd} to ${w.roles}`);
  wantP.delete(k);
}
for (const k of wantP.keys()) if (/^(public|private|storage|realtime)\./.test(k)) add('policy missing in production', k);

// buckets + cron
for (const b of live.buckets || []) {
  const w = cat.buckets.get(b.id);
  if (!w) add('bucket only in production', b.id);
  else if (String(b.public) !== String(w.public).replace(/'/g, '')) add('bucket visibility differs', `${b.id}: live public=${b.public}`);
}
const liveCron = new Set((live.cron || []).map(c => c.name));
for (const n of cat.cron.keys()) if (!liveCron.has(n)) add('cron job missing in production', n);

const sections = [...new Set(report.map(r => r[0]))];
console.log(`live catalog from ${live.taken_at || '?'} · repo: ${cat.files.length} migrations, ${want.size} functions\n`);
for (const s of sections) { const rows = report.filter(r => r[0] === s); console.log(`${s} (${rows.length})`); rows.forEach(r => console.log('  ' + r[1])); console.log(''); }
console.log(report.length ? `${report.length} difference(s) found` : 'no drift: production matches supabase/migrations');
process.exit(report.length ? 1 : 0);
