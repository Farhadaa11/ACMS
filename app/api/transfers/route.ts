import {NextRequest,NextResponse} from 'next/server';import {z} from 'zod';import {db} from '@/lib/db';import {getSession} from '@/lib/auth';import {rateLimitShared} from '@/lib/ratelimit-shared';
import {sealField,openField,idHash,dupWhere,CTX} from '@/lib/field-crypto';
import {isCur,toMinor,quote,screen,fromMinor,TransferError,type Cur} from '@/lib/transfer-core';
const FEE={bps:Number(process.env.TRANSFER_FEE_BPS||100),fixedMinor:0n,minMinor:BigInt(process.env.TRANSFER_FEE_MIN||0)};
const MAX_AGE=Number(process.env.FX_MAX_AGE_HOURS||6)*3600_000;
/** سقف خودکار از env؛ مقدار نبود/صفر/نامعتبر = بدون سقف. */
const envLimit=(v?:string):bigint|undefined=>{try{const n=BigInt(v||'0');return n>0n?n:undefined}catch{return undefined}};
const err=(m:string,s=400)=>NextResponse.json({error:m},{status:s});
async function rateFor(f:Cur,t:Cur){const r=await db.fxRate.findFirst({where:{fromCur:f,toCur:t},orderBy:{createdAt:'desc'}});
 if(!r)throw new TransferError('نرخ این جفت‌ارز هنوز ثبت نشده است.');if(Date.now()-r.createdAt.getTime()>MAX_AGE)throw new TransferError('نرخ قدیمی است؛ منتظر به‌روزرسانی مسئول مالی بمانید.');return r.rateE8}
/** GET ?from=IRT&to=AFN&amount=1000000 → محاسبهٔ زندهٔ پیش‌فاکتور (عمومی، فقط محاسبه). */
export async function GET(req:NextRequest){try{const q=req.nextUrl.searchParams;const f=q.get('from')||'',t=q.get('to')||'';if(!isCur(f)||!isCur(t))return err('ارز نامعتبر است.');
 const sendMinor=toMinor(q.get('amount')||'',f);const rateE8=await rateFor(f,t);const r=quote({sendCur:f,receiveCur:t,sendMinor,rateE8,fee:FEE});
 return NextResponse.json({fee:fromMinor(r.feeMinor,f),receive:fromMinor(r.receiveMinor,t),rate:Number(rateE8)/1e8})}
 catch(e){return err(e instanceof TransferError?e.message:'محاسبه انجام نشد.')}}
const P=z.object({sendCur:z.string(),receiveCur:z.string(),amount:z.string().max(20),direction:z.enum(['IR_TO_AF','AF_TO_IR']),idemKey:z.string().min(8).max(64),
 receiver:z.object({name:z.string().min(3).max(80),bank:z.string().max(60),account:z.string().max(40).optional(),phone:z.string().max(20)}),
 source:z.string().max(60),purpose:z.string().min(3).max(300),senderAccount:z.string().max(40).optional(),requestId:z.string().optional()});
export async function POST(req:NextRequest){try{
 const s=await getSession();if(s?.role!=='CITIZEN')return err('برای ثبت انتقال ابتدا وارد حساب شوید.',401);
 if(!(await rateLimitShared('transfer:'+s.id,10,10*60_000)).ok)return err('تعداد درخواست‌ها زیاد است. کمی بعد تلاش کنید.',429);
 const p=P.safeParse(await req.json().catch(()=>null));if(!p.success)return err('اطلاعات ناقص یا نامعتبر است.');const d=p.data;
 if(!isCur(d.sendCur)||!isCur(d.receiveCur))return err('ارز نامعتبر است.');
 const dup=await db.transfer.findUnique({where:{idemKey:d.idemKey}});
 if(dup){
  // کلید تکرارپذیری متعلق به همان شهروند است؛ وجود کلید معتبر نباید شناسهٔ پروندهٔ دیگری را افشا کند.
  if(dup.userId!==s.id)return err('کلید درخواست قبلاً استفاده شده است.',409);
  return NextResponse.json({ref:dup.ref,status:dup.status});
 }
 const u=await db.user.findUnique({where:{id:s.id},include:{applicantProfile:true}});if(!u?.applicantProfile)return err('پروفایل هویتی شما کامل نیست.');
 // requestId از ورودی کاربر می‌آید؛ فقط پیوند به پرونده‌ای مجاز است که مالک آن همین شهروند باشد.
 if(d.requestId){
  const linked=await db.consularRequest.findFirst({where:{id:d.requestId,userId:s.id},select:{id:true}});
  if(!linked)return err('پروندهٔ مرتبط یافت نشد یا متعلق به حساب شما نیست.',403);
 }
 const sendMinor=toMinor(d.amount,d.sendCur),rateE8=await rateFor(d.sendCur,d.receiveCur);const r=quote({sendCur:d.sendCur,receiveCur:d.receiveCur,sendMinor,rateE8,fee:FEE});
 const partner=await db.partner.findFirst({where:{active:true,legalCleared:true,licenseExpiry:{gt:new Date()}},orderBy:{createdAt:'asc'}});
 const wl=(process.env.WATCHLIST||'').split('|').filter(Boolean);
 const sc=screen({partner,sendCur:d.sendCur,sendMinor,names:[u.fullName,d.receiver.name],watchlist:wl,limitMinor:{IRT:envLimit(process.env.LIMIT_IRT),USD:envLimit(process.env.LIMIT_USD)}});
 const ref='TRF-'+new Date().getFullYear()+'-'+crypto.randomUUID().slice(0,8).toUpperCase();
 let t;
 try{
  t=await db.transfer.create({data:{ref,userId:u.id,requestId:d.requestId,partnerId:partner?.id,direction:d.direction,sendCur:d.sendCur,sendMinor,receiveCur:d.receiveCur,receiveMinor:r.receiveMinor,rateE8,feeMinor:r.feeMinor,
   status:sc.blocks.length?'ON_HOLD':'PENDING_SCREENING',sender:JSON.stringify({name:u.fullName,idNo:sealField(openField(u.applicantProfile.identityDocumentNumber,CTX.profileId),CTX.transferSenderId),account:d.senderAccount}),receiver:JSON.stringify(d.receiver),source:d.source,purpose:d.purpose,screening:JSON.stringify({auto:sc}),idemKey:d.idemKey,
   events:{create:{status:'CREATED',actor:'SYSTEM',message:sc.blocks.length?'در انتظار رفع موانع: '+sc.blocks.join(' | '):'ثبت شد؛ در انتظار بررسی تطبیق انسانی.'}}}});
 }catch(createError){
  // دو درخواست هم‌زمان با idemKey یکسان ممکن است از بررسی اولیه عبور کنند؛ قید UNIQUE داور نهایی است.
  const code=(createError as {code?:string})?.code;
  if(code==='P2002'){
   const existing=await db.transfer.findUnique({where:{idemKey:d.idemKey}});
   if(existing?.userId===s.id)return NextResponse.json({ref:existing.ref,status:existing.status});
   return err('کلید درخواست قبلاً استفاده شده است.',409);
  }
  throw createError;
 }
 return NextResponse.json({ref:t.ref,status:t.status,fee:fromMinor(r.feeMinor,d.sendCur),receive:fromMinor(r.receiveMinor,d.receiveCur)},{status:201})}
 catch(e){return err(e instanceof TransferError?e.message:'ثبت انتقال انجام نشد.',e instanceof TransferError?400:500)}}
