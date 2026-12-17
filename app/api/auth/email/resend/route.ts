import {NextRequest,NextResponse} from 'next/server';
import {z} from 'zod';
import {clientIp} from '@/lib/ratelimit';
import {rateLimitShared} from '@/lib/ratelimit-shared';
import {startEmailVerification} from '@/lib/email-verification';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const schema=z.object({email:z.string().email().max(254)});
export async function POST(req:NextRequest){
 const rl=await rateLimitShared(`email-resend:${clientIp(req)}`,10,15*60_000);
 if(!rl.ok)return NextResponse.json({error:'تعداد درخواست‌ها زیاد است. چند دقیقه دیگر دوباره امتحان کنید.',code:'RATE_LIMITED'},{status:429,headers:{'Retry-After':'900'}});
  const p=schema.safeParse(await req.json().catch(()=>null));
  if(!p.success)return NextResponse.json({ok:true});
  try{
   const r=await startEmailVerification(p.data.email,clientIp(req));
   if(!r.ok)return NextResponse.json({ok:true});
   return NextResponse.json({ok:true,challengeId:r.challengeId,expiresInSeconds:r.expiresInSeconds,maskedEmail:r.maskedEmail});
  }catch{return NextResponse.json({ok:true})}
}
