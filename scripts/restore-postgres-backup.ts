import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, chmodSync, openSync, readSync, closeSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';
import { decryptBackupFile } from '../lib/backup-stream.mjs';
import { pgRestoreInvocation } from '../lib/pgdump-core';
import { getPostgresTargetIdentity } from './migration-safety-core.mjs';
import { loadPostgresEnv } from './env-bootstrap.mjs';

function readMagic(file: string): string { const fd=openSync(file,'r');const b=Buffer.alloc(5);try{readSync(fd,b,0,5,0);return b.toString('ascii')}finally{closeSync(fd)} }

loadPostgresEnv();
const input = process.argv[2];
const key = process.env.BACKUP_ENC_KEY || '';
const targetUrl = process.env.DIRECT_URL || process.env.DATABASE_URL || '';
if (!input || key.length < 16 || !targetUrl) {
  console.error('usage: BACKUP_ENC_KEY=<dedicated-key> ACMS_ALLOW_POSTGRES_RESTORE=1 ACMS_RESTORE_TARGET_KIND=disposable ACMS_CONFIRM_RESTORE_TARGET=<host:port/database> npm run backup:restore:pg -- <backup.pg.enc>');
  process.exit(1);
}
if (process.env.NODE_ENV === 'production' || process.env.ACMS_ENVIRONMENT === 'production') throw new Error('PostgreSQL restore utility refuses to run in the production application environment.');
if (process.env.ACMS_ALLOW_POSTGRES_RESTORE !== '1' || process.env.ACMS_RESTORE_TARGET_KIND !== 'disposable') {
  throw new Error('Restore requires explicit disposable-target acknowledgement via ACMS_ALLOW_POSTGRES_RESTORE=1 and ACMS_RESTORE_TARGET_KIND=disposable.');
}
const targetIdentity = getPostgresTargetIdentity(targetUrl);
if (process.env.ACMS_CONFIRM_RESTORE_TARGET !== targetIdentity) {
  throw new Error(`Restore target confirmation mismatch. Set ACMS_CONFIRM_RESTORE_TARGET=${targetIdentity} only after verifying the destination is disposable and empty.`);
}
const restoreBin = process.env.PG_RESTORE_BIN || 'pg_restore';
const tempDir = mkdtempSync(path.join(tmpdir(), 'acms-postgres-restore-'));
chmodSync(tempDir, 0o700);
const archivePath = path.join(tempDir, 'acms.dump');
let prisma: PrismaClient | undefined;
try {
  await decryptBackupFile(input, archivePath, key);
  if (readMagic(archivePath) !== 'PGDMP') throw new Error('Backup payload is not a PostgreSQL custom-format pg_dump archive.');
  const listing = execFileSync(restoreBin, ['--list', archivePath], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const entries = listing.split(/\r?\n/).filter((line) => /^\s*\d+;/.test(line)).length;
  if (!entries) throw new Error('PostgreSQL backup archive contains no restorable entries.');

  prisma = new PrismaClient({ datasources: { db: { url: targetUrl } }, log: ['error'] });
  const identity = await prisma.$queryRawUnsafe<Array<{database_name:string;server_version:string}>>('SELECT current_database() AS database_name, current_setting(\'server_version\') AS server_version');
  const expectedDatabase=targetIdentity.split('/').at(-1);
  if(identity?.[0]?.database_name!==expectedDatabase)throw new Error('Connected PostgreSQL database name differs from the confirmed restore target.');
  const occupied = await prisma.$queryRawUnsafe<Array<{count:number}>>("SELECT count(*)::int AS count FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname NOT IN ('pg_catalog','information_schema','pg_toast') AND c.relkind IN ('r','p','v','m','S','f','i','I')");
  const customSchemas = await prisma.$queryRawUnsafe<Array<{count:number}>>("SELECT count(*)::int AS count FROM pg_namespace WHERE nspname NOT IN ('pg_catalog','information_schema','pg_toast','public')");
  if (Number(occupied?.[0]?.count || 0) !== 0 || Number(customSchemas?.[0]?.count || 0) !== 0) {
    throw new Error(`Restore target ${targetIdentity} is not empty (relations=${occupied?.[0]?.count || 0}, customSchemas=${customSchemas?.[0]?.count || 0}). No data was changed. Restore only into a newly created empty database.`);
  }
  console.log(`Verified empty target ${targetIdentity}; database=${identity?.[0]?.database_name}; PostgreSQL=${identity?.[0]?.server_version}; archive entries=${entries}.`);

  const invocation = pgRestoreInvocation(targetUrl, archivePath);
  execFileSync(restoreBin, invocation.args, { stdio: 'inherit', env: { ...process.env, ...invocation.env } });
  const modelNames=[...readFileSync('prisma/schema.postgres.prisma','utf8').matchAll(/^model\s+([A-Za-z0-9_]+)\s*\{/gm)].map(match=>match[1]);
  if(!modelNames.length)throw new Error('PostgreSQL Prisma schema contains no models; restore count verification cannot proceed.');
  let totalRows=0;
  for(const model of modelNames){const delegate=model[0].toLowerCase()+model.slice(1);if(typeof (prisma as any)[delegate]?.count!=='function')throw new Error(`Missing Prisma delegate ${delegate}; regenerate PostgreSQL Client before restore.`);totalRows+=await (prisma as any)[delegate].count()}
  const fks=await prisma.$queryRawUnsafe<Array<{conname:string;convalidated:boolean}>>("SELECT conname, convalidated FROM pg_constraint WHERE contype='f' AND connamespace=current_schema()::regnamespace");
  if(!fks.length||fks.some((fk:any)=>!fk.convalidated))throw new Error('Restore completed but one or more foreign-key constraints are missing or not validated. Keep target isolated and investigate before cutover.');
  console.log(`PostgreSQL restore completed; models=${modelNames.length}; totalRows=${totalRows}; validatedForeignKeys=${fks.length}. Run npm run db:status:pg and independent source/target comparison before cutover.`);
} catch (error) {
  console.error('POSTGRES_RESTORE_FAILED:', error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  if (prisma) await prisma.$disconnect();
  rmSync(tempDir, { recursive: true, force: true });
}
