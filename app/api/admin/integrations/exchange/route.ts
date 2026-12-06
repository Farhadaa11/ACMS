import {NextRequest,NextResponse} from 'next/server';import {z} from 'zod';
import {db} from '@/lib/db';import {requirePerm,forbidden} from '@/lib/guard';import {getSession,audit} from '@/lib/auth';import {accessibleRequest,requestScope} from '@/lib/access';
import {GOV_SYSTEMS} from '@/lib/gov-integration-core';import {performExchange} from '@/lib/gov-exchange';import {prismaExchangeStore} from '@/lib/gov-exchange-store';
import {rateLimitShared} from '@/lib/ratelimit-shared';import {recordSecurityEvent} from '@/lib/security-events';
export const runtime='nodejs';export const dynamic='force-dynamic';
const KINDS=['IDENTITY_INQUIRY','CASE_STATUS'] as const;
/** وضعیت تبادل‌های یک پرونده (فقط در دامنهٔ دید کارمند). بدون داده هویتی. */
export async function GET(req:NextRequest){
 const a=await requirePerm('case.review');const s=await getSession();if(!a||!s)return forbidden();
 const requestId=req.nextUrl.searchParams.get('requestId')||'';if(!requestId||!await accessibleRequest(s,requestId))return NextResponse.json({error:'پرونده یافت نشد.'},{status:404});
 return NextResponse.json({exchanges:await db.govExchange.findMany({where:{requestId},orderBy:{createdAt:'desc'},select:{id:true,system:true,kind:true,status:true,attempts:true,trackingId:true,errorCode:true,lastAttemptAt:true}})})}
/** ارسال استعلام رسمی. بدون پیکربندی کامل هیچ درخواستی به شبکه نمی‌رود (BLOCKED). نتیجه هرگز خودکار پرونده را تأیید نمی‌کند؛ تصمیم با کارمند است. */
export async function POST(req:NextRequest){
 const a=await requirePerm('case.review');const s=await getSession();if(!a||!s)return forbidden();
 const rl=await rateLimitShared('gov-exchange:'+a.id,20,10*60_000);if(!rl.ok){await recordSecurityEvent('RATE_LIMITED',{req,userId:a.id,path:'/api/admin/integrations/exchange',detail:'gov-exchange'});return NextResponse.json({error:'تعداد درخواست‌ها زیاد است.'},{status:429,headers:{'retry-after':String(rl.retryAfter)}})}
 const p=z.object({system:z.enum(GOV_SYSTEMS),kind:z.enum(KINDS),requestId:z.string().min(1).max(64)}).safeParse(await req.json().catch(()=>null));if(!p.success)return NextResponse.json({error:'اطلاعات نامعتبر است.'},{status:400});
if(!await accessibleRequest(s,p.data.requestId))return NextResponse.json({error:'پرونده یافت نشد.'},{status:404});
 const sc2=await requestScope(s);if(!sc2)return NextResponse.json({error:'پرونده یافت نشد.'},{status:404});
 const r=await db.consularRequest.findUnique({where:{id:p.data.requestId,...sc2.where},select:{user:{select:{fullName:true,applicantProfile:{select:{fatherName:true,dateOfBirth:true,identityDocumentType:true}}}}}});
 const pr=r?.user?.applicantProfile;
 const out=await performExchange({store:prismaExchangeStore,env:process.env},{system:p.data.system,kind:p.data.kind,requestId:p.data.requestId,requestedById:a.id,
  subject:{fullName:r?.user?.fullName,fatherName:pr?.fatherName,dateOfBirth:pr?.dateOfBirth?pr.dateOfBirth.toISOString().slice(0,10):undefined,documentType:pr?.identityDocumentType}});
 await audit(a.id,'GOV_EXCHANGE_'+out.outcome,p.data.requestId,p.data.system+':'+p.data.kind+':'+out.status).catch(()=>{});
 return NextResponse.json(out,{status:out.outcome==='BLOCKED_NOT_CONNECTED'?503:200})}
