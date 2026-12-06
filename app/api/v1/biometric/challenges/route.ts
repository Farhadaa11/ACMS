import {NextRequest,NextResponse} from 'next/server';
import {randomBytes,randomInt} from 'crypto';
import {z} from 'zod';
import {db} from '@/lib/db';
import {getSession,audit} from '@/lib/auth';
import {REQUEST_VERIFICATION_SESSION_TTL_MS,REQUEST_VERIFICATION_CONSENT_VERSION} from '@/lib/request-verification-core';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const schema=z.object({purpose:z.enum(['enrollment','request']),requestId:z.string().optional(),consent:z.literal(true)});
export async function POST(req:NextRequest){
 const session=await getSession();
 if(!session||session.role!=='CITIZEN')return NextResponse.json({error:{code:'UNAUTHORIZED',message:'نشست معتبر نیست.',requestId:'unknown'}},{status:401});
 const p=schema.safeParse(await req.json().catch(()=>null));
 if(!p.success)return NextResponse.json({error:{code:'CONSENT_REQUIRED',message:'رضایت صریح الزامی است.',requestId:'unknown'}},{status:400});
 const now=new Date();
 let serviceId:string|null=null;
 if(p.data.purpose==='request'){
  if(!p.data.requestId)return NextResponse.json({error:{code:'REQUEST_ID_REQUIRED',message:'شناسهٔ درخواست الزامی است.',requestId:'unknown'}},{status:400});
  const request=await db.consularRequest.findFirst({where:{id:p.data.requestId,userId:session.id},select:{serviceId:true}});
  if(!request)return NextResponse.json({error:{code:'REQUEST_NOT_FOUND',message:'درخواست یافت نشد.',requestId:'unknown'}},{status:404});
  serviceId=request.serviceId;
 }else{
  const service=await db.service.findFirst({where:{active:true},select:{id:true},orderBy:{createdAt:'asc'}});
  if(!service)return NextResponse.json({error:{code:'SERVICE_UNAVAILABLE',message:'خدمت برای چالش قابل استفاده نیست.',requestId:'unknown'}},{status:503});
  serviceId=service.id;
 }
 const nonce=randomBytes(32).toString('base64url');
 const phrase=String(randomInt(0,1_000_000)).padStart(6,'0');
 const row=await db.verificationSession.create({data:{
  userId:session.id,serviceId,requestId:p.data.requestId??null,status:'STARTED',consentAt:now,
  consentVersion:REQUEST_VERIFICATION_CONSENT_VERSION,expiresAt:new Date(now.getTime()+REQUEST_VERIFICATION_SESSION_TTL_MS),
 }});
 await audit(session.id,'BIOMETRIC_CHALLENGE_CREATED',row.id,p.data.purpose).catch(()=>{});
 return NextResponse.json({
  challengeId:row.id,nonce,phrase,expiresAt:row.expiresAt.toISOString(),
  consent:{version:REQUEST_VERIFICATION_CONSENT_VERSION,recordedAt:now.toISOString()},
  status:'pending_provider',
 },{status:201,headers:{'Cache-Control':'private, no-store'}});
}
