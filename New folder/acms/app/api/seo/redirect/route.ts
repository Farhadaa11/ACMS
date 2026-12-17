import {NextRequest,NextResponse} from 'next/server';import {db} from '@/lib/db';import {normalizePath} from '@/lib/seo-core';
import {createTtlCache,createWriteThrottle} from '@/lib/seo-redirect-core';
export const dynamic='force-dynamic';
// نقطهٔ داخلیِ جست‌وجوی ریدایرکت برای middleware (Edge به Prisma دسترسی ندارد).
// عمومی است، پس: نتیجه ۳۰ ثانیه در حافظه کش می‌شود و شمارندهٔ hits برای هر ردیف حداکثر هر ۳۰ ثانیه یک بار نوشته می‌شود
// (hits تقریبی است). تغییر ریدایرکت از پنل حداکثر ~۳۰ ثانیه (+ کش ۶۰ ثانیه‌ای middleware) دیر اعمال می‌شود.
type Hit={id:string;toPath:string;statusCode:number}|null;
const cache=createTtlCache<Hit>(30_000,1000);const hitWrites=createWriteThrottle(30_000,2000);
export async function GET(req:NextRequest){const p=normalizePath(req.nextUrl.searchParams.get('path')||'');if(!p)return NextResponse.json({to:null});
 const c=cache.get(p);let r:Hit;
 if(c.hit)r=c.value;else{r=await db.redirect.findFirst({where:{fromPath:p,active:true},select:{id:true,toPath:true,statusCode:true}});cache.set(p,r)}
 if(!r)return NextResponse.json({to:null});
 if(hitWrites.shouldWrite(r.id))db.redirect.update({where:{id:r.id},data:{hits:{increment:1}}}).catch(()=>{});
 return NextResponse.json({to:r.toPath,code:r.statusCode})}
