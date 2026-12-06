import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { createConsole, databaseApi } from '../lib/console.js';

test('activity deduplicates daily accounts, preserves past sign-ins and returns only totals', async t => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role;
    create role northdesk_gateway;
    create schema northdesk;
    grant usage on schema northdesk to northdesk_gateway;
    create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
    $$;
    create schema cron;
    create function cron.schedule(text,text,text) returns bigint language sql as $$select 1::bigint$$;
    create table public.profiles(id uuid primary key, last_seen_at timestamptz);
    create table public.account_events(user_id uuid, type text, created_at timestamptz);
    insert into auth.users values ('00000000-0000-0000-0000-000000000001'), ('00000000-0000-0000-0000-000000000002');
    insert into public.profiles select id from auth.users;
    insert into public.account_events
    select id, 'sign_in', ((now() at time zone 'Asia/Bangkok')::date - 1)::timestamp at time zone 'Asia/Bangkok'
    from auth.users, generate_series(1, 2);
  `);
  await db.exec(await readFile(new URL('../db/analytics.sql', import.meta.url), 'utf8'));
  await db.exec(`
    set role authenticated;
    set request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
    select public.touch_last_seen();
    select public.touch_last_seen();
  `);
  await assert.rejects(db.query('select northdesk.analytics(7)'), { code: '42501' });
  await db.exec('set role northdesk_gateway');
  await assert.rejects(db.query('select * from northdesk.daily_activity'), { code: '42501' });
  const origin = 'https://northdesk.example';
  const handle = createConsole({ origin, authenticate: async token => token ? { role: 'viewer' } : null, db: databaseApi(db.query.bind(db)) });
  const get = (days, signed = true) => handle(new Request(origin + '/api/console?action=analytics&days=' + days, {
    headers: signed ? { 'cf-access-jwt-assertion': 'fixture' } : {}
  }));
  assert.equal((await get(7, false)).status, 401);
  assert.equal((await get(999)).status, 400);
  const week = await (await get(7)).json();
  assert.equal(week.points.length, 7);
  assert.equal(week.points.at(-1).day, week.since);
  assert.deepEqual(week.points.at(-2), { day: week.points.at(-2).day, active: null, signins: 2 });
  assert.deepEqual(week.points.at(-1), { day: week.since, active: 1, signins: 0 });
  assert.equal((await (await get(30)).json()).points.length, 30);
});
