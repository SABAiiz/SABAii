import { createRemoteJWKSet, jwtVerify } from 'jose';

export function createAccess({ issuer, audience, staff, canWrite, keys }) {
  if (!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer) || !audience || !staff.trim()
      || typeof canWrite !== 'function') {
    throw new Error('Northdesk Access configuration is incomplete');
  }

  const allow = new Map();
  for (const entry of staff.split(',')) {
    const [email, login, accountId, role, extra] = entry.trim().toLowerCase().split(':');
    if (extra !== undefined || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        || !/^[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?$/.test(login ?? '') || !/^[1-9]\d*$/.test(accountId ?? '')
        || !['viewer', 'moderator'].includes(role) || allow.has(email)) {
      throw new Error('Invalid Northdesk staff allowlist');
    }
    allow.set(email, { login, accountId, role });
  }
  const keySet = keys ?? createRemoteJWKSet(new URL('/cdn-cgi/access/certs', issuer), { timeoutDuration: 3000 });

  return async token => {
    if (typeof token !== 'string' || token.length > 8192) return null;
    try {
      const { payload } = await jwtVerify(token, keySet, {
        issuer, audience, algorithms: ['RS256'], requiredClaims: ['exp', 'sub', 'email']
      });
      if (typeof payload.sub !== 'string' || !payload.sub || typeof payload.email !== 'string') return null;
      const email = payload.email.toLowerCase();
      const person = allow.get(email);
      if (!person || !await canWrite(person)) return null;
      return { email, role: person.role };
    } catch {
      return null;
    }
  };
}
