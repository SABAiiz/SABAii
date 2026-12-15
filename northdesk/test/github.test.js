import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import test from 'node:test';
import { jwtVerify } from 'jose';
import { createGitHubAccess } from '../lib/github.js';

test('GitHub gate checks current write access and binds it to the mapped account ID', async () => {
  const keys = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const user = { login: 'staff-dev', id: 101 };
  const operations = { issue: 0, check: 0 };
  const replies = [
    { permission: 'write', user },
    { permission: 'admin', user },
    { permission: 'read', role_name: 'triage', user },
    { permission: 'none', user },
    { permission: 'write', user: { ...user, id: 102 } },
    { permission: 'write', user: { ...user, login: 'another-dev' } },
    404, 429, 401,
    { permission: 'write', user }
  ];
  const canWrite = createGitHubAccess({
    appId: '10', installationId: '20', privateKey: keys.privateKey.export({ type: 'pkcs1', format: 'pem' }),
    fetchJson: async (url, init) => {
      assert.equal(init.cache, 'no-store');
      assert.equal(init.redirect, 'error');
      if (url === 'https://api.github.com/app/installations/20/access_tokens') {
        operations.issue++;
        assert.equal(init.method, 'POST');
        assert.deepEqual(JSON.parse(init.body), { repository_ids: [1461383398], permissions: { metadata: 'read' } });
        await jwtVerify(init.headers.authorization.slice(7), keys.publicKey, { issuer: '10', algorithms: ['RS256'] });
        return Response.json({ token: 'qa-installation-token', expires_at: new Date(Date.now() + 3600000).toISOString() });
      }
      operations.check++;
      assert.equal(url, 'https://api.github.com/repos/SABAiiz/SABAii/collaborators/staff-dev/permission');
      assert.equal(init.headers.authorization, 'Bearer qa-installation-token');
      const next = replies.shift();
      return typeof next === 'number' ? new Response(null, { status: next }) : Response.json(next);
    }
  });

  const account = { login: 'staff-dev', accountId: '101' };
  assert.equal(await canWrite({ ...account, login: '../other' }), false);
  assert.deepEqual(await Promise.all([canWrite(account), canWrite(account)]), [true, true]);
  for (let attempt = 0; attempt < 7; attempt++) assert.equal(await canWrite(account), false);
  assert.equal(await canWrite(account), true);
  assert.deepEqual(operations, { issue: 2, check: 10 });
  assert.deepEqual(replies, []);
});
