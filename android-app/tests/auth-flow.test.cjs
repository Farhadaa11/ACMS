const test = require('node:test');
const assert = require('node:assert/strict');
const { classifyAuthFailure, parseLoginResponse, validateMfaCode } = require('../src/lib/auth/authFlow.mjs');
const pair = { accessToken: 'a-token', refreshToken: 'r-token', expiresIn: 600 };

test('status/code mapping', () => {
  assert.equal(classifyAuthFailure(404, null), 'MOBILE_AUTH_API_NOT_IMPLEMENTED');
  assert.equal(classifyAuthFailure(401, { code: 'INVALID_CREDENTIALS' }), 'INVALID_CREDENTIALS');
  assert.equal(classifyAuthFailure(403, { code: 'ROLE_NOT_ALLOWED' }), 'ROLE_NOT_ALLOWED');
  assert.equal(classifyAuthFailure(403, null), 'INVALID_CREDENTIALS');
  assert.equal(classifyAuthFailure(423, null), 'ACCOUNT_LOCKED');
  assert.equal(classifyAuthFailure(429, null), 'RATE_LIMITED');
  assert.equal(classifyAuthFailure(401, { code: 'MFA_INVALID' }), 'MFA_INVALID');
  assert.equal(classifyAuthFailure(401, { code: 'MFA_CHALLENGE_EXPIRED' }), 'MFA_CHALLENGE_EXPIRED');
  assert.equal(classifyAuthFailure(500, { code: 'ROLE_NOT_ALLOWED' }), 'SERVER_ERROR');
});
test('login response: tokens, MFA challenge, and fail-closed ambiguity', () => {
  assert.deepEqual(parseLoginResponse(pair), { kind: 'tokens' });
  assert.deepEqual(parseLoginResponse({ mfaRequired: true, challengeId: 'chal_12345678' }), { kind: 'mfa', challengeId: 'chal_12345678' });
  for (const bad of [null, [], {}, { mfaRequired: true }, { mfaRequired: true, challengeId: 'short' }, { mfaRequired: true, challengeId: 'bad id with spaces!' },
    { mfaRequired: true, challengeId: 'chal_12345678', ...pair }, { mfaRequired: 'yes', ...pair }, { ...pair, expiresIn: -1 }]) {
    assert.equal(parseLoginResponse(bad).kind, 'invalid', JSON.stringify(bad));
  }
});
test('MFA code format', () => {
  assert.deepEqual(validateMfaCode(' 123 456 '), { ok: true, code: '123456' });
  for (const bad of ['', '12345', '123456789', 'abcdef', '12-3456', null, 123456]) assert.equal(validateMfaCode(bad).ok, false);
});

test('origin.ts imports safeApiPath (regression: missing import broke every API call at runtime)', () => {
  const fs = require('node:fs'); const path = require('node:path');
  const src = fs.readFileSync(path.join(__dirname, '..', 'src/lib/api/origin.ts'), 'utf8');
  assert.match(src, /import \{ safeApiPath \} from '\.\/apiPathGuard\.mjs'/);
  assert.match(src, /export function signupUrl\(\): string/);
  assert.match(src, /return `\$\{baseUrl\}\/signup`/);
  const login = fs.readFileSync(path.join(__dirname, '..', 'app/login.tsx'), 'utf8');
  assert.match(login, /Linking\.openURL\(signupUrl\(\)\)/);
  assert.match(login, /mobileLogin\(username, password\)/);
});
