const test = require('node:test');
const assert = require('node:assert/strict');
const { safeApiPath } = require('../src/lib/api/apiPathGuard.mjs');

test('accepts ordinary API paths and query strings', () => {
  assert.equal(safeApiPath('/api/appointments?date=2026-11-29'), '/api/appointments?date=2026-11-29');
  assert.equal(safeApiPath('/api/documents/abc-123'), '/api/documents/abc-123');
});
for (const path of ['https://evil.example/x', '//evil.example/x', '/api/../login', '/api/%2e%2e/login', '/api/%252e%252e/login', '/api\\admin', 'not-a-path', '/api/%2fadmin']) {
  test(`rejects unsafe path: ${path}`, () => assert.throws(() => safeApiPath(path)));
}
