import {NextRequest,NextResponse} from 'next/server';
import {db} from '@/lib/db';
import {writeAuditTx} from '@/lib/auth';
import {bearerMatches} from '@/lib/http-core';
import {slaState,DONE_STATUSES,PAUSED_STATUSES} from '@/lib/sla';

export const dynamic='force-dynamic';
const ok=(req:NextRequest)=>bearerMatches(req.headers.get('authorization'),process.env.CRON_SECRET);

/** ظ¾ط±ظˆظ†ط¯ظ‡â€Œظ‡ط§غŒ ط¨ط§ط² ط¨ط§ SLA ع¯ط°ط´طھظ‡ ط±ط§ غŒع©â€Œط¨ط§ط± ط¹ظ„ط§ظ…طھ ظ…غŒâ€Œط²ظ†ط¯ ظˆ ط¯ط± طھط§ط±غŒط®ع†ظ‡ظ” ظ¾ط±ظˆظ†ط¯ظ‡ ظˆ ظ…ظ…غŒط²غŒ ط«ط¨طھ ظ…غŒâ€Œع©ظ†ط¯. ظ‡ط± ط³ط§ط¹طھ طµط¯ط§ ط¨ط²ظ†غŒط¯. */
async function run(req:NextRequest){
 if(!ok(req))return NextResponse.json({error:'unauthorized'},{status:401});
 const weekend=(process.env.SLA_WEEKEND??'5').split(',').map(Number).filter(n=>Number.isInteger(n)&&n>=0&&n<=6);
 const open=await db.consularRequest.findMany({
  where:{slaAlertedAt:null,status:{notIn:[...DONE_STATUSES,...PAUSED_STATUSES]}},
  include:{service:{select:{estimatedDays:true}}},orderBy:{createdAt:'asc'},take:500,
 });
 const now=new Date();let breached=0;
 for(const r of open){
  const s=slaState({createdAt:r.createdAt,estimatedDays:r.service.estimatedDays,status:r.status,now,weekend});
  if(s.state!=='BREACHED')continue;
  // ط¨ظ‡â€Œط±ظˆط²ط±ط³ط§ظ†غŒ ط´ط±ط·غŒ: ط§ع¯ط± ط§ط¬ط±ط§غŒ ظ‡ظ…â€Œط²ظ…ط§ظ† ط¯غŒع¯ط±غŒ ط²ظˆط¯طھط± ط¹ظ„ط§ظ…طھ ط²ط¯ظ‡ ط¨ط§ط´ط¯طŒ ط¯ظˆط¨ط§ط±ظ‡ ط«ط¨طھ ظ†ظ…غŒâ€Œط´ظˆط¯
  const done=await db.$transaction(async tx=>{
   const claimed=await tx.consularRequest.updateMany({where:{id:r.id,slaAlertedAt:null},data:{slaAlertedAt:now}});
   if(claimed.count!==1)return false;
   await tx.requestEvent.create({data:{requestId:r.id,status:r.status,consulateId:r.consulateId,message:'ظ…ظ‡ظ„طھ ط±ط³غŒط¯ع¯غŒ (SLA) ط§غŒظ† ظ¾ط±ظˆظ†ط¯ظ‡ ط¨ظ‡ ظ¾ط§غŒط§ظ† ط±ط³غŒط¯.',actor:'system'}});
   await writeAuditTx(tx,undefined,'SLA_BREACHED',r.trackingCode,s.dueAt.toISOString());
   return true;
  });
  if(!done)continue;
  breached++;
 }
 return NextResponse.json({checked:open.length,breached});
}
export const POST=run;
