const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { evaluateAndroidBuildReadiness } = require('../src/lib/androidBuildReadiness.mjs');
const root = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const app = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8'));
const eas = JSON.parse(fs.readFileSync(path.join(root, 'eas.json'), 'utf8'));

test('current Android build configuration passes offline readiness gate', () => {
  const result = evaluateAndroidBuildReadiness({ packageJson: pkg, appConfig: app, easConfig: eas, dependenciesInstalled: true, lockfilePresent: true });
  assert.equal(result.ready, true, result.errors.join('\n'));
  assert.deepEqual(result.errors, []);
});

test('readiness gate detects invalid Android application id and missing network permission', () => {
  const brokenApp = structuredClone(app);
  brokenApp.expo.android.package = 'bad-package-name';
  brokenApp.expo.android.permissions = [];
  const result = evaluateAndroidBuildReadiness({ packageJson: pkg, appConfig: brokenApp, easConfig: eas });
  assert.equal(result.ready, false);
  assert.ok(result.errors.some((e) => e.includes('invalid Android applicationId')));
  assert.ok(result.errors.some((e) => e.includes('INTERNET')));
});

test('readiness gate detects a broken preview profile', () => {
  const brokenEas = structuredClone(eas);
  brokenEas.build.preview.android.buildType = 'aab';
  const result = evaluateAndroidBuildReadiness({ packageJson: pkg, appConfig: app, easConfig: brokenEas });
  assert.equal(result.ready, false);
  assert.ok(result.errors.some((e) => e.includes('preview must produce internal Android APK')));
});
