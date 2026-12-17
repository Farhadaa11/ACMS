import {NextRequest,NextResponse} from 'next/server';import {db} from '@/lib/db';import {requirePerm,forbidden} from '@/lib/guard';import {audit} from '@/lib/auth';
import {indicators,summarize,SECURITY_TYPES} from '@/lib/security-core';import {clampDays} from '@/lib/attendance-core';
export const dynamic='force-dynamic';
/** پایش امنیتی برای IT (it.logs): شمارش رویدادها، IPهای پرتکرار، شاخص‌های brute force/flood/probing و رویدادهای اخیر. هیچ داده‌ای از محتوای پرونده‌ها ندارد. */
export async function GET(req:NextRequest){
 const a=await requirePerm('it.logs');if(!a)return forbidden();
 const hours=Math.min(clampDays(req.nextUrl.searchParams.get('hours'),24,168),168);const from=new Date(Date.now()-hours*3_600_000);
 const type=req.nextUrl.searchParams.get('type');
 const ev=await db.securityEvent.findMany({where:{createdAt:{gte:from}},orderBy:{createdAt:'desc'},take:5000,select:{id:true,type:true,severity:true,userId:true,ip:true,path:true,detail:true,deviceHash:true,createdAt:true}});
 const recent=ev.filter(e=>!type||(SECURITY_TYPES as readonly string[]).includes(type)&&e.type===type).slice(0,100);
 const [locked,failedUsers]=await Promise.all([db.user.count({where:{lockedUntil:{gt:new Date()}}}),db.user.count({where:{failedLogins:{gt:0}}})]);
 await audit(a.id,'SECURITY_VIEW',String(hours)).catch(()=>{});
 return NextResponse.json({hours,summary:summarize(ev),indicators:indicators(ev,new Date()),lockedAccounts:locked,accountsWithFailures:failedUsers,recent,
  note:'ماژول‌های WAF و DDoS زیرساختی‌اند (nginx/Cloudflare)؛ این‌جا فقط «شاخص» DDoS از روی rate limit نشان داده می‌شود.'})}
