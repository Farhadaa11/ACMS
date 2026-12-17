import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { assertBaselineRequest, assertGeneratedMigrationSql, makeMigrationName } from '../scripts/pg-baseline-core.mjs';
import { comparePrismaSchemas } from '../scripts/prisma-schema-parity.mjs';

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'acms-pg-baseline-'));
  mkdirSync(join(root, 'prisma'), { recursive: true });
  writeFileSync(join(root, 'prisma', 'schema.postgres.prisma'), 'datasource db { provider = "postgresql" }\n');
  return { root, cleanup: () => rmSync(root, { recursive: true, force: true }) };
}

const approvedEnv = {
  ACMS_ALLOW_CREATE_PG_BASELINE: '1',
  ACMS_PG_BASELINE_TARGET: 'disposable',
  DATABASE_URL: 'postgresql://acms:secret@localhost:5432/acms_staging',
};

test('baseline creation requires explicit opt-in and disposable target acknowledgement', () => {
  const f = fixture();
  try {
    assert.throws(() => assertBaselineRequest({ root: f.root, env: { ...approvedEnv, ACMS_ALLOW_CREATE_PG_BASELINE: '' } }), /explicitly authorize/);
    assert.throws(() => assertBaselineRequest({ root: f.root, env: { ...approvedEnv, ACMS_PG_BASELINE_TARGET: 'production' } }), /disposable/);
    assert.throws(() => assertBaselineRequest({ root: f.root, env: { ...approvedEnv, DATABASE_URL: 'file:./dev.db' } }), /PostgreSQL URL/);
  } finally { f.cleanup(); }
});

test('baseline creation refuses to overwrite an existing migrations directory', () => {
  const f = fixture();
  try {
    mkdirSync(join(f.root, 'prisma', 'migrations'));
    assert.throws(() => assertBaselineRequest({ root: f.root, env: approvedEnv }), /already exists/);
  } finally { f.cleanup(); }
});

test('baseline request accepts a new PostgreSQL migration workspace', () => {
  const f = fixture();
  try {
    const result = assertBaselineRequest({ root: f.root, env: approvedEnv });
    assert.equal(result.migrationRoot, join(f.root, 'prisma', 'migrations'));
  } finally { f.cleanup(); }
});

test('generated migration must be non-empty and contain table DDL', () => {
  assert.throws(() => assertGeneratedMigrationSql('  '), /empty migration SQL/);
  assert.throws(() => assertGeneratedMigrationSql('-- no DDL'), /no CREATE TABLE/);
  assert.equal(assertGeneratedMigrationSql('CREATE TABLE "User" ("id" TEXT);'), 'CREATE TABLE "User" ("id" TEXT);\n');
});

test('migration names use Prisma-compatible timestamp prefix', () => {
  assert.equal(makeMigrationName(new Date('2026-11-16T09:08:07.000Z')), '20261116090807_init');
});

test('SQLite and PostgreSQL schemas match when only provider differs', () => {
  const sqlite = 'generator client { provider = "prisma-client-js" }\ndatasource db { provider = "sqlite" url = env("DATABASE_URL") }\nmodel User { id String @id name String }';
  const postgres = '// PostgreSQL schema\ngenerator client { provider = "prisma-client-js" }\ndatasource db { provider = "postgresql" url = env("DATABASE_URL") directUrl = env("DIRECT_URL") }\nmodel User { id String @id name String }';
  assert.equal(comparePrismaSchemas(sqlite, postgres).equal, true);
});

test('schema parity detects field drift, not just model-name drift', () => {
  const sqlite = 'datasource db { provider = "sqlite" }\nmodel User { id String @id name String }';
  const postgres = 'datasource db { provider = "postgresql" }\nmodel User { id String @id name String? }';
  assert.equal(comparePrismaSchemas(sqlite, postgres).equal, false);
});
