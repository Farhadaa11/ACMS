import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { getPostgresTargetIdentity } from '../scripts/migration-safety-core.mjs';

/** Refuse PostgreSQL deploy/status until a valid, non-empty PostgreSQL migration history exists. */
export function assertPostgresMigrationHistory(root) {
  const migrationRoot = join(root, 'prisma', 'migrations');
  if (!existsSync(migrationRoot)) {
    throw new Error('PostgreSQL migration history is missing. Generate and review the initial migration before deploy/status.');
  }

  const lockFile = join(migrationRoot, 'migration_lock.toml');
  if (!existsSync(lockFile) || !/^provider\s*=\s*"postgresql"\s*$/m.test(readFileSync(lockFile, 'utf8'))) {
    throw new Error('PostgreSQL migration_lock.toml is missing or does not declare provider = "postgresql".');
  }

  const entries = readdirSync(migrationRoot, { withFileTypes: true }).filter((entry) => entry.isDirectory());
  const names = entries.map((entry) => entry.name);
  const invalidNames = names.filter((name) => !/^\d{14}_[A-Za-z0-9_-]+$/.test(name));
  if (invalidNames.length) throw new Error(`Invalid Prisma migration directory name(s): ${invalidNames.join(', ')}.`);
  if (new Set(names).size !== names.length) throw new Error('Duplicate Prisma migration directory names detected.');

  const migrations = entries
    .map((entry) => join(migrationRoot, entry.name, 'migration.sql'))
    .filter((file) => existsSync(file) && statSync(file).isFile() && readFileSync(file, 'utf8').trim().length > 0)
    .sort();

  if (migrations.length !== entries.length) {
    throw new Error('Every Prisma migration directory must contain a non-empty migration.sql file.');
  }
  if (!migrations.length) {
    throw new Error('No non-empty prisma/migrations/*/migration.sql found. Refusing PostgreSQL deploy/status without reviewed migration history.');
  }
  return migrations;
}

export function getMigrationNames(migrationFiles) {
  return migrationFiles.map((file) => file.split(/[\\/]/).at(-2));
}

export function isPotentiallyDestructiveMigration(sql) {
  const normalized = String(sql || '').replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/^\s*--.*$/gm, ' ');
  return /\bDROP\s+(?:TABLE|COLUMN|SCHEMA|TYPE|DATABASE|SEQUENCE|CONSTRAINT)\b|\bTRUNCATE\b|\bDELETE\s+FROM\b|\bUPDATE\s+["A-Za-z_][\w".]*\s+SET\b|\bALTER\s+TABLE\b[\s\S]{0,500}\bDROP\s+(?:COLUMN|CONSTRAINT)\b|\bALTER\s+TABLE\b[\s\S]{0,500}\bALTER\s+COLUMN\b[\s\S]{0,200}\bTYPE\b/i.test(normalized);
}

export function assertDestructiveMigrationApproval({ targetUrl, env, migrationNames }) {
  const targetIdentity = getPostgresTargetIdentity(targetUrl);
  if (env.ACMS_ALLOW_DESTRUCTIVE_MIGRATIONS !== '1' || env.ACMS_CONFIRM_DESTRUCTIVE_TARGET !== targetIdentity) {
    throw new Error(`Potentially destructive migration(s) ${migrationNames.join(', ')} require explicit approval: set ACMS_ALLOW_DESTRUCTIVE_MIGRATIONS=1 and ACMS_CONFIRM_DESTRUCTIVE_TARGET=${targetIdentity} only after reviewing the SQL and backup.`);
  }
  return targetIdentity;
}

