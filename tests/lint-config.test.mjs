import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));

test('lint uses the ESLint CLI with a flat config, not the deprecated `next lint`', () => {
  assert.equal(pkg.scripts.lint, 'eslint .');
  assert.ok(existsSync('eslint.config.mjs'));
  assert.match(readFileSync('eslint.config.mjs', 'utf8'), /next\/core-web-vitals/);
});

test('eslint-config-next is pinned to the same version as next', () => {
  assert.equal(pkg.devDependencies['eslint-config-next'], pkg.dependencies.next);
  assert.ok(pkg.devDependencies.eslint && pkg.devDependencies['@eslint/eslintrc']);
});
