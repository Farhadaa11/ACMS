import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseEnvFile, loadAcmsEnv } from '../scripts/env-bootstrap.mjs';
import { pgDumpInvocation, pgRestoreInvocation } from '../scripts/pgdump-core.mjs';
import { assertPostgresMigrationHistory, getMigrationNames, isPotentiallyDestructiveMigration, assertDestructiveMigrationApproval } from '../lib/prisma-migration-guard.mjs';
import { inspectPostgresMigrationTarget } from '../scripts/postgres-migration-preflight.mjs';
import { assertMigrationSetApplied } from '../scripts/migration-safety-core.mjs';
import { compareModelCounts, compareForeignKeyConstraints } from '../scripts/compare-postgres-core.mjs';

function migrationFixture(sql = 'CREATE TABLE "User" ("id" TEXT PRIMARY KEY);') {
  const root = mkdtempSync(join(tmpdir(), 'acms-portable-pg-'));
  const dir = join(root, 'prisma', 'migrations', '20261116090000_init');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(root, 'prisma', 'migrations', 'migration_lock.toml'), 'provider = "postgresql"\n');
  writeFileSync(join(dir, 'migration.sql'), sql);
  return { root, file: join(dir, 'migration.sql'), cleanup: () => rmSync(root, { recursive: true, force: true }) };
}

function fakePrisma({ tables = [], hasMigrationTable = false, migrations = [] } = {}) {
  return {
    async $queryRawUnsafe(sql) {
      if (sql.includes('current_database()')) return [{ database_name: 'acms_test', schema_name: 'public', database_user: 'acms', server_version: '16.2' }];
      if (sql.includes('information_schema.tables')) return tables.map((table_name) => ({ table_name }));
      if (sql.includes('to_regclass')) return [{ present: hasMigrationTable }];
      if (sql.includes('FROM "_prisma_migrations"')) return migrations;
      throw new Error(`Unexpected SQL in test double: ${sql}`);
    },
  };
}

const url = 'postgresql://acms:secret@db.example.net:5432/acms_test?sslmode=require';

test('env parser handles comments, export syntax and quoted values', () => {
  const parsed = parseEnvFile('export DATABASE_URL="postgresql://u:p@h/db?sslmode=require" # comment\nTOKEN=abc # inline\nEMPTY=\'\'\n');
  assert.equal(parsed.DATABASE_URL, 'postgresql://u:p@h/db?sslmode=require');
  assert.equal(parsed.TOKEN, 'abc');
  assert.equal(parsed.EMPTY, '');
});

test('environment loader preserves injected secrets and loads environment-specific files', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'acms-env-'));
  try {
    writeFileSync(join(cwd, '.env'), 'SHARED=base\nFROM_BASE=yes\n');
    writeFileSync(join(cwd, '.env.staging'), 'ACMS_ENVIRONMENT=staging\nSHARED=staging\nDB_NAME=staging_db\n');
    const env = { ACMS_ENVIRONMENT: 'staging', SHARED: 'injected' };
    loadAcmsEnv({ cwd, env, nodeEnv: 'production' });
    assert.equal(env.SHARED, 'injected');
    assert.equal(env.FROM_BASE, 'yes');
    assert.equal(env.DB_NAME, 'staging_db');
  } finally { rmSync(cwd, { recursive: true, force: true }); }
});

test('pg_dump and pg_restore keep passwords out of arguments and preserve libpq TLS options', () => {
  const source = 'postgresql://acms:p%40ss%2Fw0rd@db.example.net:6543/acmsdb?sslmode=verify-full&sslrootcert=%2Fetc%2Fssl%2Froot.pem&connect_timeout=12';
  const dump = pgDumpInvocation(source);
  assert.equal(dump.env.PGPASSWORD, 'p@ss/w0rd');
  assert.equal(dump.env.PGSSLMODE, 'verify-full');
  assert.equal(dump.env.PGSSLROOTCERT, '/etc/ssl/root.pem');
  assert.equal(dump.env.PGCONNECT_TIMEOUT, '12');
  assert.ok(!dump.args.join(' ').includes('p@ss'));
  const restore = pgRestoreInvocation(source, '/tmp/acms.dump');
  assert.ok(restore.args.includes('/tmp/acms.dump'));
  assert.ok(!restore.args.join(' ').includes('p@ss'));
  assert.equal(restore.env.PGPASSWORD, 'p@ss/w0rd');
});

test('migration history requires valid timestamped directories and non-empty SQL', () => {
  const f = migrationFixture();
  try {
    const files = assertPostgresMigrationHistory(f.root);
    assert.equal(files.length, 1);
    assert.deepEqual(getMigrationNames(files), ['20261116090000_init']);
  } finally { f.cleanup(); }
});

test('potentially destructive SQL is detected and requires target-specific approval', () => {
  assert.equal(isPotentiallyDestructiveMigration('-- DROP TABLE safe;\nCREATE TABLE x(id int);'), false);
  assert.equal(isPotentiallyDestructiveMigration('ALTER TABLE "User" DROP COLUMN "legacy";'), true);
  assert.equal(isPotentiallyDestructiveMigration("UPDATE \"User\" SET \"status\" = 'DISABLED';"), true);
  assert.throws(() => assertDestructiveMigrationApproval({ targetUrl: url, env: {}, migrationNames: ['20261116090000_drop'] }), /ACMS_ALLOW_DESTRUCTIVE_MIGRATIONS/);
  assert.doesNotThrow(() => assertDestructiveMigrationApproval({ targetUrl: url, env: { ACMS_ALLOW_DESTRUCTIVE_MIGRATIONS: '1', ACMS_CONFIRM_DESTRUCTIVE_TARGET: 'db.example.net:5432/acms_test' }, migrationNames: ['20261116090000_drop'] }));
});

test('preflight permits only an empty uninitialized target and reports pending migration', async () => {
  const f = migrationFixture();
  try {
    const result = await inspectPostgresMigrationTarget({ root: f.root, env: { DATABASE_URL: url, DIRECT_URL: url }, prisma: fakePrisma() });
    assert.equal(result.tableCount, 0);
    assert.equal(result.hasMigrationTable, false);
    assert.deepEqual(result.pending, ['20261116090000_init']);
  } finally { f.cleanup(); }
});

test('preflight refuses a populated target with an empty migration history table', async () => {
  const f = migrationFixture();
  try {
    await assert.rejects(() => inspectPostgresMigrationTarget({ root: f.root, env: { DATABASE_URL: url }, prisma: fakePrisma({ tables: ['User'], hasMigrationTable: true, migrations: [] }) }), /no successfully applied migration record/);
  } finally { f.cleanup(); }
});

test('preflight refuses populated target without migration history', async () => {
  const f = migrationFixture();
  try {
    await assert.rejects(() => inspectPostgresMigrationTarget({ root: f.root, env: { DATABASE_URL: url }, prisma: fakePrisma({ tables: ['User'] }) }), /already contains 1 application table/);
  } finally { f.cleanup(); }
});


test('preflight refuses a database whose actual name differs from the URL target', async () => {
  const f = migrationFixture();
  try {
    const prisma = fakePrisma();
    prisma.$queryRawUnsafe = async (sql) => sql.includes('current_database()') ? [{ database_name: 'wrong_db', schema_name: 'public', database_user: 'acms', server_version: '16.2' }] : fakePrisma().$queryRawUnsafe(sql);
    await assert.rejects(() => inspectPostgresMigrationTarget({ root: f.root, env: { DATABASE_URL: url }, prisma }), /does not match the configured PostgreSQL target/);
  } finally { f.cleanup(); }
});

test('preflight refuses migration records that are unknown to the current source tree', async () => {
  const f = migrationFixture();
  try {
    await assert.rejects(() => inspectPostgresMigrationTarget({ root: f.root, env: { DATABASE_URL: url }, prisma: fakePrisma({ tables: ['User'], hasMigrationTable: true, migrations: [{ migration_name: '20990101000000_unknown', finished: true, rolled_back: false }] }) }), /not present in this source tree/);
  } finally { f.cleanup(); }
});

test('preflight refuses an unfinished migration record', async () => {
  const f = migrationFixture();
  try {
    await assert.rejects(() => inspectPostgresMigrationTarget({ root: f.root, env: { DATABASE_URL: url }, prisma: fakePrisma({ tables: ['User'], hasMigrationTable: true, migrations: [{ migration_name: '20261116090000_init', finished: false, rolled_back: false }] }) }), /unfinished migration record/);
  } finally { f.cleanup(); }
});

test('preflight recognizes applied migrations and reports only unapplied ones', async () => {
  const f = migrationFixture();
  try {
    const second = join(f.root, 'prisma', 'migrations', '20261116100000_add_index');
    mkdirSync(second, { recursive: true });
    writeFileSync(join(second, 'migration.sql'), 'CREATE INDEX "User_name_idx" ON "User"("name");');
    const result = await inspectPostgresMigrationTarget({ root: f.root, env: { DATABASE_URL: url }, prisma: fakePrisma({ tables: ['User'], hasMigrationTable: true, migrations: [{ migration_name: '20261116090000_init', finished: true, rolled_back: false }] }) });
    assert.deepEqual(result.applied, ['20261116090000_init']);
    assert.deepEqual(result.pending, ['20261116100000_add_index']);
  } finally { f.cleanup(); }
});


test('portable database comparison detects missing and mismatched model counts', () => {
  const result = compareModelCounts([{ model: 'User', count: 10 }, { model: 'Service', count: 4 }], [{ model: 'User', count: 10 }, { model: 'Service', count: 3 }, { model: 'Payment', count: 0 }]);
  assert.equal(result.find((row) => row.model === 'User').equal, true);
  assert.equal(result.find((row) => row.model === 'Service').equal, false);
  assert.equal(result.find((row) => row.model === 'Payment').equal, false);
});

test('portable database comparison requires matching validated foreign-key definitions', () => {
  const source = [{ name: 'User_id_fkey', table_name: 'public.Request', definition: 'FOREIGN KEY (userId) REFERENCES public.User(id)', validated: true }];
  const matching = compareForeignKeyConstraints(source, [{ ...source[0] }]);
  assert.equal(matching[0].equal, true);
  const invalid = compareForeignKeyConstraints(source, [{ ...source[0], validated: false }]);
  assert.equal(invalid[0].equal, false);
});

test('SQLite-to-PostgreSQL data copy requires the exact, fully applied migration set', () => {
  const expected=['20261116090000_init','20261116100000_add_index'];
  assert.equal(assertMigrationSetApplied(expected,expected.map(migration_name=>({migration_name,finished_at:new Date(),rolled_back_at:null}))),true);
  assert.throws(()=>assertMigrationSetApplied(expected,[{migration_name:expected[0],finished_at:new Date(),rolled_back_at:null}]),/unapplied migrations/);
  assert.throws(()=>assertMigrationSetApplied(expected,[{migration_name:expected[0],finished_at:null,rolled_back_at:null}]),/unfinished or rolled back/);
  assert.throws(()=>assertMigrationSetApplied(expected,[{migration_name:'20990101000000_unknown',finished_at:new Date(),rolled_back_at:null}]),/unknown migration/);
});

test('SQLite-to-PostgreSQL copy is source-snapshot consistent and atomically committed to target', async () => {
  const { readFileSync } = await import('node:fs');
  const source = readFileSync(new URL('../scripts/migrate-sqlite-to-postgres.ts', import.meta.url), 'utf8');
  assert.match(source, /s\.\$transaction\(async\(sourceTx:any\)=>d\.\$transaction\(async\(targetTx:any\)=>run\(sourceTx,targetTx\)/);
  assert.match(source, /assertMigrationSetApplied\(expectedMigrations,applied\)/);
  assert.match(source, /findCountMismatches\(report\)/);
  assert.match(source, /timeout:900_000/);
});

test('PostgreSQL restore uses one transaction and never cleans an existing target', async () => {
  const { readFileSync } = await import('node:fs');
  const source = readFileSync(new URL('../scripts/restore-postgres-backup.ts', import.meta.url), 'utf8');
  const invocation = readFileSync(new URL('../scripts/pgdump-core.mjs', import.meta.url), 'utf8');
  assert.match(invocation, /--single-transaction/);
  assert.doesNotMatch(invocation, /--clean|--if-exists/);
  assert.match(source, /ACMS_RESTORE_TARGET_KIND/);
  assert.match(source, /pg_class/);
});
