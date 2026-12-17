import {NextRequest,NextResponse} from 'next/server';
import {sealField,openField,idHash,dupWhere,CTX} from '@/lib/field-crypto';
import {z} from 'zod';
import {db} from '@/lib/db';
import {requireRole,audit} from '@/lib/auth';import {requireAfghanCitizen} from '@/lib/portal-guard';
import {clientIp} from '@/lib/ratelimit';import {rateLimitShared} from '@/lib/ratelimit-shared';import {removeStored} from '@/lib/docs';
const schema=z.object({fullName:z.string().trim().min(3).max(120),fatherName:z.string().trim().max(120).optional().default(''),relationship:z.enum(['SPOUSE','CHILD','FATHER','MOTHER','SIBLING','OTHER']),dateOfBirth:z.string().max(10).optional().default(''),gender:z.enum(['MALE','FEMALE']).optional(),identityDocumentType:z.enum(['TAZKIRA','PASSPORT','AMAYESH','ASYLUM_CARD','IRAN_NATIONAL_ID']),identityDocumentNumber:z.string().trim().min(4).max(40),phone:z.string().max(24).optional().default('')});
const auth=async()=>requireAfghanCitizen();
export async function POST(req:NextRequest){
 const rl=await rateLimitShared('family-member:'+clientIp(req),20,10*60_000);if(!rl.ok)return NextResponse.json({error:'تعداد درخواست‌ها بیش از حد مجاز است.'},{status:429});
 const s=await auth();if(!s)return NextResponse.json({error:'ابتدا وارد شوید.'},{status:401});
 const profile=await db.applicantProfile.findUnique({where:{userId:s.id},select:{householdType:true}});if(profile?.householdType!=='FAMILY')return NextResponse.json({error:'ابتدا نوع متقاضی را سرپرست خانواده انتخاب کنید.'},{status:403});
 const p=schema.safeParse(await req.json().catch(()=>null));if(!p.success)return NextResponse.json({error:'اطلاعات عضو خانواده کامل یا معتبر نیست.'},{status:400});
 const d=p.data;const [duplicate,ownDuplicate]=await Promise.all([db.familyMember.findFirst({where:dupWhere(d.identityDocumentType,d.identityDocumentNumber)}),db.applicantProfile.findFirst({where:dupWhere(d.identityDocumentType,d.identityDocumentNumber)})]);if(duplicate||ownDuplicate)return NextResponse.json({error:'این مدرک قبلاً در سامانه برای متقاضی یا عضو خانواده دیگری ثبت شده است.'},{status:409});
 const member=await db.familyMember.create({data:{guardianId:s.id,...d,identityDocumentNumber:sealField(d.identityDocumentNumber,CTX.familyId),identityDocumentHash:idHash(d.identityDocumentType,d.identityDocumentNumber)}});await audit(s.id,'FAMILY_MEMBER_CREATED',member.id,d.relationship);const {identityDocumentHash:_h,...pub}=member;return NextResponse.json({member:{...pub,identityDocumentNumber:d.identityDocumentNumber}},{status:201});
}
export async function DELETE(req:NextRequest){
 const s=await auth();if(!s)return NextResponse.json({error:'ابتدا وارد شوید.'},{status:401});
 const id=new URL(req.url).searchParams.get('id');if(!id)return NextResponse.json({error:'شناسه عضو الزامی است.'},{status:400});
 const found=await db.familyMember.findFirst({where:{id,guardianId:s.id},select:{id:true,faceStatus:true,documentStatus:true,photoStoredName:true}});if(!found)return NextResponse.json({error:'عضو خانواده یافت نشد.'},{status:404});
 if(['MATCHED','VERIFIED'].includes(found.faceStatus)||found.documentStatus==='APPROVED')return NextResponse.json({error:'عضوی که احراز چهره یا مدارک او تأیید شده است فقط با بررسی کارمند مجاز قابل حذف است.'},{status:409});
 const docs=await db.familyIdentityDocument.findMany({where:{familyMemberId:id},select:{storedName:true}});
 await db.familyMember.delete({where:{id}});
 await Promise.all([...docs.map(d=>removeStored(d.storedName)),...(found.photoStoredName?[removeStored(found.photoStoredName)]:[])]);
 await audit(s.id,'FAMILY_MEMBER_DELETED',id);return NextResponse.json({ok:true});
}
