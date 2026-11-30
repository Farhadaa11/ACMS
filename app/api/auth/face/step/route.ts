import {NextRequest,NextResponse} from 'next/server';
import {db} from '@/lib/db';import {audit} from '@/lib/auth';import {clientIp} from '@/lib/ratelimit';import {rateLimitShared} from '@/lib/ratelimit-shared';
import {runStage,STAGES,type Stage} from '@/lib/face/challenge-session';import {prismaStore,ctxFor} from '@/lib/face/session-store';import {loadTemplate,loadGallery} from '@/lib/face/store';
import {failResponse,readJson} from '@/lib/face/http';
import {parseSnapshotDataUrl} from '@/lib/face-snapshot-core';import {stashSnapshot} from '@/lib/face/snapshot-store';
export const dynamic='force-dynamic';export const runtime='nodejs';
const bad=(m='چالش نامعتبر، منقضی یا در حال پردازش است؛ دوباره شروع کنید.',s=409)=>NextResponse.json({error:m,code:'INVALID_OR_BUSY',retry:false},{status:s});
/** ثبت یک مرحله (FACE ← YAW ← PITCH ← VOICE). ترتیب، زمان، یک‌بارمصرفی و بازتحلیل شواهد در سرور انجام می‌شود؛ نتیجهٔ گزارش‌شدهٔ مرورگر به‌تنهایی معتبر نیست. */
export async function POST(req:NextRequest){
 const ip=clientIp(req);const rl=await rateLimitShared('face-step:'+ip,150,10*60_000);if(!rl.ok)return bad('تلاش بیش از حد مجاز است. بعداً دوباره تلاش کنید.',429);
 const b=await readJson(req);if(!b||typeof b.challengeId!=='string'||!(STAGES as readonly string[]).includes(b.stage))return bad();
 const row=await prismaStore.get(b.challengeId);if(!row||(row.purpose!=='LOGIN'&&row.purpose!=='REGISTER'))return bad();
 let template:number[]|null=null;let gallery:number[][]=[];let userId:string|undefined;
 if(row.purpose==='LOGIN'){
  const user=row.userId?await db.user.findUnique({where:{id:row.userId}}):null;
  if(!user||!user.active||(user.lockedUntil&&user.lockedUntil.getTime()>Date.now()))return bad();
  template=await loadTemplate(user.id);if(!template)return bad();gallery=(await loadGallery(user.id)).map(e=>e.d);userId=user.id}
 const r=await runStage(prismaStore,row.id,b.stage as Stage,b,ctxFor(template,gallery));
 if(r.ok){
  // عکس ثابت فقط در مرحلهٔ FACE و فقط برای ورود (کاربر مشخص) پذیرفته می‌شود؛ اعتبارسنجی سخت JPEG و ذخیرهٔ رمزنگاری‌شده. خطا در آن هرگز مرحله را رد نمی‌کند.
  if(b.stage==='FACE'&&row.purpose==='LOGIN'&&userId&&b.snapshot!==undefined){const bytes=parseSnapshotDataUrl(b.snapshot);if(bytes)await stashSnapshot(row.id,bytes).catch(()=>undefined)}
  return NextResponse.json({ok:true,next:r.next,done:r.done})}
 if(!r.soft)await audit(userId,'FACE_STAGE_FAILED',row.purpose,b.stage+':'+r.code).catch(()=>{});
 if(r.locked&&userId){await db.user.update({where:{id:userId},data:{lockedUntil:new Date(Date.now()+15*60_000)}});await audit(userId,'FACE_LOCKED',undefined,b.stage).catch(()=>{})}
 return failResponse(r)}
