import {NextRequest,NextResponse} from 'next/server';import {z} from 'zod';
import {db} from '@/lib/db';import {actor,forbidden} from '@/lib/guard';import {audit} from '@/lib/auth';import {canAccessGlobalTransferDesk} from '@/lib/admin-access-core';
import {openField,CTX} from '@/lib/field-crypto';import {GOV_SYSTEMS} from '@/lib/gov-integration-core';import {performExchange} from '@/lib/gov-exchange';import {prismaExchangeStore} from '@/lib/gov-exchange-store';
import {GATE_KINDS,exchangeKind,transferExchangeRef} from '@/lib/transfer-gov-gate-core';import {rateLimitShared} from '@/lib/ratelimit-shared';
export const runtime='nodejs';export const dynamic='force-dynamic';
const ok=(a:Awaited<ReturnType<typeof actor>>)=>!!a&&canAccessGlobalTransferDesk(a.role,a.consulateId)&&a.permissions.includes('finance.approve')&&a.permissions.includes('transfer.identity.view');
/** وضعیت استعلام‌های رسمی یک انتقال (فقط وضعیت، بدون داده هویتی). */
export async function GET(req:NextRequest){const a=await actor();if(!ok(a))return forbidden();
 const id=req.nextUrl.searchParams.get('id')||'';if(!id)return NextResponse.json({error:'شناسه لازم است.'},{status:400});
 return NextResponse.json({exchanges:await db.govExchange.findMany({where:{requestId:transferExchangeRef(id)},orderBy:{createdAt:'desc'},select:{system:true,kind:true,status:true,attempts:true,trackingId:true,errorCode:true,lastAttemptAt:true}})})}
/** ارسال استعلام هویت/مالکیت فرستنده یا گیرندهٔ انتقال به وزارت داخله/خارجه. بدون اتصال کامل: ۵۰۳ و هیچ درخواست شبکه‌ای. */
export async function POST(req:NextRequest){const a=await actor();if(!ok(a))return forbidden();
 if(!(await rateLimitShared('transfer-gov:'+a!.id,20,10*60_000)).ok)return NextResponse.json({error:'تعداد درخواست‌ها زیاد است.'},{status:429});
 const p=z.object({id:z.string().min(1).max(64),party:z.enum(['SENDER','RECEIVER']),system:z.enum(GOV_SYSTEMS),kind:z.enum(GATE_KINDS)}).safeParse(await req.json().catch(()=>null));
 if(!p.success)return NextResponse.json({error:'اطلاعات نامعتبر است.'},{status:400});
 const t=await db.transfer.findUnique({where:{id:p.data.id},select:{id:true,ref:true,sender:true,receiver:true}});if(!t)return NextResponse.json({error:'پیدا نشد.'},{status:404});
 const sd=JSON.parse(t.sender),rc=JSON.parse(t.receiver);
 const subject=p.data.party==='SENDER'?{fullName:sd.name,documentNumber:openField(sd.idNo,CTX.transferSenderId)}:{fullName:rc.name};
 const out=await performExchange({store:prismaExchangeStore,env:process.env},{system:p.data.system,kind:exchangeKind(p.data.kind,p.data.party),requestId:transferExchangeRef(t.id),subject,requestedById:a!.id});
 await audit(a!.id,'TRANSFER_GOV_'+out.outcome,t.ref,p.data.system+':'+p.data.party+':'+out.status).catch(()=>{});
 return NextResponse.json(out,{status:out.outcome==='BLOCKED_NOT_CONNECTED'?503:200})}
