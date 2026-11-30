// راهنمای کیفیت تصویر زنده (خالص و قابل آزمون): نور، وضوح و انتخاب محدودیت‌های دوربین.
// فقط «راهنمای کاربر» است؛ تصمیم نهایی همچنان با بررسی سمت سرور (challenge-session) است.
// آستانه‌ها روی دادهٔ میدانی کالیبره نشده‌اند؛ blurBelow به‌ویژه تقریبی است چون وضوح روی شبکهٔ ۶۴×۴۸ سنجیده می‌شود.
import type {Frame} from './liveness';

export const QUALITY={
 darkBelow:60,     // سرور زیر ۴۵ و بالای ۲۱۵ را رد می‌کند (BAD_LIGHT)؛ راهنما زودتر هشدار می‌دهد تا کاربر پیش از ارسال اصلاح کند
 brightAbove:200,
 blurBelow:1.0,    // میانهٔ میانگین گرادیان در ناحیهٔ چهره؛ تقریبی و کالیبره‌نشده
 window:5,         // میانهٔ چند فریم آخر تا یک فریم پرت پیام را نپراند
 minFrames:3};

export type Hint='OK'|'TOO_DARK'|'TOO_BRIGHT'|'BLURRY';
const med=(v:number[])=>{const s=[...v].sort((a,b)=>a-b),m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2};

/** بدترین مشکل کیفیت روی چند فریم آخر؛ اولویت: تاریک ← پرنور ← تار. */
export function assessFrames(frames:Frame[],cfg=QUALITY):Hint{
 const w=frames.slice(-cfg.window);if(w.length<cfg.minFrames)return'OK';
 const lum=med(w.map(f=>f.lum)),sharp=med(w.map(f=>f.sharp));
 if(lum<cfg.darkBelow)return'TOO_DARK';if(lum>cfg.brightAbove)return'TOO_BRIGHT';if(sharp<cfg.blurBelow)return'BLURRY';return'OK'}

export const HINT_FA:Record<Exclude<Hint,'OK'>,string>={
 TOO_DARK:'نور کم است؛ به محیط روشن‌تر بروید یا نور را روبه‌روی صورت بگیرید.',
 TOO_BRIGHT:'نور بیش از حد زیاد است؛ از نور مستقیم پشت یا روبه‌روی لنز دور شوید.',
 BLURRY:'تصویر تار است؛ لنز دوربین را پاک کنید و گوشی را ثابت نگه دارید.'};

export type Facing='user'|'environment';
/** ترتیب تلاش برای getUserMedia: از بهترین به ساده‌ترین. دستگاه ضعیف با ۶۴۰×۴۸۰ شروع می‌کند؛ بقیه ۱۲۸۰×۷۲۰ (بردار چهره از خود ویدئو گرفته می‌شود و وضوح بیشتر کمک می‌کند). */
export function captureAttempts(o:{lowEnd?:boolean;facing?:Facing;deviceId?:string}={}):MediaStreamConstraints[]{
 const base:MediaTrackConstraints=o.deviceId?{deviceId:{exact:o.deviceId}}:{facingMode:o.facing??'user'};
 const size=o.lowEnd?{width:{ideal:640},height:{ideal:480}}:{width:{ideal:1280},height:{ideal:720}};
 const out:MediaStreamConstraints[]=[{video:{...base,...size,frameRate:{ideal:30}},audio:false}];
 if(!o.lowEnd)out.push({video:{...base,width:{ideal:640},height:{ideal:480}},audio:false});
 out.push({video:base,audio:false});
 if(!o.deviceId)out.push({video:true,audio:false});
 return out}
