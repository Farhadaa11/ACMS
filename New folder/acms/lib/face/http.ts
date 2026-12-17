// نگاشت نتیجهٔ ChallengeSession به پاسخ HTTP. دلیل‌های مربوط به ضدجعل عمداً کلی‌اند تا مهاجم بداند کدام نشانه‌یاب فعال شد.
import {NextResponse} from 'next/server';
import type {Fail} from './challenge-session';
const FRIENDLY:Record<string,string>={
 NO_FACE:'چهره‌ای دیده نشد؛ روبه‌روی دوربین بایستید.',
 MULTIPLE_FACES:'فقط یک نفر باید مقابل دوربین باشد.',
 BAD_LIGHT:'نور مناسب نیست؛ در محیطی روشن‌تر و با نور یکنواخت قرار بگیرید.',
 BAD_DISTANCE:'فاصلهٔ شما تا دوربین مناسب نیست؛ کمی نزدیک‌تر یا دورتر شوید.',
 BLURRY:'تصویر واضح نیست؛ لنز دوربین را تمیز کنید و ثابت بمانید.',
 BAD_ANGLE:'سر را صاف و روبه‌روی دوربین نگه دارید.',
 NO_CONSENT:'برای ادامه باید رضایت پردازش تصویر چهره را تأیید کنید.',
 HEAD_INCOMPLETE:'حرکت سر کامل دیده نشد؛ آرام و کامل انجام دهید و سپس سر را به حالت عادی برگردانید.',
 FACE_MISMATCH:'چهرهٔ شما با عکس ثبت‌شده مطابقت نداشت.',
 INVALID_OR_BUSY:'چالش نامعتبر، منقضی یا در حال پردازش است؛ دوباره شروع کنید.',
 STAGE_TIMEOUT:'مهلت این مرحله به پایان رسید؛ دوباره تلاش کنید.',
 CLOCK:'مهلت این مرحله به پایان رسید؛ دوباره تلاش کنید.'};
export const GENERIC='تأیید زنده انجام نشد؛ مراحل را دقیقاً مطابق دستور انجام دهید و دوباره تلاش کنید.';
export const REVIEW_MSG='تأیید خودکار قطعی نشد؛ پرونده برای بررسی انسانی ارجاع شد.';
export const LOCK_MSG='تأیید چهره چند بار ناموفق بود؛ حساب به‌مدت ۱۵ دقیقه قفل شد.';
export const friendly=(code:string)=>FRIENDLY[code]??GENERIC;
export function failResponse(f:Fail,lockMsg=LOCK_MSG){
 const status=f.locked?423:f.code==='INVALID_OR_BUSY'?409:f.soft?422:401;
 return NextResponse.json({error:f.locked?lockMsg:friendly(f.code),code:f.code,soft:f.soft,retry:f.retry,remaining:f.remaining,session:f.session},{status})}
/** بدنهٔ JSON با سقف حجم (صدا ~۲۰۰KB؛ سقف ۱٫۵MB). */
export async function readJson(req:Request,max=1_500_000):Promise<any|null>{
 const len=Number(req.headers.get('content-length')||0);if(len>max)return null;
 const t=await req.text().catch(()=>'');if(t.length>max)return null;try{return JSON.parse(t)}catch{return null}}
