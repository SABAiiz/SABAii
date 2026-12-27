// 0.99.72 เตือนอัตโนมัติบน Postgres จริงในเครื่อง: push_auto_due → compose.js → push_mark_sent (ไม่มี Postgres = ข้าม)
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startDb } from './db/pg.mjs';
import { autoRows, compose } from '../supabase/functions/push-reminders/compose.js';

const db = startDb();
after(() => db?.stop());
const it = (name, fn) => test(name, { skip: db ? false : 'เครื่องนี้ไม่มี Postgres' }, fn);
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const j = v => `'${JSON.stringify(v).replace(/'/g, "''")}'::jsonb`;
const task = (u, tid, data) => db.psql(`insert into public.items (user_id, kind, id, data, updated_at) values ('${id(u)}', 'task', '${tid}', ${j({ id: tid, title: tid, type: 'homework', status: 'todo', deleted_at: null, created_at: '2027-01-01T05:00:00.000Z', ...data })}, now())
  on conflict (user_id, kind, id) do update set data = excluded.data;`);
const pref = (u, key, value) => db.psql(`insert into public.items (user_id, kind, id, data, updated_at) values ('${id(u)}', 'pref', '${key}', ${j({ key, value })}, now()) on conflict (user_id, kind, id) do update set data = excluded.data;`);
const EVE = '2027-01-04T12:00:00Z'; // จันทร์ 19:00 ไทย
const auto = (at = EVE) => JSON.parse(db.psql(`select public.push_auto_due('${at}');`));
const due = (at = EVE) => db.psql(`select slot from public.push_due('${at}');`).split('\n').filter(Boolean);
const of = (n, at) => auto(at).find(u => u.user_id === id(n));

if (db) {
  db.psql(`insert into auth.users (id, email) select ('00000000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid, 'u' || g || '@t.t' from generate_series(1, 5) g;
    insert into public.push_subs (endpoint, user_id, p256dh, auth, tz) select 'https://fcm.googleapis.com/' || g, ('00000000-0000-4000-8000-' || lpad(g::text, 12, '0'))::uuid, 'p', 'a', case g when 5 then 'America/New_York' else 'Asia/Bangkok' end from generate_series(1, 5) g;
    insert into public.items (user_id, kind, id, data, updated_at) values ('${id(1)}', 'subject', 's1', '{"name":"เคมี"}', now());`);
  for (const u of [1, 2, 3, 4, 5]) task(u, 'a', { due_date: '2027-01-05', subject_id: 's1' });
}

it('push_due ส่งเฉพาะเวลาที่ตั้งเอง · อัตโนมัติไม่เด้งซ้ำจากทางนี้', () => {
  task(3, 'm', { remind_at: '2027-01-04T11:58:00.000Z', remind_auto: false }); task(3, 'z', { remind_at: '2027-01-04T11:58:00.000Z', remind_auto: true });
  task(3, 'n', { remind_at: '2027-01-04T11:58:00.000Z' });
  assert.deepEqual(due().map(s => s.split('@')[0]).sort(), ['t:m', 't:n']);
});
it('push_auto_due: เวลาท้องถิ่น · วิชา · ที่ตั้งเอง · เสร็จแล้ว → ได้เด้งเดียว', () => {
  task(1, 'b', { due_date: '2027-01-05', status: 'done', completed_at: '2027-01-03T11:30:00.000Z' });
  task(1, 'c', { due_date: '2027-03-01' }); task(1, 'bad', { due_date: 'x', remind_at: 'เย็น', created_at: 5 }); task(1, 'off', { due_date: '2027-01-05', remind_off: true });
  pref(1, 'remind_ai', { a: { k: 'x', lead: [2] } });
  const u = of(1);
  assert.equal(u.now, '2027-01-04T19:00'); assert.deepEqual(u.tasks.map(t => [t.id, t.subject, t.created, t.off]), [['a', 'เคมี', '2027-01-01T12:00', false], ['off', null, '2027-01-01T12:00', true]]);
  assert.deepEqual(u.done, ['2027-01-03T18:30']); assert.equal(u.subs.length, 1); assert.equal(u.ai.a.k, 'x'); assert.equal(u.recent, null);
  const rows = autoRows([u]); assert.deepEqual(rows.map(r => compose(r).title), ['a ส่งพรุ่งนี้⏰']);
  // จดว่าส่งแล้ว → รอบต่อไปไม่มีคนนี้
  db.psql(`select public.push_mark_sent(${j(rows.map(({ user_id, slot, local_date }) => ({ user_id, slot, local_date })))});`);
  assert.equal(of(1, '2027-01-04T12:05:00Z'), undefined);
});
it('ปิดอัตโนมัติ = ไม่มีชื่อในรอบ · เปิดกลับ = มี · นอกช่วงเตือน/คนละเขตเวลา = ไม่มี', () => {
  pref(2, 'remind_auto', 'off'); assert.equal(of(2), undefined);
  pref(2, 'remind_auto', 'on'); assert.ok(of(2));
  assert.deepEqual(auto('2027-01-04T06:00:00Z'), []); // 13:00 ไทย · 01:00 นิวยอร์ก
  const all = auto().map(u => u.user_id); assert.ok(!all.includes(id(1))); assert.ok(all.includes(id(5)) && of(5).now === '2027-01-04T07:00');
});
it('ชนกันในรอบ: ที่ตั้งเองเด้งก่อน · อัตโนมัติรอ 30 นาที · แชทไม่นับ', () => {
  const rows = [{ user_id: id(3), slot: 't:m@x' }];
  assert.equal(autoRows([of(3)], rows).length, 0);
  db.psql(`insert into public.push_sent (user_id, slot, local_date, sent_at) values ('${id(4)}', 'gn:@1', '2027-01-04', '2027-01-04T11:55:00Z'), ('${id(2)}', 'rc:r@1', '2027-01-04', '2027-01-04T11:55:00Z');`);
  assert.equal(of(4).recent, 5); assert.equal(autoRows([of(4)]).length, 0); assert.equal(autoRows([of(4, '2027-01-04T12:30:00Z')]).length, 1);
  assert.equal(of(2).recent, null);
});
it('สิทธิ์: ผู้ใช้เรียกข้อมูลรวม/โควตาไม่ได้ · ถามว่าพร้อมไหมได้ · โควตา AI 12 ครั้งต่อวัน แยกจากของการจดงาน', () => {
  const me = { as: 'authenticated', uid: id(1) }, no = sql => assert.throws(() => db.psql(sql, me), /permission denied/);
  no('select public.push_auto_due();'); no(`select public.ai_take_remind('${id(1)}');`);
  assert.equal(db.psql('select public.remind_ready();', me).trim(), 't');
  const take = () => db.psql(`select public.ai_take_remind('${id(1)}');`).trim();
  assert.deepEqual(Array.from({ length: 13 }, take).filter(x => x === 't').length, 12);
  assert.equal(db.psql(`select public.ai_take('${id(1)}');`).trim(), 't');
});
it('รันไฟล์ migration ซ้ำได้', () => { db.psql(readFileSync('supabase/migrations/20261227_0038_auto_reminders.sql', 'utf8')); });
