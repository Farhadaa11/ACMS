import {NextRequest,NextResponse} from 'next/server';import {db} from '@/lib/db';import {requireRole,audit} from '@/lib/auth';import {validateProfile,EXTENDED_PROFILE_FIELDS} from '@/lib/validation/profile';
import {sealField,openField,idHash,dupWhere,CTX} from '@/lib/field-crypto';
const no=()=>NextResponse.json({error:'ابتدا وارد شوید.'},{status:401});
export async function GET(){const s=await requireRole(['CITIZEN']);if(!s)return no();
 const [u,requests,messages,payments,pr,face,familyMembers]=await Promise.all([db.user.findUnique({where:{id:s.id},select:{username:true,fullName:true,phone:true}}),db.consularRequest.findMany({where:{userId:s.id},include:{service:{select:{title:true,fee:true,code:true}},events:{orderBy:{createdAt:'asc'},select:{status:true,createdAt:true}}},orderBy:{createdAt:'desc'}}),db.message.findMany({where:{userId:s.id},orderBy:{createdAt:'desc'},take:50}),db.payment.findMany({where:{request:{userId:s.id}},select:{id:true,requestId:true,amount:true,reference:true,status:true,method:true,currency:true,verifiedAt:true,rejectReason:true,createdAt:true,request:{select:{trackingCode:true}},invoice:{select:{number:true}}},orderBy:{createdAt:'desc'},take:50}),db.applicantProfile.findUnique({where:{userId:s.id}}),db.faceProfile.findUnique({where:{userId:s.id},select:{id:true}}),db.familyMember.findMany({where:{guardianId:s.id},orderBy:{createdAt:'asc'},select:{id:true,fullName:true,fatherName:true,relationship:true,dateOfBirth:true,gender:true,identityDocumentType:true,identityDocumentNumber:true,phone:true,faceStatus:true,documentStatus:true,faceVerifiedAt:true,biometricConsentAt:true,photoStoredName:true,_count:{select:{identityDocuments:true}}}})]);
 const profile=pr?{fatherName:pr.fatherName||'',grandfatherName:pr.grandfatherName||'',placeOfBirth:pr.placeOfBirth||'',secondaryPhone:pr.secondaryPhone||'',dateOfBirth:pr.dateOfBirth?pr.dateOfBirth.toISOString().slice(0,10):'',gender:pr.gender||'',nationality:pr.nationality||'',residenceCountry:pr.residenceCountry||'',residenceCity:pr.residenceCity||'',address:pr.address||'',addressProvince:pr.addressProvince||'',addressDistrict:pr.addressDistrict||'',addressNeighborhood:pr.addressNeighborhood||'',addressStreet:pr.addressStreet||'',addressAlley:pr.addressAlley||'',addressHouseNumber:pr.addressHouseNumber||'',deliveryInstructions:pr.deliveryInstructions||'',deliveryAddress:pr.deliveryAddress||'',deliveryRecipientName:pr.deliveryRecipientName||'',deliveryRecipientPhone:pr.deliveryRecipientPhone||'',postalCode:pr.postalCode||'',identityDocumentType:pr.identityDocumentType||'',identityDocumentNumber:openField(pr.identityDocumentNumber,CTX.profileId),householdType:pr.householdType||null,registrationIdentityCheckStatus:pr.registrationIdentityCheckStatus||null,registrationIdentityCheckAt:pr.registrationIdentityCheckAt?pr.registrationIdentityCheckAt.toISOString():null}:null;
 return NextResponse.json({user:u,requests,messages,payments,profile,profileVersion:pr?.updatedAt.toISOString()??null,hasFace:!!face,userId:s.id,familyMembers:familyMembers.map(({photoStoredName,biometricConsentAt,_count,...m})=>({...m,identityDocumentNumber:openField(m.identityDocumentNumber,CTX.familyId),hasPhoto:!!photoStoredName,hasBiometricConsent:!!biometricConsentAt,documentCount:_count.identityDocuments}))})}
/** اصلاح پروفایل: همهٔ فیلدها اجباری‌اند. عکس ۳×۴ فقط توسط مدیر مجاز تعویض می‌شود (جلوگیری از جایگزینی هویت). */
export async function PATCH(req:NextRequest){const s=await requireRole(['CITIZEN']);if(!s)return no();
 const b=await req.json().catch(()=>null);const v=validateProfile(b);if(!v.ok)return NextResponse.json({error:v.error,fields:v.errors},{status:400});
 const expectedUpdatedAt=typeof b?.expectedUpdatedAt==='string'?new Date(b.expectedUpdatedAt):null;
 if(!expectedUpdatedAt||!Number.isFinite(expectedUpdatedAt.getTime()))return NextResponse.json({error:'نسخهٔ پروفایل الزامی است؛ صفحه را تازه کنید.',code:'PROFILE_VERSION_REQUIRED'},{status:428});
 const d=v.data;
 // تابعیت پس از ثبت‌نام توسط خود شهروند قابل تغییر نیست (جلوگیری از دورزدن قانون تابعیت)؛ فقط مدیر پس از بررسی مدرک.
 const cur=await db.applicantProfile.findUnique({where:{userId:s.id},select:{nationality:true,updatedAt:true}});
 if(!cur||cur.updatedAt.getTime()!==expectedUpdatedAt.getTime())return NextResponse.json({error:'پروفایل پس از آخرین بارگذاری تغییر کرده است؛ داده‌ها را تازه و دوباره ویرایش کنید.',code:'PROFILE_VERSION_CONFLICT'},{status:409});
 if(cur.nationality)d.nationality=cur.nationality;
 const dup=await db.applicantProfile.findFirst({where:{...dupWhere(d.identityDocumentType,d.identityDocumentNumber),NOT:{userId:s.id}},select:{id:true}});
 if(dup)return NextResponse.json({error:'این شمارهٔ مدرک برای حساب دیگری ثبت شده است.',fields:{identityDocumentNumber:'قبلاً ثبت شده است.'}},{status:409});
 const pf:any={fatherName:d.fatherName,nationality:d.nationality,residenceCountry:d.residenceCountry,residenceCity:d.residenceCity,address:d.address,postalCode:d.postalCode,dateOfBirth:new Date(d.dateOfBirth+'T00:00:00Z'),gender:d.gender,identityDocumentType:d.identityDocumentType,identityDocumentNumber:sealField(d.identityDocumentNumber,CTX.profileId),identityDocumentHash:idHash(d.identityDocumentType,d.identityDocumentNumber)};
 for(const k of EXTENDED_PROFILE_FIELDS)if(Object.prototype.hasOwnProperty.call(b,k))pf[k]=(d as any)[k]||null;
 const updated=await db.$transaction(async tx=>{
  const claimed=await tx.applicantProfile.updateMany({where:{userId:s.id,updatedAt:cur.updatedAt},data:pf});
  if(claimed.count!==1)return false;
  await tx.user.update({where:{id:s.id},data:{fullName:d.fullName,phone:d.phone}});
  return true;
 });
 if(!updated)return NextResponse.json({error:'پروفایل هم‌زمان تغییر کرده است؛ داده‌ها را تازه کنید.',code:'PROFILE_VERSION_CONFLICT'},{status:409});
 const next=await db.applicantProfile.findUnique({where:{userId:s.id},select:{updatedAt:true}});
 if(!next)throw new Error('PROFILE_UPDATE_RESULT_MISSING');
 await audit(s.id,'PROFILE_UPDATED');return NextResponse.json({ok:true,profileVersion:next.updatedAt.toISOString()})}
