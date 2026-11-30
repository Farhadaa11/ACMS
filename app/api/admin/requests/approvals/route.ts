import {NextRequest,NextResponse} from 'next/server';
import {z} from 'zod';
import {db} from '@/lib/db';
import {requireRole,writeAuditTx} from '@/lib/auth';
import {requestScope} from '@/lib/access';
import {canMoveRequest,checkSecondApprover} from '@/lib/request-status';
import {applyStatus} from '@/lib/request-workflow';
import {blockedByIdentityReview} from '@/lib/face-review-core';

const ROLES=['SUPER_ADMIN','CONSULAR_ADMIN','DEPT_MANAGER','OFFICER','PASSPORT_OFFICER','MEDIA_OFFICER','MARRIAGE_OFFICER','STUDENT_OFFICER','DOCUMENTS_OFFICER','FINANCE'];
const json=(body:object,status=200)=>NextResponse.json(body,{status});
const no=()=>json({error:'دسترسی مجاز نیست.'},403);

/** فهرست تأییدهای در انتظار (فقط پرونده‌های در دامنهٔ دید کاربر). */
export async function GET(){
 const u=await requireRole(ROLES);if(!u)return no();
 const sc=await requestScope(u);if(!sc||!(sc.perms as string[]).includes('case.approve'))return no();
 const rows=await db.requestApproval.findMany({
  where:{status:'PENDING',request:sc.where},orderBy:{createdAt:'asc'},take:100,
  include:{request:{select:{trackingCode:true,status:true,applicantName:true,service:{select:{title:true}}}}},
 });
 return json(rows.map(r=>({...r,mine:r.requestedById===u.id})) as any);
}

/** تأیید یا رد توسط نفر دوم. */
export async function POST(req:NextRequest){
 const u=await requireRole(ROLES);if(!u)return no();
 const sc=await requestScope(u);if(!sc||!(sc.perms as string[]).includes('case.approve'))return no();
 const p=z.object({id:z.string(),decision:z.enum(['APPROVE','REJECT']),note:z.string().max(500).optional()}).safeParse(await req.json().catch(()=>null));
 if(!p.success)return json({error:'اطلاعات نامعتبر است.'},400);

 const ap=await db.requestApproval.findFirst({where:{id:p.data.id,status:'PENDING',request:sc.where},include:{request:true}});
 if(!ap)return json({error:'درخواست تأیید یافت نشد.'},404);
 if(checkSecondApprover(ap.requestedById,u.id)==='SAME_PERSON')return json({error:'تأییدکننده باید غیر از درخواست‌دهنده باشد.'},403);

 const approve=p.data.decision==='APPROVE';
 if(approve&&blockedByIdentityReview(ap.request.identityReview,ap.toStatus))
  return json({error:'هویت متقاضی هنوز تأیید نشده است؛ ابتدا هویت را تأیید کنید.',code:'IDENTITY_REVIEW_PENDING'},409);
 if(approve&&!canMoveRequest(ap.request.status,ap.toStatus,{override:u.role==='SUPER_ADMIN'}))
  return json({error:'این تغییر وضعیت در گردش‌کار مجاز نیست.'},409);

 // تصمیم اتمی: فقط یک نفر می‌تواند یک درخواست PENDING را تعیین‌تکلیف کند
 const claimed=await db.$transaction(async tx=>{
  const c=await tx.requestApproval.updateMany({where:{id:ap.id,status:'PENDING'},data:{status:approve?'APPROVED':'REJECTED',decidedById:u.id,decidedAt:new Date()}});
  if(c.count===1)await writeAuditTx(tx,u.id,approve?'REQUEST_APPROVAL_APPROVED':'REQUEST_APPROVAL_REJECTED',ap.request.trackingCode+':'+ap.toStatus);
  return c;
 });
 if(claimed.count!==1)return json({error:'این درخواست قبلاً تعیین‌تکلیف شده است.'},409);
 if(!approve)return json({ok:true,applied:false});

 const ok=await applyStatus(ap.request,ap.toStatus,p.data.note||ap.note||'با تأیید نفر دوم اعمال شد.',u.username);
 if(!ok)return json({error:'پرونده هم‌زمان تغییر کرد؛ دوباره درخواست ثبت کنید.'},409);
 return json({ok:true,applied:true});
}
