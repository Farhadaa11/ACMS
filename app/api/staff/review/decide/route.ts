import {NextRequest,NextResponse} from 'next/server';
import {z} from 'zod';
import {db} from '@/lib/db';
import {writeAuditTx} from '@/lib/auth';
import {actor,forbidden,badInput} from '@/lib/guard';
import {canReviewBiometricEvidence,reviewScopeAllows,activationOnApprove} from '@/lib/biometric-access-core';
import {enqueueEvent} from '@/lib/notifications/service';
import {newChallenge} from '@/lib/login-flow';
import {audit as auditLog} from '@/lib/auth';

const schema=z.object({
  reviewId:z.string().min(1).max(64),
  decision:z.enum(['APPROVE','REJECT','REQUEST_RECAPTURE','ESCALATE']),
  reason:z.string().min(1).max(1000).optional()
});

/** تصمیم humanaی برVerify چهره: APPROVE/REJECT/REQUEST_RECAPTURE/ESCALATE. اتمیک و قابل بررسی. */
export async function POST(req:NextRequest){
  const a=await actor();if(!a||!canReviewBiometricEvidence(a))return forbidden();
  const b=schema.safeParse(await req.json().catch(()=>null));if(!b.success)return badInput('اطلاعات تصمیم نامعتبر است.');
  const {reviewId,decision,reason}=b.data;
  const reasonStr=reason??'';

  const evidence=await db.biometricEvidence.findUnique({
    where:{id:reviewId},
    select:{id:true,userId:true,outcome:true,reviewStatus:true,purpose:true}
  });
  if(!evidence||!evidence.userId||evidence.outcome!=='REVIEW'||evidence.reviewStatus!=='PENDING')return NextResponse.json({error:'بررسی یافت نشد یا قبلاً تصمیم گرفتار شده است.'},{status:404});

  const userId=evidence.userId;
  // کاربرِ در انتظار بررسی (ثبت‌نام REVIEW) عمداً active:false است؛ تصمیم انسانی نباید به‌خاطر آن رد شود.
  const user=await db.user.findUnique({where:{id:userId},select:{id:true,faceReviewStatus:true,consulateId:true,active:true,emailVerifiedAt:true,username:true}});
  if(!user)return NextResponse.json({error:'کاربر یافت نشد.'},{status:404});
  if(!reviewScopeAllows(a,user.consulateId))return forbidden();

  const now=new Date();
  let newStatus:string;let ticketStatus:string;let ticketResolution:string|null;let recapture=false;let reviewReason:string|undefined;
  switch(decision){
    case 'APPROVE':newStatus='APPROVED';ticketStatus='RESOLVED';ticketResolution='تأیید هویتی توسط کارمند';break;
    case 'REJECT':if(!reasonStr)return NextResponse.json({error:'دلیل برای رد الزامی است.'},{status:400});newStatus='REJECTED';ticketStatus='RESOLVED';ticketResolution='رد هویتی: '+reasonStr;reviewReason=reasonStr;break;
    case 'REQUEST_RECAPTURE':newStatus='PENDING';ticketStatus='IN_PROGRESS';ticketResolution=null;recapture=true;break;
    case 'ESCALATE':if(!reasonStr)return NextResponse.json({error:'دلیل برای Escalate الزامی است.'},{status:400});newStatus='PENDING';ticketStatus='REFERRED';ticketResolution='Escalate: '+reasonStr;reviewReason=reasonStr;break;
  }

  let out=true;
  try{
  await db.$transaction(async(tx)=>{
    // CAS: فقط یک تصمیم برنده می‌شود؛ تصمیم دوم/هم‌زمانcount=0 می‌گیرد و تراکنش برمی‌گردد.
    const claimed=await tx.biometricEvidence.updateMany({where:{id:reviewId,outcome:'REVIEW',reviewStatus:'PENDING'},data:{reviewStatus:'DONE',reviewedBy:a.id,reviewedAt:now,reviewNote:reason??undefined}});
    if(claimed.count!==1)throw new Error('ALREADY_DECIDED');
    const userData:any={faceReviewStatus:newStatus,faceReviewAt:now,faceReviewReason:reviewReason??null};
    if(decision==='APPROVE')userData.active=activationOnApprove(user);
    if(decision==='REJECT')userData.sessionVersion={increment:1};
    await tx.user.update({where:{id:userId},data:userData});
    await tx.supportTicket.updateMany({where:{affectedUserId:userId,status:'OPEN'},data:{status:ticketStatus,resolution:ticketResolution,updatedAt:now}});
    await writeAuditTx(tx,a.id,'FACE_REVIEW_DECIDED',reviewId,`decision=${decision};reason=${reasonStr};userId=${userId}`);
    if(recapture){
      const fc=await newChallenge('LOGIN',userId,null,'PASSWORD');
      await tx.faceChallenge.update({where:{id:fc.id},data:{progress:JSON.stringify({deviceId:'recapture'})}});
    }
    return true;
  });
  }catch(e:any){if(e?.message==='ALREADY_DECIDED')return NextResponse.json({error:'این بررسی قبلاً تصمیم‌گیری شده است.'},{status:409});throw e}

  try{await enqueueEvent('REVIEW_COMPLETED',{id:reviewId,trackingCode:reviewId,userId:evidence.userId},decision==='APPROVE'?'READY':'STATUS',reviewId)}catch{}
  await auditLog(userId,'FACE_REVIEW_DECIDED',reviewId,`decision=${decision};reviewerId=${a.id}`).catch(()=>{});

  return NextResponse.json({ok:true,decision,recapture});
}
