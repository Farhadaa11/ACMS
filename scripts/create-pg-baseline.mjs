import { runBin } from './run-bin.mjs';
import { existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { assertBaselineRequest, assertGeneratedMigrationSql, makeMigrationName } from './pg-baseline-core.mjs';
import { loadPostgresEnv } from './env-bootstrap.mjs';

loadPostgresEnv();

const root = process.cwd();
const { schemaPath, migrationRoot, prismaDir } = assertBaselineRequest({ root, env: process.env });
const prismaBin = resolve(root, 'node_modules', '.bin', process.platform === 'win32' ? 'prisma.cmd' : 'prisma');
if (!existsSync(prismaBin)) {
  throw new Error('Local Prisma CLI is not installed. Install reviewed project dependencies first; this script does not download packages.');
}

const migrationName = makeMigrationName();
const temporaryRoot = mkdtempSync(join(prismaDir, '.migrations-pg-'));
try {
  // This is schema-to-SQL generation only. Prisma does not connect to DATABASE_URL here.
  const generated = runBin('prisma', [
    'migrate', 'diff', '--from-empty', '--to-schema-datamodel', schemaPath, '--script',
  ], { cwd: root, env: process.env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 50 * 1024 * 1024 });
  const sql = assertGeneratedMigrationSql(generated);

  const migrationDir = join(temporaryRoot, migrationName);
  mkdirSync(migrationDir, { recursive: true });
  writeFileSync(join(temporaryRoot, 'migration_lock.toml'), 'provider = "postgresql"\n', { flag: 'wx' });
  writeFileSync(join(migrationDir, 'migration.sql'), sql, { flag: 'wx' });

  if (existsSync(migrationRoot)) throw new Error('prisma/migrations appeared during generation; refusing to replace it.');
  renameSync(temporaryRoot, migrationRoot);
  console.log(`Created ${join('prisma', 'migrations', migrationName, 'migration.sql')}`);
  console.log('Review the SQL before use. Apply only to an empty disposable PostgreSQL staging database.');
} catch (error) {
  rmSync(temporaryRoot, { recursive: true, force: true });
  throw error;
}
