const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { evaluateResume, LOCK_GRACE_MS, IDLE_LOGOUT_MS } = require('../src/lib/security/lockPolicy.mjs');
const root = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');

test('resume decisions', () => {
  const t = 1_000_000;
  assert.equal(evaluateResume({ backgroundedAt: t, now: t + LOCK_GRACE_MS - 1 }), 'NONE');
  assert.equal(evaluateResume({ backgroundedAt: t, now: t + LOCK_GRACE_MS }), 'LOCK');
  assert.equal(evaluateResume({ backgroundedAt: t, now: t + IDLE_LOGOUT_MS - 1 }), 'LOCK');
  assert.equal(evaluateResume({ backgroundedAt: t, now: t + IDLE_LOGOUT_MS }), 'LOGOUT');
});
test('invalid or clock-skewed input fails closed', () => {
  assert.equal(evaluateResume({ backgroundedAt: null, now: 5 }), 'LOCK');
  assert.equal(evaluateResume({ backgroundedAt: NaN, now: 5 }), 'LOCK');
  assert.equal(evaluateResume({ backgroundedAt: 100, now: 50 }), 'LOCK');
});
test('lock gate is wired at the root and signs out when no device lock exists', () => {
  assert.match(read('app/_layout.tsx'), /<AppLockGate>/);
  const gate = read('src/ui/AppLockGate.tsx');
  assert.match(gate, /evaluateResume/);
  assert.match(gate, /NO_BIOMETRIC_ENROLLMENT/);
  assert.match(gate, /mobileLogout/);
});
test('Android hardening is configured: no cleartext traffic, R8 in release', () => {
  const expo = JSON.parse(read('app.json')).expo;
  const entry = expo.plugins.find(p => Array.isArray(p) && p[0] === 'expo-build-properties');
  assert.ok(entry);
  assert.equal(entry[1].android.usesCleartextTraffic, false);
  assert.equal(entry[1].android.enableProguardInReleaseBuilds, true);
  assert.ok(JSON.parse(read('package.json')).dependencies['expo-build-properties']);
});
test('MFA is wired in the login screen and the contract documents the new routes', () => {
  assert.match(read('app/login.tsx'), /mobileMfaVerify/);
  const doc = read('MOBILE_AUTH_BACKEND_CONTRACT.md');
  for (const r of ['/api/mobile/auth/mfa/verify', '/api/mobile/auth/logout-all', '/api/mobile/devices', 'ROLE_NOT_ALLOWED']) assert.ok(doc.includes(r), r);
});
