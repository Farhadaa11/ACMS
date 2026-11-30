import {db} from './db';import {usdCentsToToman,applyDiscount,MoneyError} from './money';import {pickTariff} from './tariff-core';import {usableRate,getSettings} from './rate/service';import {randomBytes} from 'crypto';import {buildInvoiceExtras,feeConfigFromEnv} from './invoice-fees';import {COPY_FEE_PER_PAGE_TOMAN,tomanToRial} from './consular-fees-core';import {selectedPhotoChargeCount} from './official-forms/invoice-photo';
export class InvoiceError extends Error{constructor(public code:string,msg:string,public status=400){super(msg)}}
/** صدور فاکتور: همه‌ی محاسبات سمت سرور؛ نرخ، منبع و واحد گرد کردن در فاکتور ثبت می‌شود و بعداً تغییر نمی‌کند. */
export async function issueInvoice(o:{requestId:string;copies?:number;discountUsdCents?:number;discountReason?:string;discountBy?:string;issuedById?:string}){
 const req=await db.consularRequest.findUnique({where:{id:o.requestId},include:{invoices:true,service:{select:{code:true}},documents:{select:{id:true,category:true,status:true,version:true,sha256:true,scan:true}},user:{include:{applicantProfile:{select:{householdType:true}},familyMembers:{select:{id:true}}}}}});if(!req)throw new InvoiceError('NOT_FOUND','پرونده یافت نشد.',404);
 if(req.invoices.some(i=>i.status==='PAID'||i.status==='PENDING_APPROVAL'))throw new InvoiceError('ALREADY_PAID','برای این پرونده پرداخت ثبت شده است.',409);
 const rows=await db.tariff.findMany({where:{serviceId:req.serviceId}});const now=new Date();
 const t=pickTariff(rows,req.serviceId,req.consulateId,now);if(!t)throw new InvoiceError('NO_TARIFF','برای این خدمت تعرفه‌ی فعال تعریف نشده است.',409);
 const pick=await usableRate();
 if(!pick.usable)throw new InvoiceError('RATE_UNAVAILABLE',pick.reason==='EXPIRED'?'آخرین نرخ ارز از حد مجاز قدیمی‌تر است؛ صدور فاکتور موقتاً ممکن نیست.':'نرخ معتبر ارز در دسترس نیست؛ صدور فاکتور موقتاً ممکن نیست.',503);
 const st=await getSettings();const disc=o.discountUsdCents??0;
 let net:number,baseToman:number,baseRial:number;try{net=applyDiscount(t.priceUsdCents,disc);baseToman=usdCentsToToman(net,pick.usable.rate,st.roundingUnit);baseRial=tomanToRial(baseToman)}catch(e){if(e instanceof MoneyError)throw new InvoiceError('BAD_AMOUNT',e.message);throw e}
 const familyMode=req.user?.applicantProfile?.householdType==='FAMILY';
 const members=familyMode?1+(req.user?.familyMembers?.length||0):1;
 // عکس بیومتریک پروفایل به‌تنهایی قابل‌صورتحساب نیست؛ فقط انتخاب معتبرِ همین درخواست و خدمتِ دارای کادر عکس هزینه دارد.
 const photoMembers=selectedPhotoChargeCount({serviceCode:req.service.code,requestId:req.id,applicantName:req.applicantName,formDataJson:req.formData,docs:req.documents});
 const extras=buildInvoiceExtras({memberCount:members,photoMemberCount:photoMembers,postalFeeToman:Math.max(0,Math.floor(Number(process.env.POSTAL_SERVICE_FEE_TOMAN||0)||0)),copyFeePerPageToman:(()=>{const v=process.env.COPY_FEE_PER_PAGE_TOMAN;if(v===undefined||v.trim()==='')return COPY_FEE_PER_PAGE_TOMAN;const n=Number(v);return Number.isSafeInteger(n)&&n>=0?n:COPY_FEE_PER_PAGE_TOMAN})()},(()=>{const c=feeConfigFromEnv();if(o.copies===undefined)return c;if(!Number.isSafeInteger(o.copies)||o.copies<0||o.copies>100)throw new InvoiceError('BAD_COPIES','تعداد کپی نامعتبر است.');return{...c,copiesPerRequest:o.copies}})());
 // از این مرحله به بعد تمام اقلام فاکتور جدید به ریال ذخیره می‌شوند؛ تعرفه‌ها/تنظیمات قدیمی که به تومان تعریف شده‌اند فقط همین‌جا ×۱۰ می‌شوند.
 const lineItems=[{code:'SERVICE',title:'تعرفهٔ خدمت کنسولی',quantity:1,unitAmount:baseRial,amount:baseRial,currency:'IRR' as const},...extras.items.map(x=>({...x,unitAmount:tomanToRial(x.unitAmount),amount:tomanToRial(x.amount),currency:'IRR' as const}))];
 const totalRial=baseRial+tomanToRial(extras.totalToman);
 if(!Number.isSafeInteger(totalRial)||totalRial<=0)throw new InvoiceError('BAD_AMOUNT','مبلغ نهایی فاکتور از محدودهٔ مجاز خارج است.');
 if(disc>0&&!(o.discountReason&&o.discountReason.trim().length>=3))throw new InvoiceError('DISCOUNT_REASON','برای تخفیف، ثبت دلیل الزامی است.');
 const number='INV-'+now.getFullYear()+'-'+randomBytes(4).toString('hex').toUpperCase();
 return db.$transaction(async tx=>{
  await tx.invoice.updateMany({where:{requestId:req.id,status:'ISSUED'},data:{status:'VOID',voidedAt:now,voidReason:'جایگزین با فاکتور جدید'}});
  return tx.invoice.create({data:{number,requestId:req.id,tariffId:t.id,originalAmount:t.priceUsdCents,discountAmount:disc,discountReason:disc?o.discountReason:null,discountBy:disc?o.discountBy:null,
   exchangeRate:pick.usable!.rate,exchangeRateId:pick.usable!.id,exchangeRateSource:pick.usable!.source,exchangeRateIsManual:pick.usable!.isManual,roundingUnit:st.roundingUnit,
   convertedAmount:totalRial,convertedCurrency:'IRR',lineItems:JSON.stringify(lineItems),validUntil:new Date(now.getTime()+st.invoiceValidHours*3600e3),issuedById:o.issuedById,issuedAt:now}})})}
