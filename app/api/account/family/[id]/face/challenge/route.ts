import {NextRequest,NextResponse} from 'next/server';
import {db} from '@/lib/db';import {requireRole} from '@/lib/auth';import {requireAfghanCitizen} from '@/lib/portal-guard';import {clientIp} from '@/lib/ratelimit';import {rateLimitShared} from '@/lib/ratelimit-shared';import {newChallenge} from '@/lib/login-flow';
export const dynamic='force-dynamic';
export async function POST(req:NextRequest,{params}:{params:Promise<{id:string}>}){const {id}=await params;
 const s=await requireAfghanCitizen();if(!s)return NextResponse.json({error:'ابتدا وارد شوید.'},{status:401});
 const rl=await rateLimitShared('family-face-challenge:'+s.id+':'+clientIp(req),15,10*60_000);if(!rl.ok)return NextResponse.json({error:'تعداد تلاش‌ها بیش از حد مجاز است.'},{status:429});
 const m=await db.familyMember.findFirst({where:{id:id,guardianId:s.id},select:{id:true,photoStoredName:true,descriptorEnc:true,biometricConsentAt:true}});
 if(!m)return NextResponse.json({error:'عضو خانواده یافت نشد.'},{status:404});
 if(!m.photoStoredName||!m.descriptorEnc||!m.biometricConsentAt)return NextResponse.json({error:'ابتدا عکس سه‌درچهار عضو را ثبت و رضایت بیومتریک را تأیید کنید.'},{status:409});
 const c=await newChallenge('FAMILY_VERIFY',s.id,clientIp(req),'PASSWORD',m.id);
 return NextResponse.json({challengeId:c.id,steps:c.steps,voiceCode:c.voiceCode,expiresAt:c.expiresAt});
}
