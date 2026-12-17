// محاسبات مالی خالص (بدون وابستگی). همه‌ی مبالغ عدد صحیح‌اند:
//  - دلار: سنت (۱ دلار = ۱۰۰ سنت)
//  - تومان: عدد صحیح تومان
//  - نرخ: تومان به ازای ۱ دلار (عدد صحیح)
export class MoneyError extends Error {}
const isPosInt=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>0;
const isNonNegInt=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;

/** قیمت تومانی = قیمت دلاری × نرخ؛ با BigInt و گرد کردن «نیم به بالا» (half-up) و سپس گرد به نزدیک‌ترین roundingUnit. */
export function usdCentsToToman(cents:number,rate:number,roundingUnit=1):number{
 if(!isNonNegInt(cents))throw new MoneyError('مبلغ دلاری نامعتبر است.');
 if(!isPosInt(rate))throw new MoneyError('نرخ ارز نامعتبر است.');
 if(!isPosInt(roundingUnit))throw new MoneyError('واحد گرد کردن نامعتبر است.');
 const exact=BigInt(cents)*BigInt(rate);            // سنت×تومان
 let toman=(exact+50n)/100n;                          // نیم‌به‌بالا به تومان
 const u=BigInt(roundingUnit);
 if(u>1n)toman=((toman+u/2n)/u)*u;                   // گرد به واحد (مثلاً ۱۰۰۰ تومان)
 const out=Number(toman);
 if(!Number.isSafeInteger(out))throw new MoneyError('سرریز در محاسبه‌ی مبلغ.');
 return out}

export function applyDiscount(listCents:number,discountCents:number):number{
 if(!isNonNegInt(listCents)||!isNonNegInt(discountCents))throw new MoneyError('مبلغ تخفیف نامعتبر است.');
 if(discountCents>listCents)throw new MoneyError('تخفیف نمی‌تواند از قیمت تعرفه بیشتر باشد.');
 return listCents-discountCents}

export const formatUsd=(cents:number)=>(cents/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})+' $';
export const formatToman=(t:number)=>t.toLocaleString('fa-IR')+' تومان';
/** ورودی دلار کاربر («25» یا «25.50») → سنت، بدون خطای ممیز شناور. */
export function parseUsdToCents(s:string|number):number{
 const t=String(s).trim();if(!/^\d{1,9}(\.\d{1,2})?$/.test(t))throw new MoneyError('مبلغ دلاری باید حداکثر دو رقم اعشار داشته باشد.');
 const [a,b='']=t.split('.');return Number(a)*100+Number((b+'00').slice(0,2))}
