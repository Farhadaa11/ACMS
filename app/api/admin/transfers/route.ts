import {NextRequest,NextResponse} from 'next/server';import {db} from '@/lib/db';import {actor,forbidden,badInput} from '@/lib/guard';import {audit,writeAuditTx} from '@/lib/auth';
import {canMove,screen,isCur} from '@/lib/transfer-core';
import {canAccessGlobalTransferDesk} from '@/lib/admin-access-core';import {adapterFor} from '@/lib/partners/adapter';
import {openField,CTX} from '@/lib/field-crypto';
import {requiredParties,govIdentityBlocks,transferExchangeRef} from '@/lib/transfer-gov-gate-core';import {govState,type GovSystem,GOV_SYSTEMS} from '@/lib/gov-integration-core';
const ser=(t:any)=>JSON.parse(JSON.stringify(t,(_,v)=>typeof v==='bigint'?v.toString():v));
// داده‌های انتقال شامل اطلاعات مالی و حساب بانکی است. چون مدل Transfer هنوز consulateId ندارد،
// فقط مدیر کل و واحد مالی سراسری (بدون تخصیص شعبه) مجاز به مشاهده‌اند.
const globalFinance = (a: Awaited<ReturnType<typeof actor>>) => !!a && canAccessGlobalTransferDesk(a.role, a.consulateId);
export async function GET(){const a=await actor();if(!globalFinance(a)||!a!.permissions.includes('finance.view'))return forbidden();
 const rows=await db.transfer.findMany({orderBy:{createdAt:'desc'},take:200,include:{partner:true}});
 // شمارهٔ مدرک هویتی مجوزی جدا از مشاهدهٔ اطلاعات مالی می‌خواهد؛ ارسال به شریک همچنان فقط در سرور رمزگشایی می‌شود.
 const canViewIdentity=a!.permissions.includes('transfer.identity.view');
 return NextResponse.json(ser(rows.map(t=>{const sender=JSON.parse(t.sender);return {...t,sender:JSON.stringify({...sender,idNo:canViewIdentity?openField(sender.idNo,CTX.transferSenderId):null})}})))}
/** ثبت نرخ (مسئول مالی): {fromCur,toCur,rate:"0.0012",source} */
export async function POST(req:NextRequest){const a=await actor();if(!a||a.role!=='SUPER_ADMIN'||!a.permissions.includes('rate.manage'))return forbidden();const b=await req.json().catch(()=>null);
 if(!b||!isCur(b.fromCur)||!isCur(b.toCur)||!/^\d{1,6}(\.\d{1,8})?$/.test(String(b.rate)))return badInput('نرخ نامعتبر است.');
 const [i,f='']=String(b.rate).split('.');const rateE8=BigInt(i+(f+'00000000').slice(0,8));if(rateE8<=0n)return badInput('نرخ نامعتبر است.');
 await db.fxRate.create({data:{fromCur:b.fromCur,toCur:b.toCur,rateE8,source:String(b.source||'manual').slice(0,60),createdBy:a.id}});
 await audit(a.id,'FX_RATE_SET',b.fromCur+'>'+b.toCur,String(b.rate));return NextResponse.json({ok:true})}
/** {id, action: clear|hold|reject|approve|submit|complete|cancel, note} */
export async function PATCH(req:NextRequest){
 const a=await actor();if(!a||!globalFinance(a)||!a.permissions.includes('finance.approve'))return forbidden();
 const b=await req.json().catch(()=>null);if(!b?.id||!b?.action)return badInput();
 if(!['clear','hold','reject','approve','submit','complete','cancel','reconcile'].includes(String(b.action)))return badInput('عملیات نامعتبر است.');
 const t=await db.transfer.findUnique({where:{id:String(b.id)},include:{partner:true}});if(!t)return badInput('پیدا نشد.');
 if(b.action==='reconcile'){
  // تطبیق با شریک: فقط برای انتقال‌های SUBMITTED و دارای شناسهٔ خارجی؛ نتیجهٔ PENDING هیچ تغییری نمی‌دهد.
  if(t.status!=='SUBMITTED'||!t.externalRef)return badInput('فقط انتقال ارسال‌شده و دارای شناسهٔ شریک قابل تطبیق است.');
  let st:'PENDING'|'COMPLETED'|'FAILED';
  try{st=await adapterFor(t.partner?.adapter||'').status(t.externalRef)}catch(e:any){return NextResponse.json({error:'استعلام وضعیت از شریک ممکن نشد؛ دوباره تلاش کنید.'},{status:502})}
  if(st==='PENDING')return NextResponse.json({ok:true,status:'SUBMITTED',partnerStatus:'PENDING'});
  const ok=await db.$transaction(async tx=>{
   const changed=await tx.transfer.updateMany({where:{id:t.id,status:'SUBMITTED'},data:{status:st}});if(changed.count!==1)return false;
   await tx.transferEvent.create({data:{transferId:t.id,status:st,actor:a.username,message:'تطبیق با شریک: '+st}});
   await writeAuditTx(tx,a.id,'TRANSFER_RECONCILE_'+st,t.ref);return true});
  if(!ok)return NextResponse.json({error:'وضعیت انتقال هم‌زمان تغییر کرده است؛ صفحه را تازه‌سازی کنید.'},{status:409});
  return NextResponse.json({ok:true,status:st,partnerStatus:st})}
 const to=({clear:'SCREENED_CLEAR',hold:'ON_HOLD',reject:'REJECTED',approve:'APPROVED',submit:'SUBMITTED',complete:'COMPLETED',cancel:'CANCELLED'} as any)[b.action];
 if(!to||!canMove(t.status,to))return badInput('این تغییر وضعیت مجاز نیست.');
 const data:any={status:to};let msg=String(b.note||'').slice(0,300)||to;
 if(to==='SCREENED_CLEAR'){
  const sd=JSON.parse(t.sender),rc=JSON.parse(t.receiver);
  const sc=screen({partner:t.partner,sendCur:t.sendCur as any,sendMinor:t.sendMinor,names:[sd.name,rc.name],watchlist:(process.env.WATCHLIST||'').split('|').filter(Boolean),limitMinor:{}});
  const req=requiredParties(process.env.TRANSFER_GOV_IDENTITY_REQUIRED);
  if(req.length){
   const gs=(GOV_SYSTEMS as readonly string[]).includes(process.env.TRANSFER_GOV_SYSTEM||'')?process.env.TRANSFER_GOV_SYSTEM as GovSystem:'MOI';
   const rows=await db.govExchange.findMany({where:{requestId:transferExchangeRef(t.id),system:gs},select:{kind:true,status:true}});
   sc.blocks.push(...govIdentityBlocks(req,rows,govState(gs).status!=='NOT_CONNECTED'))}
  if(sc.blocks.length)return badInput('مانع فعال: '+sc.blocks.join(' | '));data.screenedBy=a.id;
 }
 if(to==='APPROVED'){if(t.screenedBy===a.id)return badInput('تأییدکنندهٔ نهایی باید غیر از بررسی‌کنندهٔ تطبیق باشد (قاعدهٔ دو نفره).');data.approvedBy=a.id}
 if(to==='SUBMITTED'){
  // Claim the state transition before contacting the partner. Concurrent PATCH calls cannot submit twice.
  let ad;try{ad=adapterFor(t.partner?.adapter||'')}catch(e:any){return badInput(e.message)}
  const claimed=await db.$transaction(async tx=>{
   const changed=await tx.transfer.updateMany({where:{id:t.id,status:t.status},data:{status:'SUBMITTED'}});
   if(changed.count!==1)return false;
   await tx.transferEvent.create({data:{transferId:t.id,status:'SUBMITTED',actor:a.username,message:'ارسال به شریک آغاز شد؛ نتیجه در انتظار ثبت است.'}});
   await writeAuditTx(tx,a.id,'TRANSFER_SUBMIT',t.ref);
   return true;
  });
  if(!claimed)return NextResponse.json({error:'وضعیت انتقال هم‌زمان تغییر کرده است؛ صفحه را تازه‌سازی کنید.'},{status:409});
  try{
   const sender=JSON.parse(t.sender);sender.idNo=openField(sender.idNo,CTX.transferSenderId);
   const r=await ad.submit({ref:t.ref,idemKey:t.idemKey||t.ref,sendCur:t.sendCur,sendMinor:t.sendMinor,receiveCur:t.receiveCur,receiveMinor:t.receiveMinor,sender,receiver:JSON.parse(t.receiver)});
   if(r.state==='REJECTED'){
    await db.$transaction(async tx=>{
     const changed=await tx.transfer.updateMany({where:{id:t.id,status:'SUBMITTED'},data:{status:'FAILED'}});
     if(changed.count!==1)throw new Error('TRANSFER_STATE_CHANGED');
     await tx.transferEvent.create({data:{transferId:t.id,status:'FAILED',actor:a.username,message:'رد توسط شریک: '+(r.message||'')}});
     await writeAuditTx(tx,a.id,'TRANSFER_SUBMIT_REJECTED',t.ref);
    });
    return NextResponse.json({ok:true,status:'FAILED'});
   }
   await db.$transaction(async tx=>{
    const changed=await tx.transfer.updateMany({where:{id:t.id,status:'SUBMITTED'},data:{externalRef:r.externalRef}});
    if(changed.count!==1)throw new Error('TRANSFER_STATE_CHANGED');
    await tx.transferEvent.create({data:{transferId:t.id,status:'SUBMITTED',actor:a.username,message:r.message||'شریک درخواست را پذیرفت.'}});
   });
   return NextResponse.json({ok:true,status:'SUBMITTED'});
  }catch(e:any){
   // The partner may have accepted before a network/DB error. Keep SUBMITTED for reconciliation; never blindly retry.
   console.error('[transfers] partner submit outcome requires reconciliation',e instanceof Error?e.message:'unknown');
   return NextResponse.json({error:'نتیجه ارسال قطعی نیست؛ وضعیت در حالت ارسال باقی ماند و باید با شریک تطبیق شود. ارسال مجدد خودکار انجام ندهید.'},{status:502});
  }
 }
 // Compare-and-swap plus event/audit in one transaction prevents stale concurrent transitions.
 const committed=await db.$transaction(async tx=>{
  const changed=await tx.transfer.updateMany({where:{id:t.id,status:t.status},data});
  if(changed.count!==1)return false;
  await tx.transferEvent.create({data:{transferId:t.id,status:to,actor:a.username,message:msg}});
  await writeAuditTx(tx,a.id,'TRANSFER_'+String(b.action).toUpperCase(),t.ref);
  return true;
 });
 if(!committed)return NextResponse.json({error:'وضعیت انتقال هم‌زمان تغییر کرده است؛ صفحه را تازه‌سازی کنید.'},{status:409});
 return NextResponse.json({ok:true,status:to});
}
