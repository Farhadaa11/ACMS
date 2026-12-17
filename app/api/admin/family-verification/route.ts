import {NextRequest,NextResponse} from 'next/server';
import {sealField,openField,idHash,dupWhere,CTX} from '@/lib/field-crypto';
import {z} from 'zod';import {db} from '@/lib/db';import {writeAuditTx} from '@/lib/auth';import {actor,forbidden} from '@/lib/guard';import {canAccessFamilyMember,familyMemberBranchQuery,lockFamilyMemberReview} from '@/lib/family-access-core';import {canApproveScannedFile} from '@/lib/upload-policy-core';
import {staffOcrSummary} from '@/lib/identity/ocr-persist';
export const dynamic='force-dynamic';
const canReview=(u:any)=>!!u&&(u.role==='SUPER_ADMIN'||(u.role==='CONSULAR_ADMIN'&&u.permissions.includes('case.review')));
const no=()=>forbidden();
export async function GET(req:NextRequest){
 const u=await actor();if(!u||!canReview(u))return no();
 const status=req.nextUrl.searchParams.get('status');
 const branchWhere=familyMemberBranchQuery(u);if(!branchWhere)return no();
 const rows=await db.familyMember.findMany({where:{...branchWhere,...(status?{OR:[{faceStatus:status},{documentStatus:status}]}:{OR:[{faceStatus:{in:['MATCHED','MANUAL_REVIEW','PENDING']}},{documentStatus:{in:['PENDING','NEEDS_CORRECTION']}}]})},select:{id:true,fullName:true,fatherName:true,relationship:true,dateOfBirth:true,gender:true,identityDocumentType:true,identityDocumentNumber:true,faceStatus:true,documentStatus:true,faceVerifiedAt:true,faceReviewNote:true,photoStoredName:true,descriptorEnc:true,guardian:{select:{fullName:true,username:true,requests:{select:{consulateId:true,service:{select:{departmentId:true}}}}}},identityDocuments:{select:{id:true,documentType:true,side:true,originalName:true,mimeType:true,size:true,scan:true,ocrStatus:true,extractedData:true,enhancedStoredName:true,ocrEngine:true,ocrProcessedAt:true,numberMatch:true,nameMatch:true,fatherNameMatch:true,birthDateMatch:true,reviewStatus:true,reviewNote:true,uploadedAt:true},orderBy:{uploadedAt:'desc'}}},orderBy:{updatedAt:'asc'},take:500});
 const scoped=rows.filter(r=>canAccessFamilyMember(u,r));
 return NextResponse.json(scoped.map(({descriptorEnc,photoStoredName,guardian,...r})=>({...r,guardian:{fullName:guardian.fullName,username:guardian.username},identityDocumentNumber:openField(r.identityDocumentNumber,CTX.familyId),hasFacePhoto:!!photoStoredName,hasFaceTemplate:!!descriptorEnc,identityDocuments:r.identityDocuments.map(({extractedData,enhancedStoredName,...d}:any)=>({...d,hasEnhanced:!!enhancedStoredName,ocr:staffOcrSummary(extractedData)}))})));
}
const body=z.object({memberId:z.string().min(5),documentId:z.string().optional(),decision:z.enum(['APPROVED','REJECTED','NEEDS_CORRECTION','FACE_APPROVED','FACE_REJECTED','FACE_MANUAL_REVIEW']),note:z.string().trim().max(500).optional().default('')});
export async function PATCH(req:NextRequest){
 const u=await actor();if(!u||!canReview(u))return no();
 const p=body.safeParse(await req.json().catch(()=>null));if(!p.success)return NextResponse.json({error:'اطلاعات بررسی معتبر نیست.'},{status:400});
 const {memberId,documentId,decision,note}=p.data;if(['REJECTED','NEEDS_CORRECTION','FACE_REJECTED','FACE_MANUAL_REVIEW'].includes(decision)&&note.length<5)return NextResponse.json({error:'برای رد یا درخواست اصلاح، توضیح حداقل ۵ حرفی الزامی است.'},{status:400});
 const member=await db.familyMember.findUnique({where:{id:memberId},select:{id:true,guardianId:true,identityDocumentType:true,faceStatus:true,documentStatus:true,photoStoredName:true,biometricConsentAt:true,guardian:{select:{requests:{select:{consulateId:true,service:{select:{departmentId:true}}}}}}}});if(!member||!canAccessFamilyMember(u,member))return NextResponse.json({error:'عضو خانواده یافت نشد یا خارج از دسترسی شعبه است.'},{status:404});
 if(['APPROVED','REJECTED','NEEDS_CORRECTION'].includes(decision)){
  if(!documentId)return NextResponse.json({error:'شناسه مدرک الزامی است.'},{status:400});
  const result=await db.$transaction(async(tx)=>{
   await lockFamilyMemberReview(tx,memberId,member.guardianId);
   const current=await tx.familyMember.findUnique({where:{id:memberId},select:{identityDocumentType:true,guardian:{select:{requests:{select:{consulateId:true,service:{select:{departmentId:true}}}}}}}});
   if(!current||!canAccessFamilyMember(u,current))return{outOfScope:true};
   const doc=await tx.familyIdentityDocument.findFirst({where:{id:documentId,familyMemberId:memberId}});if(!doc)return{missing:true};
   if(decision==='APPROVED'&&!canApproveScannedFile(doc.scan,process.env.NODE_ENV,process.env.REQUIRE_AV))return{scanBlocked:true};
   await tx.familyIdentityDocument.update({where:{id:doc.id},data:{reviewStatus:decision,reviewNote:note||null,reviewedAt:new Date(),reviewedById:u.id}});
   const all=await tx.familyIdentityDocument.findMany({where:{familyMemberId:memberId},select:{documentType:true,side:true,reviewStatus:true,uploadedAt:true},orderBy:{uploadedAt:'desc'}});
   const required=current.identityDocumentType==='IRAN_NATIONAL_ID'?['PASSPORT','IRAN_NATIONAL_ID']:[current.identityDocumentType];
   const latestByType=new Map<string,typeof all[number]>();for(const row of all){if(!latestByType.has(row.documentType)&&row.side==='FRONT')latestByType.set(row.documentType,row)}
   const requiredRows=required.map(t=>latestByType.get(t));
   const next=requiredRows.length>0&&requiredRows.every(x=>x?.reviewStatus==='APPROVED')?'APPROVED':requiredRows.some(x=>x?.reviewStatus==='REJECTED')?'REJECTED':requiredRows.some(x=>x?.reviewStatus==='NEEDS_CORRECTION')?'NEEDS_CORRECTION':'PENDING';
   await tx.familyMember.update({where:{id:memberId},data:{documentStatus:next}});
   await writeAuditTx(tx,u.id,'FAMILY_DOCUMENT_REVIEWED',doc.id,decision+':'+note);
   return{ok:true};
  });
  if('outOfScope'in result)return NextResponse.json({error:'عضو خانواده خارج از دسترسی شعبه است.'},{status:404});
  if('missing'in result)return NextResponse.json({error:'مدرک یافت نشد.'},{status:404});
  if('scanBlocked'in result)return NextResponse.json({error:'برای تأیید مدرک، نتیجهٔ CLEAN آنتی‌ویروس الزامی است.'},{status:409});
 }else{
  if(decision==='FACE_APPROVED'&&(member.faceStatus!=='MATCHED'||member.documentStatus!=='APPROVED'||!member.photoStoredName||!member.biometricConsentAt))return NextResponse.json({error:'تأیید نهایی چهره فقط پس از تطبیق موفق، تأیید مدارک و ثبت رضایت امکان‌پذیر است.'},{status:409});
  try{await db.$transaction(async(tx)=>{
   await lockFamilyMemberReview(tx,memberId,member.guardianId);
   const current=await tx.familyMember.findUnique({where:{id:memberId},select:{faceStatus:true,documentStatus:true,photoStoredName:true,biometricConsentAt:true,guardian:{select:{requests:{select:{consulateId:true,service:{select:{departmentId:true}}}}}}}});
   if(!current||!canAccessFamilyMember(u,current))throw new Error('FAMILY_MEMBER_OUT_OF_SCOPE');
   if(decision==='FACE_APPROVED'&&(current.faceStatus!=='MATCHED'||current.documentStatus!=='APPROVED'||!current.photoStoredName||!current.biometricConsentAt))throw new Error('FAMILY_FACE_PRECONDITIONS_CHANGED');
   await tx.familyMember.update({where:{id:memberId},data:{faceStatus:decision==='FACE_APPROVED'?'VERIFIED':decision==='FACE_MANUAL_REVIEW'?'MANUAL_REVIEW':'REJECTED',faceReviewNote:note||null}});
   await writeAuditTx(tx,u.id,'FAMILY_FACE_REVIEWED',memberId,decision+':'+note);
  });}catch(error){if(error instanceof Error&&error.message==='FAMILY_MEMBER_OUT_OF_SCOPE')return NextResponse.json({error:'عضو خانواده خارج از دسترسی شعبه است.'},{status:404});if(error instanceof Error&&error.message==='FAMILY_FACE_PRECONDITIONS_CHANGED')return NextResponse.json({error:'وضعیت مدارک یا تطبیق چهره هم‌زمان تغییر کرده است؛ صفحه را تازه‌سازی کنید.'},{status:409});throw error;}
 }
 return NextResponse.json({ok:true});
}
