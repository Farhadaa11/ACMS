const test = require('node:test');
const assert = require('node:assert/strict');
const { probeCommand, probeAndroidToolchain } = require('../src/lib/androidToolchainProbe.mjs');

test('probeCommand returns true for successful command execution', () => {
  assert.equal(probeCommand('fake', () => ({ status: 0 })), true);
});

test('probeCommand safely treats missing executable and nonzero exit as unavailable', () => {
  assert.equal(probeCommand('fake', () => ({ error: new Error('not found') })), false);
  assert.equal(probeCommand('fake', () => ({ status: 1 })), false);
});

test('toolchain probe independently checks each executable and reports SDK environment', () => {
  const outcomes = [0, 1, 0, 1];
  const runner = () => ({ status: outcomes.shift() });
  const result = probeAndroidToolchain(runner, { ANDROID_SDK_ROOT: '/opt/android/sdk' });
  assert.deepEqual({ java: result.javaInstalled, sdkmanager: result.sdkmanagerInstalled, adb: result.adbInstalled, eas: result.easCliInstalled }, { java: true, sdkmanager: false, adb: true, eas: false });
  assert.equal(result.androidSdkRoot, '/opt/android/sdk');
  assert.equal(result.androidHome, '');
});
