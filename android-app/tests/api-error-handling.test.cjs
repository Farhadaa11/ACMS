const test = require('node:test');
const assert = require('node:assert/strict');
const { classifyApiFailure, userFacingApiError } = require('../src/lib/api/apiErrorHandling.mjs');

test('abort errors are classified as timeout', () => {
  const e = new Error('aborted'); e.name = 'AbortError';
  assert.equal(classifyApiFailure(e).kind, 'timeout');
});
test('network TypeErrors are classified without exposing technical details', () => {
  const result = classifyApiFailure(new TypeError('fetch failed'));
  assert.equal(result.kind, 'network');
  assert.match(result.message, /اتصال به سرور/);
  assert.doesNotMatch(result.message, /fetch failed/);
});
test('401 is an authentication error', () => {
  assert.equal(classifyApiFailure({ status: 401, payload: {} }).kind, 'auth');
});
test('403 does not incorrectly clear/describe authentication', () => {
  assert.equal(classifyApiFailure({ status: 403, payload: {} }).kind, 'forbidden');
});
test('429 explains rate limiting', () => {
  assert.equal(classifyApiFailure({ status: 429, payload: {} }).kind, 'rate_limit');
});
test('5xx is a server error', () => {
  assert.equal(classifyApiFailure({ status: 503, payload: {} }).kind, 'server');
});
test('unknown failures return safe fallback', () => {
  assert.equal(userFacingApiError(new Error('secret stack details')), 'خطای غیرمنتظره رخ داد. دوباره تلاش کنید.');
});
test('common status codes have user-facing messages', () => {
  for (const status of [400, 404, 409, 413, 422]) assert.ok(classifyApiFailure({ status, payload: {} }).message.length > 5);
});
