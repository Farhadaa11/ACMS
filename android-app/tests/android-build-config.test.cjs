const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const eas = JSON.parse(fs.readFileSync(path.join(root, 'eas.json'), 'utf8'));
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

test('EAS preview profile builds an installable Android APK for internal distribution', () => {
  assert.equal(eas.build.preview.distribution, 'internal');
  assert.equal(eas.build.preview.android.buildType, 'apk');
});

test('EAS production profile builds an Android app bundle', () => {
  assert.equal(eas.build.production.android.buildType, 'app-bundle');
  assert.equal(eas.build.production.autoIncrement, true);
});

test('development profile uses Android APK and development client', () => {
  assert.equal(eas.build.development.developmentClient, true);
  assert.equal(eas.build.development.android.buildType, 'apk');
});

test('package scripts expose Android EAS builds and configuration tests', () => {
  assert.match(pkg.scripts['build:android:preview'], /--platform android --profile preview/);
  assert.match(pkg.scripts['build:android:production'], /--platform android --profile production/);
  assert.match(pkg.scripts['test:build-config'], /android-build-config\.test\.cjs/);
});

const { evaluateAndroidBuildReadiness } = require('../src/lib/androidBuildReadiness.mjs');
const appConfig = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8'));

test('screen capture is autolinked and is not loaded as a nonexistent config plugin', () => {
  assert.ok(pkg.dependencies['expo-screen-capture']);
  assert.ok(!appConfig.expo.plugins.includes('expo-screen-capture'));
});

test('readiness is blocked when dependencies are not installed even if config is valid', () => {
  const report = evaluateAndroidBuildReadiness({ packageJson: pkg, appConfig, easConfig: eas, dependenciesInstalled: false, lockfilePresent: false });
  assert.equal(report.ready, false);
  assert.ok(report.errors.some((item) => item.includes('node_modules is missing')));
  assert.ok(report.warnings.some((item) => item.includes('package-lock.json is missing')));
});

test('readiness can pass prerequisite gate only when dependencies are present', () => {
  const report = evaluateAndroidBuildReadiness({ packageJson: pkg, appConfig, easConfig: eas, dependenciesInstalled: true, lockfilePresent: true });
  assert.equal(report.ready, true);
  assert.deepEqual(report.errors, []);
});
