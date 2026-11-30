import {NextRequest,NextResponse} from 'next/server';import {z} from 'zod';
import {db} from '@/lib/db';import {requireRole,writeAuditTx} from '@/lib/auth';import {requestScope} from '@/lib/access';
import {applyStatus} from '@/lib/request-workflow';
export const dynamic='force-dynamic';
const ROLES=['SUPER_ADMIN','CONSULAR_ADMIN','DEPT_MANAGER','OFFICER','PASSPORT_OFFICER','MEDIA_OFFICER','MARRIAGE_OFFICER','STUDENT_OFFICER','DOCUMENTS_OFFICER'];
const json=(b:object,s=200)=>NextResponse.json(b,{status:s});
/** تأیید/رد هویت متقاضی توسط کارمند برای پروندهٔ «مشکوک / در حال بررسی». پس از تأیید، گردش‌کار عادی ادامه می‌یابد. */
export async function POST(req:NextRequest){
 const u=await requireRole(ROLES);if(!u)return json({error:'دسترسی مجاز نیست.'},403);
 const sc=await requestScope(u);if(!sc||!(sc.perms as string[]).includes('case.review'))return json({error:'دسترسی مجاز نیست.'},403);
 const p=z.object({id:z.string(),decision:z.enum(['APPROVE','REJECT']),note:z.string().max(500).optional()}).safeParse(await req.json().catch(()=>null));
 if(!p.success)return json({error:'درخواست نامعتبر است.'},400);
 const cur=await db.consularRequest.findFirst({where:{id:p.data.id,...sc.where}});
 if(!cur)return json({error:'پرونده یافت نشد یا خارج از دسترسی شماست.'},404);
 if(cur.identityReview!=='PENDING')return json({error:'این پرونده در انتظار تأیید هویت نیست.'},409);
 const ok=p.data.decision==='APPROVE';
 class Conflict extends Error{}
 try{
  await db.$transaction(async tx=>{
   const upd=await tx.consularRequest.updateMany({where:{id:cur.id,identityReview:'PENDING'},data:{identityReview:ok?'APPROVED':'REJECTED',identityReviewBy:u.username,identityReviewAt:new Date()}});
   if(upd.count!==1)throw new Conflict();
   await tx.requestEvent.create({data:{requestId:cur.id,status:cur.status,fromStatus:cur.status,message:ok?'هویت متقاضی توسط کارمند تأیید شد.':'هویت متقاضی تأیید نشد.'+(p.data.note?' '+p.data.note:''),actor:u.username,consulateId:cur.consulateId}});
   if(cur.userId){
    const left=await tx.consularRequest.count({where:{userId:cur.userId,identityReview:'PENDING'}});
    if(ok&&left===0)await tx.user.update({where:{id:cur.userId},data:{faceReviewStatus:'APPROVED'}});
    if(!ok)await tx.user.update({where:{id:cur.userId},data:{faceReviewStatus:'REJECTED',sessionVersion:{increment:1}}});
   }
   // Audit در همان تراکنش: شکست Audit کل تصمیم را برمی‌گرداند (fail-closed).
   await writeAuditTx(tx,u.id,ok?'IDENTITY_REVIEW_APPROVED':'IDENTITY_REVIEW_REJECTED',cur.trackingCode,p.data.note);
  });
 }catch(e){if(e instanceof Conflict)return json({error:'هم‌زمان توسط شخص دیگری تعیین تکلیف شد.'},409);throw e}
 if(!ok)await applyStatus(cur,'REJECTED',p.data.note||'هویت متقاضی تأیید نشد.',u.username).catch(()=>false);
 return json({ok:true})}
