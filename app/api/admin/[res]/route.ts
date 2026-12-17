import {FINANCE_QUEUE_STATUSES} from '@/lib/payment-core';
import {decideFinance,receiptMismatches} from '@/lib/finance-core';
import {NextRequest,NextResponse} from 'next/server';
import bcrypt from 'bcryptjs';import {randomBytes} from 'crypto';import {tempPasswordFields,stripSecrets} from '@/lib/biometric-access-core';import {activeLink,sendDirect} from '@/lib/notifications/service';
import {z} from 'zod';
import {db} from '@/lib/db';
import {audit,writeAuditTx} from '@/lib/auth';
import {actor,forbidden,badInput,type Actor} from '@/lib/guard';
import {requestScope} from '@/lib/access';
import {textToSchema} from '@/lib/forms';
import {validateStaffNew,validateStaffEdit} from '@/lib/validation/profile';
import {parseDataUrl,prepareFace,discard,faceData} from '@/lib/face/store';
import {assignableRoles,canManageTarget,validateAssignment,isSectionRole,SECTION_ROLE_DEPT,CASE_AUDIT_PREFIXES} from '@/lib/rbac-core';

// همهٔ تصمیم‌های دسترسی این فایل در سرور و بر پایهٔ «مجوز مؤثر + شعبه/بخش کاربر از دیتابیس» است؛ نه نقش ثابت در کد.
export const dynamic='force-dynamic';
type C={params:Promise<{res:string}>};
const can=(a:Actor,p:string)=>(a.permissions as string[]).includes(p);
const scopeOf=(a:Actor)=>requestScope({id:a.id,username:a.username,fullName:'',role:a.role});
const gone=()=>NextResponse.json({error:'این عملیات منتقل شده است؛ از «مدیریت شعب و نمایندگی‌ها» استفاده کنید.'},{status:410});
// جلوگیری از CSV/Formula injection در Excel (نام متقاضی توسط شهروند وارد می‌شود)
const csvCell=(v:unknown)=>{let t=String(v??'');if(/^[=+\-@\t\r]/.test(t))t="'"+t;return '"'+t.replace(/"/g,'""')+'"'};
const PASSWORD=z.string().min(10).max(128).regex(/[A-Za-z]/).regex(/[0-9]/);

export async function GET(req:NextRequest,{params}:C){
 const {res}=await params;const a=await actor();if(!a||a.role==='CITIZEN')return forbidden();const r=res;

 if(r==='stats'){
  if(!can(a,'report.view'))return forbidden();const sc=await scopeOf(a);if(!sc)return forbidden();
  const fin=can(a,'finance.view');const pw={request:sc.where};
  const [total,users,rev,byStatus,byOffice,pending]=await Promise.all([
   db.consularRequest.count({where:sc.where}),
   a.role==='SUPER_ADMIN'?db.user.count({where:{role:'CITIZEN'}}):Promise.resolve(null),
   fin?db.payment.groupBy({by:['currency'],where:{status:'APPROVED',...pw},_sum:{amount:true}}):Promise.resolve([]),
   db.consularRequest.groupBy({by:['status'],where:sc.where,_count:true}),
   db.consularRequest.groupBy({by:['assignedOffice'],where:sc.where,_count:true}),
   fin?db.payment.count({where:{status:'PENDING',...pw}}):Promise.resolve(null)]);
  const revenueRial=fin?rev.reduce((sum:any,x:any)=>sum+(x.currency==='IRR'?x._sum.amount||0:x.currency==='IRT'?(x._sum.amount||0)*10:0),0):null;
  return NextResponse.json({total,users,revenueRial,byStatus,byOffice,pending})}

 if(r==='users'){
  if(!can(a,'staff.manage')&&!can(a,'it.users'))return forbidden();
  const select={id:true,username:true,fullName:true,role:true,active:true,permissions:true,lastLoginAt:true,createdAt:true,consulateId:true,departmentId:true,lockedUntil:true,failedLogins:true,phone:true,employeeNo:true,jobTitle:true,faceProfile:{select:{id:true}}};
  let where:any={};
  if(a.role==='SUPER_ADMIN'||a.role==='IT_ADMIN'){/* همه */}
  else{if(!a.consulateId)return forbidden();// مدیر شعبه: کارکنان شعبهٔ خود + شهروندانی که پروندهٔ همین شعبه دارند
   where={OR:[{consulateId:a.consulateId},{role:'CITIZEN',requests:{some:{consulateId:a.consulateId}}}]}}
  return NextResponse.json(stripSecrets((await db.user.findMany({where,select,orderBy:{createdAt:'desc'},take:300})).map(({faceProfile,...u})=>({...u,hasFace:!!faceProfile}))))}

 if(r==='payments'){
  if(!can(a,'finance.view'))return forbidden();const sc=await scopeOf(a);if(!sc)return forbidden();
  const payments=await db.payment.findMany({where:{request:sc.where},select:{id:true,requestId:true,amount:true,reference:true,status:true,method:true,approvedBy:true,invoiceId:true,currency:true,gateway:true,gatewayRef:true,gatewayTxId:true,failureCode:true,verifiedAt:true,rejectReason:true,receiptDocumentId:true,bankPaidAt:true,bankTraceNumber:true,receiptOcrStatus:true,receiptDateMatch:true,receiptAmountMatch:true,receiptTraceMatch:true,receiptBankMatch:true,receiptOcrData:true,createdAt:true,request:{select:{trackingCode:true,applicantName:true}}},orderBy:{createdAt:'desc'},take:300});
  return NextResponse.json(payments.map(({receiptOcrData,...p})=>{let o:Record<string,unknown>={};try{const raw=JSON.parse(receiptOcrData||'{}');for(const k of ['paymentDate','amount','traceNumber','bankName','amountCurrency','extractedAmountRial','extractedDate','extractedTrace'])if(typeof raw[k]==='string'||typeof raw[k]==='number')o[k]=String(raw[k]).slice(0,180)}catch{}return {...p,receiptOcrFields:o}}))}

 if(r==='complaints'){if(!can(a,'complaints.manage'))return forbidden();return NextResponse.json(await db.complaint.findMany({orderBy:{createdAt:'desc'},take:200}))}

 if(r==='audit'){
  let where:any;
  if(a.role==='SUPER_ADMIN')where={};
  else if(can(a,'audit.view')&&a.consulateId)where={user:{is:{consulateId:a.consulateId}}};
  else if(can(a,'it.logs'))where={NOT:{OR:CASE_AUDIT_PREFIXES.map(p=>({action:{startsWith:p}}))}};// گزارش فنی بدون محتوای پرونده‌ها
  else return forbidden();
  return NextResponse.json(await db.auditLog.findMany({where,include:{user:{select:{username:true}}},orderBy:{createdAt:'desc'},take:200}))}

 if(r==='departments'){if(!can(a,'case.review')&&!can(a,'staff.manage')&&!can(a,'branch.view'))return forbidden();return NextResponse.json(await db.department.findMany({orderBy:{title:'asc'}}))}
 if(r==='consulates'){
  const all=a.role==='SUPER_ADMIN'||a.role==='IT_ADMIN';
  if(!all&&!a.consulateId)return NextResponse.json([]);
  return NextResponse.json(await db.consulate.findMany({where:all?{}:{id:a.consulateId!},orderBy:{name:'asc'}}))}
 if(r==='announcements')return NextResponse.json(await db.announcement.findMany({where:(a.role==='SUPER_ADMIN'||a.role==='IT_ADMIN')?{}:{published:true},orderBy:{createdAt:'desc'}}));

 if(r==='export'){
  if(!can(a,'export.data'))return forbidden();const sc=await scopeOf(a);if(!sc)return forbidden();
  const rows=await db.consularRequest.findMany({where:sc.where,include:{service:true},orderBy:{createdAt:'desc'},take:5000});
  const csv='\ufeffcode,service,applicant,status,payment,office,date\n'+rows.map(x=>[x.trackingCode,x.service.title,x.applicantName,x.status,x.paymentStatus,x.assignedOffice,x.createdAt.toISOString()].map(csvCell).join(',')).join('\n');
  await audit(a.id,'EXPORT_CSV',undefined,'rows='+rows.length);
  return new NextResponse(csv,{headers:{'content-type':'text/csv; charset=utf-8','content-disposition':'attachment; filename=acms-requests.csv','cache-control':'private, no-store'}})}
 return forbidden()}

export async function POST(req:NextRequest,{params}:C){
 const {res}=await params;const a=await actor();if(!a||a.role==='CITIZEN')return forbidden();const r=res;
 try{const b=await req.json();
  if(r==='announcements'){
   if(a.role!=='SUPER_ADMIN')return forbidden();// اطلاعیه عمومی و سراسری است
   const d=z.object({title:z.string().min(3).max(200),body:z.string().min(3).max(4000)}).parse(b);await db.announcement.create({data:d});await audit(a.id,'ANNOUNCEMENT_CREATED',d.title)}
  else if(r==='consulates')return gone();
  else if(r==='users'){
   if(!can(a,'staff.manage'))return forbidden();
   // همهٔ فیلدها اجباری‌اند؛ خطا به‌تفکیک فیلد برگردانده می‌شود.
   const isSuper=a.role==='SUPER_ADMIN';
    // قاعدهٔ «مدیر کنسولی به رمز کارمند دسترسی ندارد»: مدیر شعبه رمز نمی‌فرستد و نمی‌بیند؛ رمز اولیهٔ تصادفی را سرور می‌سازد و فقط مدیر کل با «بازنشانی رمز» اعتبار ورود صادر می‌کند.
    if(!isSuper&&b&&typeof b.password==='string'&&b.password)return badInput('مدیر شعبه رمز کارمند را تعیین نمی‌کند؛ رمز اولیه توسط مدیر کل صادر می‌شود.');
    const sv=validateStaffNew(b,{passwordRequired:isSuper});if(!sv.ok)return NextResponse.json({error:sv.error,fields:sv.errors},{status:400});
   const ex=z.object({role:z.string(),consulateId:z.string().nullish(),departmentId:z.string().nullish(),permissions:z.string().max(300).default('')}).parse(b);
   const d={...sv.data,...ex};
   if(!assignableRoles(a.role).includes(d.role))return forbidden();// مدیر شعبه نمی‌تواند مدیر/IT/مدیر کل بسازد
   // مدیر شعبه فقط در شعبهٔ خودش؛ مقدار ارسالی مرورگر نادیده/رد می‌شود.
   let consulateId=d.consulateId||null;
   if(a.role==='CONSULAR_ADMIN'){if(!a.consulateId||(consulateId&&consulateId!==a.consulateId))return forbidden();consulateId=a.consulateId}
   let dept:{id:string;code:string}|null=null;
   if(isSectionRole(d.role))dept=await db.department.findUnique({where:{code:SECTION_ROLE_DEPT[d.role]},select:{id:true,code:true}});
   else if(d.departmentId)dept=await db.department.findUnique({where:{id:d.departmentId},select:{id:true,code:true}});
   const bad=validateAssignment({role:d.role,consulateId,departmentCode:dept?.code});if(bad)return badInput(bad);
   if(consulateId&&!await db.consulate.findFirst({where:{id:consulateId,active:true}}))return badInput('شعبهٔ انتخاب‌شده معتبر یا فعال نیست.');
   // مجوز اختصاصی هنگام ایجاد فقط توسط مدیر کل (مدیر شعبه نمی‌تواند مجوز پنهان بدهد)
   const perms=a.role==='SUPER_ADMIN'?d.permissions:'';
   // عکس ۳×۴ اجباری است؛ مرجع تأیید چهرهٔ زنده در هر ورود.
   const photo=parseDataUrl(b.photo);if(!photo)return NextResponse.json({error:'عکس ۳×۴ کارمند الزامی است (JPEG یا PNG، حداکثر ۱٫۵ مگابایت).',fields:{photo:'عکس ۳×۴ الزامی است.'}},{status:400});
   const f=await prepareFace(photo,b.photoDescriptor);if(!f.ok)return NextResponse.json({error:f.error,fields:{photo:f.error}},{status:400});
   try{await db.user.create({data:{username:d.username,fullName:d.fullName,phone:d.phone,employeeNo:d.employeeNo,jobTitle:d.jobTitle,role:d.role,consulateId,departmentId:dept?.id??null,permissions:perms,passwordHash:await bcrypt.hash(isSuper?d.password:randomBytes(24).toString('base64url')+'#Aa1',12),...tempPasswordFields(new Date()),faceProfile:{create:faceData(f.prep,a.id)}}})}
   catch(e){await discard(f.prep);throw e}
   await audit(a.id,'STAFF_CREATED',d.username,JSON.stringify({role:d.role,consulateId,credentials:isSuper?'set-by-super':'pending-super'}))}
  else return badInput();
  return NextResponse.json({ok:true},{status:201})}
 catch(e:any){return badInput(e?.code==='P2002'?'این نام کاربری قبلاً ثبت شده است.':undefined)}}

export async function PATCH(req:NextRequest,{params}:C){
 const {res}=await params;const a=await actor();if(!a||a.role==='CITIZEN')return forbidden();const r=res;
 try{const b=await req.json();
  if(r==='payments'){
   if(!can(a,'finance.approve'))return forbidden();const sc=await scopeOf(a);if(!sc)return forbidden();
   const d=z.object({id:z.string(),action:z.enum(['approve','reject']).default('approve'),reason:z.string().max(300).optional(),overrideReason:z.string().max(300).optional()}).parse(b);
   const p=await db.payment.findFirst({where:{id:d.id,request:sc.where},include:{request:{select:{status:true,consulateId:true,trackingCode:true,userId:true,service:{select:{title:true,departmentId:true}}}}}});// فقط پرداخت‌های همین دامنه
   if(!p)return NextResponse.json({error:'پرداخت یافت نشد یا خارج از دسترسی شماست.'},{status:404});
   const inv=p.invoiceId?await db.invoice.findUnique({where:{id:p.invoiceId},select:{status:true,convertedAmount:true,convertedCurrency:true}}):null;
   const dec=decideFinance(p,inv,d.action==='reject'?'REJECT':'APPROVE',d.reason,d.overrideReason);
   if(!dec.ok){await audit(a.id,'PAYMENT_FINANCE_BLOCKED',p.reference,dec.code).catch(()=>{});return NextResponse.json({error:dec.message,code:dec.code},{status:409})}
   // شرط وضعیت در خود UPDATE: دو تصمیم هم‌زمان روی یک پرداخت ممکن نیست.
   let done:boolean;
   try{done=await db.$transaction(async tx=>{
    const up=await tx.payment.updateMany({where:{id:p.id,status:{in:[...FINANCE_QUEUE_STATUSES]}},data:dec.to==='APPROVED'?{status:'APPROVED',approvedBy:a.username}:{status:'REJECTED',approvedBy:a.username,rejectReason:d.reason!.trim()}});
    if(up.count!==1)return false;
    if(dec.to==='APPROVED'){
     // شرط وضعیت در خود UPDATE: فاکتور باطل/پرداخت‌شده یا پروندهٔ از قبل PAID نباید دوباره تأیید شود؛ شکست = rollback کامل.
     if(p.invoiceId){const iv=await tx.invoice.updateMany({where:{id:p.invoiceId,status:{in:['ISSUED','PENDING_APPROVAL']}},data:{status:'PAID'}});if(iv.count!==1)throw new Error('FINANCE_INVOICE_STATE')}
     const rq=await tx.consularRequest.updateMany({where:{id:p.requestId,paymentStatus:{not:'PAID'}},data:{paymentStatus:'PAID',paymentReference:p.reference}});
     if(rq.count!==1)throw new Error('FINANCE_REQUEST_ALREADY_PAID');
     const dept=p.request.service?.departmentId?await tx.department.findUnique({where:{id:p.request.service.departmentId},select:{title:true}}):null;
     const department=dept?.title||p.request.service?.title||'بخش خدمات کنسولی';
     const message=`پرداخت پرونده ${p.request.trackingCode} توسط واحد مالی تأیید شد؛ پرونده برای بررسی به ${department} ارجاع شد.`;
     await tx.requestEvent.create({data:{requestId:p.requestId,status:p.request.status,fromStatus:p.request.status,consulateId:p.request.consulateId,message,actor:'FINANCE'}});
     if(p.request.userId)await tx.message.create({data:{userId:p.request.userId,requestId:p.requestId,body:message}});
    }else{
     // رد رسید: رزرو پرداخت آزاد می‌شود و شهروند در همان تراکنش پیام و رویداد پرونده دریافت می‌کند.
     const rejectionReason=(d.reason||'').trim().slice(0,300);
     await tx.consularRequest.updateMany({where:{id:p.requestId,paymentStatus:'PENDING_APPROVAL'},data:{paymentStatus:'UNPAID'}});
     if(p.invoiceId)await tx.invoice.updateMany({where:{id:p.invoiceId,status:'PENDING_APPROVAL'},data:{status:'ISSUED'}});
     const message=`رسید پرداخت پرونده ${p.request.trackingCode} رد شد. دلیل: ${rejectionReason||'رسید نیازمند اصلاح است.'} لطفاً اطلاعات رسید را اصلاح و دوباره ارسال کنید.`;
     await tx.requestEvent.create({data:{requestId:p.requestId,status:p.request.status,fromStatus:p.request.status,consulateId:p.request.consulateId,message,actor:'FINANCE'}});
     if(p.request.userId)await tx.message.create({data:{userId:p.request.userId,requestId:p.requestId,body:message}});
    }
    // یک تصمیم مالی = یک منبع حقیقت: وضعیت مدرک رسید همین پرداخت هم در همین تراکنش با تصمیم مالی هم‌خوان می‌شود.
    if(p.receiptDocumentId)await tx.document.updateMany({where:{id:p.receiptDocumentId,status:{in:['PENDING','NEEDS_CORRECTION']}},data:dec.to==='APPROVED'?{status:'APPROVED',reviewNote:null}:{status:'REJECTED',reviewNote:(d.reason||'').trim().slice(0,500)||null}});
    // ردپای ممیزی هم‌تراکنشی: یا تصمیم + ردپا هر دو ثبت می‌شوند، یا هیچ‌کدام.
    await writeAuditTx(tx,a.id,dec.to==='APPROVED'?'PAYMENT_APPROVED':'PAYMENT_REJECTED',p.reference,dec.to==='REJECTED'?d.reason:dec.overridden?'RECEIPT_MISMATCH_OVERRIDE:'+receiptMismatches(p).join(',')+':'+d.overrideReason!.trim():undefined);
    return true})}
   catch(e:any){if(typeof e?.message==='string'&&e.message.startsWith('FINANCE_')){await audit(a.id,'PAYMENT_FINANCE_BLOCKED',p.reference,e.message).catch(()=>{});return NextResponse.json({error:'وضعیت فاکتور یا پرونده تغییر کرده است؛ تأیید انجام نشد.',code:e.message},{status:409})}throw e}
   if(!done)return NextResponse.json({error:'این پرداخت هم‌زمان توسط شخص دیگری بررسی شد.'},{status:409});
  }
  else if(r==='complaints'){
   if(!can(a,'complaints.manage'))return forbidden();
   const d=z.object({id:z.string(),status:z.enum(['RECEIVED','IN_REVIEW','CLOSED'])}).parse(b);await db.complaint.update({where:{id:d.id},data:{status:d.status}});await audit(a.id,'COMPLAINT_'+d.status,d.id)}
  else if(r==='users'){
   const {id}=z.object({id:z.string()}).parse(b);
   const t=await db.user.findUnique({where:{id},select:{id:true,role:true,consulateId:true}});
   if(!t)return badInput();
   if(b.unlock===true){// رفع مشکل ورود: IT یا مدیر (در دامنهٔ خود)
    if(!can(a,'it.users')&&!can(a,'staff.manage'))return forbidden();
    if(!canManageTarget(a,t,'unlock'))return forbidden();
    await db.user.update({where:{id},data:{failedLogins:0,lockedUntil:null}});await audit(a.id,'USER_UNLOCKED',id);return NextResponse.json({ok:true})}
   if(!can(a,'staff.manage')||!canManageTarget(a,t,'staff'))return forbidden();
   if(b.edit===true){// اصلاح مشخصات کارمند: همهٔ فیلدها اجباری
    const ev=validateStaffEdit(b);if(!ev.ok)return NextResponse.json({error:ev.error,fields:ev.errors},{status:400});
    await db.user.update({where:{id},data:ev.data});await audit(a.id,'STAFF_EDITED',id);return NextResponse.json({ok:true})}
   if(b.resetPassword===true){
    // مدیر شعبه هرگز رمز را نمی‌بیند: رمز موقت فقط از کانال روبیکای خود کارمند ارسال می‌شود. فقط مدیر کل می‌تواند رمز موقت را مستقیم دریافت کند.
    const temp=randomBytes(9).toString('base64url')+'#Aa1';
    const viaMessenger=a.role!=='SUPER_ADMIN';
    if(viaMessenger&&!(await activeLink(id)))return badInput('کارمند به روبیکا متصل نیست؛ بازنشانی رمز فقط توسط مدیر کل ممکن است.');
    await db.user.update({where:{id},data:{passwordHash:await bcrypt.hash(temp,12),failedLogins:0,lockedUntil:null,sessionVersion:{increment:1},...tempPasswordFields(new Date())}});
    if(viaMessenger){const sent=await sendDirect(id,'رمز موقت ACMS: '+temp+'\nتا ۲۴ ساعت معتبر است و در اولین ورود باید تغییر کند.','TEMP_PASSWORD');
     if(!sent.ok){await audit(a.id,'PASSWORD_RESET_SEND_FAILED',id);return NextResponse.json({error:'ارسال رمز موقت ناموفق بود؛ دوباره تلاش کنید.'},{status:502})}}
    await audit(a.id,'PASSWORD_RESET',id,viaMessenger?'via=messenger':'via=super');return NextResponse.json(viaMessenger?{ok:true,delivered:'messenger'}:{ok:true,temp})}
   const d=z.object({active:z.boolean()}).parse(b);
   await db.user.update({where:{id},data:{active:d.active}});await audit(a.id,'USER_ACTIVE_'+d.active,id)}
  else if(r==='services'){
   if(a.role!=='SUPER_ADMIN')return forbidden();// کاتالوگ خدمات تنظیم سراسری سازمان است
   const d=z.object({id:z.string(),title:z.string().min(2).optional(),fee:z.number().int().min(0).optional(),estimatedDays:z.number().int().min(1).optional(),requirements:z.string().optional(),active:z.boolean().optional(),fieldsText:z.string().max(4000).optional()}).parse(b);
   if(d.fee!==undefined)return badInput('تعرفه فقط از بخش «مدیریت تعرفه» (با ثبت دلیل و تاریخچه) تغییر می‌کند.');
   const {id,fieldsText,...data}=d;await db.service.update({where:{id},data:{...data,...(fieldsText!==undefined?{formSchema:textToSchema(fieldsText)}:{})}});await audit(a.id,'SERVICE_UPDATED',id)}
  else return forbidden();
  return NextResponse.json({ok:true})}
 catch{return badInput()}}

export async function DELETE(req:NextRequest,{params}:C){
 const {res}=await params;const a=await actor();if(!a||a.role!=='SUPER_ADMIN')return forbidden();
 const id=req.nextUrl.searchParams.get('id');if(!id)return badInput();const r=res;
 try{
  if(r==='announcements')await db.announcement.delete({where:{id}});
  else if(r==='services')await db.service.update({where:{id},data:{active:false}});
  else if(r==='consulates')return gone();// حذف شعبه به‌خاطر Cascade خطرناک بود؛ فقط غیرفعال‌سازی در «مدیریت شعب»
  else return badInput();
  await audit(a.id,'DELETE_'+r,id);return NextResponse.json({ok:true})}
 catch{return badInput()}}
