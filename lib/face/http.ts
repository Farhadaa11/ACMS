// نگاشت نتیجهٔ ChallengeSession به پاسخ HTTP. دلیل‌های مربوط به ضدجعل عمداً کلی‌اند تا مهاجم بداند کدام نشانه‌یاب فعال شد.
import {NextResponse} from 'next/server';
import type {Fail} from './challenge-session';
const FRIENDLY:Record<string,string>={
 NO_FACE:'چهره‌ای دیده نشد؛ روبه‌روی دوربین بایستید.',
 MULTIPLE_FACES:'فقط یک نفر باید مقابل دوربین باشد.',
 FACE_IDENTICAL_FRAMES:'تصویرها تکراری یا غیرقابل ارزیابی هستند؛ دوربین را ثابت نگه دارید و دوباره تلاش کنید.',
 BAD_FRAMES:'داده‌های تصویر معتبر دریافت نشد؛ دوربین را دوباره فعال کنید و تلاش کنید.',
 BAD_TIMING:'زمان ثبت تصویر معتبر نیست؛ مرحله را دوباره انجام دهید.',
 BAD_PAYLOAD:'اطلاعات مرحله ناقص ارسال شده است؛ دوباره تلاش کنید.',
 NO_PROMPTS:'دستورهای حرکت سر ناقص هستند؛ چالش را از ابتدا شروع کنید.',
 HEAD_WRONG_DIRECTION:'حرکت سر در جهت خواسته‌شده انجام نشد؛ دستور روی صفحه را دنبال کنید.',
 HEAD_TOO_SLOW:'حرکت سر دیر انجام شد؛ پس از نمایش دستور حرکت کنید.',
 HEAD_TOO_FAST_REACTION:'حرکت پیش از دستور ثبت شد؛ سر را ثابت نگه دارید و پس از نمایش دستور حرکت کنید.',
 HEAD_ABRUPT_MOTION:'حرکت سر ناگهانی بود؛ آرام و پیوسته حرکت کنید.',
 HEAD_NO_NEUTRAL_START:'ابتدا سر را روبه‌روی دوربین و ثابت نگه دارید.',
 BAD_LIGHT:'نور مناسب نیست؛ در محیطی روشن‌تر و با نور یکنواخت قرار بگیرید.',
 BAD_DISTANCE:'فاصلهٔ شما تا دوربین مناسب نیست؛ کمی نزدیک‌تر یا دورتر شوید.',
 BLURRY:'تصویر واضح نیست؛ لنز دوربین را تمیز کنید و ثابت بمانید.',
 BAD_ANGLE:'سر را صاف و روبه‌روی دوربین نگه دارید.',
 NO_CONSENT:'برای ادامه باید رضایت پردازش تصویر چهره را تأیید کنید.',
 HEAD_INCOMPLETE:'حرکت سر کامل دیده نشد؛ آرام و کامل انجام دهید و سپس سر را به حالت عادی برگردانید.',
 FACE_MISMATCH:'چهرهٔ شما با عکس ثبت‌شده مطابقت نداشت.',
 INVALID_OR_BUSY:'چالش نامعتبر، منقضی یا در حال پردازش است؛ دوباره شروع کنید.',
 STAGE_TIMEOUT:'مهلت این مرحله به پایان رسید؛ دوباره تلاش کنید.',
 CLOCK:'مهلت این مرحله به پایان رسید؛ دوباره تلاش کنید.',
 PROCESSING_ERROR:'خطای فنی در بررسی رخ داد و به هویت شما مربوط نیست؛ دوباره تلاش کنید. اگر ادامه داشت، برای بررسی انسانی ارجاع می‌شوید.',
 FACE_FEW_FRAMES:'نمونه‌های چهرهٔ کافی جمع نشد؛ روبه‌روی دوربین ثابت بمانید و دوباره تلاش کنید.',
 FACE_BAD_FRAMES:'داده‌های تصویر معتبر دریافت نشد؛ دوربین را دوباره فعال کنید و تلاش کنید.',
 FACE_INCONSISTENT:'تصاویر گرفته‌شده همگون نبود؛ سر و دوربین را ثابت نگه دارید و دوباره تلاش کنید.',
 FACE_PHASE_MISMATCH:'چهرهٔ شما با عکس ثبت‌شده مطابقت نداشت.',
 FACE_MISSING_PHASE:'بخشی از مراحل تأیید کامل نشد؛ چالش را دوباره انجام دهید.'};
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
