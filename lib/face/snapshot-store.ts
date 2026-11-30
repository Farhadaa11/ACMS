// ذخیره و ضمیمهٔ عکس چهرهٔ تأیید هویت به پرونده‌ها (فایل رمزنگاری‌شده؛ کپیِ مستقل برای هر پرونده).
// اشارهگر موقت در FaceChallenge.progress (کلید snap) می‌ماند تا بدون تغییر اسکیمای دیتابیس کار کند.
import {db} from '../db';
import {saveEncrypted,readDecrypted,removeStored,sha} from '../docs';
import {audit} from '../auth';
import {createVersionedDocument,type DocClient} from '../document-version';
import {FACE_CAPTURE_CATEGORY,MAX_ATTACH_REQUESTS,CLOSED_REQUEST_STATUSES,readSnapPointer,withSnapPointer,snapshotIsFresh,snapshotFileName,type SnapPointer} from '../face-snapshot-core';

/** عکس معتبرشدهٔ مرحلهٔ FACE را رمزنگاری‌شده کنار چالش نگه می‌دارد (جایگزین عکس قبلیِ همان چالش می‌شود). */
export async function stashSnapshot(challengeId:string,bytes:Buffer):Promise<void>{
 const row=await db.faceChallenge.findUnique({where:{id:challengeId},select:{progress:true,consumedAt:true}});
 if(!row||row.consumedAt)return;
 const old=readSnapPointer(row.progress);
 const stored=await saveEncrypted(bytes);
 const ptr:SnapPointer={stored,sha256:sha(bytes),size:bytes.length,at:Date.now()};
 await db.faceChallenge.update({where:{id:challengeId},data:{progress:withSnapPointer(row.progress,ptr)}});
 if(old)await removeStored(old.stored);
}

async function attachOne(requestId:string,trackingCode:string,ptr:SnapPointer,uploadedById:string):Promise<boolean>{
 if(await db.document.findFirst({where:{requestId,category:FACE_CAPTURE_CATEGORY,sha256:ptr.sha256},select:{id:true}}))return false; // قبلاً ضمیمه شده
 const plain=await readDecrypted(ptr.stored);
 const stored=await saveEncrypted(plain); // کپی مستقل: حذف یک پرونده فایل پرونده‌های دیگر را از بین نمی‌برد
 const res=await createVersionedDocument(db as unknown as DocClient,{requestId,category:FACE_CAPTURE_CATEGORY,originalName:snapshotFileName(ptr.at),storedName:stored,mimeType:'image/jpeg',size:plain.length,sha256:ptr.sha256,scan:'NOT_SCANNED',uploadedById});
 if(!res.ok){await removeStored(stored);return false}
 await audit(uploadedById,'FACE_CAPTURE_ATTACHED',trackingCode,'v'+res.version).catch(()=>undefined);
 return true;
}

/** پس از تأیید هویت موفق: عکس همان چالش به همهٔ پرونده‌های باز شهروند ضمیمه می‌شود. بهترین تلاش؛ هرگز ورود را مختل نمی‌کند. */
export async function attachSnapshotToOpenRequests(userId:string,challengeId:string):Promise<number>{
 try{
  const row=await db.faceChallenge.findUnique({where:{id:challengeId},select:{progress:true,userId:true}});
  const ptr=readSnapPointer(row?.progress);if(!row||row.userId!==userId||!ptr)return 0;
  const reqs=await db.consularRequest.findMany({where:{userId,status:{notIn:[...CLOSED_REQUEST_STATUSES]}},select:{id:true,trackingCode:true},orderBy:{createdAt:'desc'},take:MAX_ATTACH_REQUESTS});
  let n=0;for(const r of reqs)if(await attachOne(r.id,r.trackingCode,ptr,userId).catch(()=>false))n++;
  return n;
 }catch{return 0}
}

/** هنگام ثبت پروندهٔ جدید: تازه‌ترین تأیید هویت موفقِ ۲۴ ساعت اخیر همان کاربر به پرونده ضمیمه می‌شود. */
export async function attachLatestSnapshotToRequest(userId:string,requestId:string,trackingCode:string):Promise<boolean>{
 try{
  const rows=await db.faceChallenge.findMany({where:{userId,purpose:'LOGIN',consumedAt:{not:null},outcome:{in:['ACCEPT','REVIEW']}},orderBy:{createdAt:'desc'},take:5,select:{progress:true}});
  for(const r of rows){const ptr=readSnapPointer(r.progress);if(ptr&&snapshotIsFresh(ptr))return await attachOne(requestId,trackingCode,ptr,userId)}
  return false;
 }catch{return false}
}

/** فایل‌های موقت چالش‌های منقضی را پاک می‌کند (از purgeExpired صدا زده می‌شود). */
export async function purgeSnapshotBlobs(before:Date):Promise<number>{
 const rows=await db.faceChallenge.findMany({where:{expiresAt:{lt:before}},select:{progress:true},take:500});
 let n=0;for(const r of rows){const p=readSnapPointer(r.progress);if(p){await removeStored(p.stored);n++}}
 return n;
}
