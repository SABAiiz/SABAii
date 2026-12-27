// หลังบ้านรอบสอง (0034): สิทธิ์ · การจดบันทึก · ตัวเลข บน Postgres จริงที่มี hub เก่าค้างอยู่ · ไม่มี Postgres = ข้าม
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startDb } from './db/pg.mjs';

const db = startDb({ live: true });
after(() => db?.stop());
const it = (name, fn) => test(name, { skip: db ? false : 'เครื่องนี้ไม่มี Postgres' }, fn);
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ADMIN = { as: 'authenticated', uid: id(1) }, KID = { as: 'authenticated', uid: id(2) }, ANON = { as: 'anon' };
const code = fn => { try { fn(); return 'ผ่าน'; } catch (e) { return e.code; } };
const sql = f => readFileSync(new URL('../supabase/migrations/' + f, import.meta.url), 'utf8');
if (db) for (const f of ['seed-hub', 'seed-hub-pages']) db.psql(readFileSync(new URL(`./db/${f}.sql`, import.meta.url), 'utf8'));
const CALLS = [['hub_people', ''], ['hub_person_find', "'น้ำ'"], ['hub_person', `'${id(1007)}'`], ['hub_person_email', `'${id(1007)}'`], ['hub_usage', ''], ['hub_system', ''], ['hub_totals', ''], ['hub_rooms', ''], ['hub_active', ''], ['hub_accounts', ''], ['hub_study', '']];
const journal = a => +db.psql(`select count(*) from private.hub_journal where kind = 'account' and action = '${a}'`);

it('คนนอกและผู้ใช้ทั่วไปดึงข้อมูลหน้าใหม่ไม่ได้เลย และไม่มีอะไรถูกจดหรือเขียน', () => {
  const was = db.psql('select count(*) from private.hub_journal');
  for (const [fn, a] of CALLS) for (const w of [ANON, KID]) assert.equal(code(() => db.rpc(w, fn, a)), '42501', fn);
  assert.equal(db.psql('select count(*) from private.hub_journal'), was);
  for (const t of ['push_days', 'push_fails', 'size_days', 'hub_clock', 'deleted_accounts', 'ai_usage']) for (const w of [ANON, KID, ADMIN]) assert.equal(code(() => db.psql(`select * from private.${t}`, w)), '42501', t);
  for (const f of ['push_collect()', 'size_collect()', 'hub_collect()', "mask_email('a@b.c')", "push_answer('{}')"]) assert.equal(code(() => db.psql(`select private.${f}`, KID)), '42501', f);
  const src = JSON.parse(db.psql(`select jsonb_object_agg(proname, prosrc) from pg_proc where pronamespace = 'public'::regnamespace and proname in (${CALLS.map(c => `'${c[0]}'`)})`));
  for (const [n, s] of Object.entries(src)) assert.match(s.slice(0, s.search(/\bselect\b(?! auth)/)) + s.slice(0, 700), /hub_need_admin\(\)/, n);
});

it('ไม่มีหน้าไหนคืนอีเมลเต็มหรือเนื้อหาของเด็ก', () => {
  for (const [fn, a] of CALLS.filter(c => c[0] !== 'hub_person_email')) { const t = JSON.stringify(db.rpc(ADMIN, fn, a)); assert.doesNotMatch(t, /kid\d+@|kid@school|0812345678|ข้อความลับของเด็ก/, fn); }
  assert.equal(db.psql(`select string_agg(private.mask_email(e), ' ' order by o) from (values (1, 'somchai@gmail.com'), (2, 'ab@x.co'), (3, null), (4, 'ไม่ใช่อีเมล')) v(o, e)`), 'so•••@gmail.com a•••@x.co');
});

it('ค้นหา เปิดดู และดูอีเมลเต็ม ถูกจดทุกครั้ง · ค้นด้วยอีเมลจดแบบปิดบางส่วน', () => {
  const [f, o, e] = ['find', 'open', 'email'].map(journal);
  const byMail = db.rpc(ADMIN, 'hub_person_find', "'KID7@school.test'"); assert.deepEqual(byMail.rows.map(r => r.id), [id(1007)]); assert.equal(byMail.rows[0].email, 'ki•••@school.test');
  assert.equal(db.psql("select detail from private.hub_journal where action = 'find' order by id desc limit 1"), 'ki•••@school.test');
  const many = db.rpc(ADMIN, 'hub_person_find', "'น้ำฝน'"); assert.equal(many.rows.length, 10); assert.equal(many.more, true);
  assert.deepEqual(db.rpc(ADMIN, 'hub_person_find', "'%%'").rows, [], 'เครื่องหมาย % ไม่ใช่ตัวแทนทุกอย่าง'); assert.equal(code(() => db.rpc(ADMIN, 'hub_person_find', "' a '")), '22023');
  const p = db.rpc(ADMIN, 'hub_person', `'${id(1007)}'`); assert.equal(p.email, 'ki•••@school.test'); assert.equal(p.devices.length, 1); assert.equal(p.devices[0].kind, 'app'); assert.ok(p.pushed); assert.equal(p.log[0].action, 'open');
  assert.equal(db.rpc(ADMIN, 'hub_person_email', `'${id(1007)}'`), 'kid7@school.test');
  assert.deepEqual([journal('find') - f, journal('open') - o, journal('email') - e], [3, 1, 1]); assert.equal(code(() => db.rpc(ADMIN, 'hub_person', `'${id(777777)}'`)), 'P0002');
  assert.equal(db.rpc(ADMIN, 'hub_report_list').log.some(l => l.kind === 'account'), false, 'ไม่ปนในหน้ารายงาน');
});

it('ตัวเลขผู้ใช้ตรงกับที่นับตรง ๆ · งานตัวอย่างไม่นับเป็นงานจริง', () => {
  const d = db.rpc(ADMIN, 'hub_people'), w7 = d.windows.find(w => w.n === 7);
  assert.equal(d.total, +db.psql('select count(*) from public.profiles')); assert.deepEqual(d.windows.map(w => w.n), [1, 7, 30]);
  assert.equal(w7.new, +db.psql("select count(*) from public.profiles where (created_at at time zone 'Asia/Bangkok')::date > (now() at time zone 'Asia/Bangkok')::date - 7"));
  assert.equal(d.weeks.length, 10); assert.equal(d.weeks.reduce((a, w) => a + w.n, 0), +db.psql(`select count(*) from public.profiles where created_at >= '${d.weeks.at(-1).from}'::timestamp at time zone 'Asia/Bangkok'`), 'ทุกคนอยู่ในสัปดาห์เดียว');
  assert.equal(new Date(d.weeks[0].from).getUTCDay(), 1, 'เริ่มวันจันทร์'); assert.equal(d.weeks[0].first_done, false); assert.equal(d.weeks[5].first_done && d.weeks[5].back_done && d.weeks[5].back_kept, true);
  const w = d.weeks[5]; assert.equal(w.first, +db.psql(`select count(*) from public.profiles p where private.day0('${w.from}') <= created_at and created_at < private.day0('${w.from}'::date + 7) and right(id::text, 4)::int % 4 <> 1`)); assert.ok(w.first < w.n);
  assert.equal(d.gone.rows.length, 12); assert.match(JSON.stringify(d.gone.rows), /\[อีเมล\] \[เลข\]/);
  db.psql("begin; delete from private.daily_activity where day < current_date - 3; commit;"); const n = db.rpc(ADMIN, 'hub_people');
  assert.equal(n.windows.find(x => x.n === 7).active_prev, null, 'เก็บยังไม่ครบ = ไม่เทียบ'); assert.equal(n.weeks[5].back_kept, false);
});

it('ภาพรวม: ทุกช่องตรงกับที่นับตรง ๆ และตรงกับหน้าอื่น · ช่วงก่อนหน้าตัดเวลาเดียวกัน', () => {
  const d = db.rpc(ADMIN, 'hub_totals'), r = d.rows, u = db.rpc(ADMIN, 'hub_usage'), p = db.rpc(ADMIN, 'hub_people'), W = [1, 7, 30], w = n => p.windows.find(x => x.n === n);
  assert.deepEqual(Object.keys(r).sort(), ['active', 'ai', 'gone', 'msgs', 'rooms', 'safe', 'signups', 'tasks', 'writers']); for (const [k, x] of Object.entries(r)) assert.deepEqual([x.now.length, x.prev.length, x.days.length], [3, 3, 30], k);
  assert.deepEqual(r.active.now, W.map(n => w(n).active)); assert.deepEqual(r.active.prev, W.map(n => w(n).active_prev)); assert.deepEqual(r.signups.now, W.map(n => w(n).new)); assert.deepEqual(r.signups.prev, W.map(n => w(n).new_prev)); assert.equal(r.signups.all, p.total);
  assert.deepEqual([r.tasks.now[1], r.tasks.prev[1], r.writers.now[1], r.writers.prev[1]], [u.tasks.n, u.tasks.prev, u.tasks.people, u.tasks.people_prev]); assert.deepEqual(r.tasks.days, u.tasks.days.map(x => x.n)); assert.equal(r.tasks.now[2], r.tasks.days.reduce((a, x) => a + x, 0));
  assert.deepEqual([r.rooms.now[1], r.rooms.prev[1], r.rooms.all, r.msgs.now[1], r.msgs.prev[1]], [u.rooms.n, u.rooms.prev, u.rooms.total, u.rooms.msgs, u.rooms.msgs_prev]);
  assert.deepEqual([r.ai.now[1], r.ai.prev[1], r.ai.all, r.ai.prev[0]], [u.ai.n, u.ai.prev, null, null]); assert.deepEqual([r.gone.now[2], r.gone.prev[2]], [p.gone.n, p.gone.prev]);
  assert.equal(r.tasks.all, +db.psql("select count(*) from public.items where kind = 'task' and not deleted and data->>'source' is distinct from 'sample'"), 'งานตัวอย่างไม่นับ');
  const t = db.rpc(ADMIN, 'hub_today').days.at(-1); assert.equal(r.safe.now[0], Math.round(1000 - 1000 * t.hit / t.rep) / 10); assert.equal(r.safe.all, null); assert.ok(r.safe.now.every(x => x > 0 && x <= 100));
});

it('การใช้งาน: AI นับไม่เกินโควตา คนที่เกิน 40 = โดนหยุด · ห้องและเครื่องนับถูก', () => {
  const d = db.rpc(ADMIN, 'hub_usage'); assert.equal(d.tasks.days.length, 30);
  assert.equal(d.ai.hit, 2); assert.equal(d.ai.hit_prev, 1); assert.equal(d.ai.hit_today, 1); assert.equal(d.ai.days.reduce((a, x) => a + x.n, 0), d.ai.n + d.ai.prev);
  assert.equal(d.push.n, 69); assert.equal(d.push.kinds.reduce((a, k) => a + k.n, 0), 69); assert.equal(d.push.kinds.find(k => k.k === 'app').n, 10); assert.equal(d.push.prev, 59);
  assert.equal(d.rooms.total, 19); assert.ok(d.rooms.n >= 11);
  assert.equal(d.tasks.days.at(-1).n, db.rpc(ADMIN, 'hub_today').days.at(-1).tasks, 'ตรงกับหน้าวันนี้');
});

it('ผลส่งแจ้งเตือน: รอบเดิมไม่ถูกนับซ้ำ · คำตอบที่ไม่ใช่ของตัวส่งไม่นับ · แยกสาเหตุ', () => {
  db.psql("truncate private.push_days, private.push_fails; update private.hub_clock set at = now() - interval '6 hours'"); db.rpc(ADMIN, 'hub_system'); const d = db.rpc(ADMIN, 'hub_system');
  const got = d.push.filter(x => x.rounds !== null).reduce((a, x) => [a[0] + x.rounds, a[1] + x.bad, a[2] + x.sent, a[3] + x.gone, a[4] + x.failed], [0, 0, 0, 0, 0]); assert.deepEqual(got, [10, 1, 40, 10, 10]); assert.deepEqual(d.fails, [{ why: 'fcm-key', n: 10 }]);
  const why = ['error fcm-not-configured', 'error fcm 404 X', 'error 403 Received https://web.push.apple.com/secret', 'push timeout', 'compose t:abc@1: x', 'อะไรก็ไม่รู้ kid@x.co'];
  assert.equal(why.map(w => db.psql(`select private.push_why('${w}')`)).join(','), 'fcm-key,fcm 404,web 403,timeout,compose,other', 'เก็บแต่ชนิด ไม่เก็บข้อความดิบ');
});

it('ระบบ: ขนาดตรงกับของจริง · งานที่ล้มเหลวบอกสาเหตุโดยตัดอีเมลออก', () => {
  const d = db.rpc(ADMIN, 'hub_system'); assert.equal(d.sizes.at(-1).files, 62 * 5242880); assert.ok(d.sizes.at(-1).db > 5e6); assert.equal(d.sizes.length, 31); assert.ok(d.tables.length === 6 && d.tables.every(t => t.t && t.bytes >= 0));
  const j = d.jobs.find(x => x.name === 'sabaii-purge-room-mutes'); assert.deepEqual([j.status, j.bad7, j.err], ['failed', 1, 'ERROR: canceling statement, [อีเมล]']); assert.ok(d.jobs.find(x => x.name === 'sabaii-push-reminders').ok7 >= 300);
});

it('0034 รันซ้ำได้ ไม่แตะฟังก์ชันของ hub เก่า และแก้หน้าวันนี้ครั้งเดียว', () => {
  const old = () => db.psql("select md5(string_agg(oid::regprocedure::text || prosrc, ',' order by oid)) from pg_proc where proname in ('hub_users', 'hub_user_set', 'hub_errors', 'hub_overview', 'touch_last_seen', 'hub_today', 'hub_report_list')"), was = old();
  db.psql(sql('20261226_0034_dev_hub_pages.sql')); db.psql(sql('20261226_0035_fix_fcm_token.sql')); assert.equal(old(), was);
  db.psql(sql('20261226_0033_dev_hub.sql')); db.psql(sql('20261226_0034_dev_hub_pages.sql')); assert.equal(old(), was, 'รัน 0033 ซ้ำแล้วรัน 0034 ต่อ ได้ผลเดิม');
});

it('ภาพรวมวันแรก: ยังไม่ได้เก็บ = null ไม่ใช่ 0 · รัน 0036 ซ้ำได้', () => {
  db.psql(sql('20261226_0036_dev_hub_totals.sql'));
  const keep = db.psql('begin; truncate private.daily_activity, private.hit_days, public.client_errors; ' + "select set_config('request.jwt.claims', '{\"sub\":\"" + id(1) + "\",\"role\":\"authenticated\"}', true); select 'R' || public.hub_totals()::text; rollback;"), r = JSON.parse(/^R(\{.*)$/m.exec(keep)[1]).rows;
  assert.deepEqual(r.safe.now, [null, null, null]); assert.deepEqual(r.active.prev, [null, null, null]); assert.ok(r.active.now[2] > 0, 'คนใช้รู้ได้จากครั้งล่าสุดที่เปิดแอป'); assert.deepEqual(r.active.days.slice(0, 29).filter(x => x !== null), []);
});

it('แอป Android แท้บันทึกเครื่องได้ (0029 ใช้ตัวนับซ้ำเกิน 255 ที่ Postgres ไม่รับ) · ที่อยู่แปลกยังไม่รับ', () => {
  const ok = v => db.psql(`select private.push_endpoint_ok('${v}')`);
  assert.equal(ok('fcm:' + 'aZ9_-:'.repeat(30)), 't'); for (const v of ['fcm:short', 'fcm:' + 'a'.repeat(401), 'fcm:' + 'a'.repeat(30) + '/x', 'https://evil.test/x', 'https://fcm.googleapis.com.evil.test/x']) assert.equal(ok(v), 'f', v);
  assert.equal(code(() => db.psql(`insert into public.push_subs (endpoint, user_id, p256dh, auth) values ('fcm:${'a'.repeat(160)}', '${id(2)}', '', '')`)), 'ผ่าน');
});

it('วันนี้ใครใช้บ้าง: จำนวนตรงกับแถวคนใช้ · คนเมื่อวานไม่ติดมา · รัน 0041 ซ้ำได้', () => {
  db.psql(sql('20261227_0041_hub_active.sql'));
  db.psql(`update public.profiles set last_seen_at = private.day0((now() at time zone 'Asia/Bangkok')::date) - interval '1 minute' where id = '${id(1060)}'; update public.profiles set last_seen_at = now() where id = '${id(1061)}'`);
  const d = db.rpc(ADMIN, 'hub_active'), ids = d.rows.map(r => r.id); assert.equal(d.total, db.rpc(ADMIN, 'hub_totals').rows.active.now[0]); assert.equal(d.rows.length, Math.min(200, d.total));
  assert.equal(ids[0], id(1061)); assert.ok(!ids.includes(id(1060))); assert.deepEqual(Object.keys(d.rows[0]).sort(), ['id', 'name', 'new', 'role', 'seen', 'username', 'version']);
});

it('รายชื่อบัญชี: จำนวนวันนี้กับ 7 วันตรงกับแถวคนใช้ · แต่ละช่วงคือ n แถวแรก · คนไม่เคยเปิดอยู่ท้าย · รัน 0043 ซ้ำได้', () => {
  db.psql(sql('20261227_0043_hub_accounts.sql'));
  db.psql(`update public.profiles set last_seen_at = private.day0((now() at time zone 'Asia/Bangkok')::date - 6) - interval '1 minute' where id = '${id(1062)}'; update public.profiles set last_seen_at = null where id = '${id(1063)}'`);
  const d = db.rpc(ADMIN, 'hub_accounts'), now = db.rpc(ADMIN, 'hub_totals').rows.active.now, ids = d.rows.map(r => r.id), all = +db.psql('select count(*) from public.profiles');
  assert.deepEqual(d.n, [now[0], now[1], all]); assert.equal(d.rows.length, Math.min(500, all));
  const t7 = Date.parse(db.psql(`select to_char(private.day0((now() at time zone 'Asia/Bangkok')::date - 6) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`)); d.rows.forEach((r, i) => assert.equal(!!r.seen && Date.parse(r.seen) >= t7, i < d.n[1]));
  assert.ok(!ids.slice(0, d.n[1]).includes(id(1062))); const first = d.rows.findIndex(r => !r.seen); if (all <= 500) assert.ok(ids.includes(id(1063))); if (first >= 0) assert.ok(d.rows.slice(first).every(r => !r.seen));
  assert.deepEqual(Object.keys(d.rows[0]).sort(), ['id', 'name', 'new', 'role', 'seen', 'username', 'version']);
});

it('แบบสอบถาม: ใครก็ส่งได้ แต่อ่านได้แค่ผู้ดูแล · ของผิดรูปไม่รับ · ยิงรัวไม่ได้ · รัน 0042 ซ้ำแล้วคำตอบไม่หาย', () => {
  const send = (w, a, more = '') => db.psql(`select public.study_send('${JSON.stringify(a)}'::jsonb${more})`, w), n = () => +db.psql('select count(*) from private.study_answers');
  send(ANON, { v: 2, uses: 'never', level: 'm46' }, ", 'line', '  @me  '"); send(KID, { v: 2, level: 'm13', miss: 'very' }, ", 'app'"); db.psql(sql('20261227_0042_study.sql'));
  const d = db.rpc(ADMIN, 'hub_study'); assert.equal(d.total, 2); assert.deepEqual(d.rows.map(r => [r.source, r.contact]), [['app', null], ['line', '@me']]); assert.ok(!JSON.stringify(d).includes(id(2)), 'ไม่ผูกบัญชี');
  for (const bad of [[], {}, 'x', { a: 'ก'.repeat(13000) }]) assert.equal(code(() => send(ANON, bad)), '22023');
  for (const w of [ANON, KID, ADMIN]) for (const t of ['study_answers', 'study_hits']) assert.equal(code(() => db.psql(`select * from private.${t}`, w)), '42501');
  assert.equal(n(), 2); db.psql("insert into private.study_hits (src) select 'unknown' from generate_series(1, 58)"); assert.equal(code(() => send(ANON, { v: 2 })), '54000'); assert.equal(n(), 2);
  db.psql('truncate private.study_hits, private.study_answers');
});

it('รายชื่อห้อง: ครบทุกห้อง ตัวเลขตรง ไม่มีรหัสเข้าห้อง · รัน 0040 ซ้ำได้', () => {
  db.psql(sql('20261227_0040_hub_rooms.sql')); const d = db.rpc(ADMIN, 'hub_rooms');
  assert.equal(d.total, +db.psql('select count(*) from public.rooms')); assert.equal(d.rows.length, d.total);
  for (const r of d.rows) { assert.deepEqual(Object.keys(r).sort(), ['at', 'cards', 'created', 'head', 'id', 'kind', 'members', 'name']); assert.equal(r.members, +db.psql(`select count(*) from public.room_members where room_id = '${r.id}'`)); assert.equal(r.cards, +db.psql(`select count(*) from public.room_cards where room_id = '${r.id}' and state = 'live'`)); }
  const at = d.rows.map(r => (r.at ? Date.parse(r.at) : 0)); assert.deepEqual(at, [...at].sort((a, b) => b - a)); assert.ok(at[0] > 0 && at.at(-1) === 0);
  db.psql(`update public.rooms set head = '${id(1050)}' where id = '${id(9105)}'`); assert.equal(db.rpc(ADMIN, 'hub_rooms').rows.find(r => r.id === id(9105)).head, db.psql(`select display_name from public.profiles where id = '${id(1050)}'`)); assert.ok(db.psql(`select display_name from public.profiles where id = '${id(1050)}'`));
  for (const c of db.psql('select code from public.rooms').split('\n')) assert.ok(!JSON.stringify(d).includes(c), 'รหัสห้องหลุด');
});

it('Classroom: นับแยกสถานะถูก ไม่มีอีเมลหรือกุญแจหลุด · ห้องสมาชิกคนเดียว', () => {
  const T = 'x'.repeat(30), row = (n, st, ago) => `('${id(n)}', '${T}', 'kid${n}@school.test', '${st}', now() - interval '20 days', now() - interval '${ago}')`;
  assert.equal(db.rpc(ADMIN, 'hub_rooms').classroom.total, 0);
  db.psql(`insert into private.classroom_links (user_id, token, email, state, linked_at, synced_at) values ${[row(1050, 'ok', '1 hour'), row(1051, 'ok', '3 days'), row(1052, 'revoked', '9 days'), row(1053, 'blocked', '9 days'), row(1054, 'retry', '2 hours')]}`);
  db.psql(`insert into public.items (user_id, kind, id, data, deleted, updated_at, seq) values ('${id(1050)}', 'task', 't_gc1_1', jsonb_build_object('title', 'ข้อความลับของเด็ก', 'created_at', now() - interval '1 hour'), false, now(), nextval('public.items_seq'))`);
  const d = db.rpc(ADMIN, 'hub_rooms'), { last, ...c } = d.classroom; assert.deepEqual(c, { total: 5, ok: 2, retry: 1, blocked: 1, revoked: 1, late: 1, new: 0, rooms: 0, tasks: 1 }); assert.ok(Date.now() - Date.parse(last) < 2 * 36e5);
  assert.doesNotMatch(JSON.stringify(d), /kid10|xxxx|ข้อความลับ/); assert.equal(d.alone, d.rows.filter(r => r.members === 1).length);
});

it('ลบบัญชี = ชื่อไม่เหลือในบันทึกการเปิดดู', () => {
  db.psql(`delete from auth.users where id = '${id(1007)}'`); assert.equal(db.psql("select count(*) from private.hub_journal where action in ('open', 'email') and detail is not null"), '0');
});
