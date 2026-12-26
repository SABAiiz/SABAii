// Replays supabase/migrations/*.sql (file-name order) into a small model of the final database catalog, so the backend's
// security rules can be checked in plain node — this project has no local Postgres (the owner pastes each migration into
// the Supabase SQL editor). Used by tests/migrations.test.mjs.
//   functions: signature → security definer? search_path? EXECUTE grants, final body (including the in-place "edits" DO
//              blocks that patch pg_get_functiondef text with replace())
//   tables (RLS + grants) · policies · views · storage buckets · cron jobs · schema grants
// Grant model = Supabase defaults: anything new in schema public is granted to anon/authenticated/service_role directly
// (plus PUBLIC for functions), so "revoke … from public" alone still leaves anon able to call a function.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

/** Split SQL on ';' outside comments, quotes and dollar-quoted bodies. Comments outside bodies are dropped. */
export function splitStatements(sql) {
  const out = []; let cur = '', i = 0;
  while (i < sql.length) {
    const c = sql[i], n = sql[i + 1];
    if (c === '-' && n === '-') { const e = sql.indexOf('\n', i); i = e < 0 ? sql.length : e; continue; }
    if (c === '/' && n === '*') { const e = sql.indexOf('*/', i + 2); i = e < 0 ? sql.length : e + 2; continue; }
    if (c === "'") {
      let j = i + 1;
      while (j < sql.length) { if (sql[j] === "'") { if (sql[j + 1] === "'") { j += 2; continue; } break; } j++; }
      cur += sql.slice(i, j + 1); i = j + 1; continue;
    }
    if (c === '"') { const j = sql.indexOf('"', i + 1); const e = j < 0 ? sql.length : j + 1; cur += sql.slice(i, e); i = e; continue; }
    if (c === '$') {
      const m = /^\$(?:[A-Za-z_][A-Za-z0-9_]*)?\$/.exec(sql.slice(i, i + 64));
      if (m) { const j = sql.indexOf(m[0], i + m[0].length); const e = j < 0 ? sql.length : j + m[0].length; cur += sql.slice(i, e); i = e; continue; }
    }
    if (c === ';') { if (cur.trim()) out.push(cur.trim()); cur = ''; i++; continue; }
    cur += c; i++;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

/** Split on commas that are not inside parentheses or brackets. */
export function splitTop(s) {
  const out = []; let depth = 0, cur = '';
  for (const c of s) {
    if (c === '(' || c === '[') depth++; else if (c === ')' || c === ']') depth--;
    if (c === ',' && depth === 0) { out.push(cur); cur = ''; } else cur += c;
  }
  if (cur.trim()) out.push(cur);
  return out;
}

/** [text inside the parenthesis that opens at index i, index of its closing parenthesis] */
export function parenAt(s, i) {
  let d = 0;
  for (let j = i; j < s.length; j++) {
    if (s[j] === '(') d++;
    else if (s[j] === ')') { d--; if (!d) return [s.slice(i + 1, j), j]; }
  }
  return [s.slice(i + 1), s.length];
}

const TYPE_ALIAS = { int: 'integer', int4: 'integer', int8: 'bigint', int2: 'smallint', bool: 'boolean', float8: 'double precision', float4: 'real',
  timestamptz: 'timestamp with time zone', timestamp: 'timestamp without time zone', time: 'time without time zone', timetz: 'time with time zone',
  varchar: 'character varying', decimal: 'numeric' };
const TYPE_START = new Set(['timestamp', 'time', 'double', 'character', 'bit', 'interval', 'national']);

/** Schema-qualified, unquoted, lower-case name (bare names are public). */
export const qn = n => { const p = n.replace(/"/g, '').trim().toLowerCase().split('.'); return p.length >= 2 ? p.slice(-2).join('.') : 'public.' + p[0]; };

export function normType(t) {
  let s = t.trim().toLowerCase().replace(/\s+/g, ' ').replace(/^(public|pg_catalog)\./, '');
  let arr = '';
  while (s.endsWith('[]')) { arr += '[]'; s = s.slice(0, -2).trim(); }
  s = s.replace(/\s*\(.*\)$/, '').trim(); // typmods: varchar(20) → varchar
  return (TYPE_ALIAS[s] || s) + arr;
}

/** "(p_room uuid, p_title text default null)" → "uuid,text" · OUT arguments are not part of a signature */
export function argSig(args) {
  return splitTop(args)
    .map(a => a.trim().replace(/\s+default\s[\s\S]*$/i, '').replace(/\s*=\s*[\s\S]*$/, '').trim())
    .filter(Boolean)
    .map(a => {
      let toks = a.split(/\s+/);
      const mode = toks[0].toLowerCase();
      if (['in', 'out', 'inout', 'variadic'].includes(mode)) { if (mode === 'out') return null; toks = toks.slice(1); }
      if (toks.length >= 2 && !TYPE_START.has(toks[0].toLowerCase())) toks = toks.slice(1);
      return normType(toks.join(' '));
    })
    .filter(s => s != null).join(',');
}

/** "public.f(uuid, text)" → canonical key "public.f(uuid,text)" */
export const fnKey = s => { const i = s.indexOf('('); return i < 0 ? qn(s) : `${qn(s.slice(0, i))}(${argSig(s.slice(i + 1, s.lastIndexOf(')')))})`; };

/** "a.b(x, y), c(z), d" → [{ name, sig|null }] */
function fnList(s) {
  return splitTop(s).map(x => x.trim()).filter(Boolean).map(x => {
    const i = x.indexOf('(');
    return i < 0 ? { name: qn(x), sig: null } : { name: qn(x.slice(0, i)), sig: argSig(parenAt(x, i)[0]) };
  });
}

const DOLLAR = /\$([A-Za-z_][A-Za-z0-9_]*)?\$[\s\S]*?\$\1\$/g;
const dollarBody = s => { const m = /(\$(?:[A-Za-z_][A-Za-z0-9_]*)?\$)([\s\S]*?)\1/.exec(s); return m ? m[2] : ''; };
const fnAcl = schema => new Set(schema === 'public' ? ['public', 'anon', 'authenticated', 'service_role'] : ['public']);
const tableGrants = schema => new Map(schema === 'public' ? ['anon', 'authenticated', 'service_role'].map(r => [r, new Set(['all'])]) : []);
const PRIVS = ['select', 'insert', 'update', 'delete', 'truncate', 'references', 'trigger'];

/** Can `role` call this function? (anon and authenticated are members of PUBLIC) */
export const canExec = (fn, role) => fn.acl.has(role) || (role !== 'service_role' && fn.acl.has('public'));

/** order = file names in the order they were applied (default: file-name order, which is how a fresh database is built) */
export function loadCatalog(dir = 'supabase/migrations', order = null) {
  const files = order || readdirSync(dir).filter(f => f.endsWith('.sql')).sort();
  const cat = { files, fns: new Map(), tables: new Map(), policies: new Map(), views: new Map(), buckets: new Map(), cron: new Map(),
    triggers: [], schemaGrants: [], defaultPrivs: [], doBlocks: [], log: [] };
  for (const file of files) {
    const sql = readFileSync(join(dir, file), 'utf8').replace(/\r\n/g, '\n');
    for (const stmt of splitStatements(sql)) apply(cat, stmt, file);
  }
  return cat;
}

function apply(cat, stmt, file) {
  const low = stmt.replace(DOLLAR, ' $body$ ').replace(/\s+/g, ' ').trim().toLowerCase();
  let m;
  if (/^create (or replace )?(function|procedure) /.test(low)) return createFn(cat, low, stmt, file);
  if ((m = /^drop (?:function|procedure) (?:if exists )?(.+?)(?: cascade| restrict)?$/.exec(low))) {
    for (const f of fnList(m[1])) {
      const keys = f.sig == null ? [...cat.fns.values()].filter(x => x.name === f.name).map(x => x.key) : [`${f.name}(${f.sig})`];
      keys.forEach(k => cat.fns.delete(k));
    }
    return;
  }
  if ((m = /^alter (?:function|procedure) ([\w."]+)\s*\(/.exec(low))) {
    const [args, end] = parenAt(low, m[0].length - 1);
    const fn = cat.fns.get(`${qn(m[1])}(${argSig(args)})`);
    const rest = low.slice(end + 1);
    if (!fn) return cat.log.push(`${file}: alter on unknown function ${m[1]}`);
    if (/set search_path/.test(rest)) fn.searchPath = true;
    if (/security definer/.test(rest)) fn.definer = true;
    if (/security invoker/.test(rest)) fn.definer = false;
    return;
  }
  if (/^(grant|revoke) /.test(low) && / on schema /.test(low)) return cat.schemaGrants.push({ file, stmt: low });
  if (/^(grant|revoke) /.test(low) && / on (all )?(function|functions|routine|routines|procedure|procedures) /.test(low)) return grantFn(cat, low, file);
  if (/^(grant|revoke) /.test(low) && / on /.test(low) && !/ on (all sequences|sequence|type|domain|language|database|tablespace|large object|foreign) /.test(low)) return grantTable(cat, low, file);
  if ((m = /^create (?:unlogged )?table (?:if not exists )?([\w."]+)/.exec(low))) {
    const t = qn(m[1]);
    if (!cat.tables.has(t)) cat.tables.set(t, { name: t, schema: t.split('.')[0], file, rls: false, force: false, grants: tableGrants(t.split('.')[0]) });
    return;
  }
  if ((m = /^alter table (?:if exists )?(?:only )?([\w."]+) (enable|disable|force|no force) row level security/.exec(low))) {
    const t = cat.tables.get(qn(m[1]));
    if (!t) return cat.log.push(`${file}: RLS change on unknown table ${m[1]}`);
    if (m[2] === 'enable') t.rls = true; else if (m[2] === 'disable') t.rls = false; else t.force = m[2] === 'force';
    return;
  }
  if ((m = /^drop table (?:if exists )?(.+?)(?: cascade| restrict)?$/.exec(low))) { m[1].split(',').forEach(t => cat.tables.delete(qn(t))); return; }
  if ((m = /^create policy (?:"([^"]+)"|(\S+)) on ([\w."]+)(.*)$/.exec(low))) {
    const name = m[1] ?? m[2], table = qn(m[3]);
    cat.policies.set(`${table}|${name}`, { name, table, file, ...policyParts(m[4]) });
    return;
  }
  if ((m = /^drop policy (?:if exists )?(?:"([^"]+)"|(\S+)) on ([\w."]+)/.exec(low))) { cat.policies.delete(`${qn(m[3])}|${m[1] ?? m[2]}`); return; }
  if ((m = /^alter policy (?:"([^"]+)"|(\S+)) on ([\w."]+)(.*)$/.exec(low))) {
    const key = `${qn(m[3])}|${m[1] ?? m[2]}`, p = cat.policies.get(key);
    if (!p) return cat.log.push(`${file}: alter on unknown policy ${key}`);
    const parts = policyParts(m[4]);
    if (/ to /.test(m[4])) p.roles = parts.roles;
    if (parts.using != null) p.using = parts.using;
    if (parts.check != null) p.check = parts.check;
    p.file = file;
    return;
  }
  if ((m = /^create (?:or replace )?(?:materialized )?view (?:if not exists )?([\w."]+)/.exec(low))) {
    cat.views.set(qn(m[1]), { name: qn(m[1]), file, invoker: /security_invoker\s*=\s*(true|on)\b/.test(low) || /security_invoker\s*\)/.test(low) });
    return;
  }
  if ((m = /^drop (?:materialized )?view (?:if exists )?(.+?)(?: cascade| restrict)?$/.exec(low))) { m[1].split(',').forEach(v => cat.views.delete(qn(v))); return; }
  if ((m = /^insert into storage\.buckets \(([^)]*)\) values (.*)$/.exec(low))) {
    const cols = m[1].split(',').map(s => s.trim());
    const tuple = parenAt(m[2], m[2].indexOf('('))[0];
    const vals = splitTop(tuple).map(s => s.trim());
    const b = Object.fromEntries(cols.map((c, i) => [c, vals[i]]));
    const id = (b.id || '').replace(/'/g, '');
    cat.buckets.set(id, { ...(cat.buckets.get(id) || {}), ...b, id, file, upsert: / on conflict /.test(m[2]) ? m[2].slice(m[2].indexOf(' on conflict ')) : '' });
    return;
  }
  if ((m = /^update storage\.buckets set (.*) where (.*)$/.exec(low))) {
    const ids = [...m[2].matchAll(/'([\w-]+)'/g)].map(x => x[1]);
    const sets = Object.fromEntries(splitTop(m[1]).map(s => { const i = s.indexOf('='); return [s.slice(0, i).trim(), s.slice(i + 1).trim()]; }));
    ids.forEach(id => cat.buckets.set(id, { ...(cat.buckets.get(id) || { id }), ...sets, updatedIn: file }));
    return;
  }
  if ((m = /^select cron\.schedule\(\s*'([^']+)'/.exec(low))) { cat.cron.set(m[1], { name: m[1], file, command: dollarBody(stmt).trim() || stmt }); return; }
  if ((m = /^select cron\.unschedule\(\s*'([^']+)'/.exec(low))) { cat.cron.delete(m[1]); return; }
  if (/^alter default privileges /.test(low)) return cat.defaultPrivs.push({ file, stmt: low });
  if ((m = /^create (?:or replace )?(?:constraint )?trigger (\S+) .* on ([\w."]+) .*execute (?:function|procedure) ([\w."]+)\s*\(/.exec(low))) {
    cat.triggers.push({ name: m[1], table: qn(m[2]), fn: qn(m[3]), file });
    return;
  }
  if (/^do /.test(low)) {
    const body = dollarBody(stmt);
    if (!applyEdits(cat, body, file)) cat.doBlocks.push({ file, text: body.trim() });
  }
}

function createFn(cat, low, stmt, file) {
  const m = /^create (?:or replace )?(?:function|procedure) ([\w."]+)\s*\(/.exec(low);
  const name = qn(m[1]), schema = name.split('.')[0];
  const [args, end] = parenAt(low, m[0].length - 1);
  const key = `${name}(${argSig(args)})`;
  const tail = low.slice(end + 1);
  const body = (/\bas\s+(\$(?:[A-Za-z_][A-Za-z0-9_]*)?\$)([\s\S]*?)\1/i.exec(stmt) || [])[2] ?? '';
  const prev = cat.fns.get(key);
  cat.fns.set(key, {
    key, name, schema, args: args.trim(), head: tail.split(' as $body$')[0].trim(), file, firstFile: prev?.firstFile || file,
    definer: /\bsecurity definer\b/.test(tail), searchPath: /\bset search_path\b/.test(tail),
    trigger: /\breturns (trigger|event_trigger)\b/.test(tail), language: (/\blanguage (\w+)/.exec(tail) || [])[1] || '',
    body, acl: prev ? prev.acl : fnAcl(schema), patches: [],
  });
}

function grantFn(cat, low, file) {
  const isGrant = low.startsWith('grant ');
  const on = low.indexOf(' on ');
  const privs = low.slice(isGrant ? 6 : 7, on).trim();
  if (!/\b(execute|all)\b/.test(privs)) return;
  const tail = low.slice(on + 4), sep = isGrant ? ' to ' : ' from ';
  const at = tail.lastIndexOf(sep);
  const target = tail.slice(0, at).trim();
  const roles = tail.slice(at + sep.length).replace(/ (with grant option|cascade|restrict)$/, '').split(',').map(s => s.trim()).filter(Boolean);
  let keys;
  const all = /^all (?:functions|routines|procedures) in schema ([\w, ]+)$/.exec(target);
  if (all) {
    const schemas = all[1].split(',').map(s => s.trim());
    keys = [...cat.fns.values()].filter(f => schemas.includes(f.schema)).map(f => f.key);
  } else {
    keys = fnList(target.replace(/^(function|functions|routine|routines|procedure|procedures) /, ''))
      .flatMap(f => f.sig == null ? [...cat.fns.values()].filter(x => x.name === f.name).map(x => x.key) : [`${f.name}(${f.sig})`]);
  }
  for (const k of keys) {
    const fn = cat.fns.get(k);
    if (!fn) { cat.log.push(`${file}: ${isGrant ? 'grant' : 'revoke'} on unknown function ${k}`); continue; }
    roles.forEach(r => (isGrant ? fn.acl.add(r) : fn.acl.delete(r)));
  }
}

function grantTable(cat, low, file) {
  const isGrant = low.startsWith('grant ');
  const on = low.indexOf(' on ');
  const privs = splitTop(low.slice(isGrant ? 6 : 7, on)).map(p => p.trim().replace(/\s*\(/, '(')).map(p => (p === 'all privileges' ? 'all' : p));
  const tail = low.slice(on + 4), sep = isGrant ? ' to ' : ' from ';
  const at = tail.lastIndexOf(sep);
  const target = tail.slice(0, at).trim().replace(/^table /, '');
  const roles = tail.slice(at + sep.length).replace(/ (with grant option|cascade|restrict)$/, '').split(',').map(s => s.trim()).filter(Boolean);
  const all = /^all tables in schema ([\w, ]+)$/.exec(target);
  const tables = all
    ? [...cat.tables.values()].filter(t => all[1].split(',').map(s => s.trim()).includes(t.schema))
    : splitTop(target).map(x => qn(x)).map(n => cat.tables.get(n) || (cat.log.push(`${file}: grant on unknown table ${n}`), null)).filter(Boolean);
  for (const t of tables) for (const r of roles) {
    const set = t.grants.get(r) || new Set();
    for (const p of privs) {
      const base = p.replace(/\(.*/, '');
      if (isGrant) set.add(p);
      else if (base === 'all') set.clear();
      else {
        if (set.has('all')) { set.delete('all'); PRIVS.forEach(x => set.add(x)); }
        const cols = /\((.*)\)/.exec(p)?.[1].split(',').map(s => s.trim());
        for (const x of [...set].filter(x => x.replace(/\(.*/, '') === base)) {
          set.delete(x);
          // revoke update (a) from a grant of update (a, b) leaves update (b)
          const had = /\((.*)\)/.exec(x)?.[1].split(',').map(s => s.trim());
          const left = cols && had ? had.filter(c => !cols.includes(c)) : [];
          if (left.length) set.add(`${base}(${left.join(', ')})`);
        }
      }
    }
    t.grants.set(r, set);
  }
}

function policyParts(rest) {
  const cut = [' using ', ' with check '].map(k => rest.indexOf(k)).filter(i => i >= 0);
  const head = cut.length ? rest.slice(0, Math.min(...cut)) : rest;
  const clause = kw => { const i = rest.indexOf(kw); if (i < 0) return null; const j = rest.indexOf('(', i + kw.length - 1); return j < 0 ? null : parenAt(rest, j)[0].trim(); };
  return {
    cmd: (/ for (all|select|insert|update|delete)\b/.exec(head) || [, 'all'])[1],
    roles: (/ to ([\w]+(?:\s*,\s*[\w]+)*)/.exec(head) || [, 'public'])[1].split(',').map(s => s.trim()),
    restrictive: / as restrictive\b/.test(head),
    using: clause(' using '),
    check: clause(' with check '),
  };
}

/** DO blocks of the form  edits text[][] := array[[fn, $o$old$o$, $n$new$n$], …]  that patch function text with replace() */
function applyEdits(cat, body, file) {
  if (!/edits text\[\]\[\]/i.test(body)) return false;
  const fixed = /pg_get_functiondef\('([^']+)'::regprocedure\)/i.exec(body)?.[1];
  const rerunSafe = /position\s*\(\s*edits\[i\]\[3\] in def\s*\)\s*>\s*0/i.test(body); // 0027+: skip an edit whose new text is already there
  const re = /\[\s*(?:'([^']+)'\s*,\s*)?\$o\$([\s\S]*?)\$o\$\s*,\s*\$n\$([\s\S]*?)\$n\$\s*\]/g;
  let m, n = 0;
  while ((m = re.exec(body))) {
    n++;
    const key = fnKey(m[1] || fixed), fn = cat.fns.get(key);
    if (!fn) { cat.log.push(`${file}: patch ${n} targets missing function ${key}`); continue; }
    if (rerunSafe && fn.body.includes(m[3])) continue;
    if (!fn.body.includes(m[2])) { cat.log.push(`${file}: patch ${n} text not found in ${key}`); continue; }
    fn.body = fn.body.split(m[2]).join(m[3]); // SQL replace() swaps every occurrence
    fn.patches.push(file);
  }
  return true;
}

/** Database functions called by client code — rpc('name', {…}) · call('name', {…}) · '/rest/v1/rpc/name', { body: {…} }
 *  → Map(name → [{ file, keys }]) · keys = parameter names when an object literal follows the name, else null */
export function rpcCalls(paths) {
  const calls = new Map();
  const scan = p => {
    if (statSync(p).isDirectory()) { for (const e of readdirSync(p)) if (!/^(node_modules|\.git)$/.test(e)) scan(join(p, e)); return; }
    if (!/\.(m?js|ts|html)$/.test(p)) return;
    const s = readFileSync(p, 'utf8');
    for (const m of s.matchAll(/(?:\b(?:rpc|call)\(\s*['"`]|\/rest\/v1\/rpc\/)([a-z_][a-z0-9_]*)['"`]?\s*,\s*(?:\{\s*method:\s*'POST',\s*body:\s*)?/g)) {
      const at = m.index + m[0].length;
      let keys = null;
      if (s[at] === '{') {
        let d = 0, j = at;
        for (; j < s.length; j++) { if (s[j] === '{') d++; else if (s[j] === '}' && !--d) break; }
        keys = [...new Set([...s.slice(at + 1, j).matchAll(/\b(p_[a-z0-9_]+(?=\s*(?:[:,]|$))|p(?=\s*:))/g)].map(k => k[1]))];
      }
      if (!calls.has(m[1])) calls.set(m[1], []);
      calls.get(m[1]).push({ file: p, keys });
    }
  };
  paths.forEach(scan);
  return calls;
}

/** Argument names of a function's original definition: "p_room uuid, p_title text default null" → [{ name, optional }] */
export const argNames = fn => splitTop(fn.args).map(a => a.trim()).filter(Boolean).map(a => {
  const toks = a.split(/\s+/);
  return { name: toks[0], optional: /\s(default|=)\s/i.test(' ' + a + ' ') || /\bdefault\b/i.test(a) };
});
