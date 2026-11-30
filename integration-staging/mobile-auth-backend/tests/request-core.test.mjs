import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMobileAuthBody, mobileAuthError, MOBILE_AUTH_MAX_BODY_BYTES } from '../lib/mobile/request-core.mjs';

test('mobile auth body accepts only JSON objects', () => {
  assert.deepEqual(parseMobileAuthBody('{"username":"citizen"}', 'application/json'), { ok: true, body: { username: 'citizen' } });
  for (const raw of ['null', '[]', '"string"', '42', 'true']) assert.equal(parseMobileAuthBody(raw, 'application/json').ok, false);
});

test('mobile auth body rejects malformed JSON and wrong media type', () => {
  assert.deepEqual(parseMobileAuthBody('{oops}', 'application/json'), { ok: false, status: 400, code: 'BAD_REQUEST' });
  assert.deepEqual(parseMobileAuthBody('{}', 'text/plain'), { ok: false, status: 415, code: 'JSON_REQUIRED' });
  assert.deepEqual(parseMobileAuthBody('{}', null), { ok: false, status: 415, code: 'JSON_REQUIRED' });
});

test('mobile auth body limit is measured in UTF-8 bytes, not JS characters', () => {
  assert.deepEqual(parseMobileAuthBody('x'.repeat(MOBILE_AUTH_MAX_BODY_BYTES + 1), 'application/json'), { ok: false, status: 413, code: 'BODY_TOO_LARGE' });
  assert.deepEqual(parseMobileAuthBody('"' + 'آ'.repeat(2200) + '"', 'application/json'), { ok: false, status: 413, code: 'BODY_TOO_LARGE' });
  assert.equal(parseMobileAuthBody('{}', 'application/json', 2).ok, true);
});

test('mobile auth error responses do not leak implementation details', () => {
  assert.deepEqual(mobileAuthError(503, 'SERVICE_UNAVAILABLE', 'req-1'), {
    status: 503, body: { error: 'Authentication service unavailable.', code: 'SERVICE_UNAVAILABLE', requestId: 'req-1' },
  });
});
