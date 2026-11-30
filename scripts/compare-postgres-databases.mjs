import { readFileSync } from 'node:fs';
import { loadAcmsEnv } from './env-bootstrap.mjs';
import { getPostgresTargetIdentity } from './migration-safety-core.mjs';
import { compareModelCounts, compareForeignKeyConstraints } from './compare-postgres-core.mjs';

loadAcmsEnv();
const sourceUrl = process.env.ACMS_SOURCE_DATABASE_URL || '';
const targetUrl = process.env.ACMS_TARGET_DATABASE_URL || '';
if (!sourceUrl || !targetUrl) throw new Error('Set ACMS_SOURCE_DATABASE_URL and ACMS_TARGET_DATABASE_URL to direct PostgreSQL URLs in your local secret environment.');
const sourceIdentity = getPostgresTargetIdentity(sourceUrl);
const targetIdentity = getPostgresTargetIdentity(targetUrl);
if (sourceIdentity === targetIdentity) throw new Error('Source and target database identities are identical; refusing a meaningless comparison.');
const sourceSchema = new URL(sourceUrl).searchParams.get('schema') || 'public';
const targetSchema = new URL(targetUrl).searchParams.get('schema') || 'public';
if (sourceSchema !== targetSchema) throw new Error(`Source and target schemas differ (${sourceSchema} vs ${targetSchema}); use the same schema for a portable restore comparison.`);

const { PrismaClient } = await import('@prisma/client');
const source = new PrismaClient({ datasources: { db: { url: sourceUrl } }, log: ['error'] });
const target = new PrismaClient({ datasources: { db: { url: targetUrl } }, log: ['error'] });
try {
  const modelNames = [...readFileSync('prisma/schema.postgres.prisma', 'utf8').matchAll(/^model\s+([A-Za-z0-9_]+)\s*\{/gm)].map((match) => match[1]);
  if (!modelNames.length) throw new Error('No Prisma models found in PostgreSQL schema.');
  const sourceCounts = [];
  const targetCounts = [];
  for (const model of modelNames) {
    const delegate = model[0].toLowerCase() + model.slice(1);
    if (typeof source[delegate]?.count !== 'function' || typeof target[delegate]?.count !== 'function') {
      throw new Error(`Prisma Client delegate is missing for model ${model}; regenerate PostgreSQL Prisma Client first.`);
    }
    sourceCounts.push({ model, count: await source[delegate].count() });
    targetCounts.push({ model, count: await target[delegate].count() });
  }
  const counts = compareModelCounts(sourceCounts, targetCounts);

  const fkSql = "SELECT conname AS name, conrelid::regclass::text AS table_name, pg_get_constraintdef(oid) AS definition, convalidated AS validated FROM pg_constraint WHERE contype = 'f' AND connamespace = current_schema()::regnamespace ORDER BY conrelid::regclass::text, conname";
  const sourceFks = await source.$queryRawUnsafe(fkSql);
  const targetFks = await target.$queryRawUnsafe(fkSql);
  if (!sourceFks.length || !targetFks.length) throw new Error('No foreign-key constraints were returned from one of the databases; verify schema selection and database permissions before treating the comparison as successful.');
  const foreignKeys = compareForeignKeyConstraints(sourceFks, targetFks);
  const countMismatches = counts.filter((row) => !row.equal);
  const fkMismatches = foreignKeys.filter((row) => !row.equal);

  console.log(`Source: ${sourceIdentity}; target: ${targetIdentity}; schema=${sourceSchema}`);
  console.log(`Model row counts: ${counts.length - countMismatches.length}/${counts.length} match.`);
  if (countMismatches.length) for (const row of countMismatches) console.error(`COUNT MISMATCH ${row.model}: source=${row.source ?? 'missing'} target=${row.target ?? 'missing'}`);
  console.log(`Foreign-key constraints: ${foreignKeys.length - fkMismatches.length}/${foreignKeys.length} match and are validated.`);
  if (fkMismatches.length) for (const row of fkMismatches) console.error(`FK MISMATCH ${row.constraint}: sourceValidated=${row.sourceValidated} targetValidated=${row.targetValidated}`);
  if (countMismatches.length || fkMismatches.length) process.exitCode = 1;
  else console.log('PASS: model counts and validated foreign-key definitions match. This is a read-only comparison.');
} finally {
  await source.$disconnect();
  await target.$disconnect();
}
