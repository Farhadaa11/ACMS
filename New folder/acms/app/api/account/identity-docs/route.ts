import {NextRequest,NextResponse} from 'next/server';
import {db} from '@/lib/db';import {getSession,audit} from '@/lib/auth';import {nationalityOf} from '@/lib/portal-guard';
import {saveEncrypted,sha,removeStored} from '@/lib/docs';import {prepareUpload} from '@/lib/upload-guard';
import {rateLimitShared} from '@/lib/ratelimit-shared';import {clientIp} from '@/lib/ratelimit';import {recordSecurityEvent} from '@/lib/security-events';
import {extractIdentityText} from '@/lib/identity/ocr';import {createWithinCap} from '@/lib/capped-create';import {isSerializationConflict} from '@/lib/tx-retry';
import {requirementsFor,allowedOwnDocs,ownDocAllowed,missingRequirements,OWN_DOC_FA,OWN_DOC_LIMITS} from '@/lib/required-docs-core';
import {openField,CTX} from '@/lib/field-crypto';
export const runtime='nodejs';export const dynamic='force-dynamic';
const fail=(error:string,status=400)=>NextResponse.json({error},{status});
const SELECT={id:true,documentType:true,side:true,originalName:true,mimeType:true,size:true,scan:true,reviewStatus:true,reviewNote:true,ocrStatus:true,extractedData:true,uploadedAt:true} as const;
/** مدارک خود شهروند. نوع مجاز و الزام‌ها همیشه از تابعیت ذخیره‌شده در دیتابیس می‌آید (افغان و غیرافغان فقط مدارک خودشان را می‌بینند). */
export async function GET(){
 const s=await getSession();if(!s||s.role!=='CITIZEN')return fail('ابتدا وارد شوید.',401);
 const n=await nationalityOf(s.id);
 const docs=await db.applicantIdentityDocument.findMany({where:{userId:s.id},select:SELECT,orderBy:{uploadedAt:'desc'}});
 return NextResponse.json({nationality:n,requirements:requirementsFor(n),allowed:allowedOwnDocs(n).map(t=>({type:t,label:OWN_DOC_FA[t]})),missing:missingRequirements(n,docs),documents:docs.map(({extractedData,...d})=>{let x:any={};try{x=JSON.parse(extractedData||'{}')}catch{};const matches:any={};for(const k of ['nameMatch','fatherNameMatch','numberMatch','birthDateMatch'])if(typeof x[k]==='boolean')matches[k]=x[k];return{...d,matches}})})}
export async function POST(req:NextRequest){
 const s=await getSession();if(!s||s.role!=='CITIZEN')return fail('ابتدا وارد شوید.',401);
 const rl=await rateLimitShared('own-doc:'+s.id+':'+clientIp(req),20,10*60_000);
 if(!rl.ok){await recordSecurityEvent('RATE_LIMITED',{req,userId:s.id,path:'/api/account/identity-docs',detail:'upload'});return NextResponse.json({error:'تعداد بارگذاری بیش از حد مجاز است.'},{status:429,headers:{'retry-after':String(rl.retryAfter)}})}
 const n=await nationalityOf(s.id);if(!n)return fail('ابتدا تابعیت را در پروفایل خود تکمیل کنید.',409);
 const form=await req.formData().catch(()=>null);if(!form)return fail('فرم بارگذاری معتبر نیست.');
 const type=String(form.get('documentType')||'');const side=String(form.get('side')||'FRONT');const file=form.get('file');
 if(!ownDocAllowed(n,type))return fail('این مدرک برای تابعیت شما لازم نیست یا مجاز نیست.');
 if(!['FRONT','BACK','VISA_PAGE'].includes(side))return fail('سمت مدرک معتبر نیست.');
 if(!(file instanceof File))return fail('فایل انتخاب نشده است.');
 if(await db.applicantIdentityDocument.count({where:{userId:s.id}})>=OWN_DOC_LIMITS.maxDocs)return fail('سقف تعداد مدارک شما پر شده است.',409);
 const up=await prepareUpload(file);if(!up.ok){await recordSecurityEvent('ACCESS_DENIED',{req,userId:s.id,path:'/api/account/identity-docs',detail:'upload-rejected:'+up.status});return fail(up.error,up.status)}
 const digest=sha(up.bytes);if(await db.applicantIdentityDocument.findFirst({where:{userId:s.id,sha256:digest},select:{id:true}}))return fail('این فایل قبلاً بارگذاری شده است.',409);
 let storedName='';
 try{storedName=await saveEncrypted(up.bytes);const ocr=await extractIdentityText(up.bytes,up.mime,type);
  const profile=await db.applicantProfile.findUnique({where:{userId:s.id},select:{fatherName:true,dateOfBirth:true,identityDocumentNumber:true}});
  const citizen=await db.user.findUnique({where:{id:s.id},select:{fullName:true}});
  const norm=(v:string)=>v.normalize('NFKC').toLocaleLowerCase('fa').replace(/[يى]/g,'ی').replace(/ك/g,'ک').replace(/[\s\-_/.,،؛:]/g,'').replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-0x06F0)).replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-0x0660));
  const extracted=ocr.data||{};const enteredNo=profile?.identityDocumentNumber?openField(profile.identityDocumentNumber,CTX.profileId):'';const matches:any={};
  if(extracted.fullName&&citizen?.fullName)matches.nameMatch=norm(extracted.fullName)===norm(citizen.fullName);
  if(extracted.fatherName&&profile?.fatherName)matches.fatherNameMatch=norm(extracted.fatherName)===norm(profile.fatherName);
  if(extracted.documentNumber&&enteredNo)matches.numberMatch=norm(extracted.documentNumber)===norm(enteredNo);
  if(extracted.birthDate&&profile?.dateOfBirth)matches.birthDateMatch=norm(extracted.birthDate)===norm(profile.dateOfBirth.toISOString().slice(0,10));
  const made=await createWithinCap(db as any,(tx:any)=>tx.applicantIdentityDocument.count({where:{userId:s.id}}),(tx:any)=>tx.applicantIdentityDocument.create({data:{userId:s.id,documentType:type,side,originalName:(file.name||'file').replace(/[\\/\0]/g,'_').slice(0,180),storedName,mimeType:up.mime,size:up.bytes.length,sha256:digest,scan:up.scan,ocrStatus:ocr.status,extractedData:JSON.stringify({...extracted,...matches})}}),OWN_DOC_LIMITS.maxDocs);
  if(!made.ok){await removeStored(storedName);storedName='';return fail('سقف تعداد مدارک شما پر شده است.',409)}
  const doc:any=made.value;
  await audit(s.id,'OWN_ID_DOCUMENT_UPLOADED',doc.id,`${type}:${side}`);
  return NextResponse.json({ok:true,document:{id:doc.id,documentType:doc.documentType,side:doc.side,reviewStatus:doc.reviewStatus,ocrStatus:doc.ocrStatus,matches}},{status:201})
 }catch(e){if(storedName)await removeStored(storedName);if(isSerializationConflict(e))return fail('تعارض هم‌زمان در ثبت مدرک؛ لطفاً دوباره تلاش کنید.',409);return fail('ذخیره امن مدرک انجام نشد. تنظیمات رمزنگاری فایل‌ها را بررسی کنید.',500)}}
