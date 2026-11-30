// تغییر وضعیت پرونده (هستهٔ بدون وابستگی مستقیم به دیتابیس؛ برای آزمون با نمونهٔ ساختگی).
export type Cur={id:string;status:string;consulateId:string|null;trackingCode:string;userId:string|null;serviceId:string};
// db و enqueue عمداً با نوع ساده تعریف شده‌اند تا هم PrismaClient و هم نمونهٔ آزمایشی را بپذیرند.
export type WorkflowDeps={db:any;enqueueStatusChange:(req:any,to:string,key:string)=>Promise<unknown>;now?:()=>number};
/**
 * تغییر وضعیت را اتمی اعمال می‌کند: فقط اگر وضعیت هنوز همان است که کاربر دیده بود (جلوگیری از نوشتن روی تغییر هم‌زمان دیگری).
 * false = پرونده در این فاصله تغییر کرده است.
 */
export async function applyStatusWith(deps:WorkflowDeps,cur:Cur,to:string,message:string,actorName:string):Promise<boolean>{
 const {db,enqueueStatusChange}=deps,now=deps.now??Date.now;
 const done:boolean=await db.$transaction(async(tx:any)=>{
  const r=await tx.consularRequest.updateMany({where:{id:cur.id,status:cur.status},data:{status:to}});
  if(r.count!==1)return false;
  await tx.requestEvent.create({data:{requestId:cur.id,status:to,fromStatus:cur.status,consulateId:cur.consulateId,message,actor:actorName}});
  return true;
 });
 if(done){
  const service=await db.service.findUnique({where:{id:cur.serviceId},select:{title:true,code:true}});
  await enqueueStatusChange({id:cur.id,trackingCode:cur.trackingCode,userId:cur.userId,service},to,to+':'+Math.floor(now()/60000)).catch(()=>{});
 }
 return done;
}
