import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveDbProvider, providerFromUrl, normalizeProvider } from '../scripts/db-provider.mjs';

test('SQLite works without any PostgreSQL URL', () => {
  const r = resolveDbProvider({ env: { ACMS_DB_PROVIDER: 'sqlite', DATABASE_URL: 'file:./dev.db' } });
  assert.equal(r.provider, 'sqlite');
  assert.equal(r.schema, 'prisma/schema.prisma');
});
test('provider is inferred from DATABASE_URL when ACMS_DB_PROVIDER is unset', () => {
  assert.equal(resolveDbProvider({ env: { DATABASE_URL: 'file:./dev.db' } }).provider, 'sqlite');
  assert.equal(resolveDbProvider({ env: { DATABASE_URL: 'postgresql://u:p@h:5432/db' } }).provider, 'postgresql');
});
test('postgres alias normalizes to postgresql', () => {
  assert.equal(normalizeProvider('Postgres'), 'postgresql');
  assert.equal(providerFromUrl('postgres://u@h/db'), 'postgresql');
});
test('no silent default: nothing configured is a clear error', () => {
  assert.throws(() => resolveDbProvider({ env: {} }), /not configured/);
});
test('PostgreSQL requires a postgresql URL; mismatches are rejected both ways', () => {
  assert.throws(() => resolveDbProvider({ env: { ACMS_DB_PROVIDER: 'postgresql' } }), /DATABASE_URL is required/);
  assert.throws(() => resolveDbProvider({ env: { ACMS_DB_PROVIDER: 'postgresql', DATABASE_URL: 'file:./dev.db' } }), /mismatch/);
  assert.throws(() => resolveDbProvider({ env: { ACMS_DB_PROVIDER: 'sqlite', DATABASE_URL: 'postgresql://u@h/db' } }), /mismatch/);
});
test('CLI argument wins over ACMS_DB_PROVIDER', () => {
  const r = resolveDbProvider({ cli: 'postgresql', env: { ACMS_DB_PROVIDER: 'sqlite', DATABASE_URL: 'postgresql://u@h/db' } });
  assert.equal(r.provider, 'postgresql');
  assert.equal(r.source, 'cli');
});
test('invalid provider and sqlite-source guard', () => {
  assert.throws(() => resolveDbProvider({ env: { ACMS_DB_PROVIDER: 'mysql' } }), /invalid/);
  assert.throws(() => resolveDbProvider({ cli: 'sqlite-source', env: {} }), /SQLITE_SOURCE_URL/);
});
