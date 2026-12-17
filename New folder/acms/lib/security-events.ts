// نوشتن رویداد امنیتی در دیتابیس. هرگز خطا پرتاب نمی‌کند (ثبت رویداد نباید درخواست اصلی را بشکند).
import {db} from './db';
import {SEVERITY,deviceHash,cleanDetail,type SecurityType} from './security-core';
export async function recordSecurityEvent(type:SecurityType,o:{req?:Request;ip?:string|null;userId?:string|null;path?:string;detail?:string}={}):Promise<void>{
 try{const h=o.req?.headers;
  await db.securityEvent.create({data:{type,severity:SEVERITY[type],userId:o.userId??null,ip:(o.ip??null)?String(o.ip).slice(0,64):null,
   deviceHash:h?deviceHash(h.get('user-agent'),h.get('accept-language')):null,path:o.path?cleanDetail(o.path,200):null,detail:o.detail?cleanDetail(o.detail):null}});
  if(Math.random()<0.01)await db.securityEvent.deleteMany({where:{createdAt:{lt:new Date(Date.now()-180*86_400_000)}}}).catch(()=>{});
 }catch(e){console.error('[security-event]',e instanceof Error?e.message:e)}}
