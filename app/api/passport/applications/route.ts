import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { randomBytes } from 'crypto';
import { db } from '@/lib/db';
import { getSession, audit } from '@/lib/auth';
import { PASSPORT_PATHS, isPassportPath, pathMeta, validatePassportPath } from '@/lib/passport-paths-core';
import { rateLimitShared } from '@/lib/ratelimit-shared';
import { clientIp } from '@/lib/ratelimit';
export const dynamic='force-dynamic';
const fail=(message:string,status=400)=>NextResponse.json({error:message},{status});
const bodySchema=z.object({path:z.string(),formData:z.record(z.string(),z.string()).default({})}).strict();
export async function GET(){
 const session=await getSession();if(!session)return fail('ابتدا وارد شوید.',401);if(session.role!=='CITIZEN')return fail('این بخش فقط برای شهروندان است.',403);
 return NextResponse.json({paths:PASSPORT_PATHS.map(path=>({path,...pathMeta(path)}))});
}
export async function POST(req:NextRequest){
 const session=await getSession();if(!session)return fail('ابتدا وارد شوید.',401);if(session.role!=='CITIZEN')return fail('این بخش فقط برای شهروندان است.',403);
 const rl=await rateLimitShared('passport-draft:'+clientIp(req),8,10*60_000);if(!rl.ok)return NextResponse.json({error:'تعداد درخواست زیاد است. بعداً تلاش کنید.'},{status:429,headers:{'retry-after':String(rl.retryAfter)}});
 const parsed=bodySchema.safeParse(await req.json().catch(()=>null));if(!parsed.success)return fail('ساختار درخواست نامعتبر است.');
 const {path,formData}=parsed.data;if(!isPassportPath(path))return fail('مسیر درخواست پاسپورت نامعتبر است.');
 const user=await db.user.findUnique({where:{id:session.id},select:{id:true,fullName:true,phone:true}});if(!user)return fail('حساب شهروند یافت نشد.',404);
 const service=await db.service.findUnique({where:{code:'PASSPORT'}});if(!service||!service.active)return fail('خدمت پاسپورت در سیستم فعال یا پیکربندی نشده است.',503);
 // Draft creation intentionally permits incomplete form/documents. Submission/issuance must run complete gates later.
 const draftValidation=validatePassportPath(path,formData,[]);
 const trackingCode='ACMS-P-'+new Date().getFullYear()+'-'+randomBytes(5).toString('hex').toUpperCase();
 const memberRows:Array<{fullName:string;relationship:string;fatherName?:string|null;grandfatherName?:string|null;dateOfBirth?:string|null;residenceDocumentType?:string|null;residenceDocumentNumber?:string|null;residenceValidUntil?:string|null}>=[];if(path==='OLD_FAMILY_HANDWRITTEN'||path==='FAMILY_TO_EPASSPORT_CONVERSION'){let parsedMembers:unknown=[];try{parsedMembers=JSON.parse(formData.familyMembersJson||'[]')}catch{parsedMembers=[]}if(Array.isArray(parsedMembers))for(const raw of parsedMembers){if(raw&&typeof raw==='object'){const m=raw as Record<string,unknown>;if(typeof m.fullName==='string'&&m.fullName.trim())memberRows.push({fullName:m.fullName.trim(),relationship:typeof m.relationship==='string'?m.relationship:'عضو خانواده',fatherName:typeof m.fatherName==='string'?m.fatherName:null,grandfatherName:typeof m.grandfatherName==='string'?m.grandfatherName:null,dateOfBirth:typeof m.dateOfBirth==='string'?m.dateOfBirth:null,residenceDocumentType:typeof m.residenceDocumentType==='string'?m.residenceDocumentType:null,residenceDocumentNumber:typeof m.residenceDocument==='string'?m.residenceDocument:null,residenceValidUntil:typeof m.residenceValidUntil==='string'?m.residenceValidUntil:null})}}}
 const request=await db.consularRequest.create({data:{serviceId:service.id,applicantName:user.fullName,phone:user.phone||'',nationalId:null,trackingCode,userId:user.id,status:'DRAFT',paymentStatus:'UNPAID',identityReview:path==='SPECIAL_IDENTITY_VERIFICATION'?'PENDING':'NONE',formData:JSON.stringify({passportPath:path,passportPathCode:pathMeta(path).code,passportWorkflow:pathMeta(path).code,passportDraft:true,...formData}),assignedOffice:'در انتظار بررسی و تخصیص',passportMembers:{create:memberRows},events:{create:[{status:'DRAFT',message:`پیش‌نویس درخواست پاسپورت ایجاد شد — مسیر ${pathMeta(path).code}`,actor:'SYSTEM'}]}}});
 await audit(session.id,'PASSPORT_DRAFT_CREATED',trackingCode,`PATH:${path}`).catch(()=>{});
 return NextResponse.json({id:request.id,trackingCode,status:request.status,path,pathCode:pathMeta(path).code,requiresSpecialistReview:pathMeta(path).requiresSpecialistReview,missingDocuments:draftValidation.missingDocuments,errors:draftValidation.errors},{status:201});
}
