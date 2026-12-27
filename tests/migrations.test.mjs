// Backend rules checked against supabase/migrations without a database (tests/sql-catalog.mjs replays every file in
// file-name order — the order a fresh database is built in). Each rule is a security or stability guarantee:
// if a later migration breaks one (a new table without RLS, a function anon can call, a policy that calls a function that
// was never created, a client call the server would reject), this fails before the SQL reaches the live project.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadCatalog, rpcCalls, canExec, argNames } from './sql-catalog.mjs';

const cat = loadCatalog('supabase/migrations');
const fns = [...cat.fns.values()];
const pub = fns.filter(f => f.schema === 'public');
const named = n => pub.filter(f => f.name === 'public.' + n);

test('every in-place patch (DO … edits) finds the text it replaces, so a fresh database builds', () => {
  assert.deepEqual(cat.log, []);
});

test('every function called from a function body or a policy exists', () => {
  const have = new Set(fns.map(f => f.name)), tables = new Set(cat.tables.keys());
  const refs = new Set();
  const scan = (text, where) => { for (const m of String(text).matchAll(/\b(private|public)\.([a-z_][a-z0-9_]*)\s*\(/g)) { const n = `${m[1]}.${m[2]}`; if (!have.has(n) && !tables.has(n)) refs.add(`${n} ← ${where}`); } };
  fns.forEach(f => scan(f.body, f.key));
  cat.policies.forEach(p => scan(`${p.using} ${p.check}`, `policy "${p.name}"`));
  assert.deepEqual([...refs], []);
});

test('public tables have row level security and grant nothing to signed-out visitors', () => {
  const bad = [...cat.tables.values()].filter(t => t.schema === 'public' && (!t.rls || t.grants.get('anon')?.size)).map(t => t.name);
  assert.deepEqual(bad, []);
});

test('security definer functions pin search_path', () => {
  assert.deepEqual(fns.filter(f => f.definer && !f.searchPath).map(f => f.key), []);
});

// log_client_error: the app may crash before sign-in · app_notice_get: the announcement banner (hub, 0026)
const ANON_OK = new Set(['public.log_client_error', 'public.app_notice_get',
  // วิดเจ็ตหน้าจอ (0029_widget) ไม่มีบัญชีล็อกอิน → ยืนยันด้วยกุญแจสุ่ม 64 ตัวที่เก็บแบบแฮช (ตรวจในเทสต์ถัดไป)
  'public.widget_feed', 'public.widget_done', 'public.widget_add',
  'public.study_send']); // แบบสอบถาม /study/ ตอบได้โดยไม่มีบัญชี · จำกัดความถี่ในฟังก์ชัน (0042)
test('signed-out visitors can call only the functions meant for them', () => {
  assert.deepEqual(pub.filter(f => canExec(f, 'anon') && !ANON_OK.has(f.name)).map(f => f.key), []);
});

test('widget functions open to signed-out callers check the hashed widget key first', () => {
  for (const n of ['widget_feed', 'widget_done', 'widget_add']) assert.match(pub.find(f => f.name === 'public.' + n).body, /uid uuid := private\.widget_user\(p_key\)|uid := private\.widget_user\(p_key\)/, n);
  assert.match(cat.fns.get('private.widget_user(text)').body, /\^\[0-9a-f\]\{64\}\$[\s\S]*key_hash = private\.widget_hash\(p_key\)/);
});

test('no function has two signatures (an old overload stays callable without newer checks)', () => {
  const count = new Map();
  pub.forEach(f => count.set(f.name, (count.get(f.name) || 0) + 1));
  assert.deepEqual([...count].filter(([, n]) => n > 1).map(([name]) => name), []);
});

const SERVICE_ONLY = ['push_due', 'push_room_due', 'push_chat_due', 'push_mark_sent', 'push_drop', 'push_subs_of', 'push_config', 'push_set_vapid', 'custom_access_token_hook',
  'push_classroom_due', 'classroom_save', 'classroom_drop', 'classroom_take', 'classroom_due', 'classroom_mark', 'classroom_courses', 'classroom_state', 'classroom_apply', 'classroom_cron_ok'];
test('push, cron and auth-hook functions cannot be called by app users', () => {
  const bad = pub.filter(f => SERVICE_ONLY.includes(f.name.slice(7)) && (canExec(f, 'anon') || canExec(f, 'authenticated')));
  assert.deepEqual(bad.map(f => f.key), []);
});

test('storage buckets are private and accept only images (+ JSON notebook pages)', () => {
  assert.ok(cat.buckets.size >= 2);
  for (const b of cat.buckets.values()) {
    // 0.53.71 ข้อยกเว้นเดียว: รูปโปรไฟล์ (0029) public เพราะทุกจอโชว์ <img src=avatar_url> แบบรูป Google · ต้องเป็น JPEG เล็ก ๆ เท่านั้น
    if (b.id === 'avatars') {
      assert.match(String(b.allowed_mime_types), /^array\['image\/jpeg'\]$/, 'avatars: JPEG only');
      assert.ok(Number(b.file_size_limit) <= 524288, 'avatars: 512 KB max');
      continue;
    }
    assert.equal(String(b.public).replace(/'/g, ''), 'false', `${b.id} must stay private`);
    assert.doesNotMatch(String(b.allowed_mime_types), /svg|html|javascript|xml/i, `${b.id} must not accept active content`);
  }
});

test('no views (a view owned by postgres would bypass RLS)', () => {
  assert.deepEqual([...cat.views.values()].filter(v => !v.invoker).map(v => v.name), []);
});

test('every database call in the app reaches exactly one function a signed-in user may call, with matching parameter names', () => {
  const problems = [];
  for (const [n, sites] of rpcCalls(['src', 'hub', 'sw.js'])) {
    const k = named(n);
    if (!k.length) { if (n.includes('_')) problems.push(`${n}: no such function`); continue; }
    if (k.length > 1 || !canExec(k[0], 'authenticated')) { problems.push(`${n}: not callable by signed-in users`); continue; }
    const args = argNames(k[0]);
    for (const s of sites.filter(x => x.keys)) {
      const unknown = s.keys.filter(x => !args.some(a => a.name === x));
      const missing = args.filter(a => !a.optional && !s.keys.includes(a.name)).map(a => a.name);
      if (unknown.length || missing.length) problems.push(`${n} in ${s.file}: unknown ${unknown} missing ${missing}`);
    }
  }
  assert.deepEqual(problems, []);
});

test('signed-in users cannot write their own role or avatar URL (avatar = tracking pixel for everyone who sees them)', () => {
  const upd = [...(cat.tables.get('public.profiles').grants.get('authenticated') || [])].filter(p => /^(update|all)/.test(p)).join(' ');
  assert.doesNotMatch(upd, /\b(role|avatar_url|all)\b/);
});

test('functions that store a room photo path check it with private.room_photo_ok', () => {
  const loose = pub.filter(f => /p_photo/.test(f.args) && /insert into public\.room_(messages|cards)/.test(f.body) && !/room_photo_ok/.test(f.body));
  assert.deepEqual(loose.map(f => f.key), []);
});

test('every chat reaction the app offers is accepted by room_chat_react', () => {
  const quick = /const QUICK = \[([^\]]*)\]/.exec(readFileSync('src/features/chat.js', 'utf8'));
  assert.ok(quick, 'QUICK list not found in src/features/chat.js');
  const offered = [...quick[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
  const [fn] = named('room_chat_react');
  const list = /= any \(array\[([^\]]*)\]\)/.exec(fn.body);
  if (!list) return; // no whitelist: the server takes any short text
  const allowed = [...list[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
  assert.deepEqual(offered.filter(e => !allowed.includes(e)), []);
});

test('room codes cannot be brute-forced: one join attempt at a time per account, wrong codes are counted and capped, secure random codes', () => {
  const [join] = named('room_join');
  // 0.55.1 กฎของ main (0026, apply แล้ว): ล็อกต่อบัญชีแบบรอคิว · ผิด 20 ครั้ง/ชม.
  assert.match(join.body, /pg_advisory_xact_lock\(hashtext\('room_join:' \|\| me::text\)\)/);
  assert.ok(join.body.indexOf("hashtext('room_join:'") < join.body.indexOf('from public.rooms where code'), 'lock before the code lookup');
  assert.doesNotMatch(join.body, /pg_sleep/, 'a sleeping call holds a pooled connection: free accounts could stall the app');
  assert.match(join.body, /from private\.room_join_fails where user_id = me and at > now\(\) - interval/);
  // the wrong-code path must RETURN (commit the recorded failure), not raise (which would roll it back)
  const miss = join.body.slice(join.body.indexOf('if r.id is null then'));
  assert.ok(miss.indexOf('insert into private.room_join_fails') < miss.indexOf('return jsonb_build_object'), 'records, then returns');
  assert.doesNotMatch(miss.slice(0, miss.indexOf('end if;')), /raise exception/);
  assert.match(miss, /set_config\('response\.status', '404', true\)/);
  const code = cat.fns.get('private.room_code()');
  assert.doesNotMatch(code.body, /random\(\)/);
  assert.match(code.body, /gen_random_uuid/);
});

test('kicked users stay out and mutes survive leaving', () => {
  const [kick] = named('room_kick'), [join] = named('room_join'), [leave] = named('room_leave');
  assert.match(kick.body, /insert into private\.room_bans/);
  assert.match(join.body, /banned_until > now\(\)/);
  // 0.55.1 ออกตอนถูกปิดสิทธิ์: ทริกเกอร์ของ 0026 เก็บเวลาที่เหลือไว้ใน private.room_mutes แล้วใส่คืนตอนเข้าใหม่ (ไม่ต้องแก้ room_leave)
  assert.ok(leave, 'room_leave exists');
  assert.ok(cat.fns.has('private.room_mute_stash()') && cat.fns.has('private.room_mute_restore()'), 'mute stash/restore triggers');
  assert.ok(cat.fns.get('private.room_kick_until(uuid,uuid)').body.includes('interval'), 'kick has a duration');
});

test('push: only real push services, only your own devices, nothing from people who blocked each other', () => {
  const [sub] = named('push_subscribe'), [unsub] = named('push_unsubscribe'), [due] = named('push_room_due');
  assert.match(sub.body, /private\.push_endpoint_ok\(p_endpoint\)/);
  assert.match(unsub.body, /user_id = \(select auth\.uid\(\)\)/);
  assert.equal((due.body.match(/private\.blocked_pair/g) || []).length, 2);
});

test('storage uploads and notebook pages have a per-account ceiling', () => {
  const ins = [...cat.policies.values()].filter(p => p.table === 'storage.objects' && p.cmd === 'insert');
  assert.ok(ins.length >= 2);
  for (const p of ins) assert.match(p.check, /private\.storage_upload_ok/, p.name);
  assert.match(named('sync_page_write')[0].body, /octet_length\(p_body::text\) > 5242880/);
});

test('a confirmed card cannot have its title/due date silently rewritten by a regular member', () => {
  const [edit] = named('room_card_edit');
  assert.match(edit.body, /st = 'live' and r not in \('head', 'mod', 'scribe'\)/);
  assert.ok(edit.body.indexOf("st = 'live'") < edit.body.indexOf('update public.room_cards'), 'checked before the update');
});

// ---- รอบตรวจ 2 (ช่องโหว่ที่การแก้รอบแรกเปิดไว้) ----
test('storage ceiling also covers overwrites (x-upsert), and room photos are limited per day, not for life', () => {
  const writes = [...cat.policies.values()].filter(p => p.table === 'storage.objects' && (p.cmd === 'insert' || p.cmd === 'update'));
  assert.ok(writes.some(p => p.cmd === 'update'), 'the app upserts attachments, so an update policy exists');
  for (const p of writes) assert.match(p.check || '', /private\.storage_upload_ok/, p.name);
  const quota = cat.fns.get('private.storage_upload_ok(text,text)').body;
  assert.match(quota, /created_at > now\(\) - interval '1 day'/);
});

test('own profile photo: only a file the caller uploaded into avatars/<own id>/, nobody can list others or overwrite avatars', () => {
  const set = named('profile_set_avatar')[0];
  assert.ok(canExec(set, 'authenticated') && !canExec(set, 'anon'));
  assert.match(set.body, /private\.avatar_name_ok\(p_path\)/);
  assert.match(set.body, /o\.bucket_id = 'avatars' and o\.name = p_path and o\.owner_id = me::text/);
  assert.match(set.body, /v := private\.avatar_base\(\) \|\| p_path/);
  assert.match(set.body, /private\.meta_avatar\(u\.raw_user_meta_data\)/, 'clearing falls back to the sign-in photo, still host-checked');
  assert.match(cat.fns.get('private.avatar_name_ok(text)').body, /\(select auth\.uid\(\)\)::text \|\| '\/\[A-Za-z0-9_-\]\{6,60\}\\\.jpg\$'/);
  assert.match(cat.fns.get('private.avatar_base()').body, /^\s*select 'https:\/\/[a-z0-9]+\.supabase\.co\/storage\/v1\/object\/public\/avatars\/'/);
  const pol = [...cat.policies.values()].filter(p => p.table === 'storage.objects' && /'avatars'/.test(`${p.using} ${p.check}`));
  assert.deepEqual(pol.map(p => p.cmd).sort(), ['delete', 'insert', 'select'], 'no update (overwrite) on avatars');
  for (const p of pol.filter(x => x.cmd !== 'insert')) assert.match(p.using, /owner_id = \(select auth\.uid\(\)\)::text/, `${p.name}: own files only`);
  assert.match(cat.fns.get('private.storage_upload_ok(text,text)').body, /when 'avatars' then \(select count\(\*\)/);
});

test('avatar URLs: only the profile-photo hosts that Google and Facebook sign-in return', () => {
  // 0.55.1 กฎของ main (0026): meta_avatar → private.avatar_ok (+ ลิงก์ Storage ของโปรเจกต์ = รูปที่ตั้งเอง) · ต่อ literal ที่ || กันไว้
  assert.match(cat.fns.get('private.meta_avatar(jsonb)').body, /private\.avatar_ok\(u\)/);
  const body = cat.fns.get('private.avatar_ok(text)').body;
  const re = new RegExp(body.slice(body.indexOf('p ~ (')).match(/'([^']*)'/g).map(x => x.slice(1, -1)).join(''));
  assert.match('https://mojdvfzalfemenpxsoub.supabase.co/storage/v1/object/public/avatars/u/abcdef.jpg', re, 'own photo URL from profile_set_avatar');
  for (const ok of ['https://lh3.googleusercontent.com/a/ACg8oc', 'https://platform-lookaside.fbsbx.com/platform/profilepic/?asid=1',
    'https://scontent.fbkk5-1.fna.fbcdn.net/v/t1.jpg', 'https://graph.facebook.com/123/picture']) assert.match(ok, re);
  for (const bad of ['https://images1-focus-opensocial.googleusercontent.com/gadgets/proxy?url=https://evil.example/p.gif',
    'https://evil.example/x.jpg', 'https://lh3.googleusercontent.com.evil.example/x', 'http://lh3.googleusercontent.com/a',
    'https://scontent.evil.example/.fbcdn.net/x']) assert.doesNotMatch(bad, re);
});

test('deleting the last member\'s account deletes the room; creating rooms shares the per-account join lock', () => {
  const del = named('delete_my_account')[0].body;
  assert.ok(del.indexOf('delete from public.rooms') > -1 && del.indexOf('delete from public.rooms') < del.indexOf('delete from auth.users'));
  assert.match(named('room_create')[0].body, /pg_advisory_xact_lock\(hashtext\('room_join:' \|\| me::text\)\)/);
});
