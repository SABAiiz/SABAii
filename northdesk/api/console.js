import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { createAccess } from '../lib/access.js';
import { createConsole, databaseApi } from '../lib/console.js';
import { createGitHubAccess } from '../lib/github.js';

let handler;

export default {
  async fetch(request) {
    try {
      if (!handler) {
        const { NORTHDESK_ORIGIN, NORTHDESK_ACCESS_ISSUER, NORTHDESK_ACCESS_AUDIENCE,
          NORTHDESK_GITHUB_APP_ID, NORTHDESK_GITHUB_INSTALLATION_ID, NORTHDESK_GITHUB_PRIVATE_KEY,
          NORTHDESK_STAFF, NORTHDESK_DATABASE_URL, NORTHDESK_DATABASE_CA } = process.env;
        const connection = new URL(NORTHDESK_DATABASE_URL);
        if (!['postgres:', 'postgresql:'].includes(connection.protocol) || connection.search
            || !/^northdesk_gateway(?:\.[a-z0-9]+)?$/.test(connection.username)
            || !connection.password) {
          throw new Error('Invalid Northdesk database connection');
        }

        const authenticate = createAccess({
          issuer: NORTHDESK_ACCESS_ISSUER, audience: NORTHDESK_ACCESS_AUDIENCE, staff: NORTHDESK_STAFF ?? '',
          canWrite: createGitHubAccess({
            appId: NORTHDESK_GITHUB_APP_ID, installationId: NORTHDESK_GITHUB_INSTALLATION_ID,
            privateKey: NORTHDESK_GITHUB_PRIVATE_KEY
          })
        });
        const pool = new pg.Pool({
          connectionString: connection.href,
          ssl: { rejectUnauthorized: true, ...(NORTHDESK_DATABASE_CA ? { ca: NORTHDESK_DATABASE_CA } : {}) },
          max: 2, connectionTimeoutMillis: 3000, statement_timeout: 3500, query_timeout: 4500
        });
        pool.on('error', () => console.error('Northdesk idle database connection closed'));
        handler = createConsole({
          origin: NORTHDESK_ORIGIN, authenticate, db: databaseApi(pool.query.bind(pool)),
          loadPage: () => readFile(new URL('../lib/page.html', import.meta.url))
        });
      }
      return await handler(request);
    } catch {
      return Response.json({ error: 'unavailable' }, { status: 503, headers: { 'cache-control': 'private, no-store' } });
    }
  }
};
