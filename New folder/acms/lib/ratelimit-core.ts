// منطق خالص پنجرهٔ ثابت برای شمارندهٔ مشترک؛ ذخیره‌سازی در lib/ratelimit-shared.ts است.
export type Bucket={count:number;resetAt:Date}|null;
/** بعد از یک درخواست جدید: ردیف منقضی/ناموجود ← پنجرهٔ تازه با شمارش ۱؛ وگرنه شمارش +۱. */
export function nextBucket(b:Bucket,now:Date,windowMs:number):{count:number;resetAt:Date}{
 if(!b||+b.resetAt<=+now)return{count:1,resetAt:new Date(+now+windowMs)};
 return{count:b.count+1,resetAt:b.resetAt}}
export const verdict=(count:number,max:number,resetAt:Date,now:Date)=>({ok:count<=max,retryAfter:Math.max(1,Math.ceil((+resetAt-+now)/1000))});
