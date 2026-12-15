const statuses = new Set(['open', 'actioned', 'dismissed', 'all']);
const outcomes = new Set(['actioned', 'dismissed']);
const timestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/;
const maxId = 9223372036854775807n;
const validId = value => typeof value === 'string' && /^[1-9]\d{0,18}$/.test(value) && BigInt(value) <= maxId;

export function databaseApi(query) {
  const read = async (statement, args = []) => (await query(statement, args)).rows[0].result;
  return {
    overview: () => read('select northdesk.overview() as result'),
    health: () => read('select northdesk.health() as result'),
    analytics: days => read('select northdesk.analytics($1) as result', [days]),
    audit: cursor => read('select northdesk.history($1) as result', [cursor]),
    reports: (status, cursor) => read('select northdesk.reports($1, $2) as result', [status, cursor]),
    detail: id => read('select northdesk.report_detail($1) as result', [id]),
    review: (id, outcome, version, actor) =>
      read('select northdesk.review($1, $2, $3, $4) as result', [id, outcome, version, actor])
  };
}

async function readReview(request) {
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json' || !request.body) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let length = 0;
  let data = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > 1024) {
        await reader.cancel();
        return null;
      }
      data += decoder.decode(value, { stream: true });
    }
    return JSON.parse(data + decoder.decode());
  } catch {
    return null;
  }
}

export function createConsole({ origin, authenticate, db, loadPage }) {
  const address = new URL(origin);
  if (address.protocol !== 'https:' || address.origin !== origin || address.port
      || /(^|\.)sabaii\.(?:app|com)\.?$/.test(address.hostname)) {
    throw new Error('Invalid Northdesk origin');
  }
  const reply = (status, data) => Response.json(data, {
    status,
    headers: { 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' }
  });
  const unavailable = () => reply(503, { error: 'unavailable' });

  return async request => {
    const url = new URL(request.url);
    if (url.origin !== origin) return reply(403, { error: 'forbidden' });
    const staff = await authenticate(request.headers.get('cf-access-jwt-assertion'));
    if (!staff) return reply(401, { error: 'access_required' });

    const action = url.searchParams.get('action');
    try {
      if (request.method === 'POST' && action === 'review') {
        if (staff.role !== 'moderator' || request.headers.get('origin') !== origin) {
          return reply(403, { error: 'forbidden' });
        }
        const body = await readReview(request);
        if (!validId(body?.id) || !outcomes.has(body.outcome) || typeof body.version !== 'string'
            || !timestamp.test(body.version) || !Number.isFinite(Date.parse(body.version))) {
          return reply(400, { error: 'invalid_review' });
        }
        const result = await db.review(body.id, body.outcome, body.version, staff.email);
        if (result === 'missing') return reply(404, { error: 'not_found' });
        if (result === 'changed') return reply(409, { error: 'report_changed' });
        return reply(200, { status: result });
      }

      if (request.method !== 'GET') return reply(405, { error: 'method_not_allowed' });
      if (action === null && loadPage) return new Response(await loadPage(), {
        headers: {
          'content-type': 'text/html; charset=utf-8',
          'cache-control': 'private, no-store',
          'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
          'x-content-type-options': 'nosniff',
          'referrer-policy': 'no-referrer',
          'x-robots-tag': 'noindex, nofollow'
        }
      });
      const cursor = url.searchParams.get('before');
      if (cursor !== null && !validId(cursor)) return reply(400, { error: 'invalid_cursor' });
      if (action === 'overview') {
        const [summary, history] = await Promise.all([
          db.overview(), staff.role === 'moderator' ? db.audit(null) : null
        ]);
        return reply(200, { ...summary, role: staff.role, recent: history?.items.slice(0, 5) });
      }
      if (action === 'health') return reply(200, await db.health());
      if (action === 'analytics') {
        const days = url.searchParams.get('days') ?? '30';
        if (!['7', '30'].includes(days)) return reply(400, { error: 'invalid_period' });
        return reply(200, await db.analytics(Number(days)));
      }
      if (action === 'audit') {
        if (staff.role !== 'moderator') return reply(403, { error: 'forbidden' });
        return reply(200, await db.audit(cursor));
      }
      if (action === 'reports') {
        const status = url.searchParams.get('status') ?? 'open';
        if (!statuses.has(status)) return reply(400, { error: 'invalid_status' });
        return reply(200, await db.reports(status, cursor));
      }
      if (action === 'detail') {
        if (staff.role !== 'moderator') return reply(403, { error: 'forbidden' });
        const id = url.searchParams.get('id');
        if (!validId(id)) return reply(400, { error: 'invalid_id' });
        const detail = await db.detail(id);
        return detail ? reply(200, detail) : reply(404, { error: 'not_found' });
      }
      return reply(404, { error: 'not_found' });
    } catch {
      return unavailable();
    }
  };
}
