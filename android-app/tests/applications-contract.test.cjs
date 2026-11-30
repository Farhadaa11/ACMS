const test = require('node:test'); const assert = require('node:assert/strict');
let m; test.before(async () => { m = await import('../src/lib/api/applicationsContract.mjs'); });
const row = (o = {}) => ({ id: 'a1', trackingCode: 'ACMS-0001', service: 'تمدید پاسپورت', serviceCode: 'PASSPORT', status: 'UNDER_REVIEW', statusFa: 'در حال بررسی', paymentStatus: 'UNPAID', paymentFa: 'پرداخت‌نشده', createdAt: '2026-11-01T10:00:00.000Z', lastChangeAt: '2026-11-02T10:00:00.000Z', invoice: null, nextAction: 'CONTINUE_PAYMENT', ...o });
test('parses the real /api/my/applications shape', () => {
  const p = m.parseApplicationsPage({ page: 1, pageSize: 20, total: 1, pages: 1, items: [row({ invoice: { number: 'INV-1', status: 'ISSUED', amount: 1200, currency: 'IRR', validUntil: '2026-12-01T00:00:00Z' } })] });
  assert.equal(p.items.length, 1); assert.equal(p.items[0].invoice.number, 'INV-1'); assert.equal(p.dropped, 0);
});
test('malformed rows are dropped and counted, not silently shown', () => {
  const p = m.parseApplicationsPage({ items: [row(), { id: 'x' }, null, row({ id: 'a2', trackingCode: '' })] });
  assert.equal(p.items.length, 1); assert.equal(p.dropped, 3);
});
test('non-object / missing items throws', () => { assert.throws(() => m.parseApplicationsPage(null)); assert.throws(() => m.parseApplicationsPage({ items: 'x' })); });
test('unknown status is neutral, never success; terminal states map correctly', () => {
  assert.equal(m.statusTone('SOMETHING_NEW'), 'neutral'); assert.equal(m.statusTone('COMPLETED'), 'success');
  assert.equal(m.statusTone('REJECTED'), 'danger'); assert.equal(m.statusTone('NEEDS_CORRECTION'), 'warning'); assert.equal(m.paymentTone('???'), 'neutral');
});
test('unknown nextAction falls back to NONE (no invented action)', () => { assert.equal(m.parseApplicationItem(row({ nextAction: 'HACK' })).nextAction, 'NONE'); });
test('status enums match the web backend', () => {
  const fs = require('node:fs'); const path = require('node:path');
  const web = path.join(__dirname, '..', '..', 'lib', 'my-applications-core.ts');
  if (!fs.existsSync(web)) return; // android-app checked out alone
  const src = fs.readFileSync(web, 'utf8');
  for (const s of m.REQUEST_STATUSES) assert.ok(src.includes(s), `web is missing status ${s}`);
  for (const s of m.PAYMENT_STATUSES) assert.ok(src.includes(s), `web is missing payment status ${s}`);
  for (const a of m.NEXT_ACTIONS) assert.ok(src.includes(a), `web is missing next action ${a}`);
});
test('dashboard counters are computed only from real rows', () => {
  const items = [row(), row({ id: 'b', status: 'COMPLETED', nextAction: 'DONE' }), row({ id: 'c', status: 'NEEDS_CORRECTION', nextAction: 'FIX_DOCUMENTS' }), row({ id: 'd', status: 'READY_FOR_PICKUP', nextAction: 'PICKUP' })];
  assert.deepEqual(m.summarizeApplications(items), { open: 3, needsCorrection: 1, awaitingPayment: 1, readyForPickup: 1 });
  assert.deepEqual(m.summarizeApplications([]), { open: 0, needsCorrection: 0, awaitingPayment: 0, readyForPickup: 0 });
});

test('mobile applications client and web route share the same session-owned endpoint', () => {
  const fs = require('node:fs'); const path = require('node:path');
  const root = path.join(__dirname, '..', '..');
  const client = fs.readFileSync(path.join(root, 'android-app/src/lib/api/applications.ts'), 'utf8');
  const route = path.join(root, 'app/api/my/applications/route.ts');
  assert.ok(fs.existsSync(route), 'web API route exists');
  assert.match(client, /\/api\/my\/applications/);
  assert.match(fs.readFileSync(route, 'utf8'), /const where:any=\{userId:s\.id\}/, 'server must derive citizen ownership from session');
  assert.doesNotMatch(client, /userId\s*:/, 'mobile client must not submit an owner ID');
});
