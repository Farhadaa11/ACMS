import test from 'node:test';
import assert from 'node:assert/strict';
import { validateLockfile } from '../scripts/generate-lockfile.mjs';

const sri = (value) => `sha512-${Buffer.alloc(64, value).toString('base64')}`;
const packageJson = {
  name: 'sample-app', version: '1.2.3',
  dependencies: { alpha: '^1.0.0' },
  devDependencies: { beta: '2.0.0' },
  peerDependencies: { react: '^18.0.0' },
  peerDependenciesMeta: { react: { optional: false } },
};
const validLock = {
  name: 'sample-app', version: '1.2.3', lockfileVersion: 3, requires: true,
  packages: {
    '': {
      name: 'sample-app', version: '1.2.3',
      dependencies: { alpha: '^1.0.0' },
      devDependencies: { beta: '2.0.0' },
      peerDependencies: { react: '^18.0.0' },
      peerDependenciesMeta: { react: { optional: false } },
    },
    'node_modules/alpha': {
      version: '1.4.0', resolved: 'https://registry.npmjs.org/alpha/-/alpha-1.4.0.tgz', integrity: sri('alpha'),
    },
    'node_modules/beta': {
      version: '2.0.0', resolved: 'https://registry.npmjs.org/beta/-/beta-2.0.0.tgz', integrity: sri('beta'),
    },
  },
};

test('accepts npm v3 lockfile with matching root metadata and valid registry SRI', () => {
  assert.deepEqual(validateLockfile(packageJson, validLock), []);
});

test('rejects a lockfile with a missing direct dependency', () => {
  const lock = structuredClone(validLock);
  delete lock.packages['node_modules/beta'];
  assert.ok(validateLockfile(packageJson, lock).some((error) => error.includes('Missing locked package entry: beta')));
});

test('rejects mismatched root dependency declarations including peer metadata', () => {
  const lock = structuredClone(validLock);
  lock.packages[''].peerDependenciesMeta.react.optional = true;
  assert.ok(validateLockfile(packageJson, lock).some((error) => error.includes('peerDependenciesMeta')));
});

test('rejects registry entries with malformed SRI integrity', () => {
  const lock = structuredClone(validLock);
  lock.packages['node_modules/alpha'].integrity = 'sha512-not-valid?';
  assert.ok(validateLockfile(packageJson, lock).some((error) => error.includes('valid SRI integrity')));
});

test('rejects SRI tokens with the wrong digest byte length', () => {
  const lock = structuredClone(validLock);
  lock.packages['node_modules/alpha'].integrity = `sha512-${Buffer.from('too-short').toString('base64')}`;
  assert.ok(validateLockfile(packageJson, lock).some((error) => error.includes('valid SRI integrity')));
});

test('rejects unverifiable transitive registry packages', () => {
  const lock = structuredClone(validLock);
  lock.packages['node_modules/alpha/node_modules/nested'] = {
    version: '3.1.0', resolved: 'https://registry.npmjs.org/nested/-/nested-3.1.0.tgz',
  };
  assert.ok(validateLockfile(packageJson, lock).some((error) => error.includes('nested') && error.includes('valid SRI')));
});

test('accepts npm link records without registry integrity metadata', () => {
  const lock = structuredClone(validLock);
  lock.packages['node_modules/local-package'] = { resolved: '../local-package', link: true };
  assert.deepEqual(validateLockfile(packageJson, lock), []);
});

test('rejects link records without a target', () => {
  const lock = structuredClone(validLock);
  lock.packages['node_modules/local-package'] = { link: true };
  assert.ok(validateLockfile(packageJson, lock).some((error) => error.includes('no resolved target')));
});

test('accepts local file dependencies without registry integrity', () => {
  const lock = structuredClone(validLock);
  lock.packages['node_modules/local-package'] = { version: '1.0.0', resolved: 'file:../local-package' };
  assert.deepEqual(validateLockfile(packageJson, lock), []);
});

test('accepts git dependencies pinned to a full immutable commit', () => {
  const lock = structuredClone(validLock);
  lock.packages['node_modules/git-package'] = {
    version: '1.0.0', resolved: `git+https://github.com/example/git-package.git#${'a'.repeat(40)}`,
  };
  assert.deepEqual(validateLockfile(packageJson, lock), []);
});

test('rejects mutable git branch or tag references', () => {
  const lock = structuredClone(validLock);
  lock.packages['node_modules/git-package'] = {
    version: '1.0.0', resolved: 'git+https://github.com/example/git-package.git#main',
  };
  assert.ok(validateLockfile(packageJson, lock).some((error) => error.includes('immutable commit')));
});

test('accepts bundled packages without a registry source record', () => {
  const lock = structuredClone(validLock);
  lock.packages['node_modules/parent/node_modules/bundled'] = { version: '1.0.0', inBundle: true };
  assert.deepEqual(validateLockfile(packageJson, lock), []);
});

test('rejects unsupported lockfile versions and malformed lockfile roots', () => {
  const unsupported = structuredClone(validLock);
  unsupported.lockfileVersion = 1;
  assert.ok(validateLockfile(packageJson, unsupported).some((error) => error.includes('lockfileVersion')));
  assert.ok(validateLockfile(packageJson, { lockfileVersion: 3 }).some((error) => error.includes('packages map')));
});

test('rejects non-semver locked versions and unsupported protocols', () => {
  const lock = structuredClone(validLock);
  lock.packages['node_modules/alpha'].version = '^1.4.0';
  lock.packages['node_modules/beta'].resolved = 'ftp://example.com/beta.tgz';
  const errors = validateLockfile(packageJson, lock);
  assert.ok(errors.some((error) => error.includes('exact semantic version')));
  assert.ok(errors.some((error) => error.includes('unsupported source protocol')));
});

test('rejects missing top-level lockfile identity metadata', () => {
  const lock = structuredClone(validLock);
  delete lock.version;
  assert.ok(validateLockfile(packageJson, lock).some((error) => error.includes('Top-level lockfile version')));
});

test('rejects missing root package identity metadata', () => {
  const lock = structuredClone(validLock);
  delete lock.packages[''].name;
  assert.ok(validateLockfile(packageJson, lock).some((error) => error.includes('Root name')));
});

test('accepts valid SemVer prerelease and build metadata', () => {
  const lock = structuredClone(validLock);
  lock.packages['node_modules/alpha'].version = '1.4.0-rc.2+build.17';
  assert.deepEqual(validateLockfile(packageJson, lock), []);
});

test('rejects malformed SemVer prerelease and build identifiers', () => {
  for (const version of ['1.4.0-', '1.4.0+', '1.4.0-01', '1.4.0-rc..2']) {
    const lock = structuredClone(validLock);
    lock.packages['node_modules/alpha'].version = version;
    assert.ok(validateLockfile(packageJson, lock).some((error) => error.includes('exact semantic version')), version);
  }
});

test('rejects non-canonical base64 digests even when permissive decoding has the right length', () => {
  const lock = structuredClone(validLock);
  const canonical = sri('alpha');
  const body = canonical.slice('sha512-'.length);
  lock.packages['node_modules/alpha'].integrity = `sha512-${body.slice(0, -3)}B==`;
  assert.equal(Buffer.from(body.slice(0, -3) + 'B==', 'base64').length, 64);
  assert.ok(validateLockfile(packageJson, lock).some((error) => error.includes('valid SRI integrity')));
});
