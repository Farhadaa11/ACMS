import { readFileSync } from 'node:fs';
import { assertPostgresMigrationHistory, getMigrationNames, isPotentiallyDestructiveMigration, assertDestructiveMigrationApproval } from '../lib/prisma-migration-guard.mjs';
import { getPostgresTargetIdentity } from './migration-safety-core.mjs';

export async function inspectPostgresMigrationTarget({ root = process.cwd(), env = process.env, prisma, enforceDestructive = false } = {}) {
  const targetUrl = env.DIRECT_URL || env.DATABASE_URL || '';
  const targetIdentity = getPostgresTargetIdentity(targetUrl);
  const migrationFiles = assertPostgresMigrationHistory(root);
  const localNames = getMigrationNames(migrationFiles);

  const identityRows = await prisma.$queryRawUnsafe(
    'SELECT current_database() AS database_name, current_schema() AS schema_name, current_user AS database_user, current_setting(\'server_version\') AS server_version'
  );
  const parsedTarget = new URL(targetUrl);
  const expectedDatabase = decodeURIComponent(parsedTarget.pathname.replace(/^\//, ''));
  const expectedSchema = parsedTarget.searchParams.get('schema') || 'public';
  if (identityRows?.[0]?.database_name !== expectedDatabase) throw new Error(`Connected database name does not match the configured PostgreSQL target ${targetIdentity}.`);
  if (identityRows?.[0]?.schema_name !== expectedSchema) throw new Error(`Connected schema does not match the configured schema '${expectedSchema}' on ${targetIdentity}.`);
  const tables = await prisma.$queryRawUnsafe(
    "SELECT table_name FROM information_schema.tables WHERE table_schema = current_schema() AND table_type = 'BASE TABLE' AND table_name <> '_prisma_migrations' ORDER BY table_name"
  );
  const migrationTableRows = await prisma.$queryRawUnsafe('SELECT to_regclass(\'"_prisma_migrations"\') IS NOT NULL AS present');
  const hasMigrationTable = Boolean(migrationTableRows?.[0]?.present);

  if (!hasMigrationTable && tables.length) {
    throw new Error(`Target ${targetIdentity} already contains ${tables.length} application table(s) but has no _prisma_migrations history. Refusing to apply the initial CREATE TABLE migration. Verify schema parity, then baseline the existing database with prisma migrate resolve --applied after explicit review.`);
  }

  let applied = [];
  if (hasMigrationTable) {
    const rows = await prisma.$queryRawUnsafe(
      'SELECT migration_name, finished_at IS NOT NULL AS finished, rolled_back_at IS NOT NULL AS rolled_back FROM "_prisma_migrations" ORDER BY started_at'
    );
    const unfinished = rows.filter((row) => !row.finished && !row.rolled_back);
    if (unfinished.length) throw new Error(`Target ${targetIdentity} has unfinished migration record(s): ${unfinished.map((row) => row.migration_name).join(', ')}. Resolve migration state manually before deploy.`);
    applied = rows.filter((row) => row.finished).map((row) => row.migration_name);
    if (!applied.length && tables.length) throw new Error(`Target ${targetIdentity} has application tables but no successfully applied migration record. Refusing to replay the initial migration; reconcile history manually.`);
    if (applied.length && !tables.length) throw new Error(`Target ${targetIdentity} has applied migration history but no application tables. Schema drift is suspected; refusing deploy.`);
    const unknown = applied.filter((name) => !localNames.includes(name));
    if (unknown.length) throw new Error(`Target has migration(s) not present in this source tree: ${unknown.join(', ')}. Restore the matching migration files before deploy.`);
  }

  const pending = localNames.filter((name) => !applied.includes(name));
  const destructive = pending.filter((name) => {
    const file = migrationFiles.find((path) => path.split(/[\\/]/).at(-2) === name);
    return isPotentiallyDestructiveMigration(readFileSync(file, 'utf8'));
  });
  if (enforceDestructive && destructive.length) {
    assertDestructiveMigrationApproval({ targetUrl, env, migrationNames: destructive });
  }

  return {
    targetIdentity,
    database: identityRows?.[0]?.database_name || 'unknown',
    schema: identityRows?.[0]?.schema_name || 'unknown',
    databaseUser: identityRows?.[0]?.database_user || 'unknown',
    serverVersion: identityRows?.[0]?.server_version || 'unknown',
    tableCount: tables.length,
    hasMigrationTable,
    applied,
    pending,
    destructive,
  };
}

export function printPostgresPreflight(result) {
  console.log(`PostgreSQL target: ${result.targetIdentity}`);
  console.log(`Database: ${result.database}.${result.schema}; PostgreSQL: ${result.serverVersion}; application tables: ${result.tableCount}`);
  console.log(`Migration history: ${result.hasMigrationTable ? 'present' : 'not initialized'}; applied=${result.applied.length}; pending=${result.pending.length}`);
  if (result.pending.length) console.log(`Pending: ${result.pending.join(', ')}`);
  if (result.destructive.length) console.warn(`Potentially destructive pending migration(s): ${result.destructive.join(', ')}`);
}
