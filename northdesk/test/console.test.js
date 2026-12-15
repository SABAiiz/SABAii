import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { createAccess } from '../lib/access.js';
import { createConsole, databaseApi } from '../lib/console.js';

const origin = 'https://northdesk.example';
const issuer = 'https://northdesk-test.cloudflareaccess.com';
const audience = 'northdesk-test-audience';
const reviewer = 'reviewer@example.test';
const viewer = 'viewer@example.test';
const formerWriter = 'former@example.test';
const time = '2026-12-06T12:30:00.123456Z';
const sql = await readFile(new URL('../db/install.sql', import.meta.url), 'utf8');

test('report API enforces signed staff identity, scoped data and audited review', async t => {
  const database = new PGlite();
  t.after(() => database.close());
  await database.exec(`
    create role anon;
    create role authenticated;
    create role service_role;
    create schema cron;
    create table cron.job (jobid bigint, jobname text, active boolean);
    create table cron.job_run_details (jobid bigint, runid bigint, status text, start_time timestamptz);
    insert into cron.job values (1, 'sabaii-push-reminders', true);
    insert into cron.job_run_details values (1, 1, 'succeeded', now()), (1, 2, 'failed', now());
    create table public.items (id text, body jsonb);
    create table public.content_reports (
      id bigint primary key, kind text, reason text, status text default 'open',
      reporter text, target_user text, target_id text, room_id text, snapshot jsonb,
      details text, created_at timestamptz, handled_at timestamptz
    );
    insert into public.content_reports
      (id, kind, reason, reporter, target_user, snapshot, details, created_at)
    values (1, 'message', 'spam', 'reporter-private', 'target-private',
      '{"body":"reported text","photo":"private attachment","channel":"private channel"}', 'reported detail', '${time}');
    insert into public.content_reports (id, kind, reason, created_at)
    select id, 'card', 'other', '${time}' from generate_series(2, 22) id;
  `);
  await database.exec(sql);
  await database.exec(sql);
  await database.exec('set role authenticated');
  await assert.rejects(database.query('select northdesk.overview()'), { code: '42501' });
  await database.exec('set role northdesk_gateway');
  await assert.rejects(database.query('select * from public.items'), { code: '42501' });
  await assert.rejects(database.query('select * from public.content_reports'), { code: '42501' });
  await assert.rejects(database.query('select * from northdesk.review_log'), { code: '42501' });

  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const keys = createLocalJWKSet({ keys: [{ ...await exportJWK(publicKey), kid: 'test' }] });
  const writers = new Set(['staff-reviewer', 'staff-viewer']);
  const authenticate = createAccess({
    issuer, audience, keys,
    staff: reviewer + ':staff-reviewer:101:moderator,' + viewer + ':staff-viewer:102:viewer,' + formerWriter + ':staff-former:103:moderator',
    canWrite: async ({ login }) => writers.has(login)
  });
  const token = (email, aud = audience, expiry = '5m', iss = issuer) => new SignJWT({ email })
    .setProtectedHeader({ alg: 'RS256', kid: 'test' }).setSubject('local-test-id')
    .setIssuer(iss).setAudience(aud).setExpirationTime(expiry).sign(privateKey);
  const handle = createConsole({
    origin, authenticate, db: databaseApi(database.query.bind(database)), loadPage: async () => '<title>Northdesk</title>'
  });
  const moderatorToken = await token(reviewer);
  const viewerToken = await token(viewer);
  const get = (params, jwt = moderatorToken, host = origin) => handle(new Request(host + '/api/console?' + params, {
    headers: jwt ? { 'cf-access-jwt-assertion': jwt } : {}
  }));
  const review = (payload, jwt = moderatorToken, source = origin) => handle(new Request(origin + '/api/console?action=review', {
    method: 'POST', headers: { 'cf-access-jwt-assertion': jwt, 'content-type': 'application/json', origin: source },
    body: JSON.stringify(payload)
  }));

  assert.equal((await get('action=overview', null)).status, 401);
  assert.equal((await get('', null)).status, 401);
  const pageResponse = await get('');
  assert.equal(pageResponse.status, 200);
  assert.equal(await pageResponse.text(), '<title>Northdesk</title>');
  assert.equal((await get('action=overview', await token('outsider@example.test'))).status, 401);
  assert.equal((await get('', await token(formerWriter))).status, 401);
  writers.delete('staff-viewer');
  assert.equal((await get('action=overview', viewerToken)).status, 401);
  writers.add('staff-viewer');
  assert.equal((await get('action=overview', await token(reviewer, 'other-audience'))).status, 401);
  assert.equal((await get('action=overview', await token(reviewer, audience, '5m', 'https://other.cloudflareaccess.com'))).status, 401);
  assert.equal((await get('action=overview', await token(reviewer, audience, 1))).status, 401);
  assert.equal((await get('action=overview', moderatorToken, 'https://sabaii.app')).status, 403);
  assert.equal((await get('action=detail&id=1', viewerToken)).status, 403);
  assert.equal((await get('action=audit', viewerToken)).status, 403);
  assert.equal((await get('action=detail&id=9223372036854775808')).status, 400);
  const summary = await get('action=overview', viewerToken);
  assert.equal(summary.headers.get('cache-control'), 'private, no-store');
  assert.equal((await summary.json()).open, 22);
  assert.equal((await (await get('action=health')).json()).scheduler.status, 'failed');
  const page = await (await get('action=reports')).json();
  assert.equal(page.items.length, 20);
  assert.equal(page.next, '3');
  const last = await (await get('action=reports&before=' + page.next)).json();
  assert.deepEqual(last.items.map(report => report.id), ['2', '1']);
  assert.deepEqual(Object.keys(last.items[1]).sort(), ['created_at', 'id', 'kind', 'reason', 'status']);
  const detail = await (await get('action=detail&id=1')).json();
  assert.equal(detail.excerpt, 'reported text');
  assert.equal(detail.details, 'reported detail');
  assert.doesNotMatch(JSON.stringify(detail), /private/);

  const input = { id: '1', outcome: 'actioned', version: detail.created_at, actor: 'spoofed@example.test' };
  assert.equal((await review(input, viewerToken)).status, 403);
  assert.equal((await review(input, moderatorToken, 'https://other.example')).status, 403);
  assert.equal((await review({ ...input, version: '2026-12-06T12:30:00.123455Z' })).status, 409);
  assert.equal((await review({ ...input, extra: 'x'.repeat(1100) })).status, 400);
  const results = await Promise.all([review(input), review(input)]);
  assert.deepEqual(results.map(response => response.status).sort(), [200, 409]);
  const audit = await (await get('action=audit')).json();
  assert.equal(audit.items.length, 1);
  assert.equal(audit.items[0].actor, reviewer);
  assert.equal(audit.items[0].report_id, '1');
  assert.equal((await (await get('action=overview')).json()).reviewed, 1);
  writers.delete('staff-reviewer');
  assert.equal((await get('action=audit', moderatorToken)).status, 401);
  assert.equal((await review(input, moderatorToken)).status, 401);
});
