import {NextRequest,NextResponse} from 'next/server';
import {db} from '@/lib/db';
import {getSession,audit} from '@/lib/auth';
import {biometricProvider} from '@/lib/biometric-provider';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function PUT(req:NextRequest,{params}:{params:Promise<{id:string}>}) {
 const session=await getSession();
 if(!session||session.role!=='CITIZEN')return NextResponse.json({error:{code:'UNAUTHORIZED',message:'نشست معتبر نیست.',requestId:'unknown'}},{status:401});
 const {id}=await params;
 const row=await db.verificationSession.findFirst({where:{id,userId:session.id},select:{id:true,expiresAt:true,consumedAt:true}});
 if(!row||row.consumedAt||row.expiresAt<=new Date())return NextResponse.json({error:{code:'CHALLENGE_CLOSED',message:'چالش منقضی یا بسته شده است.',requestId:'unknown'}},{status:409});
 const form=await req.formData();
 const file=form.get('phrase');
 if(!(file instanceof Blob)||file.size===0||file.size>2_000_000)return NextResponse.json({error:{code:'PHRASE_INVALID',message:'صوت عبارت معتبر نیست.',requestId:'unknown'}},{status:400});
 const bytes=new Uint8Array(await file.arrayBuffer());
 const verdict=await biometricProvider.submitPhrase(id,bytes,'');
 await audit(session.id,'BIOMETRIC_PHRASE_SUBMITTED',id,verdict).catch(()=>{});
 return NextResponse.json({challengeId:id,status:verdict},{status:202,headers:{'Cache-Control':'private, no-store'}});
}
