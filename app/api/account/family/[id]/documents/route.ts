import {NextRequest,NextResponse} from 'next/server';
import {sealField,openField,idHash,dupWhere,CTX} from '@/lib/field-crypto';
import {db} from '@/lib/db';
import {requireRole,audit} from '@/lib/auth';import {requireAfghanCitizen} from '@/lib/portal-guard';
import {saveEncrypted,sha,removeStored} from '@/lib/docs';import {prepareUpload} from '@/lib/upload-guard';import {UPLOAD_LIMITS} from '@/lib/upload-policy-core';
import {clientIp} from '@/lib/ratelimit';import {rateLimitShared} from '@/lib/ratelimit-shared';import {recordSecurityEvent} from '@/lib/security-events';import {extractIdentityText} from '@/lib/identity/ocr';import {createWithinCap} from '@/lib/capped-create';import {isSerializationConflict} from '@/lib/tx-retry';import {lockFamilyMemberReview} from '@/lib/family-access-core';
export const runtime='nodejs';
const TYPES=['TAZKIRA','PASSPORT','AMAYESH','ASYLUM_CARD','IRAN_NATIONAL_ID'] as const;
const fail=(error:string,status=400)=>NextResponse.json({error},{status});
async function owned(id:string,userId:string){return db.familyMember.findFirst({where:{id,guardianId:userId},select:{id:true,fullName:true,fatherName:true,dateOfBirth:true,identityDocumentType:true,identityDocumentNumber:true}})}
export async function GET(_:NextRequest,{params}:{params:Promise<{id:string}>}){const {id}=await params;
 const s=await requireAfghanCitizen();if(!s)return fail('ابتدا وارد شوید.',401);
 const member=await owned(id,s.id);if(!member)return fail('عضو خانواده یافت نشد.',404);
 const docs=await db.familyIdentityDocument.findMany({where:{familyMemberId:member.id},select:{id:true,documentType:true,side:true,originalName:true,mimeType:true,size:true,scan:true,reviewStatus:true,reviewNote:true,ocrStatus:true,numberMatch:true,nameMatch:true,fatherNameMatch:true,birthDateMatch:true,uploadedAt:true,reviewedAt:true},orderBy:{uploadedAt:'desc'}});
 return NextResponse.json({documents:docs});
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
 if(await db.familyIdentityDocument.count({where:{familyMemberId:member.id}})>=UPLOAD_LIMITS.maxDocsPerMember)return fail('سقف تعداد مدارک این عضو پر شده است.',409);
 const up=await prepareUpload(file);if(!up.ok){await recordSecurityEvent('ACCESS_DENIED',{req,userId:s.id,path:'/api/account/family/documents',detail:'upload-rejected:'+up.status});return fail(up.error,up.status)}
 const bytes=up.bytes;const kind={mime:up.mime};
 const digest=sha(bytes);const existing=await db.familyIdentityDocument.findFirst({where:{familyMemberId:member.id,sha256:digest},select:{id:true}});if(existing)return fail('این فایل قبلاً برای همین عضو بارگذاری شده است.',409);
 let storedName='';try{storedName=await saveEncrypted(bytes);const scanResult=up.scan;
  const ocr=await extractIdentityText(bytes,kind.mime,type);
  const norm=(v:string)=>v.normalize('NFKC').replace(/[يى]/g,'ی').replace(/[ك]/g,'ک').replace(/[\s\-_/.,،؛:]/g,'').replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-0x06F0)).replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-0x0660)).toLocaleLowerCase();
  const numberMatch=ocr.data.documentNumber?norm(ocr.data.documentNumber)===norm(openField(member.identityDocumentNumber,CTX.familyId)):null;
  const nameMatch=ocr.data.fullName?norm(ocr.data.fullName)===norm(member.fullName):null;
  const fatherNameMatch=ocr.data.fatherName&&member.fatherName?norm(ocr.data.fatherName)===norm(member.fatherName):null;
  const birthDateMatch=ocr.data.birthDate&&member.dateOfBirth?norm(ocr.data.birthDate)===norm(member.dateOfBirth):null;
  const made=await createWithinCap(
   db as any,
   (tx:any)=>tx.familyIdentityDocument.count({where:{familyMemberId:member.id}}),
   async(tx:any)=>{
    const doc=await tx.familyIdentityDocument.create({data:{familyMemberId:member.id,documentType:type,side,originalName:file.name.slice(0,180),storedName,mimeType:kind.mime,size:bytes.length,sha256:digest,scan:scanResult,ocrStatus:ocr.status,extractedData:JSON.stringify(ocr.data),numberMatch,nameMatch,fatherNameMatch,birthDateMatch}});
    // درج مدرک و بازنشانی وضعیت بررسی در همان تراکنش انجام می‌شوند.
    await tx.familyMember.update({where:{id:member.id},data:{documentStatus:'PENDING'}});
    return doc;
   },
   UPLOAD_LIMITS.maxDocsPerMember,
   (tx:any)=>lockFamilyMemberReview(tx,member.id,s.id),
  );
  if(!made.ok){await removeStored(storedName);storedName='';return fail('سقف تعداد مدارک این عضو پر شده است.',409)}
  const doc:any=made.value;
  await audit(s.id,'FAMILY_ID_DOCUMENT_UPLOADED',doc.id,`${type}:${side}`);
  return NextResponse.json({ok:true,document:{id:doc.id,documentType:doc.documentType,side:doc.side,reviewStatus:doc.reviewStatus,scan:doc.scan,ocrStatus:doc.ocrStatus,numberMatch:doc.numberMatch,nameMatch:doc.nameMatch,fatherNameMatch:doc.fatherNameMatch,birthDateMatch:doc.birthDateMatch,extractedData:ocr.data}},{status:201});
 }catch(e){if(storedName)await removeStored(storedName);if(isSerializationConflict(e))return fail('تعارض هم‌زمان در ثبت مدرک؛ لطفاً دوباره تلاش کنید.',409);return fail('ذخیره امن مدرک انجام نشد. تنظیمات رمزنگاری فایل‌ها را بررسی کنید.',500)}
}
