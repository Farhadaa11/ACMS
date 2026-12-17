import {checkServiceRules} from '@/lib/consular-units-core';import {NextRequest,NextResponse} from 'next/server'; import {db} from '@/lib/db'; import {z} from 'zod';import {getSession} from '@/lib/auth';import {parseFields,cleanData,COMMON_ID_FIELDS,faDigits} from '@/lib/forms';import {enqueueEvent} from '@/lib/notifications/service';import {clientIp} from '@/lib/ratelimit';import {rateLimitShared} from '@/lib/ratelimit-shared';import {randomBytes} from 'crypto';import {attachLatestSnapshotToRequest} from '@/lib/face/snapshot-store';import {serviceAllowed,normalizeNationality,audienceOf} from '@/lib/portal-core';import {docsGate,docsGateApplies} from '@/lib/required-docs-core';import {routeForApplicant,submittedMessage} from '@/lib/routing';import {audit} from '@/lib/auth';import {recordSecurityEvent} from '@/lib/security-events';import {IDENTITY_PENDING_MESSAGE} from '@/lib/face-review-core';import {lockApplicantReview} from '@/lib/family-access-core';
import {sealField,openField,idHash,dupWhere,CTX} from '@/lib/field-crypto';
import {videoGateActive,checkVerificationVideoGate} from '@/lib/identity/video-gate';
import {effectiveActive,citizenUnavailableMessage,consulateEligibleForService,resolveProcessing} from '@/lib/service-availability-core';
const schema=z.object({serviceId:z.string().min(5),applicantName:z.string().max(120).optional(),phone:z.string().max(24).optional(),nationalId:z.string().max(40).optional(),notes:z.string().max(1000).optional(),formData:z.record(z.string(), z.string()).optional(),consulateId:z.string().optional()});
const bad=(error:string,errors?:Record<string,string>)=>NextResponse.json({error,errors},{status:400});
type ExistingSubmission={id:string;trackingCode:string;serviceId:string;notes:string|null;formData:string;identityReview:string};
const canonicalFormData=(data:Record<string,unknown>)=>JSON.stringify(Object.fromEntries(Object.keys(data).sort().map(key=>[key,data[key]])));
const duplicateResponse=(existing:ExistingSubmission,d:{serviceId:string;notes?:string},formData:Record<string,unknown>,fee:number)=>{
 let saved:Record<string,unknown>;
 try{saved=JSON.parse(existing.formData)}catch{saved={}}
 if(existing.serviceId!==d.serviceId||existing.notes!==(d.notes??null)||canonicalFormData(saved)!==canonicalFormData(formData))
  return NextResponse.json({error:'این کلید ثبت قبلاً برای اطلاعات دیگری استفاده شده است.',code:'IDEMPOTENCY_KEY_REUSED'},{status:409});
 return NextResponse.json({trackingCode:existing.trackingCode,requestId:existing.id,fee,identityReview:existing.identityReview},{status:200});
};
export async function POST(req:NextRequest){
 const rl=await rateLimitShared('request:'+clientIp(req),10,10*60_000);if(!rl.ok)return NextResponse.json({error:'درخواست بیش از حد مجاز است. بعداً تلاش کنید.'},{status:429,headers:{'retry-after':String(rl.retryAfter)}});
 try{
 const idempotencyKey=req.headers.get('idempotency-key');
 if(!idempotencyKey||!/^[A-Za-z0-9_-]{16,128}$/.test(idempotencyKey))return NextResponse.json({error:'برای ثبت درخواست، کلید یکتای Idempotency-Key الزامی است.',code:'IDEMPOTENCY_KEY_REQUIRED'},{status:400});
 const p=schema.safeParse(await req.json().catch(()=>null));if(!p.success)return bad('اطلاعات فرم ناقص یا نامعتبر است.');const d=p.data;
 const ses=await getSession();
 // قانون تابعیت (سمت سرور): ثبت درخواست فقط با حساب شهروند؛ افغان ← خدمات افغانی، غیرافغان ← فقط ویزا. UI و پارامتر کلاینت در این تصمیم نقشی ندارند.
 if(!ses||ses.role!=='CITIZEN')return NextResponse.json({error:'برای ثبت درخواست ابتدا ثبت‌نام کنید و وارد شوید.'},{status:401});
 const service=await db.service.findUnique({where:{id:d.serviceId}});if(!service)return NextResponse.json({error:'خدمت انتخاب‌شده موجود نیست.'},{status:404});if(!effectiveActive(service)){await audit(ses.id,'SERVICE_UNAVAILABLE_SUBMIT',service.code).catch(()=>{});return NextResponse.json({error:citizenUnavailableMessage(service),code:'SERVICE_UNAVAILABLE'},{status:409})}
 const prof=await db.applicantProfile.findUnique({where:{userId:ses.id},select:{nationality:true,residenceCountry:true,residenceCity:true}});
 if(!serviceAllowed(service.code,normalizeNationality(prof?.nationality),service.audience)){await audit(ses.id,'SERVICE_DENIED_NATIONALITY',service.code).catch(()=>{});await recordSecurityEvent('ACCESS_DENIED',{req,ip:clientIp(req),userId:ses.id,path:'/api/requests',detail:'NATIONALITY:'+service.code});return NextResponse.json({error:'این خدمت برای تابعیت ثبت‌شدهٔ شما در دسترس نیست.'},{status:403})}
 // شرط مدارک هویتی تابعیت (افغان: یکی از تذکره/پاسپورت/آمایش؛ ایرانی: پاسپورت و کارت ملی؛ سایر: پاسپورت). سمت سرور؛ از UI قابل دور زدن نیست.
 {const nat=normalizeNationality(prof?.nationality);const idocs=await db.applicantIdentityDocument.findMany({where:{userId:ses.id},select:{documentType:true,reviewStatus:true}});
  const g=docsGate(nat,idocs,docsGateApplies(audienceOf(service.code,service.audience),process.env.REQUIRE_IDENTITY_DOCS==='1'));
  if(!g.ok){await audit(ses.id,'REQUEST_BLOCKED_MISSING_DOCS',service.code,g.missing.map(m=>m.id).join(',')).catch(()=>{});return NextResponse.json({error:g.message,missingDocs:g.missing.map(m=>m.id)},{status:409})}}
 // تثبیت هویت: شهروند واردشده نمی‌تواند هویت دیگری را وارد کند؛ مشخصات از پروفایل تأییدشدهٔ خودش (ثبت‌نام با عکس ۳×۴ و چهره) گرفته می‌شود.
 let name=(d.applicantName||'').trim(),phone=faDigits((d.phone||'').replace(/[\s\-()]/g,'')),idNo=faDigits((d.nationalId||'').trim()).toUpperCase();
 if(ses?.role==='CITIZEN'){const u=await db.user.findUnique({where:{id:ses.id},include:{applicantProfile:true}});
  if(!u?.applicantProfile)return bad('پروفایل هویتی شما کامل نیست؛ ابتدا ثبت‌نام را کامل کنید.');
  name=u.fullName;phone=u.phone||phone;idNo=openField(u.applicantProfile.identityDocumentNumber,CTX.profileId)}
 const ident=cleanData([{key:'applicantName',label:'نام و نام خانوادگی',type:'name',required:true},{key:'phone',label:'شماره تماس',type:'phone',required:true},{key:'nationalId',label:'شمارهٔ مدرک هویتی',type:'tazkira',required:true}],{applicantName:name,phone,nationalId:idNo});
 const passportLike=/^[A-Z]{1,2}[0-9]{6,9}$/.test(idNo);
 if(!ident.ok&&!(passportLike&&Object.keys(ident.errors).length===1&&ident.errors.nationalId))return bad(ident.error,ident.errors);
 const cd=cleanData(parseFields(service.formSchema),d.formData);if(!cd.ok)return bad(cd.error,cd.errors);
 const formData=cd.data as Record<string,unknown>;
 const prior=await db.consularRequest.findUnique({where:{userId_clientSubmissionId:{userId:ses.id,clientSubmissionId:idempotencyKey}},select:{id:true,trackingCode:true,serviceId:true,notes:true,formData:true,identityReview:true}});
 if(prior)return duplicateResponse(prior,d,formData,service.fee);
  // Stage 40: قوانین اختصاصی خدمات جدید (تذکره غیابی: خویشاوند درجه یک در افغانستان + وکالت؛ سند رفت‌وبرگشت: محرم برای زنان). سمت سرور.
  {const sr=checkServiceRules(service.code,cd.data as Record<string,unknown>);if(!sr.ok){await audit(ses.id,'REQUEST_BLOCKED_SERVICE_RULES',service.code).catch(()=>{});return NextResponse.json({error:sr.errors[0],errorsList:sr.errors},{status:400})}}
 // Smart Routing: خدمت + محل اقامت + حوزه + ظرفیت ← مرکز. انتخاب کلاینت (consulateId) نادیده گرفته می‌شود؛ فقط اگر مسیریابی نتیجه ندهد (دادهٔ حوزه/خدمت پیکربندی نشده) مرکز فعال پیش‌فرض به‌کار می‌رود و این موضوع در رویداد ثبت می‌شود.
 let selectedC:any=null;
 if(d.consulateId){const link=await db.consulateService.findUnique({where:{consulateId_serviceId:{consulateId:d.consulateId,serviceId:service.id}},select:{active:true}}).catch(()=>null);selectedC=await db.consulate.findFirst({where:{id:d.consulateId,active:true}});
  if(!selectedC||!consulateEligibleForService({consulateActive:true,linkActive:link?link.active:null})){await audit(ses.id,'CONSULATE_NOT_ELIGIBLE',service.code,d.consulateId).catch(()=>{});return NextResponse.json({error:'کنسولگری انتخاب‌شده برای این خدمت فعال نیست؛ کنسولگری دیگری انتخاب کنید.',code:'CONSULATE_NOT_ELIGIBLE'},{status:400})}}
 const rt=selectedC?null:await routeForApplicant(service.code,prof?.residenceCountry,prof?.residenceCity).catch(()=>null);
 let c=rt&&rt.ok?await db.consulate.findFirst({where:{id:rt.centerId,active:true}}):null;
 const routed=!!c;
 // ROUTING_FALLBACK=queue: بدون مرکز مناسب، پرونده به مرکز دلخواه نمی‌رود و در «صف تخصیص» (consulateId خالی؛ فقط مدیر کل می‌بیند) می‌ماند.
 const queue=process.env.ROUTING_FALLBACK==='queue';
 if(!c&&!queue&&!selectedC)c=await db.consulate.findFirst({where:{active:true},orderBy:{createdAt:'asc'}});
 const resolution=resolveProcessing({service,selectedConsulateId:selectedC?.id??null,routedConsulateId:selectedC?null:(c?.id??null)});
 if(!resolution.ok){await audit(ses.id,'SERVICE_ROUTING_NOT_CONFIGURED',service.code).catch(()=>{});return NextResponse.json({error:'مسیر پردازش این خدمت در سامانه پیکربندی نشده است؛ لطفاً با پشتیبانی تماس بگیرید.',code:'SERVICE_ROUTING_NOT_CONFIGURED'},{status:409})}
 let processingC:any=null;
 if(resolution.processingConsulateId){processingC=resolution.processingConsulateId===selectedC?.id?selectedC:resolution.processingConsulateId===c?.id?c:await db.consulate.findFirst({where:{id:resolution.processingConsulateId,active:true}})}
 if(resolution.centralized&&!processingC){await audit(ses.id,'SERVICE_ROUTING_NOT_CONFIGURED',service.code,'CENTRAL_INACTIVE').catch(()=>{});return NextResponse.json({error:'مرکز پردازش متمرکز این خدمت در حال حاضر فعال نیست؛ لطفاً بعداً تلاش کنید.',code:'SERVICE_ROUTING_NOT_CONFIGURED'},{status:409})}
 const routeMsg=resolution.source==='CENTRAL'?`درخواست از طریق ${selectedC?.name??'دفتر کنسولی انتخابی'} ثبت و برای پردازش به مرکز متمرکز ${processingC?.name??''} ارسال شد.`:resolution.source==='SELECTED'?`درخواست با موفقیت ثبت شد. دفتر کنسولی انتخابی شما: ${processingC?.name??''}.`:(!processingC&&queue?'درخواست ثبت شد و برای تخصیص به مرکز مناسب در صف بررسی مرکزی قرار گرفت.':submittedMessage(rt,processingC?.name??'',routed));
 const pendingId=ses?.role==='CITIZEN'&&(await db.user.findUnique({where:{id:ses.id},select:{faceReviewStatus:true}}))?.faceReviewStatus==='PENDING';// ورود بدون تأیید قطعی چهره
 const trackingCode='ACMS-'+new Date().getFullYear()+'-'+randomBytes(6).toString('hex').toUpperCase();
 // همگام‌سازی با بررسی اسناد/چهره: ایجاد درخواست و بازبینی branch-history روی همان ردیف User قفل می‌گیرند.
 // در PostgreSQL این قفل مانع تغییر هم‌زمان تاریخچهٔ شعبه در فاصلهٔ بررسی مجوز می‌شود.
 let duplicate:NextResponse|undefined;
  if(videoGateActive()){const vg=await checkVerificationVideoGate(ses.id);if(!vg.ok){await audit(ses.id,'VIDEO_GATE_BLOCKED_SUBMIT',vg.reason).catch(()=>{});return NextResponse.json({error:'برای ثبت درخواست ابتدا ویدئوی تأیید هویت (۲۰ تا ۲۵ ثانیه) را ضبط و ارسال کنید.',code:'VIDEO_REQUIRED',reason:vg.reason},{status:409})}}
  const request=await db.$transaction(async(tx)=>{
  if(ses.role==='CITIZEN')await lockApplicantReview(tx,ses.id);
  return tx.consularRequest.create({data:{serviceId:service.id,clientSubmissionId:idempotencyKey,applicantName:name,phone,nationalId:sealField(idNo,CTX.requestId),notes:d.notes,formData:JSON.stringify(cd.data),trackingCode,userId:ses.role==='CITIZEN'?ses.id:undefined,identityReview:pendingId?'PENDING':'NONE',consulateId:resolution.selectedConsulateId??undefined,processingConsulateId:resolution.processingConsulateId??undefined,assignedOffice:processingC?.name??(queue?'در انتظار تخصیص':'تهران'),events:{create:[{status:'SUBMITTED',message:routeMsg,actor:'SYSTEM'},...(pendingId?[{status:'SUBMITTED',message:IDENTITY_PENDING_MESSAGE,actor:'SYSTEM'}]:[])]}},include:{service:true}});
 }).catch(async(error:unknown)=>{
  if(typeof error==='object'&&error!==null&&'code'in error&&error.code==='P2002'){
   const raced=await db.consularRequest.findUnique({where:{userId_clientSubmissionId:{userId:ses.id,clientSubmissionId:idempotencyKey}},select:{id:true,trackingCode:true,serviceId:true,notes:true,formData:true,identityReview:true}});
   if(raced){duplicate=duplicateResponse(raced,d,formData,service.fee);return null}
  }
  throw error;
 });
 if(duplicate)return duplicate;
 if(!request)throw new Error('IDEMPOTENCY_RESULT_MISSING');
 if(ses.role==='CITIZEN')await attachLatestSnapshotToRequest(ses.id,request.id,request.trackingCode);
 await audit(ses.id,'REQUEST_ROUTED',request.trackingCode,JSON.stringify({selectedConsulateId:resolution.selectedConsulateId,processingConsulateId:resolution.processingConsulateId,centralized:resolution.centralized,source:resolution.source})).catch(()=>{});await enqueueEvent('REQUEST_SUBMITTED',{id:request.id,trackingCode:request.trackingCode,userId:request.userId,service:{title:service.title,code:service.code}},'SUBMITTED','created').catch(()=>{});
 return NextResponse.json({trackingCode:request.trackingCode,requestId:request.id,fee:service.fee,identityReview:request.identityReview},{status:201})}
 catch{return NextResponse.json({error:'ثبت درخواست انجام نشد؛ دوباره تلاش کنید.'},{status:500})}}
