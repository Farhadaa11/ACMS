import {NextRequest,NextResponse} from 'next/server';
import {db} from '@/lib/db';
import {getSession} from '@/lib/auth';
import {biometricProvider} from '@/lib/biometric-provider';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(_req:NextRequest,{params}:{params:Promise<{id:string}>}) {
 const session=await getSession();
 if(!session||session.role!=='CITIZEN')return NextResponse.json({error:{code:'UNAUTHORIZED',message:'نشست معتبر نیست.',requestId:'unknown'}},{status:401});
 const {id}=await params;
 const row=await db.verificationSession.findFirst({where:{id,userId:session.id},select:{id:true,status:true,expiresAt:true,consumedAt:true}});
 if(!row)return NextResponse.json({error:{code:'CHALLENGE_NOT_FOUND',message:'چالش یافت نشد.',requestId:'unknown'}},{status:404});
 if(row.consumedAt||row.expiresAt<=new Date())return NextResponse.json({challengeId:id,status:'failed',reason:'expired'});
 const status=await biometricProvider.getVerdict(id);
 return NextResponse.json({challengeId:id,status,expiresAt:row.expiresAt.toISOString()},{headers:{'Cache-Control':'private, no-store'}});
}
