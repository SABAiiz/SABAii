// ใครจดงานบ้าง (0045): สิทธิ์ · แยกงานที่จดเองออกจากงานที่ได้มา · กลุ่ม · ไม่มีเนื้อหาหลุด · บน Postgres จริง · ไม่มี Postgres = ข้าม
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startDb } from './db/pg.mjs';
import { writerRows, writers, register } from '../hub/stats.js';

const db = startDb({ live: true });
after(() => db?.stop());
const it = (name, fn) => test(name, { skip: db ? false : 'เครื่องนี้ไม่มี Postgres' }, fn);
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ADMIN = { as: 'authenticated', uid: id(1) }, KID = { as: 'authenticated', uid: id(2) }, ANON = { as: 'anon' };
const code = fn => { try { fn(); return 'ผ่าน'; } catch (e) { return e.code; } };
const SECRET = 'ข้อความลับของเด็ก', T0 = "private.day0((now() at time zone 'Asia/Bangkok')::date)";
if (db) for (const f of ['seed-hub', 'seed-hub-pages', 'seed-hub-work']) db.psql(readFileSync(new URL(`./db/${f}.sql`, import.meta.url), 'utf8'));
/** บัญชีสะอาดไว้ใส่งานเอง · seen = SQL */
function kid(n, seen = 'now()') { db.psql(`insert into auth.users (id, email, raw_user_meta_data) values ('${id(n)}', 'k${n}@school.test', '{"full_name":"คน ${n}"}'); update public.profiles set created_at = now() - interval '100 days', last_seen_at = ${seen} where id = '${id(n)}'`); }
let seq = 0;
/** at = SQL ของเวลาที่จด */
const task = (n, at, data, { tid = `z${++seq}`, deleted = false } = {}) => db.psql(`insert into public.items (user_id, kind, id, data, deleted, updated_at) values ('${id(n)}', 'task', '${tid}', '${JSON.stringify({ title: SECRET, ...data })}'::jsonb || jsonb_build_object('created_at', ${at}), ${deleted}, now())`);
const list = () => db.rpc(ADMIN, 'hub_writers'), row = (d, n) => d.rows.find(r => r.id === id(n)), work = n => db.rpc(ADMIN, 'hub_person_work', `'${id(n)}'`);

it('คนนอกและผู้ใช้ทั่วไปเรียกไม่ได้ และไม่มีอะไรถูกจด', () => {
  const was = db.psql('select count(*) from private.hub_journal');
  for (const w of [ANON, KID]) { assert.equal(code(() => db.rpc(w, 'hub_writers')), '42501'); assert.equal(code(() => db.rpc(w, 'hub_person_work', `'${id(1007)}'`)), '42501'); }
  for (const w of [ANON, KID, ADMIN]) assert.equal(code(() => db.psql('select * from private.hub_work()', w)), '42501');
  assert.equal(db.psql('select count(*) from private.hub_journal'), was);
});

it('แยกวิธีจดถูก · งานตัวอย่าง Classroom รับจากห้อง และงานที่ลบ ไม่นับเป็นจดเอง', () => {
  kid(2001);
  task(2001, 'now()', { source: 'text' }); task(2001, 'now()', { source: 'photo' }); task(2001, 'now()', { source: 'voice' }); task(2001, 'now()', { source: 'teacher' }); task(2001, 'now()', { source: 'text', draft_key: 'note-1' }); task(2001, 'now()', { source: 'manual' }); task(2001, 'now()', {});
  task(2001, 'now()', { source: 'sample' }); task(2001, 'now()', { source: 'classroom' }, { tid: 't_gc1_9' }); task(2001, 'now()', { source: 'manual', draft_key: `room:${id(7)}` }); task(2001, 'now()', { source: 'classroom', draft_key: `room:${id(8)}` });
  task(2001, 'now()', { source: 'text' }, { deleted: true }); task(2001, "now() + interval '3 days'", { source: 'text' }); task(2001, "'พัง'::text", { source: 'text' });
  const r = row(list(), 2001); assert.deepEqual(r.n, [7, 7, 7]); assert.deepEqual(r.ways[0], r.ways[2]); assert.deepEqual(r.ways[1], { text: 1, photo: 1, voice: 1, teacher: 1, note: 1, other: 2, gc: 2, took: 1 }); assert.deepEqual(r.days, { 13: 7 });
});

it('จดลงห้อง: ไม่มีสำเนา = นับ · มีสำเนา = นับครั้งเดียวตามวิธีจดจริง · การ์ดที่ระบบเอาขึ้นจาก Classroom ไม่นับ', () => {
  kid(2002); const card = n => db.psql(`insert into public.room_cards (id, room_id, created_by, title, state) values ('${id(n)}', '${id(9001)}', '${id(2002)}', '${SECRET}', 'live')`);
  card(9301); card(9302); card(9303); task(2002, 'now()', { source: 'photo', draft_key: `room:${id(9302)}` });
  db.psql(`insert into private.room_classroom_cards (room_id, gc, card_id, auto) values ('${id(9001)}', '5_5', '${id(9303)}', true)`);
  const r = row(list(), 2002); assert.deepEqual(r.ways[1], { room: 1, photo: 1 }); assert.deepEqual(r.n, [2, 2, 2]);
});

it('กลุ่ม: จดเอง · เปิดแต่ไม่จด · เคยจดแล้วหยุด · ขอบวันตามเวลาไทย', () => {
  kid(2003); kid(2004); kid(2005, `${T0} - interval '40 days'`); kid(2006);
  task(2003, `${T0} - interval '1 minute'`, { source: 'text' }); // เมื่อวาน 23:59
  task(2004, `${T0} - interval '6 days' - interval '1 minute'`, { source: 'text' }); // 7 วันก่อนหน้า
  task(2005, `${T0} - interval '45 days'`, { source: 'text' });
  const d = list(), has = (i, g, n) => writerRows(d, i, g).some(r => r.id === id(n));
  assert.deepEqual(row(d, 2003).n, [0, 1, 1]); assert.deepEqual(row(d, 2003).days, { 12: 1 }); assert.deepEqual(row(d, 2003).ways, [{}, { text: 1 }, { text: 1 }]); assert.deepEqual(row(d, 2006).ways, [{}, {}, {}]); assert.ok(has(0, 'open', 2003) && has(1, 'self', 2003));
  assert.ok(has(1, 'stopped', 2004) && has(1, 'open', 2004) && has(2, 'self', 2004)); assert.ok(has(2, 'stopped', 2005) && !has(2, 'open', 2005) && !has(1, 'stopped', 2005));
  assert.equal(row(d, 2006).last, null); assert.ok(has(2, 'open', 2006));
});

it('ยอดบนปุ่มตรงกับจำนวนแถว ตรงกับที่นับตรง ๆ และไม่เกินคนที่จดในหน้าภาพรวม', () => {
  const all = +db.psql('select count(*) from public.profiles'); if (all > 500) db.psql(`delete from auth.users where id in (select id from public.profiles where id::text like '%0000000012__' limit ${all - 500})`);
  const d = list(), t = db.rpc(ADMIN, 'hub_totals').rows; assert.deepEqual(d.spans.map(s => s.k), [1, 7, 30]);
  d.spans.forEach((s, i) => {
    for (const [g, , n] of writers(d, i).groups) assert.equal(writerRows(d, i, g).length, n, `${s.k} ${g}`);
    for (const r of d.rows) assert.equal(Object.entries(r.ways[i]).filter(([k]) => !['gc', 'took'].includes(k)).reduce((a, [, n]) => a + n, 0), r.n[i], 'วิธีจดรวมกัน = จำนวนที่จด');
    assert.equal(s.tasks, d.rows.reduce((a, r) => a + r.n[i], 0)); assert.equal(s.top5, d.rows.map(r => r.n[i]).sort((a, b) => b - a).slice(0, 5).reduce((a, b) => a + b, 0)); assert.ok(s.self + s.open >= t.active.now[i]);
    assert.equal(Object.entries(s.ways).filter(([k]) => !['gc', 'took'].includes(k)).reduce((a, [, n]) => a + n, 0), s.tasks);
    assert.equal(s.tasks + (s.ways.gc || 0) + (s.ways.took || 0) - (s.ways.room || 0), t.tasks.now[i], 'รวมงานที่ได้มา หักที่อยู่ในห้องอย่างเดียว = ยอดภาพรวม');
  });
});

it('ใบเช็กชื่อ: วันที่เปิดแอปตรงกับที่เก็บ · ก่อนเริ่มเก็บ = ไม่รู้ ไม่ใช่ไม่ได้เปิด', () => {
  const day = k => `(now() at time zone 'Asia/Bangkok')::date - ${k}`; db.psql(`delete from private.daily_activity where user_id = '${id(2003)}'; insert into private.daily_activity (day, user_id) values (${day(0)}, '${id(2003)}'), (${day(4)}, '${id(2003)}'), (${day(20)}, '${id(2003)}')`);
  const d = list(), r = row(d, 2003); assert.deepEqual([...r.opens].sort((a, b) => a - b), [9, 13]); const g = register(d, r); assert.deepEqual([g[13].open, g[12].open, g[9].open, g[8].open], [true, true, true, false]); assert.equal(g[13].d, d.today);
  assert.equal(register({ ...d, started: g[10].d }, r)[8].open, null);
});

it('คนเดียว: ตัวเลขตรงกับรายชื่อ · ทันกำหนด/ช้า/เลยกำหนดแยกถูก · เปิดดูถูกจดครั้งเดียว', () => {
  const J = () => +db.psql(`select count(*) from private.hub_journal where action = 'open' and target = '${id(2007)}'`), th = s => `to_char((now() at time zone 'Asia/Bangkok') ${s}, 'YYYY-MM-DD')`, day = s => db.psql(`select ${th(s)}`);
  kid(2007); const at = s => db.psql(`select now() ${s}`);
  task(2007, "now() - interval '9 days'", { source: 'text', due_date: day("- interval '5 days'"), status: 'done', completed_at: at("- interval '6 days'") }); task(2007, "now() - interval '9 days'", { source: 'photo', due_date: day("- interval '5 days'"), status: 'done', completed_at: at("- interval '2 days'") });
  task(2007, "now() - interval '9 days'", { source: 'text', due_date: day("- interval '1 day'"), status: 'todo' }); task(2007, 'now()', { source: 'text', due_date: day("+ interval '1 day'"), status: 'todo' }); task(2007, "now() - interval '40 days'", { source: 'text' }); task(2007, 'now()', { source: 'classroom', due_date: day("- interval '3 days'"), status: 'todo' }, { tid: 't_gc3_3' });
  const w = work(2007); assert.equal(J(), 1); work(2007); assert.equal(J(), 1, 'ดูซ้ำใน 10 นาที = ครั้งเดียว');
  assert.deepEqual([w.total, w.n, w.prev, w.days.length, w.hours.length], [5, 4, 1, 30, 24]); assert.deepEqual(w.due, { ontime: 1, late: 1, over: 1, left: 1 }); assert.equal(w.hours.reduce((a, b) => a + b, 0), 5); assert.equal(w.days.at(-1).n, 1); assert.deepEqual(w.ways, { text: 3, photo: 1, gc: 1 });
  assert.equal(w.n, row(list(), 2007).n[2]); kid(2008); db.rpc(ADMIN, 'hub_person', `'${id(2008)}'`); work(2008); assert.equal(+db.psql(`select count(*) from private.hub_journal where action = 'open' and target = '${id(2008)}'`), 1, 'หน้าจอเรียก hub_person ก่อน = ไม่จดซ้ำ');
  assert.equal(work(2008).total, 0); assert.equal(code(() => work(777777)), 'P0002');
});

it('ไม่มีชื่องาน อีเมล หรือรหัสห้องหลุด · ยังไม่รัน 0039 ก็ใช้ได้ · รัน 0045 ซ้ำได้', () => {
  const clean = x => assert.doesNotMatch(JSON.stringify(x), new RegExp(`${SECRET}|@school|KRTHAN|draft|title`)); const d = list(); clean(d); clean(work(2001)); assert.ok(d.rows.length <= 500);
  assert.deepEqual(Object.keys(d.rows[0]).sort(), ['created', 'days', 'id', 'last', 'n', 'name', 'opens', 'prev', 'role', 'seen', 'username', 'ways']);
  db.psql(readFileSync(new URL('../supabase/migrations/20261231_0045_hub_writers.sql', import.meta.url), 'utf8')); assert.equal(list().rows.length, d.rows.length);
  db.psql('drop table private.room_classroom_cards cascade'); assert.deepEqual(row(list(), 2002).ways[1], { room: 2, photo: 1 });
});
