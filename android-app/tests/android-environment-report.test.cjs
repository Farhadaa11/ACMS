const test = require('node:test');
const assert = require('node:assert/strict');
const { inspectAndroidEnvironment } = require('../src/lib/androidEnvironmentReport.mjs');
const baseline = { nodeVersion: 'v22.0.0', npmVersion: '10.0.0', platform: 'win32/x64', androidSdkRoot: 'C:/Android/Sdk', androidHome: '', javaInstalled: true, sdkmanagerInstalled: true, adbInstalled: true, easCliInstalled: true, lockfilePresent: true, dependenciesInstalled: true };

test('environment report detects local and cloud prerequisites when configured', () => {
  const report = inspectAndroidEnvironment(baseline);
  assert.equal(report.localBuildPrerequisitesDetected, true);
  assert.equal(report.cloudBuildPrerequisitesDetected, true);
  assert.deepEqual(report.blockers, []);
});

test('environment report distinguishes missing Android SDK from cloud build readiness', () => {
  const report = inspectAndroidEnvironment({ ...baseline, androidSdkRoot: '', androidHome: '', easCliInstalled: false });
  assert.equal(report.localBuildPrerequisitesDetected, false);
  assert.equal(report.cloudBuildPrerequisitesDetected, true);
  assert.ok(report.warnings.some((item) => item.includes('Android SDK')));
  assert.ok(report.warnings.some((item) => item.includes('EAS CLI')));
});

test('environment report blocks cloud readiness when dependencies are absent', () => {
  const report = inspectAndroidEnvironment({ ...baseline, dependenciesInstalled: false });
  assert.equal(report.localBuildPrerequisitesDetected, false);
  assert.equal(report.cloudBuildPrerequisitesDetected, false);
  assert.ok(report.blockers.some((item) => item.includes('dependencies are not installed')));
});

test('environment report warns when lockfile is absent but does not mislabel it as a hard blocker', () => {
  const report = inspectAndroidEnvironment({ ...baseline, lockfilePresent: false });
  assert.equal(report.cloudBuildPrerequisitesDetected, true);
  assert.ok(report.warnings.some((item) => item.includes('package-lock.json')));
});


test('local readiness requires Java, sdkmanager, and adb', () => {
  const report = inspectAndroidEnvironment({ ...baseline, javaInstalled: false, sdkmanagerInstalled: false, adbInstalled: false });
  assert.equal(report.cloudBuildPrerequisitesDetected, true);
  assert.equal(report.localBuildPrerequisitesDetected, false);
  assert.ok(report.warnings.some((item) => item.includes('Java')));
  assert.ok(report.warnings.some((item) => item.includes('sdkmanager')));
  assert.ok(report.warnings.some((item) => item.includes('adb')));
});

test('local readiness is blocked when any Android tool is missing', () => {
  for (const field of ['javaInstalled', 'sdkmanagerInstalled', 'adbInstalled']) {
    const report = inspectAndroidEnvironment({ ...baseline, [field]: false });
    assert.equal(report.localBuildPrerequisitesDetected, false, field);
  }
});
