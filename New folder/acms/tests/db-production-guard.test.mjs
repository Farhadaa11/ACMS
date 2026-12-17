import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { assertPostgresMigrationHistory } from '../lib/prisma-migration-guard.mjs';

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'acms-pg-guard-'));
  return {
    root,
    migrations: join(root, 'prisma', 'migrations'),
    cleanup: () => rmSync(root, { recursive: true, force: true }),
  };
}

test('rejects absent migration history', () => {
  const f = fixture();
  try { assert.throws(() => assertPostgresMigrationHistory(f.root), /history is missing/); }
  finally { f.cleanup(); }
});

test('rejects missing or non-PostgreSQL migration lock', () => {
  const f = fixture();
  try {
    mkdirSync(f.migrations, { recursive: true });
    assert.throws(() => assertPostgresMigrationHistory(f.root), /migration_lock.toml is missing/);
    writeFileSync(join(f.migrations, 'migration_lock.toml'), 'provider = "sqlite"\n');
    assert.throws(() => assertPostgresMigrationHistory(f.root), /does not declare provider/);
  } finally { f.cleanup(); }
});

test('rejects empty migration SQL even when PostgreSQL lock exists', () => {
  const f = fixture();
  try {
    const dir = join(f.migrations, '20261116090000_init');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(f.migrations, 'migration_lock.toml'), 'provider = "postgresql"\n');
    writeFileSync(join(dir, 'migration.sql'), '  \n');
    assert.throws(() => assertPostgresMigrationHistory(f.root), /non-empty migration.sql/);
  } finally { f.cleanup(); }
});

test('accepts non-empty migration SQL with PostgreSQL lock', () => {
  const f = fixture();
  try {
    const dir = join(f.migrations, '20261116090000_init');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(f.migrations, 'migration_lock.toml'), 'provider = "postgresql"\n');
    writeFileSync(join(dir, 'migration.sql'), 'CREATE TABLE "_probe" ("id" TEXT NOT NULL);\n');
    assert.equal(assertPostgresMigrationHistory(f.root).length, 1);
  } finally { f.cleanup(); }
});
