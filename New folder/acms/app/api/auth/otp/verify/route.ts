import {NextRequest,NextResponse} from 'next/server';
import {z} from 'zod';
import {db} from '@/lib/db';import {audit} from '@/lib/auth';import {clientIp} from '@/lib/ratelimit';import {rateLimitShared} from '@/lib/ratelimit-shared';
import {verifyOtpChallenge} from '@/lib/otp-login';import {afterFactors} from '@/lib/login-flow';
const schema=z.object({challengeId:z.string().min(10).max(64),code:z.string().min(4).max(12)});
export async function POST(req:NextRequest){
 const rl=await rateLimitShared('otp-verify:'+clientIp(req),30,10*60_000);if(!rl.ok)return NextResponse.json({error:'تلاش بیش از حد مجاز است. بعداً دوباره تلاش کنید.'},{status:429,headers:{'retry-after':String(rl.retryAfter)}});
 const p=schema.safeParse(await req.json().catch(()=>null));const fail=()=>NextResponse.json({error:'کد نادرست یا منقضی شده است. دوباره وارد شوید.'},{status:401});
 if(!p.success)return fail();
 try{
  const userId=await verifyOtpChallenge(p.data.challengeId,p.data.code);
  if(!userId){const c=await db.oTPVerification.findUnique({where:{id:p.data.challengeId},select:{userId:true}});if(c?.userId)await audit(c.userId,'OTP_FAILED').catch(()=>{});return fail()}
  const u=await db.user.findUnique({where:{id:userId}});if(!u||!u.active)return fail();
  const r=await afterFactors(u,clientIp(req),'PASSWORD_OTP');return NextResponse.json(r.body,{status:r.code})}
 catch{return fail()}}
