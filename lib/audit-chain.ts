// زنجیرهٔ هش برای AuditLog: هر ردیف هش ردیف قبلی را در خود دارد؛ حذف یا ویرایش هر ردیف میانی در بررسی آشکار می‌شود.
// لنگر دوره‌ای head در/storage/audit/head-anchor.json ذخیره می‌شود؛ حذف انتهای زنجیره باCompare لنگر قابل‌تشخیص است.
import {createHash} from 'crypto';
import {saveAnchor, shouldSaveAnchor} from './audit-anchor';

export const GENESIS='0'.repeat(64);
export type AuditFields={id:string;userId:string|null;action:string;target:string|null;ipAddress:string|null;detail:string|null;createdAt:Date};
export type AuditRow=AuditFields&{prevHash:string|null;hash:string|null};

let lastSavedCount = 0;

export function computeHash(prev:string|null,f:AuditFields):string{
 const payload=JSON.stringify([prev??GENESIS,f.id,f.userId,f.action,f.target,f.ipAddress,f.detail,f.createdAt.toISOString()]);
 return createHash('sha256').update(payload).digest('hex');
}

export type ChainReport={ok:boolean;checked:number;legacy:number;legacyInterleaved:number;complete:boolean;head:string|null;brokenAt?:{index:number;id:string;reason:'PREV_MISMATCH'|'HASH_MISMATCH'}};

/** rows باید به ترتیب createdAt صعودی باشند. legacyها خارج از زنجیره می‌مانند و صریحاً گزارش می‌شوند. */
export function verifyChain(rows:AuditRow[]):ChainReport{
 let prev:string|null=null,legacy=0,legacyInterleaved=0,checked=0,started=false;
 for(let i=0;i<rows.length;i++){
  const r=rows[i];
  if(!r.hash){legacy++;if(started)legacyInterleaved++;continue;}
  if((r.prevHash??null)!==prev)return{ok:false,checked,legacy,legacyInterleaved,complete:false,head:prev,brokenAt:{index:i,id:r.id,reason:'PREV_MISMATCH'}};
  if(computeHash(r.prevHash,r)!==r.hash)return{ok:false,checked,legacy,legacyInterleaved,complete:false,head:prev,brokenAt:{index:i,id:r.id,reason:'HASH_MISMATCH'}};
  started=true;prev=r.hash;checked++;
 }
 return{ok:true,checked,legacy,legacyInterleaved,complete:legacy===0,head:prev};
}

/** Rebuild every row in chronological order; use only in an explicitly approved disposable/staging DB. */
export function rechainAuditRows(rows:AuditRow[]):AuditRow[]{
 const ordered=[...rows].sort((a,b)=>a.createdAt.getTime()-b.createdAt.getTime()||a.id.localeCompare(b.id));
 let prev:string|null=null;
 return ordered.map(row=>{
  const fields:AuditFields={id:row.id,userId:row.userId,action:row.action,target:row.target,ipAddress:row.ipAddress,detail:row.detail,createdAt:row.createdAt};
  const hash=computeHash(prev,fields);const next={...fields,prevHash:prev,hash};prev=hash;return next;
 });
}


/** Serialize audit-chain appends across all PostgreSQL application instances. The lock is transaction-scoped. */
export async function lockAuditChain(tx: { $queryRawUnsafe?: (query: string) => Promise<unknown> }, provider?: string): Promise<void> {
 const urlProvider = /^postgres(?:ql)?:/i.test(process.env.DATABASE_URL || '') ? 'postgresql' : undefined;
 const dbProvider = provider || urlProvider || process.env.ACMS_DB_PROVIDER || 'sqlite';
 if (dbProvider !== 'postgresql') return; // SQLite is serialized by the local queue / database write lock.
 if (typeof tx.$queryRawUnsafe !== 'function') throw new Error('PostgreSQL audit append requires transaction-scoped advisory locks.');
 // Stable two-int namespace key reserved for ACMS AuditLog chain appends.
 await tx.$queryRawUnsafe('SELECT pg_advisory_xact_lock(1094925651, 1096111177)::text AS locked');
}


/** Append one row while holding the shared chain lock; createdAt is monotonic across writers. */
export async function appendAuditRow(tx: {
  $queryRawUnsafe?: (query: string) => Promise<unknown>;
  auditLog: {
   findFirst(args: unknown): Promise<{hash:string|null;createdAt:Date}|null>;
   create(args: unknown): Promise<unknown>;
  };
}, input: Omit<AuditFields, 'createdAt'>, provider?: string): Promise<void> {
  await lockAuditChain(tx, provider);
  const last = await tx.auditLog.findFirst({
   where: { hash: { not: null } },
   orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
   select: { hash: true, createdAt: true },
  });
  const now = Date.now();
  const createdAt = new Date(last && last.createdAt.getTime() >= now ? last.createdAt.getTime() + 1 : now);
  const fields: AuditFields = { ...input, createdAt };
  const prevHash = last?.hash ?? null;
  await tx.auditLog.create({ data: { ...fields, prevHash, hash: computeHash(prevHash, fields) } });

  // ذخیره دوره‌ای لنگر در فایل مستقل (حذف رکوردهای انتهایی را قابل‌تشخیص می‌کند)
  const newHash = computeHash(prevHash, fields);
  const countSinceLast = lastSavedCount + 1;
  if (shouldSaveAnchor(countSinceLast)) {
    saveAnchor(newHash, createdAt);
    lastSavedCount = 0;
  } else {
    lastSavedCount = countSinceLast;
  }
}
