const test = require('node:test');
const assert = require('node:assert/strict');
const { applySecureTokenHeader, resolveRequestTimeout } = require('../src/lib/api/requestPolicy.mjs');

test('secure token overrides caller-supplied authorization header', () => {
  const headers = new Headers({ Authorization: 'Bearer caller-controlled' });
  applySecureTokenHeader(headers, 'secure-store-token');
  assert.equal(headers.get('Authorization'), 'Bearer secure-store-token');
});
test('authorization is removed when no secure token exists', () => {
  const headers = new Headers({ Authorization: 'Bearer stale-caller-token' });
  applySecureTokenHeader(headers, null);
  assert.equal(headers.has('Authorization'), false);
});
test('rejects control characters in token', () => {
  assert.throws(() => applySecureTokenHeader(new Headers(), 'abc\nxyz'), /INVALID_ACCESS_TOKEN/);
});
test('rejects empty whitespace token', () => {
  assert.throws(() => applySecureTokenHeader(new Headers(), '   '), /INVALID_ACCESS_TOKEN/);
});
test('rejects overlong token', () => {
  assert.throws(() => applySecureTokenHeader(new Headers(), 'a'.repeat(8193)), /INVALID_ACCESS_TOKEN/);
});
test('uses default timeout when omitted', () => assert.equal(resolveRequestTimeout(undefined), 15000));
test('accepts timeout within policy', () => assert.equal(resolveRequestTimeout(30000), 30000));
test('rejects timeout below minimum', () => assert.throws(() => resolveRequestTimeout(999), /REQUEST_TIMEOUT_OUT_OF_RANGE/));
test('rejects timeout over maximum', () => assert.throws(() => resolveRequestTimeout(60001), /REQUEST_TIMEOUT_OUT_OF_RANGE/));
test('rejects fractional timeout', () => assert.throws(() => resolveRequestTimeout(2500.5), /REQUEST_TIMEOUT_OUT_OF_RANGE/));
