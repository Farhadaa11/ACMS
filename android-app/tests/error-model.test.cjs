const test = require('node:test'); const assert = require('node:assert/strict');
let m; test.before(async () => { m = await import('../src/lib/api/errorModel.mjs'); });
test('HTTP statuses map to categories', () => {
  const c = (status) => m.normalizeApiError({ status, payload: {} }).category;
  assert.equal(c(401), 'AUTHENTICATION_ERROR'); assert.equal(c(403), 'AUTHORIZATION_ERROR'); assert.equal(c(404), 'NOT_FOUND');
  assert.equal(c(422), 'VALIDATION_ERROR'); assert.equal(c(429), 'RATE_LIMITED'); assert.equal(c(503), 'SERVER_ERROR'); assert.equal(c(408), 'TIMEOUT');
});
test('network, timeout and upload failures are classified', () => {
  assert.equal(m.normalizeApiError(new TypeError('Network request failed')).category, 'NETWORK_ERROR');
  assert.equal(m.normalizeApiError(Object.assign(new Error('x'), { name: 'AbortError' })).category, 'TIMEOUT');
  assert.equal(m.normalizeApiError(new Error('UPLOAD_CONTENT_MISMATCH')).category, 'FILE_UPLOAD_ERROR');
  assert.equal(m.normalizeApiError(new Error('boom')).category, 'UNKNOWN_ERROR');
});
test('backend code and requestId are preserved', () => {
  const n = m.normalizeApiError({ status: 409, payload: { code: 'STALE', requestId: 'r-1', error: 'اطلاعات تغییر کرده است.' } });
  assert.equal(n.code, 'STALE'); assert.equal(n.requestId, 'r-1');
});
test('stack traces and server internals never become user messages', () => {
  for (const bad of ['Error: x\n at foo (/opt/app/a.js:1:2)', 'PrismaClientKnownRequestError prisma', '<html>502</html>', 'x'.repeat(500)]) {
    const n = m.normalizeApiError({ status: 400, payload: { error: bad } });
    assert.equal(n.message, 'اطلاعات ارسال‌شده قابل قبول نیست. موارد را بررسی کنید.');
  }
  const five = m.normalizeApiError({ status: 500, payload: { error: 'خطای کوتاه سرور' } });
  assert.match(five.message, /سرور موقتاً/);
});
test('safe short 4xx server text is shown; 401 always uses the standard message', () => {
  assert.equal(m.normalizeApiError({ status: 400, payload: { error: 'کد پیگیری نامعتبر است.' } }).message, 'کد پیگیری نامعتبر است.');
  assert.match(m.normalizeApiError({ status: 401, payload: { error: 'something custom' } }).message, /دوباره وارد شوید/);
});
test('only GET/HEAD are retried, with a cap; writes are never retried', () => {
  assert.equal(m.shouldRetry({ method: 'GET', category: 'NETWORK_ERROR', attempt: 0 }), true);
  assert.equal(m.shouldRetry({ method: 'GET', category: 'SERVER_ERROR', attempt: 2 }), false);
  assert.equal(m.shouldRetry({ method: 'POST', category: 'NETWORK_ERROR', attempt: 0 }), false);
  assert.equal(m.shouldRetry({ method: 'PATCH', category: 'SERVER_ERROR', attempt: 0 }), false);
  assert.equal(m.shouldRetry({ method: 'GET', category: 'AUTHENTICATION_ERROR', attempt: 0 }), false);
  assert.equal(m.shouldRetry({ method: 'GET', category: 'VALIDATION_ERROR', attempt: 0 }), false);
});
test('retry delay backs off, is capped and honours Retry-After', () => {
  assert.ok(m.retryDelayMs(1) > m.retryDelayMs(0)); assert.ok(m.retryDelayMs(10) <= 3000);
  assert.equal(m.retryDelayMs(0, '2'), 2000); assert.equal(m.retryDelayMs(0, '999'), 5000);
});
