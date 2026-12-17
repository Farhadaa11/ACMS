import {NextRequest,NextResponse} from 'next/server';
import {db} from '@/lib/db';import {writeAuditTx} from '@/lib/auth';import {actor,forbidden} from '@/lib/guard';import {canReviewBiometricEvidence} from '@/lib/biometric-access-core';
import {normalizeNationality} from '@/lib/portal-core';import {canAccessApplicantBiometricEvidence,applicantBranchQuery,lockApplicantReview} from '@/lib/family-access-core';import {canApproveScannedFile} from '@/lib/upload-policy-core';import {requirementsFor,missingRequirements,validateReview} from '@/lib/required-docs-core';
import {staffOcrSummary} from '@/lib/identity/ocr-persist';
export const runtime='nodejs';export const dynamic='force-dynamic';
/** صف بررسی مدارک هویتی خود شهروندان (تذکره/پاسپورت/آمایش/کارت ملی). فقط مدیر کل یا مدیر کنسولی دارای case.review؛ شمارهٔ فایل ذخیره، هش و داده‌های خام OCR در پاسخ نمی‌آید. */
export async function GET(req:NextRequest){
 const a=await actor();if(!a||!canReviewBiometricEvidence(a))return forbidden();
 const st=req.nextUrl.searchParams.get('status');const status=st&&['PENDING','APPROVED','REJECTED','NEEDS_CORRECTION'].includes(st)?st:'PENDING';
 const where:any={role:'CITIZEN',identityDocuments:{some:{reviewStatus:status}}};
 if(a.role!=='SUPER_ADMIN'){const scope=applicantBranchQuery(a);if(!scope)return forbidden();Object.assign(where,scope)}
 const users=await db.user.findMany({where,select:{id:true,fullName:true,username:true,applicantProfile:{select:{nationality:true}},requests:{select:{consulateId:true,service:{select:{departmentId:true}}}},identityDocuments:{select:{id:true,documentType:true,side:true,originalName:true,mimeType:true,size:true,scan:true,ocrStatus:true,extractedData:true,enhancedStoredName:true,ocrEngine:true,ocrProcessedAt:true,reviewStatus:true,reviewNote:true,uploadedAt:true},orderBy:{uploadedAt:'desc'}}},orderBy:{createdAt:'asc'},take:300});
 const scoped=users.filter(u=>canAccessApplicantBiometricEvidence(a,u)).slice(0,100);
 return NextResponse.json(scoped.map(u=>{const n=normalizeNationality(u.applicantProfile?.nationality);return{id:u.id,fullName:u.fullName,username:u.username,nationality:n,requirements:requirementsFor(n),missing:missingRequirements(n,u.identityDocuments).map(m=>m.id),documents:u.identityDocuments.map(({extractedData,enhancedStoredName,...d}:any)=>({...d,hasEnhanced:!!enhancedStoredName,ocr:staffOcrSummary(extractedData)}))}}))}
/** تأیید / رد / درخواست اصلاح یک مدرک. تصمیم و کارمند در خود مدرک و در Audit ثبت می‌شود. */
export async function PATCH(req:NextRequest){
 const a=await actor();if(!a||!canReviewBiometricEvidence(a))return forbidden();
 const b=await req.json().catch(()=>null);if(!b||typeof b.documentId!=='string'||b.documentId.length>64)return NextResponse.json({error:'اطلاعات بررسی معتبر نیست.'},{status:400});
 const v=validateReview(b.decision,b.note);if(!v.ok)return NextResponse.json({error:v.error},{status:400});
 const doc=await db.applicantIdentityDocument.findUnique({where:{id:b.documentId},select:{id:true,userId:true,scan:true,user:{select:{requests:{select:{consulateId:true,service:{select:{departmentId:true}}}}}}}});if(!doc||!canAccessApplicantBiometricEvidence(a,doc.user))return NextResponse.json({error:'مدرک یافت نشد یا خارج از دسترسی شعبه است.'},{status:404});
 // در Production فقط CLEAN قابل تأیید است؛ در محیط توسعه NOT_SCANNED برای دادهٔ آزمایشی قابل قبول می‌ماند. INFECTED/ERROR همیشه رد می‌شوند.
 if(v.decision==='APPROVED'&&!canApproveScannedFile(doc.scan,process.env.NODE_ENV,process.env.REQUIRE_AV))return NextResponse.json({error:'برای تأیید مدرک، نتیجهٔ CLEAN آنتی‌ویروس الزامی است؛ بارگذاری مجدد پس از اسکن لازم است.'},{status:409});
 const out=await db.$transaction(async(tx)=>{
  await lockApplicantReview(tx,doc.userId);
  const user=await tx.user.findUnique({where:{id:doc.userId},select:{requests:{select:{consulateId:true,service:{select:{departmentId:true}}}}}});
  if(!user||!canAccessApplicantBiometricEvidence(a,user))return false;
  await tx.applicantIdentityDocument.update({where:{id:doc.id},data:{reviewStatus:v.decision,reviewNote:v.note||null,reviewedAt:new Date(),reviewedById:a.id}});
  await writeAuditTx(tx,a.id,'OWN_ID_DOCUMENT_REVIEWED',doc.id,v.decision);
  return true;
 });
 if(!out)return NextResponse.json({error:'مدرک یافت نشد یا خارج از دسترسی شعبه است.'},{status:404});
 return NextResponse.json({ok:true})}
