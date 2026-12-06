const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const contract = fs.readFileSync(path.join(__dirname, '..', 'MOBILE_AUTH_BACKEND_CONTRACT.md'), 'utf8');

test('mobile auth contract distinguishes implemented routes from unverified end-to-end behavior', () => {
  assert.match(contract, /login, MFA verification, refresh, and logout routes are implemented/i);
  assert.match(contract, /security endpoints below have backend route handlers and route-guard contract tests/i);
  assert.match(contract, /no tokens/i);
});

test('mobile auth contract requires refresh rotation and server revocation', () => {
  assert.match(contract, /rotates refresh token/i);
  assert.match(contract, /revokes the presented refresh token/i);
  assert.match(contract, /reuse detection and revocation/i);
});

test('mobile auth contract retains MFA, rate limiting, and secure token storage requirements', () => {
  assert.match(contract, /MFA/i);
  assert.match(contract, /rate limits/i);
  assert.match(contract, /platform secure storage/i);
  assert.match(contract, /HTTPS only/i);
});
