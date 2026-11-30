import {NextRequest,NextResponse} from 'next/server';import {z} from 'zod';import {db} from '@/lib/db';import {getSession,audit} from '@/lib/auth';
import {requirePerm,forbidden,tooMany} from '@/lib/guard';import {clientIp} from '@/lib/ratelimit';import {rateLimitShared} from '@/lib/ratelimit-shared';
import {decideCheckIn,decideCheckOut,faceRequiredFor,faceGate,workedMinutes} from '@/lib/attendance-core';
import {deviceHash} from '@/lib/security-core';import {recordSecurityEvent} from '@/lib/security-events';
export const dynamic='force-dynamic';
const j=(b:object,s=200)=>NextResponse.json(b,{status:s});
/** حضور خودِ کارمند: وضعیت فعلی + ۳۰ شیفت اخیر. فقط ردیف‌های همین کاربر. */
export async function GET(){
 const a=await requirePerm('attendance.self');if(!a)return forbidden();
 const rows=await db.attendance.findMany({where:{userId:a.id},orderBy:{checkInAt:'desc'},take:30,select:{id:true,checkInAt:true,checkOutAt:true,faceVerified:true,status:true}});
 return j({open:rows.find(r=>!r.checkOutAt)??null,rows,faceRequired:faceRequiredFor(a.role,process.env.ATTENDANCE_FACE_ROLES)})}
/** ورود/خروج. چهره (در صورت فعال بودن برای نقش) فقط با تأیید زندهٔ ACCEPT در همین نشست کاری معتبر است؛ در غیر این‌صورت رد می‌شود (fail-closed). */
export async function POST(req:NextRequest){
 const s=await getSession();const a=await requirePerm('attendance.self');if(!s||!a)return forbidden();
 const rl=await rateLimitShared('att:'+a.id,20,10*60_000);if(!rl.ok)return tooMany(rl.retryAfter);
 const p=z.object({action:z.enum(['in','out'])}).safeParse(await req.json().catch(()=>null));if(!p.success)return j({error:'درخواست نامعتبر است.'},400);
 const ip=clientIp(req),now=new Date();
 try{
  if(p.data.action==='in'){
   const need=faceRequiredFor(a.role,process.env.ATTENDANCE_FACE_ROLES);let face=false;
   if(need){const ok=await db.faceChallenge.findFirst({where:{userId:a.id,purpose:'LOGIN',outcome:'ACCEPT',consumedAt:{gte:new Date(+now-8*3_600_000)}},select:{id:true}});face=!!ok;
    if(!faceGate(need,face)){await recordSecurityEvent('ATTENDANCE_DENIED',{req,ip,userId:a.id,path:'/api/attendance',detail:'FACE_REQUIRED'});await audit(a.id,'ATTENDANCE_DENIED','FACE_REQUIRED');
     return j({error:'برای ثبت ورود، تأیید چهرهٔ زنده در همین نشست لازم است. خارج و دوباره وارد شوید.'},403)}}
   const r=await db.$transaction(async tx=>{
    const open=await tx.attendance.findFirst({where:{userId:a.id,checkOutAt:null},orderBy:{checkInAt:'desc'}});
    const d=decideCheckIn(open?{id:open.id,checkInAt:open.checkInAt}:null,now);if(!d.ok)return{err:'ALREADY_IN' as const};
    if(d.closeStaleId)await tx.attendance.update({where:{id:d.closeStaleId},data:{checkOutAt:now,status:'FLAGGED'}});
    const row=await tx.attendance.create({data:{userId:a.id,consulateId:a.consulateId,checkInIp:ip,deviceHash:deviceHash(req.headers.get('user-agent'),req.headers.get('accept-language')),faceVerified:face}});
    return{row}});
   if('err' in r)return j({error:'ورود شما قبلاً ثبت شده است.'},409);
   await audit(a.id,'ATTENDANCE_CHECK_IN',a.consulateId||'-');return j({ok:true,checkInAt:r.row.checkInAt,faceVerified:face},201)}
  const r=await db.$transaction(async tx=>{
   const open=await tx.attendance.findFirst({where:{userId:a.id,checkOutAt:null},orderBy:{checkInAt:'desc'}});
   const d=decideCheckOut(open?{id:open.id,checkInAt:open.checkInAt}:null,now);if(!d.ok||!open)return{err:true as const};
   await tx.attendance.update({where:{id:open.id},data:{checkOutAt:now,checkOutIp:ip,status:d.flagged?'FLAGGED':'OK'}});return{minutes:workedMinutes(open.checkInAt,now)}});
  if('err' in r)return j({error:'ورود فعالی برای ثبت خروج وجود ندارد.'},409);
  await audit(a.id,'ATTENDANCE_CHECK_OUT',String(r.minutes));return j({ok:true,minutes:r.minutes})
 }catch(e){console.error('[attendance]',e instanceof Error?e.message:e);return j({error:'ثبت حضور انجام نشد؛ دوباره تلاش کنید.'},500)}}
