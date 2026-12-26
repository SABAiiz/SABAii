// หลังบ้านของนักพัฒนา: สิทธิ์และการทำงานจริงบน Postgres ในเครื่อง (tests/db/pg.mjs) · ไม่มี Postgres = ข้าม
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startDb } from './db/pg.mjs';

const db = startDb({ live: true }); // สภาพเดียวกับฐานข้อมูลจริง · แบบสะอาดทดสอบใน hub.e2e.cjs
after(() => db?.stop());
const it = (name, fn) => test(name, { skip: db ? false : 'เครื่องนี้ไม่มี Postgres' }, fn);
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ADMIN = { as: 'authenticated', uid: id(1) }, KID = { as: 'authenticated', uid: id(2) }, OWNER = { as: 'authenticated', uid: id(3) }, ANON = { as: 'anon' };
const code = fn => { try { fn(); return 'ผ่าน'; } catch (e) { return e.code; } };
const q = v => (v === null ? 'null' : `'${String(v).replace(/'/g, "''")}'`);
const ROOM = id(100), CH = id(101), MSG = id(102), CARD = id(103), NOTE = id(104);

if (db) db.psql(`
  insert into auth.users (id, email, raw_user_meta_data) select ('00000000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid, 'u' || g || '@test.test', jsonb_build_object('full_name', 'คน ' || g) from generate_series(1, 6) g;
  update public.profiles set role = 'admin' where id = '${id(1)}';
  update public.profiles set created_at = now() - interval '9 days';
  update public.profiles set username = 'badname', bio = 'คำหยาบ' where id = '${id(3)}';
  insert into public.rooms (id, name, code, created_by) values ('${ROOM}', 'ม.1/2', 'ABCDEF', '${id(3)}');
  insert into public.room_members (room_id, user_id, joined_at) select '${ROOM}', id, now() - interval '8 days' from auth.users where id <> '${id(1)}';
  update public.rooms set head = '${id(4)}' where id = '${ROOM}';
  insert into public.room_channels (id, room_id, name) values ('${CH}', '${ROOM}', 'ทั่วไป2');
  insert into public.room_messages (id, room_id, channel_id, user_id, body, photo) values ('${MSG}', '${ROOM}', '${CH}', '${id(3)}', 'ข้อความแย่', '${ROOM}/a.jpg');
  insert into public.room_cards (id, room_id, created_by, title, state) values ('${CARD}', '${ROOM}', '${id(3)}', 'สแปม', 'live');
  update public.room_cards set live_at = now() - interval '2 days' where id = '${CARD}';
  insert into public.items (user_id, kind, id, data, updated_at) values ('${id(3)}', 'attachment', 'a1', '{}', now()), ('${id(3)}', 'task', 't1', jsonb_build_object('created_at', now()), now()), ('${id(3)}', 'task', 't2', '{"created_at":"2026-99-99T00:00"}', now());
  insert into public.shared_notes (id, owner, attachment_id, kind, title) values ('${NOTE}', '${id(3)}', 'a1', 'image', 'โน้ต');
  insert into public.saved_notes (user_id, note_id) values ('${id(4)}', '${NOTE}');
  insert into storage.objects (bucket_id, name, owner_id) values ('room-photos', '${ROOM}/a.jpg', '${id(3)}'), ('room-photos', '${ROOM}/secret.jpg', '${id(3)}'), ('attachments', '${id(3)}/a1', '${id(3)}'), ('attachments', '${id(3)}/private', '${id(3)}');
`);

it('0033 รันบนฐานข้อมูลที่มี hub เก่าค้างอยู่ได้ รันซ้ำได้ และไม่แตะของเก่า', () => {
  const old = () => db.psql(`select string_agg(p.oid::regprocedure::text || md5(p.prosrc), ',' order by 1) from (select oid, prosrc from pg_proc where pronamespace in ('public'::regnamespace, 'private'::regnamespace) and (proname in ('touch_last_seen', 'hub_overview', 'hub_reports', 'hub_report_act', 'hub_errors', 'hub_guard') or oid = to_regprocedure('public.log_client_error(text,text,text,text,text)')) order by oid::regprocedure::text) p`)
    + db.psql("select string_agg(column_name, ',' order by ordinal_position) from information_schema.columns where table_schema = 'private' and table_name in ('hub_log', 'client_errors')");
  const was = old(); assert.match(was, /hub_report_act.*touch_last_seen.*actor/s);
  db.psql(readFileSync(new URL('../supabase/migrations/20261226_0033_dev_hub.sql', import.meta.url), 'utf8')); assert.equal(old(), was);
  db.rpc({ as: 'authenticated', uid: id(4) }, 'app_opened', "'0.99.52'"); assert.equal(db.psql(`select count(*) from northdesk.daily_activity where account = '${id(4)}'`), '1', 'Northdesk ยังนับคนเปิดแอปได้');
  db.psql(`delete from private.daily_activity; delete from private.version_users`);
});
const CALLS = [['hub_today', ''], ['hub_report_list', ''], ['hub_report', `'message', '${MSG}'`], ['hub_report_set', `'message', '${MSG}', 'hide'`], ['hub_bug_mark', `'${'a'.repeat(32)}', 'ignored'`]];
it('คนนอกและผู้ใช้ทั่วไปเรียกหลังบ้านไม่ได้เลยแม้ยิงตรงถึงฐานข้อมูล', () => {
  for (const [fn, a] of CALLS) for (const [who, w] of [['คนนอก', ANON], ['ผู้ใช้', KID]]) assert.equal(code(() => db.rpc(w, fn, a)), '42501', `${who} ${fn}`);
  for (const t of ['hub_journal', 'hub_holds', 'bug_marks', 'daily_activity', 'version_users', 'bug_days', 'hit_days']) for (const w of [ANON, KID, ADMIN]) assert.equal(code(() => db.psql(`select * from private.${t}`, w)), '42501', t);
  assert.equal(code(() => db.psql('select * from public.client_errors', ADMIN)), '42501');
  for (const f of ['private.hub_bug_rows()', 'private.hub_versions()', 'private.hub_roll()', "private.hub_hidden('card','x')"]) assert.equal(code(() => db.psql(`select ${f}`, KID)), '42501', f);
  assert.equal(code(() => db.psql(`update public.profiles set role = 'admin' where id = '${KID.uid}'`, KID)), '42501', 'ตั้งตัวเองเป็นแอดมินไม่ได้');
});

it('ทุกฟังก์ชันของหลังบ้านเช็กแอดมินก่อนทำอย่างอื่น', () => {
  const src = JSON.parse(db.psql(`select jsonb_object_agg(proname, prosrc) from pg_proc where pronamespace = 'public'::regnamespace and proname in (${CALLS.map(c => q(c[0]))})`));
  assert.equal(Object.keys(src).length, 5);
  for (const [n, s] of Object.entries(src)) assert.match(s, /private\.hub_need_admin\(\)/, n);
});

it('เปิดแอป = จดว่าใช้วันนี้พร้อมรุ่น · แบบเก่าที่ไม่ส่งรุ่นยังใช้ได้ · เลขรุ่นปลอมไม่รับ', () => {
  db.rpc(KID, 'app_opened'); db.rpc(OWNER, 'app_opened', "'0.99.46'"); db.rpc(ADMIN, 'app_opened', "'0.99.46'");
  db.rpc({ as: 'authenticated', uid: id(4) }, 'app_opened', "'<script>'");
  const t = db.rpc(ADMIN, 'hub_today'), d = t.days.at(-1);
  assert.equal(t.days.length, 15); assert.equal(d.active, 4); assert.equal(d.rep, 2); assert.equal(d.tasks, 1); assert.equal(t.days[0].active, null, 'ก่อนเริ่มเก็บ = ไม่มีค่า ไม่ใช่ 0');
  assert.deepEqual(t.versions.map(v => [v.v, v.people]), [['0.99.46', 2]]);
  assert.equal(JSON.stringify(t).includes('@'), false, 'ไม่มีอีเมล');
});

const err = (w, msg, v = '0.99.46', stack = 'TypeError\n at f (src/features/home.js:812:3)', ua = 'iPhone') => db.rpc(w, 'log_client_error', q(JSON.stringify({ msg, v, stack, route: 'home', ua, online: true })) + '::jsonb');
it('บั๊กเดียวกันรวมเป็นแถวเดียว · ปิดได้ เปิดใหม่ได้ · จดชื่อผู้กด', () => {
  err(KID, "Cannot read id 12 of null"); err(OWNER, 'Cannot read id 99 of null'); err(ANON, 'Cannot read id 7 of null'); err(KID, 'Other', '0.99.45', 'x (src/db.js:1:1)');
  let { bugs } = db.rpc(ADMIN, 'hub_today'); assert.equal(bugs.length, 2);
  const b = bugs[0]; assert.deepEqual([b.n, b.people, b.anon, b.file, b.state], [3, 2, 1, 'features/home.js', null]);
  assert.equal(b.slots.reduce((a, [, n]) => a + n, 0), 3);
  db.rpc(ADMIN, 'hub_bug_mark', `'${b.sig}', 'fixed', '0.99.47'`);
  bugs = db.rpc(ADMIN, 'hub_today').bugs; assert.deepEqual([bugs.find(x => x.sig === b.sig).state, bugs.find(x => x.sig === b.sig).fixed_in], ['fixed', '0.99.47']);
  assert.equal(code(() => db.rpc(ADMIN, 'hub_bug_mark', `'${b.sig}', 'fixed', 'x'`)), '22023');
  db.rpc(ADMIN, 'hub_bug_mark', `'${b.sig}', 'open'`);
  assert.equal(db.rpc(ADMIN, 'hub_today').bugs.find(x => x.sig === b.sig).state, null);
  assert.equal(db.psql(`select string_agg(action, ',' order by id) from private.hub_journal where by_user = '${ADMIN.uid}' and kind = 'bug'`), 'bug_fixed,bug_open');
});

it('คนไม่มีบัญชียิงขยะจนเต็ม ไม่กินที่ของบั๊กจากผู้ใช้จริง', () => {
  for (let i = 0; i < 3; i++) db.psql(Array.from({ length: 15 }, (_, k) => `select public.log_client_error('{"msg":"spam ${'abcdefghijklmno'[k]}${i}"}'::jsonb);`).join('\n'), ANON);
  assert.equal(db.psql('select count(*) from public.client_errors where user_id is null'), '30');
  err({ as: 'authenticated', uid: id(5) }, 'real'); assert.equal(db.psql("select count(*) from public.client_errors where message = 'real'"), '1');
});

it('สรุปรายวันเก็บยอดแบบไม่มีชื่อ และล้างของดิบที่เกิน 7 วัน', () => {
  db.psql(`insert into public.client_errors (at, user_id, version, message, sig) values (now() - interval '3 days', '${id(5)}', '0.99.40', 'old', md5('old')), (now() - interval '8 days', '${id(5)}', '0.99.40', 'older', md5('older')); select private.hub_roll(); select private.hub_roll();`);
  assert.equal(db.psql("select n || '/' || people from private.bug_days where sig = md5('old')"), '1/1');
  assert.equal(db.psql("select count(*) from public.client_errors where message = 'older'"), '0');
});

const report = (kind, t, who = 4) => db.rpc({ as: 'authenticated', uid: id(who) }, 'report_content', `'${kind}', '${t}', 'bully', 'ช่วยดูหน่อย'`);
const act = (kind, t, a) => db.rpc(ADMIN, 'hub_report_set', `'${kind}', '${t}', '${a}'`);
const status = t => db.psql(`select string_agg(distinct status, ',') from public.content_reports where target_id = '${t}'`);

it('ข้อความ: เปิดดู (จดไว้) → ซ่อน → คืน ได้เนื้อหาเดิม · ไม่บอกว่าใครรายงาน', () => {
  report('message', MSG); assert.equal(db.rpc(ADMIN, 'hub_report_list').rows.length, 1);
  const d = db.rpc(ADMIN, 'hub_report', `'message', '${MSG}'`);
  assert.equal(d.snapshot.body, 'ข้อความแย่'); assert.equal(d.room, 'ม.1/2'); assert.equal(d.hidden, null);
  assert.equal(JSON.stringify(d).includes(id(4)), false); assert.equal(JSON.stringify(d).includes('คน 4'), false);
  assert.equal(d.log.at(0).action, 'view');
  assert.equal(act('message', MSG, 'hide'), 'admin'); assert.equal(db.psql(`select deleted_at is not null from public.room_messages where id = '${MSG}'`), 't'); assert.equal(status(MSG), 'actioned');
  assert.equal(act('message', MSG, 'restore'), null); assert.equal(db.psql(`select body || (deleted_at is null) from public.room_messages where id = '${MSG}'`), 'ข้อความแย่true'); assert.equal(status(MSG), 'dismissed');
});

it('ข้อความที่ระบบซ่อนเองเพราะ 3 คนแจ้ง: คืนได้ · ปิดเรื่องแล้วยังซ่อนอยู่', () => {
  db.psql(`update public.room_messages set created_at = now() where id = '${MSG}'; delete from public.content_reports;`); // รายงานที่เคยปิดว่าไม่ผิด คนเดิมแจ้งซ้ำไม่นับ (0028)
  for (const w of [4, 5, 6]) report('message', MSG, w);
  assert.equal(db.rpc(ADMIN, 'hub_report_list').rows[0].hidden, 'auto');
  assert.equal(act('message', MSG, 'close'), 'auto'); assert.equal(status(MSG), 'actioned');
  assert.equal(act('message', MSG, 'restore'), null); assert.equal(status(MSG), 'dismissed');
});

it('การ์ด: ซ่อนแล้วหัวห้องเปิดกลับเองไม่ได้ · คืนแล้วไม่ยิงแจ้งเตือนงานใหม่ซ้ำ', () => {
  report('card', CARD); const live = db.psql(`select live_at from public.room_cards where id = '${CARD}'`);
  act('card', CARD, 'hide'); db.psql(`update public.room_cards set state = 'live' where id = '${CARD}'`);
  assert.equal(db.psql(`select state from public.room_cards where id = '${CARD}'`), 'hidden');
  act('card', CARD, 'restore');
  assert.equal(db.psql(`select state || '|' || live_at from public.room_cards where id = '${CARD}'`), 'live|' + live);
});

it('โน้ต: ซ่อนแล้วเจ้าของแชร์ซ้ำไม่ได้ · คืนแล้วคนที่เก็บไว้ยังอยู่', () => {
  report('note', NOTE); act('note', NOTE, 'hide');
  assert.equal(db.psql('select count(*) from public.shared_notes'), '0');
  assert.equal(code(() => db.rpc(OWNER, 'note_share', "'a1', 'image'")), 'P0001');
  assert.equal(act('note', NOTE, 'restore'), null);
  assert.equal(db.psql(`select title || (select count(*) from public.saved_notes where note_id = s.id) from public.shared_notes s where id = '${NOTE}'`), 'โน้ต1');
});

it('โปรไฟล์: ซ่อนแล้วเจ้าของตั้งใหม่ไม่ได้ · คืนแล้วได้ของเดิม', () => {
  report('profile', OWNER.uid); act('profile', OWNER.uid, 'hide');
  const see = () => db.psql(`select concat_ws('|', display_name, username, bio) from public.profiles where id = '${OWNER.uid}'`);
  assert.equal(see(), ''); db.psql(`update public.profiles set display_name = 'แย่อีก' where id = '${OWNER.uid}'`, OWNER); assert.equal(see(), '');
  act('profile', OWNER.uid, 'restore'); assert.equal(see(), 'คน 3|badname|คำหยาบ');
});

it('รูป: แอดมินเปิดได้เฉพาะไฟล์ที่ถูกรายงาน · ผู้ใช้นอกห้องเปิดไม่ได้', () => {
  assert.equal(db.psql('select string_agg(name, \',\' order by name) from storage.objects', ADMIN), [`${id(3)}/a1`, `${ROOM}/a.jpg`].sort().join());
  assert.equal(db.psql('select count(*) from storage.objects', ANON), '0');
});

it('เจ้าของลบเองแล้ว: ซ่อน/คืนไม่ได้ บอกเหตุผล แต่ปิดเรื่องได้', () => {
  report('message', MSG); db.psql(`update public.room_messages set body = '', photo = null, deleted_at = now() where id = '${MSG}'`);
  assert.equal(code(() => act('message', MSG, 'restore')), 'P0001'); assert.equal(act('message', MSG, 'close'), 'gone'); assert.equal(status(MSG), 'dismissed');
});

it('ลบบัญชี = ประวัติการใช้หายไปด้วย', () => {
  db.psql(`delete from auth.users where id = '${KID.uid}'`);
  assert.equal(db.psql(`select count(*) from private.daily_activity where user_id = '${KID.uid}'`), '0');
});
