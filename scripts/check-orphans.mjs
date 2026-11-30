// Read-only orphan audit for id-like columns that have NO database foreign key (see docs). Uses SELECT only inside a READ ONLY transaction.
// Exit 0 = no orphans among mapped columns, 1 = orphans found, 2 = could not run. UNMAPPED columns are listed for an owner decision, never guessed.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadPostgresEnv } from './env-bootstrap.mjs';
import { parseModels, softReferences, orphanCountSql, assertNonProductionTarget } from './db-schema-core.mjs';

loadPostgresEnv();
const url = process.env.DIRECT_URL || process.env.DATABASE_URL || '';
let target;
try { target = assertNonProductionTarget({ env: process.env, url }); } catch (e) { console.error(e.message); process.exit(2); }

const { PrismaClient } = await import('@prisma/client');
const prisma = new PrismaClient({ datasources: { db: { url } }, log: ['error'] });
try {
  const models = parseModels(readFileSync(resolve('prisma/schema.postgres.prisma'), 'utf8'));
  const { mapped, unmapped } = softReferences(models);
  const rows = await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
    const out = [];
    for (const ref of mapped) {
      const r = await tx.$queryRawUnsafe(orphanCountSql(ref));
      out.push({ ...ref, orphans: Number(r[0].n) });
    }
    return out;
  }, { timeout: 120_000 });
  console.log(`Target: ${target.host}:${target.port}/${target.database}`);
  const bad = rows.filter((r) => r.orphans > 0);
  console.log(`Checked ${rows.length} mapped columns without FK; ${bad.length} with orphan rows.`);
  for (const r of bad) console.log(` ORPHANS ${String(r.orphans).padStart(6)}  ${r.table}.${r.column} -> ${r.refTable}.${r.refColumn}`);
  if (unmapped.length) console.log(`Needs owner decision (target not unambiguous, not checked): ${unmapped.map((x) => `${x.table}.${x.column}`).join(', ')}`);
  console.log(bad.length ? 'FAIL: fix/clean orphans before adding foreign keys.' : 'PASS: no orphan rows among mapped columns (safe to consider adding FKs for them).');
  process.exitCode = bad.length ? 1 : 0;
} catch (e) {
  console.error('ERROR (not a PASS):', e instanceof Error ? e.message.split('\n')[0] : String(e));
  process.exitCode = 2;
} finally { await prisma.$disconnect(); }
