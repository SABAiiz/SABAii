import { createPrivateKey } from 'node:crypto';
import { SignJWT } from 'jose';

const api = 'https://api.github.com';
const repository = '/repos/SABAiiz/SABAii';
const repositoryId = 1461383398;
const id = /^[1-9]\d*$/;
const handle = /^[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?$/i;

export function createGitHubAccess({ appId, installationId, privateKey, fetchJson = fetch }) {
  if (typeof appId !== 'string' || !id.test(appId) || typeof installationId !== 'string'
      || !id.test(installationId) || !privateKey) {
    throw new Error('GitHub access configuration is incomplete');
  }
  const key = createPrivateKey(privateKey);
  if (key.asymmetricKeyType !== 'rsa') throw new Error('Invalid GitHub App key');

  let cached;
  let issuing;
  const headers = authorization => ({
    authorization: 'Bearer ' + authorization,
    accept: 'application/vnd.github+json',
    'x-github-api-version': '2026-03-10',
    'user-agent': 'Northdesk'
  });
  const request = (path, options) => fetchJson(api + path, {
    ...options, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(3000)
  });

  async function issue() {
    const now = Math.floor(Date.now() / 1000);
    const jwt = await new SignJWT({}).setProtectedHeader({ alg: 'RS256' })
      .setIssuer(appId).setIssuedAt(now - 60).setExpirationTime(now + 300).sign(key);
    const response = await request('/app/installations/' + installationId + '/access_tokens', {
      method: 'POST',
      headers: { ...headers(jwt), 'content-type': 'application/json' },
      body: JSON.stringify({ repository_ids: [repositoryId], permissions: { metadata: 'read' } })
    });
    if (!response.ok) throw new Error('GitHub installation authorization unavailable');
    const { token, expires_at: expires } = await response.json();
    const until = Date.parse(expires);
    if (typeof token !== 'string' || !token || !Number.isFinite(until) || until <= Date.now()) {
      throw new Error('Invalid GitHub installation authorization');
    }
    cached = { token, until };
    return cached;
  }

  async function installation() {
    if (cached && cached.until - Date.now() > 60000) return cached;
    issuing ??= issue().finally(() => { issuing = undefined; });
    return issuing;
  }

  return async ({ login, accountId }) => {
    if (typeof login !== 'string' || !handle.test(login)
        || typeof accountId !== 'string' || !id.test(accountId)) return false;
    try {
      const credential = await installation();
      const response = await request(repository + '/collaborators/' + login + '/permission', {
        headers: headers(credential.token)
      });
      if (response.status === 401 && cached === credential) cached = undefined;
      if (!response.ok) return false;
      const { permission, user } = await response.json();
      return ['write', 'admin'].includes(permission) && Number.isSafeInteger(user?.id)
        && String(user.id) === accountId && user.login?.toLowerCase() === login.toLowerCase();
    } catch {
      return false;
    }
  };
}
