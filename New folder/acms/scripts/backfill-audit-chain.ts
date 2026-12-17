import { PrismaClient } from '@prisma/client';
import { loadPostgresEnv } from './env-bootstrap.mjs';
import { assertAuditRechainAllowed,assertLegacyAuditRowsAccepted } from './audit-rechain-guard.mjs';
import { rechainAuditRows, verifyChain, lockAuditChain } from '../lib/audit-chain';

loadPostgresEnv();
const targetUrl=process.env.DIRECT_URL||process.env.DATABASE_URL||'';
const targetIdentity=assertAuditRechainAllowed({
 targetUrl,nodeEnv:process.env.NODE_ENV,environment:process.env.ACMS_ENVIRONMENT,approval:process.env.ACMS_ALLOW_AUDIT_RECHAIN,
 targetKind:process.env.ACMS_AUDIT_RECHAIN_TARGET,sourceFrozen:process.env.ACMS_AUDIT_SOURCE_FROZEN,
 backupVerified:process.env.ACMS_AUDIT_RECHAIN_BACKUP_VERIFIED,confirmTarget:process.env.ACMS_CONFIRM_AUDIT_RECHAIN_TARGET,
});
if(process.env.ACMS_DB_PROVIDER!=='postgresql')throw new Error('Audit rechain is restricted to PostgreSQL staging.');
const db=new PrismaClient({datasources:{db:{url:targetUrl}},log:['error']});
try{
 const result=await db.$transaction(async(tx)=>{
  await lockAuditChain(tx,'postgresql');
  const identity=await tx.$queryRawUnsafe<Array<{database_name:string}>>("SELECT current_database() AS database_name");
  const expected=targetIdentity.split('/').at(-1);
  if(identity?.[0]?.database_name!==expected)throw new Error('Connected database name differs from the confirmed staging target.');
  const rows=await tx.auditLog.findMany({orderBy:[{createdAt:'asc'},{id:'asc'}],select:{id:true,userId:true,action:true,target:true,ipAddress:true,detail:true,createdAt:true,prevHash:true,hash:true}});
  const before=verifyChain(rows);
  assertLegacyAuditRowsAccepted(before.legacy,process.env.ACMS_AUDIT_LEGACY_ACCEPTED);
  if(!before.ok)throw new Error(`Existing hashed audit subsequence is corrupt at row ${before.brokenAt?.id}; refusing to bless corrupted history.`);
  const rebuilt=rechainAuditRows(rows);
  for(const row of rebuilt)await tx.auditLog.update({where:{id:row.id},data:{prevHash:row.prevHash,hash:row.hash}});
  return{rows:rows.length,legacyBefore:before.legacy,checkedBefore:before.checked,head:rebuilt.at(-1)?.hash??null};
 },{maxWait:30_000,timeout:900_000});
 console.log(`PASS audit metadata rebuilt on disposable PostgreSQL target=${targetIdentity}; rows=${result.rows}; legacyBefore=${result.legacyBefore}; head=${result.head}`);
 console.log('No business fields were changed. All audit rows now participate in a newly computed hash chain.');
}catch(error){console.error('AUDIT_RECHAIN_FAILED:',error instanceof Error?error.message:String(error));process.exitCode=1}
finally{await db.$disconnect()}
