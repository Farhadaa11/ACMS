import {NextRequest,NextResponse} from 'next/server';
import {db} from '@/lib/db';import {writeAuditTx} from '@/lib/auth';import {actor,forbidden} from '@/lib/guard';import {readDecrypted} from '@/lib/docs';import {canReviewBiometricEvidence} from '@/lib/biometric-access-core';import {canAccessApplicantBiometricEvidence,lockApplicantReview} from '@/lib/family-access-core';
export const runtime='nodejs';export const dynamic='force-dynamic';
/** مشاهدهٔ فایل مدرک هویتی شهروند توسط بررسی‌کننده (مدیر کل یا مدیر کنسولی با case.review)؛ هر مشاهده در Audit ثبت می‌شود. */
export async function GET(req:NextRequest,{params}:{params:Promise<{id:string}>}){const {id}=await params;
 const a=await actor();if(!a||!canReviewBiometricEvidence(a))return forbidden();
 const enhanced=req.nextUrl.searchParams.get('variant')==='enhanced';
 const d=await db.applicantIdentityDocument.findUnique({where:{id:id},select:{storedName:true,enhancedStoredName:true,mimeType:true,originalName:true,userId:true}});if(!d)return new NextResponse(null,{status:404});
 try{const bytes=await db.$transaction(async(tx)=>{await lockApplicantReview(tx,d.userId);const user=await tx.user.findUnique({where:{id:d.userId},select:{requests:{select:{consulateId:true,service:{select:{departmentId:true}}}}}});if(!user||!canAccessApplicantBiometricEvidence(a,user))return null;const content=await readDecrypted(enhanced&&d.enhancedStoredName?d.enhancedStoredName:d.storedName);await writeAuditTx(tx,a.id,'OWN_ID_DOCUMENT_REVIEW_VIEWED',id+(enhanced?':enhanced':''));return content});if(!bytes)return new NextResponse(null,{status:404});
  return new NextResponse(new Uint8Array(bytes),{headers:{'content-type':enhanced&&d.enhancedStoredName?'image/png':d.mimeType,'content-disposition':"inline; filename*=UTF-8''"+encodeURIComponent(enhanced&&d.enhancedStoredName?'enhanced.png':d.originalName),'cache-control':'private, no-store','x-content-type-options':'nosniff','content-security-policy':"sandbox; default-src 'none'; img-src 'self' data:"}})}
 catch{return new NextResponse(null,{status:404})}}
