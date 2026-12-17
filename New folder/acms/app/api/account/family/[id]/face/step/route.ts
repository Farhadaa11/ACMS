import {NextRequest,NextResponse} from 'next/server';
import {db} from '@/lib/db';import {requireRole,audit} from '@/lib/auth';import {requireAfghanCitizen} from '@/lib/portal-guard';import {clientIp} from '@/lib/ratelimit';import {rateLimitShared} from '@/lib/ratelimit-shared';import {decText} from '@/lib/docs';
import {runStage,STAGES,type Stage} from '@/lib/face/challenge-session';import {prismaStore,ctxFor} from '@/lib/face/session-store';import {validDescriptor} from '@/lib/face/core';
import {failResponse,readJson} from '@/lib/face/http';
export const dynamic='force-dynamic';export const runtime='nodejs';
const bad=(m='چالش نامعتبر، منقضی یا در حال پردازش است؛ دوباره شروع کنید.',s=409)=>NextResponse.json({error:m,code:'INVALID_OR_BUSY',retry:false},{status:s});
export async function POST(req:NextRequest,{params}:{params:Promise<{id:string}>}){const {id}=await params;
 const s=await requireAfghanCitizen();if(!s)return NextResponse.json({error:'ابتدا وارد شوید.'},{status:401});
 const rl=await rateLimitShared('family-face-step:'+s.id+':'+clientIp(req),150,10*60_000);if(!rl.ok)return bad('تعداد تلاش‌ها بیش از حد مجاز است.',429);
 const b=await readJson(req);if(!b||typeof b.challengeId!=='string'||!(STAGES as readonly string[]).includes(b.stage))return bad();
 const row=await prismaStore.get(b.challengeId);if(!row||row.purpose!=='FAMILY_VERIFY'||row.userId!==s.id||row.familyMemberId!==id)return bad();
 const m=await db.familyMember.findFirst({where:{id:id,guardianId:s.id},select:{descriptorEnc:true,biometricConsentAt:true}});if(!m?.descriptorEnc||!m.biometricConsentAt)return bad();
 let template:any;try{template=JSON.parse(decText(m.descriptorEnc))}catch{return bad()}if(!validDescriptor(template))return bad();
 const r=await runStage(prismaStore,row.id,b.stage as Stage,b,ctxFor(template));
 if(r.ok)return NextResponse.json({ok:true,next:r.next,done:r.done});
 if(!r.soft)await audit(s.id,'FAMILY_FACE_STAGE_FAILED',id,b.stage+':'+r.code).catch(()=>{});
 return failResponse(r,'تعداد تلاش‌ها به سقف رسید؛ چالش بسته شد. دوباره شروع کنید.')}
