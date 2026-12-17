import {NextRequest,NextResponse} from 'next/server';
import {db} from '@/lib/db';
import {writeAuditTx} from '@/lib/auth';
import {bearerMatches} from '@/lib/http-core';
import {slaState,DONE_STATUSES,PAUSED_STATUSES} from '@/lib/sla';

export const dynamic='force-dynamic';
const ok=(req:NextRequest)=>bearerMatches(req.headers.get('authorization'),process.env.CRON_SECRET);

/** پرونده‌های باز با SLA گذشته را یک‌بار علامت می‌زند و در تاریخچهٔ پرونده و ممیزی ثبت می‌کند. هر ساعت صدا بزنید. */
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
  // به‌روزرسانی شرطی: اگر اجرای هم‌زمان دیگری زودتر علامت زده باشد، دوباره ثبت نمی‌شود
  const done=await db.$transaction(async tx=>{
   const claimed=await tx.consularRequest.updateMany({where:{id:r.id,slaAlertedAt:null},data:{slaAlertedAt:now}});
   if(claimed.count!==1)return false;
   await tx.requestEvent.create({data:{requestId:r.id,status:r.status,consulateId:r.consulateId,message:'مهلت رسیدگی (SLA) این پرونده به پایان رسید.',actor:'system'}});
   await writeAuditTx(tx,undefined,'SLA_BREACHED',r.trackingCode,s.dueAt.toISOString());
   return true;
  });
  if(!done)continue;
  breached++;
 }
 return NextResponse.json({checked:open.length,breached});
}
export const GET=run;export const POST=run;
