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
  const limit=Math.min(Number(req.nextUrl.searchParams.get('limit')??'50'),200);

  const where:any={faceReviewStatus:status};
  if(a.role!=='SUPER_ADMIN'){
    if(!a.consulateId)return forbidden();
    where.consulateId=a.consulateId;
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
  const byUserId=new Map<string,any>();for(const e of evidenceByUser){if(!e.userId)continue;if(!byUserId.has(e.userId)||e.createdAt>byUserId.get(e.userId).createdAt)byUserId.set(e.userId,e);}

  const reviews=users.map(u=>{const e=byUserId.get(u.id);return{
    reviewId:e?.id??undefined,userId:u.id,username:u.username,fullName:u.fullName,
    nationality:u.applicantProfile?.nationality??undefined,docType:u.applicantProfile?.identityDocumentType??undefined,
    faceReviewStatus:u.faceReviewStatus,faceReviewAt:u.faceReviewAt,faceReviewReason:u.faceReviewReason??undefined,
    riskScore:e?.riskScore??undefined,reviewStatus:e?.reviewStatus??undefined,createdAt:e?.createdAt??u.createdAt,
    consulateId:u.consulateId,consulate:u.consulate
  }});
  return NextResponse.json({reviews});
}
