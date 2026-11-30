// آداپتور Prisma برای ChallengeSession. هر عملیات حساس یک updateMany شرطی (CAS) است تا درخواست‌های هم‌زمان/تکراری فقط یک‌بار برنده شوند.
// (روی SQLite تک‌نمونه‌ای کافی است؛ برای چندنمونه‌ای/Postgres همین الگو با تراکنش/قفل مشورتی کار می‌کند.)
import {db} from '../db';
import {encText,decText} from '../docs';
import type {Store,Row,Cipher,Ctx} from './challenge-session';
import {purgeSnapshotBlobs} from './snapshot-store';
import type {FinalReport} from './challenge-session';

export const prismaStore:Store={
 async get(id){return(await db.faceChallenge.findUnique({where:{id}}))as Row|null},
 async claim(id,expect,now,busyMs,max){
  const c=await db.faceChallenge.updateMany({where:{id,consumedAt:null,expiresAt:{gt:now},stage:expect,attempts:{lt:max},OR:[{busyUntil:null},{busyUntil:{lt:now}}]},data:{busyUntil:new Date(now.getTime()+busyMs)}});
  return c.count===1?(await db.faceChallenge.findUnique({where:{id}}))as Row|null:null},
 async save(id,patch){const {id:_i,...data}=patch as any;await db.faceChallenge.update({where:{id},data:{busyUntil:null,...data}})},
 async consume(id,now,outcome,risk){return(await db.faceChallenge.updateMany({where:{id,consumedAt:null},data:{consumedAt:now,outcome,riskScore:risk}})).count===1},
 };
export const cipher:Cipher={enc:encText,dec:decText};
export const ctxFor=(template:number[]|null,gallery:number[][]=[]):Ctx=>({now:Date.now(),cipher,template,gallery});

/** مدت نگهداری گزارش شواهد (روز). پیش‌فرض ۹۰؛ حداقل ۷. */
export const retentionDays=()=>{const v=Number(process.env.ACMS_EVIDENCE_RETENTION_DAYS);return Number.isFinite(v)&&v>=7?Math.floor(v):90};
/** گزارش نهایی را رمزنگاری‌شده ذخیره می‌کند. فقط خلاصهٔ شواهد؛ بدون بردار چهره، بدون صدای خام و بدون ویدئو. */
export async function saveEvidence(row:Row,report:FinalReport,ids:{userId?:string|null;familyMemberId?:string|null}={}){
 const retainUntil=new Date(Date.now()+retentionDays()*86_400_000);
 return db.biometricEvidence.create({data:{challengeId:row.id,purpose:row.purpose,userId:ids.userId??row.userId,familyMemberId:ids.familyMemberId??row.familyMemberId,outcome:report.outcome,riskScore:report.risk,
  reportEnc:encText(JSON.stringify(report)),reviewStatus:report.outcome==='REVIEW'?'PENDING':'NONE',retainUntil}})}
/** حذف امن دادهٔ منقضی: گزارش‌ها و چالش‌های قدیمی. از cron صدا زده می‌شود. */
export async function purgeExpired(now=new Date()){
 const e=await db.biometricEvidence.deleteMany({where:{retainUntil:{lt:now}}});
 const cutoff=new Date(now.getTime()-86_400_000);
 await purgeSnapshotBlobs(cutoff).catch(()=>0); // فایل رمزنگاری‌شدهٔ عکس موقت پیش از حذف ردیف چالش پاک می‌شود
 const c=await db.faceChallenge.deleteMany({where:{expiresAt:{lt:cutoff}}});
 return{evidence:e.count,challenges:c.count}}
