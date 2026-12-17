import {db} from './db';import {usdCentsToToman,applyDiscount,MoneyError} from './money';import {pickTariff} from './tariff-core';import {usableRate,getSettings} from './rate/service';import {randomBytes} from 'crypto';import {buildInvoiceExtras,feeConfigFromEnv} from './invoice-fees';
export class InvoiceError extends Error{constructor(public code:string,msg:string,public status=400){super(msg)}}
/** صدور فاکتور: همه‌ی محاسبات سمت سرور؛ نرخ، منبع و واحد گرد کردن در فاکتور ثبت می‌شود و بعداً تغییر نمی‌کند. */
export async function issueInvoice(o:{requestId:string;discountUsdCents?:number;discountReason?:string;discountBy?:string;issuedById?:string}){
 const req=await db.consularRequest.findUnique({where:{id:o.requestId},include:{invoices:true,user:{include:{faceProfile:{select:{id:true}},familyMembers:{select:{photoStoredName:true}}}}}});if(!req)throw new InvoiceError('NOT_FOUND','پرونده یافت نشد.',404);
 if(req.invoices.some(i=>i.status==='PAID'||i.status==='PENDING_APPROVAL'))throw new InvoiceError('ALREADY_PAID','برای این پرونده پرداخت ثبت شده است.',409);
 const rows=await db.tariff.findMany({where:{serviceId:req.serviceId}});const now=new Date();
 const t=pickTariff(rows,req.serviceId,req.consulateId,now);if(!t)throw new InvoiceError('NO_TARIFF','برای این خدمت تعرفه‌ی فعال تعریف نشده است.',409);
 const pick=await usableRate();
 if(!pick.usable)throw new InvoiceError('RATE_UNAVAILABLE',pick.reason==='EXPIRED'?'آخرین نرخ ارز از حد مجاز قدیمی‌تر است؛ صدور فاکتور موقتاً ممکن نیست.':'نرخ معتبر ارز در دسترس نیست؛ صدور فاکتور موقتاً ممکن نیست.',503);
 const st=await getSettings();const disc=o.discountUsdCents??0;
 let net:number,baseToman:number;try{net=applyDiscount(t.priceUsdCents,disc);baseToman=usdCentsToToman(net,pick.usable.rate,st.roundingUnit)}catch(e){if(e instanceof MoneyError)throw new InvoiceError('BAD_AMOUNT',e.message);throw e}
 const members=1+(req.user?.familyMembers?.length||0);
 const photoMembers=(req.user?.faceProfile?1:0)+(req.user?.familyMembers||[]).filter((m:any)=>!!m.photoStoredName).length;
 const extras=buildInvoiceExtras({memberCount:members,photoMemberCount:photoMembers,postalFeeToman:Math.max(0,Math.floor(Number(process.env.POSTAL_SERVICE_FEE_TOMAN||0)||0)),copyFeePerPageToman:Math.max(0,Math.floor(Number(process.env.COPY_FEE_PER_PAGE_TOMAN||0)||0))},feeConfigFromEnv());
 const lineItems=[{code:'SERVICE',title:'تعرفهٔ خدمت کنسولی',quantity:1,unitAmount:baseToman,amount:baseToman,currency:'IRT' as const},...extras.items];
 const toman=baseToman+extras.totalToman;
 if(disc>0&&!(o.discountReason&&o.discountReason.trim().length>=3))throw new InvoiceError('DISCOUNT_REASON','برای تخفیف، ثبت دلیل الزامی است.');
 const number='INV-'+now.getFullYear()+'-'+randomBytes(4).toString('hex').toUpperCase();
 return db.$transaction(async tx=>{
  await tx.invoice.updateMany({where:{requestId:req.id,status:'ISSUED'},data:{status:'VOID',voidedAt:now,voidReason:'جایگزین با فاکتور جدید'}});
  return tx.invoice.create({data:{number,requestId:req.id,tariffId:t.id,originalAmount:t.priceUsdCents,discountAmount:disc,discountReason:disc?o.discountReason:null,discountBy:disc?o.discountBy:null,
   exchangeRate:pick.usable!.rate,exchangeRateId:pick.usable!.id,exchangeRateSource:pick.usable!.source,exchangeRateIsManual:pick.usable!.isManual,roundingUnit:st.roundingUnit,
   convertedAmount:toman,lineItems:JSON.stringify(lineItems),validUntil:new Date(now.getTime()+st.invoiceValidHours*3600e3),issuedById:o.issuedById,issuedAt:now}})})}
