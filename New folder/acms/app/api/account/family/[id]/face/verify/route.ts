import {NextRequest,NextResponse} from 'next/server';
import {db} from '@/lib/db';import {requireRole,audit} from '@/lib/auth';import {requireAfghanCitizen} from '@/lib/portal-guard';import {clientIp} from '@/lib/ratelimit';import {rateLimitShared} from '@/lib/ratelimit-shared';import {decText} from '@/lib/docs';
import {runFinal} from '@/lib/face/challenge-session';import {prismaStore,ctxFor,saveEvidence} from '@/lib/face/session-store';import {validDescriptor} from '@/lib/face/core';
import {failResponse,readJson,REVIEW_MSG} from '@/lib/face/http';
export const dynamic='force-dynamic';export const runtime='nodejs';
const fail=(error:string,status=400)=>NextResponse.json({error,retry:false},{status});
/** تصمیم نهایی تطبیق عضو خانواده. ACCEPT ← MATCHED؛ REVIEW ← MANUAL_REVIEW؛ در هر دو حال تأیید نهایی هویت با کارمند است. */
export async function POST(req:NextRequest,{params}:{params:Promise<{id:string}>}){const {id}=await params;
 const s=await requireAfghanCitizen();if(!s)return fail('ابتدا وارد شوید.',401);
 const rl=await rateLimitShared('family-face-verify:'+s.id+':'+clientIp(req),12,10*60_000);if(!rl.ok)return fail('تعداد تلاش‌ها بیش از حد مجاز است.',429);
 const b=await readJson(req,10_000);if(!b||typeof b.challengeId!=='string'||b.challengeId.length>64)return fail('درخواست احراز هویت نامعتبر است.');
 const row=await prismaStore.get(b.challengeId);if(!row||row.purpose!=='FAMILY_VERIFY'||row.userId!==s.id||row.familyMemberId!==id||row.consumedAt||row.expiresAt<new Date())return fail('مهلت یا اعتبار چالش پایان یافته است.',401);
 const m=await db.familyMember.findFirst({where:{id:id,guardianId:s.id},select:{id:true,descriptorEnc:true,biometricConsentAt:true}});if(!m?.descriptorEnc||!m.biometricConsentAt)return fail('عکس مرجع یا رضایت‌نامه موجود نیست.',409);
 let template:any;try{template=JSON.parse(decText(m.descriptorEnc))}catch{return fail('اطلاعات عکس مرجع قابل خواندن نیست.',500)}if(!validDescriptor(template))return fail('اطلاعات عکس مرجع قابل خواندن نیست.',500);
 const f=await runFinal(prismaStore,row.id,ctxFor(template));
 if(!f.ok){await audit(s.id,'FAMILY_FACE_FAILED',m.id,f.code).catch(()=>{});return failResponse(f,'تعداد تلاش‌ها به سقف رسید؛ چالش بسته شد. دوباره شروع کنید.')}
 await saveEvidence(f.row,f.report,{userId:s.id,familyMemberId:m.id});
 const med=f.report.match!.median;
 if(f.outcome==='REVIEW'){
  await db.familyMember.update({where:{id:m.id},data:{faceStatus:'MANUAL_REVIEW',faceMatchDistance:med,faceReviewNote:'ارجاع خودکار: نشانه‌های مشکوک در تأیید زنده؛ نیازمند بررسی انسانی.'}});
  await audit(s.id,'FAMILY_FACE_REVIEW',m.id,'risk='+f.risk.toFixed(2));return NextResponse.json({ok:true,status:'MANUAL_REVIEW',manualReviewRequired:true,message:REVIEW_MSG})}
 await db.familyMember.update({where:{id:m.id},data:{faceStatus:'MATCHED',faceMatchDistance:med,faceVerifiedAt:new Date(),faceReviewNote:null}});
 await audit(s.id,'FAMILY_FACE_MATCHED',m.id,`median=${med.toFixed(3)}`);
 return NextResponse.json({ok:true,status:'MATCHED',manualReviewRequired:true})}
