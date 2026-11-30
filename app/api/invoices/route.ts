import {NextRequest,NextResponse} from 'next/server';import {z} from 'zod';import {db} from '@/lib/db';import {audit} from '@/lib/auth';import {actor} from '@/lib/guard';import {issueInvoice,InvoiceError} from '@/lib/invoice';import {clientIp} from '@/lib/ratelimit';import {rateLimitShared} from '@/lib/ratelimit-shared';import {parseUsdToCents,usdCentsToToman} from '@/lib/money';import {invoiceAmountRial,tomanToRial} from '@/lib/consular-fees-core';import {requestScope} from '@/lib/access';import {getSession} from '@/lib/auth';import {canActOnRequest,shouldReuseInvoice,legacyAnonPaymentAllowed} from '@/lib/payment-core';
export const dynamic='force-dynamic';
const pub=(i:any)=>({number:i.number,status:i.status,originalUsdCents:i.originalAmount,discountUsdCents:i.discountAmount,discountRial:i.discountAmount>0?tomanToRial(usdCentsToToman(i.discountAmount,i.exchangeRate,i.roundingUnit)):0,exchangeRate:i.exchangeRate*10,exchangeRateSource:i.exchangeRateSource,exchangeRateIsManual:i.exchangeRateIsManual,convertedRial:invoiceAmountRial(i.convertedAmount,i.convertedCurrency),lineItems:(()=>{try{const rows=JSON.parse(i.lineItems||'[]');return Array.isArray(rows)?rows.map((x:any)=>({...x,unitAmount:invoiceAmountRial(x.unitAmount,i.convertedCurrency),amount:invoiceAmountRial(x.amount,i.convertedCurrency),currency:'IRR'})):[]}catch{return[]}})(),currency:'IRR',issuedAt:i.issuedAt,validUntil:i.validUntil});
// مشاهده‌ی فاکتور با کد رهگیری (همان سطح افشای API پیگیری عمومی؛ شامل نام یا مدرک نیست)
export async function GET(req:NextRequest){const rl=await rateLimitShared('inv-get:'+clientIp(req),30,60_000);if(!rl.ok)return NextResponse.json({error:'too many'},{status:429});
 const code=(req.nextUrl.searchParams.get('trackingCode')||'').trim().toUpperCase();if(code.length<6||code.length>40)return NextResponse.json({error:'کد رهگیری معتبر نیست.'},{status:400});
 const r=await db.consularRequest.findUnique({where:{trackingCode:code},include:{invoices:{orderBy:{issuedAt:'desc'}}}});if(!r)return NextResponse.json({error:'پرونده یافت نشد.'},{status:404});
 return NextResponse.json({invoices:r.invoices.map(pub)})}
const body=z.object({trackingCode:z.string().min(6).max(40),discountUsd:z.union([z.string(),z.number()]).optional(),discountReason:z.string().max(300).optional(),copies:z.number().int().min(0).max(100).optional()});
// صدور فاکتور: شهروند/ناشناس بدون تخفیف؛ کارمند دارای invoice.issue (و tariff.discount برای تخفیف) در دامنه‌ی دسترسی خودش.
export async function POST(req:NextRequest){const ip=clientIp(req);const rl=await rateLimitShared('inv-post:'+ip,10,60_000);if(!rl.ok)return NextResponse.json({error:'تعداد درخواست‌ها زیاد است.'},{status:429});
 const p=body.safeParse(await req.json().catch(()=>null));if(!p.success)return NextResponse.json({error:'اطلاعات نامعتبر است.'},{status:400});
 const r=await db.consularRequest.findUnique({where:{trackingCode:p.data.trackingCode.toUpperCase()}});if(!r)return NextResponse.json({error:'پرونده یافت نشد.'},{status:404});
 const a=await actor();let discount=0,by:string|undefined,issuer:string|undefined;
 if(a&&a.role!=='CITIZEN'){
  if(!a.permissions.includes('invoice.issue'))return NextResponse.json({error:'دسترسی مجاز نیست.'},{status:403});
  const ses=await getSession();const sc=ses&&await requestScope(ses);if(!sc||(sc.role!=='FINANCE'&&!(await db.consularRequest.findFirst({where:{id:r.id,...sc.where}}))))return NextResponse.json({error:'پرونده خارج از دسترسی شماست.'},{status:403});
  issuer=a.id;
  if(p.data.discountUsd!==undefined&&String(p.data.discountUsd)!==''&&String(p.data.discountUsd)!=='0'){if(!a.permissions.includes('tariff.discount'))return NextResponse.json({error:'مجوز اعمال تخفیف را ندارید.'},{status:403});try{discount=parseUsdToCents(p.data.discountUsd)}catch(e:any){return NextResponse.json({error:e.message},{status:400})}by=a.username}
 }else{
  // شهروند/ناشناس: پرونده‌ی دارای مالک فقط برای مالک؛ پرونده‌ی ناشناس قدیمی فقط با کد رهگیری.
  if(canActOnRequest(r.userId,await getSession(),{allowLegacyAnon:legacyAnonPaymentAllowed(process.env)})==='DENIED')return NextResponse.json({error:'پرونده یافت نشد.'},{status:404});
 }
 // فاکتور معتبر دوباره استفاده می‌شود؛ تنها پس از انقضا (یا تخفیف مجاز کارمند) فاکتور جدید با نرخ روز صادر می‌شود.
 const latest=await db.invoice.findFirst({where:{requestId:r.id,status:'ISSUED'},orderBy:{issuedAt:'desc'}});
 const latestCopies=(()=>{try{const a=JSON.parse(latest?.lineItems||'[]');const c=Array.isArray(a)?a.find((x:any)=>x&&x.code==='COPIES'):null;return c&&Number.isSafeInteger(c.quantity)?c.quantity:null}catch{return null}})();
 // تغییر تعداد کپی فاکتور را به‌روز می‌کند (فاکتور قبلی VOID می‌شود)؛ بدون تغییر، فاکتور معتبر دوباره استفاده می‌شود.
 if(latest&&shouldReuseInvoice(latest,new Date(),discount>0)&&(p.data.copies===undefined||p.data.copies===latestCopies))return NextResponse.json(pub(latest),{status:200});
 try{const inv=await issueInvoice({requestId:r.id,copies:p.data.copies,discountUsdCents:discount,discountReason:p.data.discountReason,discountBy:by,issuedById:issuer});await audit(issuer,'INVOICE_ISSUED',inv.number,JSON.stringify({usdCents:inv.originalAmount,discountUsdCents:inv.discountAmount,exchangeRateTomanPerUsd:inv.exchangeRate,src:inv.exchangeRateSource,amountRial:inv.convertedAmount,currency:inv.convertedCurrency}));return NextResponse.json(pub(inv),{status:201})}
 catch(e){if(e instanceof InvoiceError)return NextResponse.json({error:e.message,code:e.code},{status:e.status});return NextResponse.json({error:'صدور فاکتور انجام نشد.'},{status:500})}}
