const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const expo = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'app.json'), 'utf8')).expo;
const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));

test('Android package and version code are configured', () => {
  assert.equal(expo.android.package, 'af.gov.acms.mobile');
  assert.equal(expo.android.versionCode, 1);
});

test('Android permissions include internet and biometrics', () => {
  assert.ok(expo.android.permissions.includes('android.permission.INTERNET'));
  assert.ok(expo.android.permissions.includes('android.permission.USE_BIOMETRIC'));
});

test('iOS is configured alongside Android and has its own scripts', () => {
  assert.equal(expo.ios.bundleIdentifier, 'af.gov.acms.mobile');
  assert.ok('ios' in pkg.scripts);
  assert.match(pkg.scripts['build:ios:production'], /--platform ios --profile production/);
});

test('Android Expo plugins are present', () => {
  for (const name of ['expo-router', 'expo-secure-store', 'expo-local-authentication', 'expo-screen-capture']) {
    // a plugin may be a plain string or [name, options]
    assert.ok(expo.plugins.some((p) => (Array.isArray(p) ? p[0] : p) === name), `Missing plugin ${name}`);
  }
});
