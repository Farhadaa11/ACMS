import {NextRequest,NextResponse} from 'next/server';
import {db} from '@/lib/db';import {audit} from '@/lib/auth';import {requireAfghanCitizen} from '@/lib/portal-guard';import {removeStored} from '@/lib/docs';
export const runtime='nodejs';
/** لغو رضایت بیومتریک عضو خانواده: عکس مرجع (فایل رمزنگاری‌شده)، الگوی چهره، و گزارش‌های شواهد این عضو حذف می‌شود. مدارک هویتی دست‌نخورده می‌مانند. */
export async function DELETE(_:NextRequest,{params}:{params:Promise<{id:string}>}){const {id}=await params;
 const s=await requireAfghanCitizen();if(!s)return NextResponse.json({error:'ابتدا وارد شوید.'},{status:401});
 const m=await db.familyMember.findFirst({where:{id:id,guardianId:s.id},select:{id:true,photoStoredName:true}});
 if(!m)return NextResponse.json({error:'عضو خانواده یافت نشد.'},{status:404});
 await db.$transaction([
  db.biometricEvidence.deleteMany({where:{familyMemberId:m.id}}),
  db.familyMember.update({where:{id:m.id},data:{photoStoredName:null,photoMime:null,photoSha256:null,descriptorEnc:null,biometricConsentAt:null,faceStatus:'NOT_STARTED',faceMatchDistance:null,faceVerifiedAt:null,faceReviewNote:null}})]);
 if(m.photoStoredName)await removeStored(m.photoStoredName);
 await audit(s.id,'BIOMETRIC_CONSENT_WITHDRAWN',m.id);
 return NextResponse.json({ok:true})}
