// Read-only: compares the REAL PostgreSQL catalog (tables, foreign keys + onDelete, indexes/uniques) with prisma/schema.postgres.prisma.
// Run only against a disposable/staging database after `npm run db:migrate:pg`. Exit 0 = PASS, 1 = FAIL, 2 = could not run.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadPostgresEnv } from './env-bootstrap.mjs';
import { parseModels, compareStructure, parseIndexDef, parseForeignKeyDef, assertNonProductionTarget } from './db-schema-core.mjs';

loadPostgresEnv();
const url = process.env.DIRECT_URL || process.env.DATABASE_URL || '';
let target;
try { target = assertNonProductionTarget({ env: process.env, url }); } catch (e) { console.error(e.message); process.exit(2); }

const { PrismaClient } = await import('@prisma/client');
const prisma = new PrismaClient({ datasources: { db: { url } }, log: ['error'] });
const strip = (t) => String(t).replace(/^.*\./, '').replace(/"/g, '');
try {
  const models = parseModels(readFileSync(resolve('prisma/schema.postgres.prisma'), 'utf8'));
  const actual = await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
    const tables = (await tx.$queryRawUnsafe("SELECT table_name FROM information_schema.tables WHERE table_schema=current_schema() AND table_type='BASE TABLE'")).map((r) => r.table_name);
    const idx = await tx.$queryRawUnsafe("SELECT i.indexdef AS def FROM pg_indexes i JOIN pg_class c ON c.relname=i.indexname AND c.relnamespace=(SELECT oid FROM pg_namespace WHERE nspname=current_schema()) JOIN pg_index x ON x.indexrelid=c.oid WHERE i.schemaname=current_schema() AND NOT x.indisprimary");
    const fks = await tx.$queryRawUnsafe("SELECT c.conrelid::regclass::text AS tbl, pg_get_constraintdef(c.oid) AS def, c.convalidated AS valid FROM pg_constraint c WHERE c.contype='f' AND c.connamespace=(SELECT oid FROM pg_namespace WHERE nspname=current_schema())");
    return {
      tables,
      indexes: idx.map((r) => parseIndexDef(r.def)),
      foreignKeys: fks.map((r) => parseForeignKeyDef(strip(r.tbl), r.def)).filter(Boolean),
      unparsedFks: fks.filter((r) => !parseForeignKeyDef(strip(r.tbl), r.def)).length,
      unvalidatedFks: fks.filter((r) => r.valid === false).length,
    };
  });
  const result = compareStructure(models, actual);
  if (actual.unparsedFks) result.problems.push(`UNPARSED_FK_DEFINITIONS ${actual.unparsedFks}`);
  if (actual.unvalidatedFks) result.problems.push(`UNVALIDATED_FK ${actual.unvalidatedFks}`);
  console.log(`Target: ${target.host}:${target.port}/${target.database}`);
  console.log(`Expected: tables=${result.counts.tables} foreignKeys=${result.counts.foreignKeys} indexes+uniques=${result.counts.indexes}`);
  console.log(`Found:    tables=${actual.tables.filter((t) => t !== '_prisma_migrations').length} foreignKeys=${actual.foreignKeys.length} indexes+uniques(non-pk)=${actual.indexes.length}`);
  if (result.problems.length === 0) { console.log('PASS: PostgreSQL structure matches prisma/schema.postgres.prisma.'); process.exitCode = 0; }
  else { console.log('FAIL:'); for (const p of result.problems) console.log(' - ' + p); process.exitCode = 1; }
} catch (e) {
  console.error('ERROR (not a PASS):', e instanceof Error ? e.message.split('\n')[0] : String(e));
  process.exitCode = 2;
} finally { await prisma.$disconnect(); }
