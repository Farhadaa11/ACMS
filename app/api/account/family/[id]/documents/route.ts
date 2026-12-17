import {NextRequest,NextResponse} from 'next/server';
import {sealField,openField,idHash,dupWhere,CTX} from '@/lib/field-crypto';
import {db} from '@/lib/db';
import {requireRole,audit} from '@/lib/auth';import {requireAfghanCitizen} from '@/lib/portal-guard';
import {saveEncrypted,sha,removeStored} from '@/lib/docs';import {prepareUpload} from '@/lib/upload-guard';import {UPLOAD_LIMITS} from '@/lib/upload-policy-core';
import {clientIp} from '@/lib/ratelimit';import {rateLimitShared} from '@/lib/ratelimit-shared';import {recordSecurityEvent} from '@/lib/security-events';import {extractIdentityText} from '@/lib/identity/ocr';import {saveEnhanced,buildIdentityComparisons,matchesFromComparisons,citizenOcrSummary,registrationCheckStatus} from '@/lib/identity/ocr-persist';import {comparisonToBoolean} from '@/lib/identity/document-compare';import {createWithinCap} from '@/lib/capped-create';import {isSerializationConflict} from '@/lib/tx-retry';import {lockFamilyMemberReview} from '@/lib/family-access-core';
export const runtime='nodejs';
const TYPES=['TAZKIRA','PASSPORT','AMAYESH','ASYLUM_CARD','IRAN_NATIONAL_ID'] as const;
const fail=(error:string,status=400)=>NextResponse.json({error},{status});
async function owned(id:string,userId:string){return db.familyMember.findFirst({where:{id,guardianId:userId},select:{id:true,fullName:true,fatherName:true,dateOfBirth:true,identityDocumentType:true,identityDocumentNumber:true}})}
export async function GET(_:NextRequest,{params}:{params:Promise<{id:string}>}){const {id}=await params;
 const s=await requireAfghanCitizen();if(!s)return fail('ابتدا وارد شوید.',401);
 const member=await owned(id,s.id);if(!member)return fail('عضو خانواده یافت نشد.',404);
 const docs=await db.familyIdentityDocument.findMany({where:{familyMemberId:member.id},select:{id:true,documentType:true,side:true,originalName:true,mimeType:true,size:true,scan:true,reviewStatus:true,reviewNote:true,ocrStatus:true,numberMatch:true,nameMatch:true,fatherNameMatch:true,birthDateMatch:true,extractedData:true,enhancedStoredName:true,ocrEngine:true,ocrProcessedAt:true,uploadedAt:true,reviewedAt:true},orderBy:{uploadedAt:'desc'}});
 return NextResponse.json({documents:docs.map(({extractedData,enhancedStoredName,...d})=>({...d,hasEnhanced:!!enhancedStoredName,ocrSummary:citizenOcrSummary(extractedData)}))});
}
export async function POST(req:NextRequest,{params}:{params:Promise<{id:string}>}){const {id}=await params;
 const s=await requireAfghanCitizen();if(!s)return fail('ابتدا وارد شوید.',401);
 const rl=await rateLimitShared('family-doc:'+s.id+':'+clientIp(req),20,10*60_000);if(!rl.ok){await recordSecurityEvent('RATE_LIMITED',{req,userId:s.id,path:'/api/account/family/documents',detail:'upload'});return NextResponse.json({error:'تعداد بارگذاری بیش از حد مجاز است.'},{status:429,headers:{'retry-after':String(rl.retryAfter)}})}
 const member=await owned(id,s.id);if(!member)return fail('عضو خانواده یافت نشد.',404);
 const form=await req.formData().catch(()=>null);if(!form)return fail('فرم بارگذاری معتبر نیست.');
 const type=String(form.get('documentType')||'');const side=String(form.get('side')||'FRONT');const file=form.get('file');
 if(!TYPES.includes(type as any))return fail('نوع مدرک معتبر نیست.');
 if(!['FRONT','BACK','VISA_PAGE'].includes(side))return fail('سمت مدرک معتبر نیست.');
 if(!(file instanceof File))return fail('فایل انتخاب نشده است.');
  const priorDocCount=await db.familyIdentityDocument.count({where:{familyMemberId:member.id}});
  if(priorDocCount>=UPLOAD_LIMITS.maxDocsPerMember)return fail('سقف تعداد مدارک این عضو پر شده است.',409);
 const up=await prepareUpload(file);if(!up.ok){await recordSecurityEvent('ACCESS_DENIED',{req,userId:s.id,path:'/api/account/family/documents',detail:'upload-rejected:'+up.status});return fail(up.error,up.status)}
 const bytes=up.bytes;const kind={mime:up.mime};
 const digest=sha(bytes);const existing=await db.familyIdentityDocument.findFirst({where:{familyMemberId:member.id,sha256:digest},select:{id:true}});if(existing)return fail('این فایل قبلاً برای همین عضو بارگذاری شده است.',409);
 let storedName='';let enhancedName:string|null=null;try{storedName=await saveEncrypted(bytes);const scanResult=up.scan;
  const ocr=await extractIdentityText(bytes,kind.mime,type);
  enhancedName=await saveEnhanced(ocr.enhanced);
   const enteredNo=openField(member.identityDocumentNumber,CTX.familyId);
   const performRegistrationCheck=priorDocCount===0;
   const comparisons=performRegistrationCheck?buildIdentityComparisons(ocr.fields,{fullName:member.fullName,fatherName:member.fatherName,documentNumber:enteredNo||null,birthDate:member.dateOfBirth||null}):[];
   const byField=(f:string)=>comparisonToBoolean(comparisons.find(c=>c.field===f));
   const numberMatch=performRegistrationCheck?byField('documentNumber'):null;
   const nameMatch=performRegistrationCheck?byField('fullName'):null;
   const fatherNameMatch=performRegistrationCheck?byField('fatherName'):null;
   const birthDateMatch=performRegistrationCheck?byField('birthDate'):null;
   const matches=performRegistrationCheck?matchesFromComparisons(comparisons):{};
   const checkStatus=performRegistrationCheck?registrationCheckStatus(comparisons):null;
  const ocrEngine=ocr.engine?`${ocr.engine}@${ocr.engineVersion||'unknown'}`:null;
  const ocrProcessedAt=ocr.engineVersion&&ocr.engineVersion!=='unknown'?new Date():null;
   const extractedV2={...(ocr.data||{}),...matches,_v:2,fields:ocr.fields||[],comparisons,registrationCheck:performRegistrationCheck?'performed':'skipped-existing-profile',readability:ocr.readability,classification:ocr.classification,engine:ocr.engine,engineVersion:ocr.engineVersion,ocrLang:ocr.ocrLang,quality:ocr.quality};
   const skippedExtractedV2={...(ocr.data||{}),_v:2,fields:ocr.fields||[],comparisons:[],registrationCheck:'skipped-existing-profile',readability:ocr.readability,classification:ocr.classification,engine:ocr.engine,engineVersion:ocr.engineVersion,ocrLang:ocr.ocrLang,quality:ocr.quality};
   let familyRegistrationCheckPerformed=false;
   const made=await createWithinCap(
   db as any,
   (tx:any)=>tx.familyIdentityDocument.count({where:{familyMemberId:member.id}}),
    async(tx:any)=>{
     const stillFirst=performRegistrationCheck&&(await tx.familyIdentityDocument.count({where:{familyMemberId:member.id}}))===0;
     familyRegistrationCheckPerformed=stillFirst;
     const doc=await tx.familyIdentityDocument.create({data:{familyMemberId:member.id,documentType:type,side,originalName:file.name.slice(0,180),storedName,mimeType:kind.mime,size:bytes.length,sha256:digest,scan:scanResult,ocrStatus:ocr.status,extractedData:JSON.stringify(stillFirst?extractedV2:skippedExtractedV2),enhancedStoredName:enhancedName,ocrEngine,ocrProcessedAt,numberMatch:stillFirst?numberMatch:null,nameMatch:stillFirst?nameMatch:null,fatherNameMatch:stillFirst?fatherNameMatch:null,birthDateMatch:stillFirst?birthDateMatch:null}});
    // درج مدرک و بازنشانی وضعیت بررسی در همان تراکنش انجام می‌شوند.
    await tx.familyMember.update({where:{id:member.id},data:{documentStatus:'PENDING'}});
    return doc;
   },
   UPLOAD_LIMITS.maxDocsPerMember,
   (tx:any)=>lockFamilyMemberReview(tx,member.id,s.id),
  );
  if(!made.ok){await removeStored(storedName);if(enhancedName)await removeStored(enhancedName);storedName='';enhancedName=null;return fail('سقف تعداد مدارک این عضو پر شده است.',409)}
   const doc:any=made.value;
   if(familyRegistrationCheckPerformed&&checkStatus)await audit(s.id,'REGISTRATION_IDENTITY_OCR_CHECK',doc.id,`${type}:${side}:family:${checkStatus}`);
   await audit(s.id,'FAMILY_ID_DOCUMENT_UPLOADED',doc.id,`${type}:${side}:${ocr.status}${familyRegistrationCheckPerformed?':registration-check':':registration-check-skipped'}`);
   return NextResponse.json({ok:true,document:{id:doc.id,documentType:doc.documentType,side:doc.side,reviewStatus:doc.reviewStatus,scan:doc.scan,ocrStatus:doc.ocrStatus,numberMatch:doc.numberMatch,nameMatch:doc.nameMatch,fatherNameMatch:doc.fatherNameMatch,birthDateMatch:doc.birthDateMatch,registrationCheck:familyRegistrationCheckPerformed?'performed':'skipped-existing-profile',registrationCheckStatus:familyRegistrationCheckPerformed?checkStatus:null,extractedData:ocr.data,comparisons:(familyRegistrationCheckPerformed?comparisons:[]).map(c=>({field:c.field,labelFa:c.labelFa,result:c.result,explanationFa:c.explanationFa,recommendationFa:c.recommendationFa})),readability:ocr.readability,hasEnhanced:!!enhancedName}},{status:201});
 }catch(e){if(storedName)await removeStored(storedName);if(enhancedName)await removeStored(enhancedName);if(isSerializationConflict(e))return fail('تعارض هم‌زمان در ثبت مدرک؛ لطفاً دوباره تلاش کنید.',409);return fail('ذخیره امن مدرک انجام نشد. تنظیمات رمزنگاری فایل‌ها را بررسی کنید.',500)}
}
