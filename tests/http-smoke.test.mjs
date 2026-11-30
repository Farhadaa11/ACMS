// Stage 36 — tests of the smoke HARNESS itself (scripts/http-smoke.mjs), using a local mock HTTP server.
// This proves the harness passes a correct server and FAILS on each injected flaw. It is NOT a test of the real ACMS app:
// the real run is `node scripts/http-smoke.mjs <BASE_URL>` against a running instance (NOT VERIFIED until executed there).
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { discoverRoutes, runSmoke, PUBLIC_BY_DESIGN } from '../scripts/http-smoke.mjs';

const routes = discoverRoutes();
const GOOD_HEADERS = {
  'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'strict-origin-when-cross-origin',
  'content-security-policy-report-only': "default-src 'self'", 'cache-control': 'private, no-store, max-age=0, must-revalidate',
};

function mock(flaws = new Set()) {
  let trackHits = 0;
  const srv = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x'); const p = url.pathname; const key = `${req.method} ${p}`;
    const send = (code, body = {}, extra = {}) => {
      const h = { 'content-type': 'application/json', ...GOOD_HEADERS, ...extra };
      if (flaws.has('no-xcto')) delete h['x-content-type-options'];
      if (flaws.has('no-csp')) delete h['content-security-policy-report-only'];
      if (flaws.has('no-nostore')) delete h['cache-control'];
      res.writeHead(code, h); res.end(typeof body === 'string' ? body : JSON.stringify(body));
    };
    const origin = req.headers.origin; const host = req.headers.host;
    const mutating = !['GET', 'HEAD', 'OPTIONS'].includes(req.method);
    if (mutating && !flaws.has('no-csrf') && (req.headers['sec-fetch-site'] === 'cross-site' || (origin && (() => { try { return new URL(origin).host !== host; } catch { return true; } })()))) return send(403, { error: 'origin' });
    if (p === '/api/health') return send(flaws.has('health-503') ? 503 : 200, flaws.has('health-leak') ? { status: 'ok', checks: { database: true }, uptimeSeconds: 5 } : { status: flaws.has('health-503') ? 'degraded' : 'ok', service: 'ACMS' });
    if (p.startsWith('/api/cron/')) return send(flaws.has('cron-open') ? 200 : 401, { error: 'unauthorized' });
    if (p === '/api/track') {
      trackHits++; if (!flaws.has('no-ratelimit') && trackHits > 30) return send(429, { error: 'rate' });
      const c = url.searchParams.get('code') || ''; return c.length < 6 ? send(400, { error: 'bad' }) : send(404, { error: 'nf' });
    }
    if (p === '/api/pay/callback') return send(flaws.has('callback-open') ? 200 : 400, { error: 'forged' });
    if (p === '/login') return send(200, '<html></html>', { 'content-type': 'text/html' });
    if (['/super', '/dashboard', '/account', '/pay'].includes(p) || p.startsWith('/documents/')) return send(302, '', { location: '/login' });
    if (PUBLIC_BY_DESIGN.has(key) || PUBLIC_BY_DESIGN.has(`${req.method} ${p.replace(/\/[^/]+$/, '/x')}`)) return send(200, { ok: true });
    if (flaws.has('admin-open') && key === 'GET /api/admin/sla/overdue') return send(200, { rows: [] });
    if (flaws.has('stack') && key === 'GET /api/admin/history') return send(500, 'Error: boom\n    at handler (/app/node_modules/x/index.js:10:5)');
    if (flaws.has('server-error') && key === 'GET /api/admin/theme') return send(500, { error: 'x' });
    return send(401, { error: 'unauthorized' });
  });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r({ base: `http://127.0.0.1:${srv.address().port}`, close: () => new Promise(c => srv.close(c)) })));
}
async function run(flaws, opts = {}) { const m = await mock(new Set(flaws)); try { return await runSmoke({ base: m.base, routes, ...opts }); } finally { await m.close(); } }
const failed = rep => rep.results.filter(x => x.level === 'FAIL').map(x => x.name);

test('route discovery reads the real app/api tree (handlers per method)', () => {
  assert.ok(routes.length >= 130, `only ${routes.length} handlers`);
  for (const k of ['GET /api/admin/sla/overdue', 'POST /api/admin/sla/extend', 'POST /api/admin/workflows', 'GET /api/admin/requests/x/eligible', 'POST /api/pay/callback'.replace('POST', 'GET')]) {
    assert.ok(routes.some(r => `${r.method} ${r.url}` === k), 'missing ' + k);
  }
});
test('PUBLIC_BY_DESIGN has no stale entries (each exists as a real handler)', () => {
  const have = new Set(routes.map(r => `${r.method} ${r.url}`));
  assert.deepEqual([...PUBLIC_BY_DESIGN].filter(k => !have.has(k)), []);
});
test('a correct server passes with zero FAIL (incl. rate-limit probe)', async () => {
  const rep = await run([], { rate: true });
  assert.deepEqual(failed(rep), []); assert.equal(rep.ok, true); assert.ok(rep.counts.PASS >= 15);
});
const MUTANTS = {
  'admin-open': /GET \/api\/admin\/sla\/overdue/,
  'stack': /Stack Trace/,
  'server-error': /GET \/api\/admin\/theme/,
  'health-leak': /health.*افشا/,
  'health-503': /\/api\/health/,
  'cron-open': /cron/,
  'no-csrf': /CSRF/,
  'no-xcto': /هدرهای امنیتی/,
  'no-csp': /هدرهای امنیتی/,
  'no-nostore': /Cache-Control/,
  'callback-open': /callback/,
};
for (const [flaw, rx] of Object.entries(MUTANTS)) {
  test(`harness FAILS on injected flaw: ${flaw}`, async () => {
    const rep = await run([flaw]);
    assert.equal(rep.ok, false); assert.ok(failed(rep).some(n => rx.test(n)), `${flaw} not reported; got ${JSON.stringify(failed(rep))}`);
  });
}
test('harness FAILS when rate limiting is missing (--rate)', async () => {
  const rep = await run(['no-ratelimit'], { rate: true });
  assert.ok(failed(rep).some(n => /Rate Limit/.test(n)));
});
test('unreachable server → FAIL, not a crash or false pass', async () => {
  const rep = await runSmoke({ base: 'http://127.0.0.1:1', routes });
  assert.equal(rep.ok, false);
});
