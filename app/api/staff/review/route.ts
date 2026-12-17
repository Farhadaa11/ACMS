import {NextRequest,NextResponse} from 'next/server';
import {db} from '@/lib/db';
import {actor,forbidden} from '@/lib/guard';
import {canReviewBiometricEvidence} from '@/lib/biometric-access-core';
import {audit} from '@/lib/auth';

export const runtime='nodejs';export const dynamic='force-dynamic';

/** صف بررسی هویتی چهره (REGISTER/LOGIN با نتیجه REVIEW). فقط SUPER_ADMIN یا CONSULAR_ADMIN با case.review. */
export async function GET(req:NextRequest){
  const a=await actor();if(!a||!canReviewBiometricEvidence(a))return forbidden();
  const status=req.nextUrl.searchParams.get('status')??'PENDING';
  if(!['PENDING','APPROVED','REJECTED'].includes(status))return NextResponse.json({error:'स्थितی نامعتبر است.'},{status:400});
  const rawLimit=Number(req.nextUrl.searchParams.get('limit')??'50');
  const limit=Number.isFinite(rawLimit)&&rawLimit>0?Math.min(Math.floor(rawLimit),200):50;

  const where:any={faceReviewStatus:status};
  if(a.role!=='SUPER_ADMIN'){
    if(!a.consulateId)return forbidden();
    // شهروند تازه‌ثبت‌نام‌شده consulateId ندارد؛ صف هویتی او صف مرکزی است و باید برای مدیر کنسولی هم دیده شود.
    where.OR=[{consulateId:a.consulateId},{consulateId:null}];
  }

  const users=await db.user.findMany({
    where,
    select:{
      id:true,username:true,fullName:true,phone:true,email:true,preferredLanguage:true,
      faceReviewStatus:true,faceReviewAt:true,faceReviewReason:true,
      consulateId:true,consulate:{select:{id:true,name:true,code:true}},
      applicantProfile:{select:{nationality:true,identityDocumentType:true}},
      createdAt:true
    },
    orderBy:{faceReviewAt:'asc'},
    take:limit
  });

  const evidenceByUser=await db.biometricEvidence.findMany({
    where:{userId:{in:users.map(u=>u.id)},outcome:'REVIEW'},
    select:{id:true,userId:true,riskScore:true,reviewStatus:true,createdAt:true},
    orderBy:{createdAt:'desc'}
  });
  const byUserId=new Map<string,any>();
  // مدرکِ قابل‌تصمیم (PENDING) بر مدرکِ قبلاً تصمیم‌گرفته مقدم است؛ ESCALATE/RECAPTURE مدرک قبلی را DONE می‌کند.
  const better=(e:any,cur:any)=>!cur||((e.reviewStatus==='PENDING')!==(cur.reviewStatus==='PENDING')?e.reviewStatus==='PENDING':e.createdAt>cur.createdAt);
  for(const e of evidenceByUser){if(!e.userId)continue;if(better(e,byUserId.get(e.userId)))byUserId.set(e.userId,e);}

  const reviews=users.map(u=>{const e=byUserId.get(u.id);return{
    reviewId:e?.reviewStatus==='PENDING'?e.id:undefined,decidable:e?.reviewStatus==='PENDING',userId:u.id,username:u.username,fullName:u.fullName,
    nationality:u.applicantProfile?.nationality??undefined,docType:u.applicantProfile?.identityDocumentType??undefined,
    faceReviewStatus:u.faceReviewStatus,faceReviewAt:u.faceReviewAt,faceReviewReason:u.faceReviewReason??undefined,
    riskScore:e?.riskScore??undefined,reviewStatus:e?.reviewStatus??undefined,createdAt:e?.createdAt??u.createdAt,
    consulateId:u.consulateId,consulate:u.consulate
  }});
  return NextResponse.json({reviews});
}
