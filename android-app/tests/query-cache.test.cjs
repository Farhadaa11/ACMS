const test = require('node:test'); const assert = require('node:assert/strict');
let create; test.before(async () => { ({ createQueryCache: create } = await import('../src/lib/state/queryCache.mjs')); });
test('concurrent callers share one request (de-duplication)', async () => {
  const c = create(); let n = 0; const f = async () => { n++; await new Promise((r) => setTimeout(r, 10)); return 'x'; };
  const [a, b] = await Promise.all([c.fetchKey('k', f), c.fetchKey('k', f)]);
  assert.equal(n, 1); assert.equal(a, 'x'); assert.equal(b, 'x');
});
test('fresh data is served from cache; stale data refetches', async () => {
  let t = 0; const c = create({ now: () => t }); let n = 0; const f = async () => ++n;
  await c.fetchKey('k', f, { staleMs: 100 }); t = 50; await c.fetchKey('k', f, { staleMs: 100 }); assert.equal(n, 1);
  t = 200; await c.fetchKey('k', f, { staleMs: 100 }); assert.equal(n, 2);
});
test('prefix invalidation marks only matching keys stale but keeps data for display', async () => {
  const c = create(); let a = 0, b = 0;
  await c.fetchKey('apps:1', async () => ++a); await c.fetchKey('account', async () => ++b);
  c.invalidate('apps:'); assert.equal(c.get('apps:1').data, 1);
  await c.fetchKey('apps:1', async () => ++a); await c.fetchKey('account', async () => ++b);
  assert.equal(a, 2); assert.equal(b, 1);
});
test('errors keep previous data and are exposed; next call retries', async () => {
  const c = create(); await c.fetchKey('k', async () => 'ok');
  await assert.rejects(c.fetchKey('k', async () => { throw new Error('net'); }, { force: true }));
  assert.equal(c.get('k').data, 'ok'); assert.ok(c.get('k').error);
  assert.equal(await c.fetchKey('k', async () => 'again', { force: true }), 'again'); assert.equal(c.get('k').error, undefined);
});
test('a response that arrives after invalidation does not overwrite newer state', async () => {
  const c = create(); let release; const slow = new Promise((r) => { release = r; });
  const p = c.fetchKey('k', () => slow.then(() => 'old'));
  c.invalidate('k'); const fresh = await c.fetchKey('k', async () => 'new');
  release(); await p; assert.equal(fresh, 'new'); assert.equal(c.get('k').data, 'new');
});
test('clear() removes all data (logout) and notifies subscribers', async () => {
  const c = create(); await c.fetchKey('account', async () => ({ name: 'A' })); const seen = []; c.subscribe((k) => seen.push(k));
  c.clear(); assert.equal(c.size(), 0); assert.deepEqual(seen, ['account']);
});
