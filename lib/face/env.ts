// تشخیص محیط اجرا و راهنمایی دقیق به کاربر (خالص و قابل آزمون؛ بدون وابستگی به مرورگر مگر در detectEnv).
// هدف: به‌جای پیام کلی «HTTPS پشتیبانی نمی‌شود»، علت واقعی (نشانی ناامن / مرورگر داخلی پیام‌رسان / مرورگر قدیمی) گفته شود.
export type InApp='rubika'|'telegram'|'instagram'|'facebook'|'line'|'wechat'|'tiktok'|'other'|null;
export type Env={secure:boolean;hasMedia:boolean;inApp:InApp;ios:boolean;android:boolean;lowEnd:boolean};
export type Problem='INSECURE'|'IN_APP'|'NO_API';
export type Diagnosis={code:Problem;message:string;advice:string[]};

/** تشخیص تقریبی مرورگر داخلی پیام‌رسان‌ها از UserAgent. فقط «راهنمایی» است؛ تصمیم نهایی با وجود/نبود mediaDevices و نتیجهٔ واقعی getUserMedia است. */
export function parseUA(ua:string):{inApp:InApp;ios:boolean;android:boolean}{
 const ios=/iphone|ipad|ipod/i.test(ua),android=/android/i.test(ua);let inApp:InApp=null;
 if(/rubika/i.test(ua))inApp='rubika';else if(/telegram/i.test(ua))inApp='telegram';else if(/instagram/i.test(ua))inApp='instagram';
 else if(/fban|fbav|fb_iab/i.test(ua))inApp='facebook';else if(/\bline\//i.test(ua))inApp='line';else if(/micromessenger/i.test(ua))inApp='wechat';
 else if(/tiktok|musical_ly|bytedance/i.test(ua))inApp='tiktok';
 else if(android&&/;\s*wv\)/i.test(ua))inApp='other';            // Android WebView
 else if(ios&&!/safari|crios|fxios|edgios/i.test(ua))inApp='other'; // WKWebView بدون Safari
 return{inApp,ios,android}}

export function detectEnv():Env{
 const w=typeof window==='undefined'?undefined:window,n=typeof navigator==='undefined'?undefined:navigator;
 const u=parseUA(n?.userAgent??'');
 const mem=(n as any)?.deviceMemory,cores=n?.hardwareConcurrency;
 return{secure:!!w&&(w as any).isSecureContext!==false,hasMedia:!!n?.mediaDevices?.getUserMedia,inApp:u.inApp,ios:u.ios,android:u.android,
  lowEnd:(typeof mem==='number'&&mem<=2)||(typeof cores==='number'&&cores<=2)}}

/** null = محیط مناسب است. در غیر این صورت علت و راه‌حل فارسی. */
export function diagnose(e:Env):Diagnosis|null{
 if(!e.secure)return{code:'INSECURE',message:'دوربین فقط در نشانی امن (https) کار می‌کند و این صفحه با http باز شده است.',
  advice:['نشانی را با https:// باز کنید.','اگر مدیر سامانه هستید: گواهی TLS روی دامنه نصب کنید (Let’s Encrypt/Cloudflare)؛ بدون آن هیچ مرورگری دوربین را روشن نمی‌کند.']};
 if(e.hasMedia)return null;
 if(e.inApp)return{code:'IN_APP',message:'مرورگر داخلی برنامه (پیام‌رسان) اجازهٔ دوربین نمی‌دهد.',
  advice:['از منوی ⋮ یا «…» گزینهٔ «باز کردن در مرورگر» را بزنید و در Chrome یا Safari ادامه دهید.','یا نشانی را کپی و در مرورگر خود باز کنید.','یا از گزینهٔ «گرفتن عکس با دوربین گوشی» استفاده کنید که به این محدودیت وابسته نیست.']};
 return{code:'NO_API',message:'این مرورگر از دسترسی به دوربین پشتیبانی نمی‌کند.',
  advice:['مرورگر را به‌روز کنید یا از Chrome/Safari/Firefox نسخهٔ جدید استفاده کنید.','یا از گزینهٔ «گرفتن عکس با دوربین گوشی» استفاده کنید.']}}

export type MediaKind='DENIED'|'SECURITY'|'NO_DEVICE'|'BUSY'|'CONSTRAINT'|'UNKNOWN';
/** نگاشت نام خطای getUserMedia به علت قابل‌فهم. */
export function mapMediaError(name:string|undefined):MediaKind{
 switch(name){
  case'NotAllowedError':case'PermissionDeniedError':return'DENIED';
  case'SecurityError':return'SECURITY';
  case'NotFoundError':case'DevicesNotFoundError':return'NO_DEVICE';
  case'NotReadableError':case'TrackStartError':case'AbortError':return'BUSY';
  case'OverconstrainedError':case'ConstraintNotSatisfiedError':case'TypeError':return'CONSTRAINT';
  default:return'UNKNOWN'}}
export const MEDIA_MSG:Record<MediaKind,{cam:string;mic:string}>={
 DENIED:{cam:'اجازهٔ دوربین داده نشد. روی آیکن قفل کنار نشانی بزنید، دوربین را «اجازه» کنید و صفحه را دوباره باز کنید.',mic:'اجازهٔ میکروفون داده نشد. روی آیکن قفل کنار نشانی بزنید، میکروفون را «اجازه» کنید.'},
 SECURITY:{cam:'مرورگر یا تنظیمات امنیتی صفحه دوربین را مسدود کرده است (نشانی ناامن یا مرورگر داخلی پیام‌رسان).',mic:'مرورگر یا تنظیمات امنیتی صفحه میکروفون را مسدود کرده است.'},
 NO_DEVICE:{cam:'دوربینی روی این دستگاه پیدا نشد.',mic:'میکروفونی روی این دستگاه پیدا نشد.'},
 BUSY:{cam:'دوربین توسط برنامهٔ دیگری در حال استفاده است. برنامه‌های دیگر (تماس تصویری، دوربین) را ببندید و دوباره تلاش کنید.',mic:'میکروفون توسط برنامهٔ دیگری در حال استفاده است.'},
 CONSTRAINT:{cam:'دوربین این دستگاه با تنظیمات درخواستی سازگار نبود.',mic:'میکروفون این دستگاه با تنظیمات درخواستی سازگار نبود.'},
 UNKNOWN:{cam:'راه‌اندازی دوربین ناموفق بود.',mic:'راه‌اندازی میکروفون ناموفق بود.'}};
export class MediaFail extends Error{constructor(public kind:MediaKind,m:string){super(m)}}
