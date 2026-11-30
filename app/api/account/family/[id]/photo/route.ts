import {NextRequest,NextResponse} from 'next/server';
import {db} from '@/lib/db';import {requireRole,audit} from '@/lib/auth';import {requireAfghanCitizen} from '@/lib/portal-guard';
import {parseDataUrl,prepareFace,discard} from '@/lib/face/store';
import {removeStored} from '@/lib/docs';
import {clientIp} from '@/lib/ratelimit';import {rateLimitShared} from '@/lib/ratelimit-shared';import {recordSecurityEvent} from '@/lib/security-events';
const fail=(error:string,status=400)=>NextResponse.json({error},{status});
export const runtime='nodejs';
export async function POST(req:NextRequest,{params}:{params:Promise<{id:string}>}){const {id}=await params;
 const s=await requireAfghanCitizen();if(!s)return fail('ابتدا وارد شوید.',401);
 const member=await db.familyMember.findFirst({where:{id:id,guardianId:s.id}});if(!member)return fail('عضو خانواده یافت نشد.',404);
 // آپلود عکس چهره sharp + اسکن آنتی‌ویروس + نوشتن رمزنگاری‌شده را اجرا می‌کند؛ پیش از هر کار سنگین، نرخ محدود می‌شود.
 const rl=await rateLimitShared('family-photo:'+s.id+':'+clientIp(req),10,10*60_000);if(!rl.ok){await recordSecurityEvent('RATE_LIMITED',{req,userId:s.id,path:'/api/account/family/photo',detail:'upload'});return NextResponse.json({error:'تعداد بارگذاری بیش از حد مجاز است.'},{status:429,headers:{'retry-after':String(rl.retryAfter)}})}
 const b=await req.json().catch(()=>null);if(!b||b.consent!==true)return fail('رضایت آگاهانه عضو برای پردازش داده بیومتریک الزامی است.');
 if(b.photoFeeConsent!==true)return fail('تأیید هزینهٔ استفاده از عکس و سهم سامانه برای این عضو الزامی است.');
 const photo=parseDataUrl(b.photo);if(!photo)return fail('عکس سه‌درچهار معتبر الزامی است.');
 const prepared=await prepareFace(photo,b.descriptor);if(!prepared.ok)return fail(prepared.error);
 try{
  await db.familyMember.update({where:{id:member.id},data:{photoStoredName:prepared.prep.storedName,photoMime:prepared.prep.mime,photoSha256:prepared.prep.sha,descriptorEnc:prepared.prep.descriptorEnc,biometricConsentAt:new Date(),faceStatus:'PENDING',faceMatchDistance:null,faceVerifiedAt:null,faceReviewNote:null}});
  if(member.photoStoredName&&member.photoStoredName!==prepared.prep.storedName)await removeStored(member.photoStoredName);
  await audit(s.id,'FAMILY_FACE_PHOTO_ENROLLED',member.id);
  return NextResponse.json({ok:true,status:'PENDING'});
 }catch{await discard(prepared.prep);return fail('ذخیره امن عکس انجام نشد. تنظیمات رمزنگاری را بررسی کنید.',500)}
}
export async function GET(_:NextRequest,{params}:{params:Promise<{id:string}>}){const {id}=await params;
 const s=await requireAfghanCitizen();if(!s)return new NextResponse(null,{status:401});
 const m=await db.familyMember.findFirst({where:{id:id,guardianId:s.id},select:{photoStoredName:true,photoMime:true}});if(!m?.photoStoredName||!m.photoMime)return new NextResponse(null,{status:404});
 const {readDecrypted}=await import('@/lib/docs');try{const b=await readDecrypted(m.photoStoredName);return new NextResponse(new Uint8Array(b),{headers:{'content-type':m.photoMime,'cache-control':'private, no-store','x-content-type-options':'nosniff'}})}catch{return new NextResponse(null,{status:404})}
}
