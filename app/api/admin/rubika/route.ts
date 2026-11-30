import {NextRequest,NextResponse} from 'next/server';
import {z} from 'zod';
import {db} from '@/lib/db';
import {audit} from '@/lib/auth';
import {actor,forbidden,badInput} from '@/lib/guard';
import {getSetting,retryNotification,unlink,processQueue,processEmailQueue} from '@/lib/notifications/service';
import {rubikaCall,rubikaConfigured} from '@/lib/notifications/rubika';
import {EVENT_KEYS,EVENT_LABELS,DEFAULT_TEMPLATES} from '@/lib/notifications/messenger-core';
export const dynamic='force-dynamic';
// مدیریت ربات روبیکا. فقط messenger.manage (مدیر کل و مدیر IT). chatId و توکن هرگز در پاسخ نمی‌آیند.
const guard=async()=>{const a=await actor();return a&&(a.permissions as string[]).includes('messenger.manage')?a:null};
const parse=(s:string)=>{try{const v=JSON.parse(s);return v&&typeof v==='object'?v:{}}catch{return{}}};

export async function GET(req:NextRequest){
 const a=await guard();if(!a)return forbidden();
 const status=req.nextUrl.searchParams.get('status');
 const s=await getSetting();
 const [counts,links,rows]=await Promise.all([
  db.notification.groupBy({by:['status'],where:{channel:'RUBIKA'},_count:true}),
  db.messengerLink.findMany({where:{provider:'RUBIKA'},orderBy:{linkedAt:'desc'},take:200,select:{id:true,userId:true,active:true,linkedAt:true,unlinkedAt:true}}),
  db.notification.findMany({where:{channel:'RUBIKA',...(status?{status}:{})},orderBy:{createdAt:'desc'},take:100,select:{id:true,userId:true,templateKey:true,status:true,attempts:true,errorCode:true,createdAt:true,sentAt:true,payload:true,nextAttemptAt:true}})]);
 const uids=[...new Set([...links.map(l=>l.userId),...rows.map(r=>r.userId).filter(Boolean) as string[]])];
 const users=await db.user.findMany({where:{id:{in:uids}},select:{id:true,username:true,fullName:true,role:true}});
 const U=new Map(users.map(u=>[u.id,u]));
 const custom=parse(s.templates);
 return NextResponse.json({
  configured:rubikaConfigured(),enabled:s.enabled,lastPollAt:s.lastPollAt,lastPollOk:s.lastPollOk,lastError:s.lastError,
  otpMode:process.env.OTP_LOGIN_MODE||'off',
  counts:Object.fromEntries(counts.map(c=>[c.status,c._count])),
  events:EVENT_KEYS.map(k=>({key:k,label:EVENT_LABELS[k],default:DEFAULT_TEMPLATES[k],custom:typeof custom[k]==='string'?custom[k]:null})),
  links:links.map(l=>({id:l.id,active:l.active,linkedAt:l.linkedAt,unlinkedAt:l.unlinkedAt,user:U.get(l.userId)??null})),
  messages:rows.map(r=>({id:r.id,event:r.templateKey,status:r.status,attempts:r.attempts,errorCode:r.errorCode,createdAt:r.createdAt,sentAt:r.sentAt,nextAttemptAt:r.nextAttemptAt,tracking:parse(r.payload).tracking??null,user:r.userId?U.get(r.userId)?.username??null:null}))})}

export async function PATCH(req:NextRequest){
 const a=await guard();if(!a)return forbidden();
 const p=z.object({enabled:z.boolean().optional(),templates:z.record(z.string(), z.string().max(1000)).optional()}).safeParse(await req.json().catch(()=>null));if(!p.success)return badInput();
 const data:any={updatedBy:a.id};
 if(p.data.enabled!==undefined){
  if(p.data.enabled&&!rubikaConfigured())return NextResponse.json({error:'ابتدا RUBIKA_BOT_TOKEN را در متغیرهای محیطی سرور تنظیم کنید (وضعیت: نیازمند پیکربندی).'},{status:409});
  data.enabled=p.data.enabled}
 if(p.data.templates){
  const t:Record<string,string>={};
  for(const [k,v] of Object.entries(p.data.templates)){if(!(EVENT_KEYS as readonly string[]).includes(k))return badInput('رویداد نامعتبر: '+k);const x=v.trim();if(x===''){continue}if(x.length<5)return badInput('متن قالب بسیار کوتاه است.');t[k]=x}
  data.templates=JSON.stringify(t)}
 await getSetting();await db.botSetting.update({where:{id:'RUBIKA'},data});
 await audit(a.id,'RUBIKA_SETTINGS_UPDATED',undefined,JSON.stringify({enabled:data.enabled,templates:!!data.templates}));
 return NextResponse.json({ok:true})}

// عملیات: test (getMe برای بررسی اتصال)، retry (ارسال مجدد پیام ناموفق)، flush (پردازش فوری صف)، revoke (قطع اتصال یک کاربر)
export async function POST(req:NextRequest){
 const a=await guard();if(!a)return forbidden();
 const p=z.object({action:z.enum(['test','retry','retry-email','flush','flush-email','revoke']),id:z.string().optional(),userId:z.string().optional()}).safeParse(await req.json().catch(()=>null));if(!p.success)return badInput();
 if(p.data.action==='test'){
  if(!rubikaConfigured())return NextResponse.json({ok:false,errorCode:'RUBIKA_NOT_CONFIGURED'});
  const r=await rubikaCall('getMe');await audit(a.id,'RUBIKA_TEST',undefined,r.ok?'ok':r.errorCode);
  return NextResponse.json(r.ok?{ok:true}:{ok:false,errorCode:r.errorCode})}
 if(p.data.action==='retry'){if(!p.data.id)return badInput();const ok=await retryNotification(p.data.id,'RUBIKA');if(ok){await audit(a.id,'RUBIKA_RETRY',p.data.id);await processQueue(5)}return ok?NextResponse.json({ok:true}):badInput('فقط پیام ناموفق قابل ارسال مجدد است.')}
 if(p.data.action==='retry-email'){if(!p.data.id)return badInput();const ok=await retryNotification(p.data.id,'EMAIL');if(ok){await audit(a.id,'EMAIL_NOTIFICATION_RETRY',p.data.id);await processEmailQueue(5)}return ok?NextResponse.json({ok:true}):badInput('فقط اعلان ایمیلی ناموفق قابل ارسال مجدد است.')}
 if(p.data.action==='flush-email'){const result=await processEmailQueue(20);await audit(a.id,'EMAIL_NOTIFICATION_FLUSH',undefined,JSON.stringify(result));return NextResponse.json(result)}
 if(p.data.action==='flush'){return NextResponse.json(await processQueue(20))}
 if(!p.data.userId)return badInput();const ok=await unlink(p.data.userId);await audit(a.id,'RUBIKA_UNLINK_BY_ADMIN',p.data.userId);return NextResponse.json({ok})}
