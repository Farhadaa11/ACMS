import { existsSync } from 'node:fs';
import { join } from 'node:path';

/** Validate an explicit request to create an initial PostgreSQL migration. */
export function assertBaselineRequest({ root, env }) {
  if (env.ACMS_ALLOW_CREATE_PG_BASELINE !== '1') {
    throw new Error('Set ACMS_ALLOW_CREATE_PG_BASELINE=1 to explicitly authorize baseline file creation.');
  }
  if (env.ACMS_PG_BASELINE_TARGET !== 'disposable') {
    throw new Error('Set ACMS_PG_BASELINE_TARGET=disposable; baseline generation is restricted to a disposable/staging workflow.');
  }
  if (!/^postgres(?:ql)?:\/\//i.test(env.DATABASE_URL || '')) {
    throw new Error('DATABASE_URL must be a PostgreSQL URL for this baseline operation.');
  }

  const schemaPath = join(root, 'prisma', 'schema.postgres.prisma');
  if (!existsSync(schemaPath)) throw new Error('Missing prisma/schema.postgres.prisma.');

  const migrationRoot = join(root, 'prisma', 'migrations');
  if (existsSync(migrationRoot)) {
    throw new Error('prisma/migrations already exists; refusing to overwrite or append to migration history. Review it manually.');
  }

  return { schemaPath, migrationRoot, prismaDir: join(root, 'prisma') };
}

export function assertGeneratedMigrationSql(sql) {
  const value = String(sql || '').trim();
  if (!value) throw new Error('Prisma generated empty migration SQL; no files were written.');
  if (!/\bCREATE\s+TABLE\b/i.test(value)) {
    throw new Error('Generated SQL contains no CREATE TABLE statement; refusing to write a baseline.');
  }
  return value.endsWith('\n') ? value : `${value}\n`;
}

export function makeMigrationName(date = new Date()) {
  const timestamp = date.toISOString().replace(/\D/g, '').slice(0, 14);
  return `${timestamp}_init`;
}
