const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const SERVER_DEVICE_ID = /^[A-Za-z0-9_-]{22,64}$/; // copied from backend-mobile-module/lib/mobile/login-core.ts
test('device id from 16 bytes matches the server rule', async () => {
  const { deviceIdFromBytes, isValidDeviceId } = await import('../src/lib/auth/deviceIdContract.mjs');
  const id = deviceIdFromBytes(new Uint8Array(16).fill(255));
  assert.equal(id.length, 32);
  assert.ok(SERVER_DEVICE_ID.test(id) && isValidDeviceId(id));
});
test('wrong entropy length and malformed ids are rejected', async () => {
  const { deviceIdFromBytes, isValidDeviceId } = await import('../src/lib/auth/deviceIdContract.mjs');
  assert.throws(() => deviceIdFromBytes(new Uint8Array(8)));
  for (const bad of [null, '', 'short', 'a'.repeat(65), 'has space has space has space']) assert.equal(isValidDeviceId(bad), false);
});
test('platform is limited to android/ios/unknown', async () => {
  const { normalizePlatform } = await import('../src/lib/auth/deviceIdContract.mjs');
  assert.equal(normalizePlatform('ios'), 'ios'); assert.equal(normalizePlatform('android'), 'android'); assert.equal(normalizePlatform('web'), 'unknown');
});
test('login sends deviceId and platform; iOS is configured', () => {
  const src = fs.readFileSync(path.join(root, 'src/lib/auth/mobileAuth.ts'), 'utf8');
  assert.match(src, /deviceId, platform: getPlatform\(\)/);
  const app = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8')).expo;
  assert.equal(app.ios.bundleIdentifier, 'af.gov.acms.mobile');
  assert.equal(app.ios.infoPlist.ITSAppUsesNonExemptEncryption, false);
  const eas = JSON.parse(fs.readFileSync(path.join(root, 'eas.json'), 'utf8'));
  assert.ok(eas.build.production.ios && eas.build.preview.ios);
});
