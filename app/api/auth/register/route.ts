import {NextRequest,NextResponse} from 'next/server';import bcrypt from 'bcryptjs';
import {sealField,openField,idHash,dupWhere,CTX} from '@/lib/field-crypto';
import {db} from '@/lib/db';import {audit} from '@/lib/auth';import {clientIp} from '@/lib/ratelimit';import {rateLimitShared} from '@/lib/ratelimit-shared';
import {validateSignup} from '@/lib/validation/profile';import {portalHome} from '@/lib/portal-core';
import {validDescriptor} from '@/lib/face/core';import {runFinal,STAGES} from '@/lib/face/challenge-session';import {prismaStore,ctxFor,saveEvidence} from '@/lib/face/session-store';import {failResponse,REVIEW_MSG} from '@/lib/face/http';
import {parseDataUrl,prepareFace,discard,faceData} from '@/lib/face/store';
import {docFaceDecision} from '@/lib/identity/flow-core';
import {startEmailVerification} from '@/lib/email-verification';
export const dynamic='force-dynamic';export const runtime='nodejs';
const err=(m:string,s=400,fields?:any)=>NextResponse.json({error:m,fields},{status:s});
/** ثبت‌نام شهروند: همهٔ فیلدها اجباری + عکس ۳×۴ + تأیید زندهٔ چهره + رضایت‌نامهٔ بیومتریک. هیچ حسابی بدون این‌ها ساخته نمی‌شود. */
/** سقف تلاش ثبت‌نام در ساعت برای هر IP. REGISTER_RATE_MAX می‌تواند آن را تغییر دهد؛ در توسعه پیش‌فرض بالاتر است تا آزمایش دستی قفل نشود. */
const registerMax=()=>{const n=Number(process.env.REGISTER_RATE_MAX);return Number.isFinite(n)&&n>0?Math.floor(n):process.env.NODE_ENV==='production'?10:200};
export async function POST(req:NextRequest){
 const ip=clientIp(req);const rl=await rateLimitShared('register:'+ip,registerMax(),3600_000);if(!rl.ok)return err('تعداد تلاش‌ها زیاد است. بعداً دوباره امتحان کنید.',429);
  const b=await req.json().catch(()=>null);if(!b)return err('اطلاعات نامعتبر است.');
 try{idHash('PASSPORT','0');sealField('0',CTX.profileId)}catch(e:any){console.error('[register] incomplete key configuration:',e?.message);return err('پیکربندی سرور ناقص است (ID_ENC_KEY / ID_HASH_KEY). با مدیر سامانه تماس بگیرید.',503)}
 if(b.photoFeeConsent!==true)return err('تأیید هزینهٔ استفاده از عکس و سهم سامانه الزامی است.',400,{photoFeeConsent:'تأیید هزینه‌ها الزامی است.'});
 const v=validateSignup(b,new Date(),{requireTrack:true});if(!v.ok)return err(v.error,400,v.errors);
 const photo=parseDataUrl(b.photo);if(!photo)return err('عکس ۳×۴ الزامی است (JPEG یا PNG، حداکثر ۱٫۵ مگابایت).',400,{photo:'عکس ۳×۴ الزامی است.'});
 if(!validDescriptor(b.photoDescriptor))return err('چهرهٔ مشخص در عکس ۳×۴ شناسایی نشد.',400,{photo:'چهره در عکس شناسایی نشد.'});
  // تطبیق چهرهٔ روی مدرک با عکس ۳×۴ (تبعهٔ افغانستان). غیرافغان: چهرهٔ خود پاسپورت همان مرجع است و تطبیق جدا لازم نیست.
  // INVALID (چهره در مدرک پیدا نشد) خطای کیفیت/فنّی است، نه عدم تطابق هویت؛ MISMATCH هم اثباتِ «فرد دیگر بودن» نیست
  // (عکس قدیمی مدرک، زاویه یا نور). هر دو به بررسی انسانی ارجاع می‌شوند و ثبت‌نام را متوقف نمی‌کنند؛ فقط MATCH مستقیم ادامه می‌یابد. REQUIRE_DOC_FACE=0 فقط برای محیط آزمایشی.
  let docNote='';let docReviewReason:string|null=null;
  if(v.data.track==='AFGHAN'&&process.env.REQUIRE_DOC_FACE!=='0'){
   const m=docFaceDecision(b.photoDescriptor,b.docDescriptor);
   docNote=';doc='+m.decision+':'+(m.distance!=null?m.distance.toFixed(3):'na');
   if(m.decision==='MISMATCH')docReviewReason='DOC_FACE_MISMATCH';
   else if(m.decision==='INVALID')docReviewReason='DOC_FACE_INVALID';
  }
 // تأیید زندهٔ چندمرحله‌ای: مرحله‌ها پیش‌تر در سرور ثبت و بازتحلیل شده‌اند؛ اینجا فقط چالشِ کامل‌شده بررسی می‌شود و تصمیم نهایی پس از آماده‌شدن عکس گرفته می‌شود.
 const ch=typeof b.challengeId==='string'&&b.challengeId.length<=64?await prismaStore.get(b.challengeId):null;
 if(!ch||ch.purpose!=='REGISTER'||ch.consumedAt||ch.expiresAt<new Date()||ch.stage!==STAGES.length)return err('تأیید زنده منقضی شد؛ دوباره انجام دهید.',400,{live:'تأیید زنده الزامی است.'});
 const d=v.data;
 const extProfile={grandfatherName:d.grandfatherName||null,placeOfBirth:d.placeOfBirth||null,secondaryPhone:d.secondaryPhone||null,addressProvince:d.addressProvince||null,addressDistrict:d.addressDistrict||null,addressNeighborhood:d.addressNeighborhood||null,addressStreet:d.addressStreet||null,addressAlley:d.addressAlley||null,addressHouseNumber:d.addressHouseNumber||null,deliveryInstructions:d.deliveryInstructions||null,deliveryAddress:d.deliveryAddress||null,deliveryRecipientName:d.deliveryRecipientName||null,deliveryRecipientPhone:d.deliveryRecipientPhone||null};
 if(await db.user.findUnique({where:{username:d.username},select:{id:true}}))return err('این نام کاربری قبلاً ثبت شده است.',409,{username:'قبلاً ثبت شده است.'});
 if(await db.applicantProfile.findFirst({where:dupWhere(d.identityDocumentType,d.identityDocumentNumber),select:{id:true}}))return err('برای این مدرک هویتی قبلاً حساب ساخته شده است.',409,{identityDocumentNumber:'قبلاً ثبت شده است.'});
 if(await db.user.findUnique({where:{email:d.email},select:{id:true}}))return err('این ایمیل قبلاً ثبت شده است.',409,{email:'قبلاً ثبت شده است.'});
 const f=await prepareFace(photo,b.photoDescriptor);if(!f.ok)return err(f.error,400,{photo:f.error});
 const fin=await runFinal(prismaStore,ch.id,ctxFor(b.photoDescriptor));
 if(!fin.ok){await discard(f.prep);return failResponse(fin)}
  const ev=await saveEvidence(fin.row,fin.report,{userId:null});
   if(fin.outcome==='REVIEW'||docReviewReason){
    const u=await db.$transaction(async tx=>{
      const nu=await tx.user.create({data:{username:d.username,fullName:d.fullName,phone:d.phone,email:d.email,passwordHash:await bcrypt.hash(d.password,12),role:'CITIZEN',active:false,faceReviewStatus:'PENDING',faceReviewAt:new Date(),faceReviewReason:docReviewReason??'REVIEW',
       applicantProfile:{create:{fatherName:d.fatherName,nationality:d.nationality,residenceCountry:d.residenceCountry,residenceCity:d.residenceCity,address:d.address,postalCode:d.postalCode,dateOfBirth:new Date(d.dateOfBirth+'T00:00:00Z'),gender:d.gender,identityDocumentType:d.identityDocumentType,identityDocumentNumber:sealField(d.identityDocumentNumber,CTX.profileId),identityDocumentHash:idHash(d.identityDocumentType,d.identityDocumentNumber),...extProfile}},
       faceProfile:{create:faceData(f.prep,null)}}});
      await tx.biometricEvidence.update({where:{id:ev.id},data:{userId:nu.id}});
      await tx.supportTicket.create({data:{subject:'بررسی هویتی چهره ثبت‌نام',description:'تأیید خودکار چهره در ثبت‌نام قطعی نشده و به بررسی انسانی نیاز دارد.',reporterId:nu.id,assigneeId:null,affectedUserId:nu.id,status:'OPEN',priority:'NORMAL'}});
      return nu});
     await audit(u.id,'CITIZEN_REGISTER_FACE_REVIEW','EMAIL','track='+d.track+';median='+fin.report.match!.median.toFixed(3)+docNote);
     // مثل مسیر عادی، کد تأیید ایمیل هم صادر می‌شود تا شهروند در /email-verification گیر نکند؛ فعال‌سازی پس از تأیید ایمیل است و تأیید چهره همچنان با کارمند می‌ماند.
      const challenge=await startEmailVerification(d.email,ip).catch(()=>({ok:false as const}));
      return NextResponse.json({ok:true,status:'pending_review',message:'ثبت‌نام در انتظار تأیید انسانی چهره است.',challengeId:challenge.ok?challenge.challengeId:undefined,maskedEmail:(challenge as any).maskedEmail,redirect:'/email-verification'},{status:201})
  }
  try{
  const passwordHash=await bcrypt.hash(d.password,12);
  const u=await db.$transaction(async tx=>{const nu=await tx.user.create({data:{username:d.username,fullName:d.fullName,phone:d.phone,email:d.email,passwordHash,role:'CITIZEN',active:false,
   applicantProfile:{create:{fatherName:d.fatherName,nationality:d.nationality,residenceCountry:d.residenceCountry,residenceCity:d.residenceCity,address:d.address,postalCode:d.postalCode,dateOfBirth:new Date(d.dateOfBirth+'T00:00:00Z'),gender:d.gender,identityDocumentType:d.identityDocumentType,identityDocumentNumber:sealField(d.identityDocumentNumber,CTX.profileId),identityDocumentHash:idHash(d.identityDocumentType,d.identityDocumentNumber),...extProfile}},
   faceProfile:{create:faceData(f.prep,null)}}});
   await tx.biometricEvidence.update({where:{id:ev.id},data:{userId:nu.id}});return nu});
   const challenge=await startEmailVerification(d.email,ip);
   await audit(u.id,'CITIZEN_PENDING_EMAIL','EMAIL','track='+d.track+';median='+fin.report.match!.median.toFixed(3)+docNote);
   return NextResponse.json({ok:true,status:'pending_email',challengeId:challenge.ok?challenge.challengeId:undefined,maskedEmail:challenge.ok?challenge.maskedEmail:undefined,redirect:'/email-verification'},{status:201})}
 catch(e:any){await discard(f.prep);return err(e?.code==='P2002'?'این نام کاربری یا مدرک قبلاً ثبت شده است.':'ثبت‌نام انجام نشد؛ دوباره تلاش کنید.',e?.code==='P2002'?409:500)}}
