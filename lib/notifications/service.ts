import {db} from '../db';
import {audit} from '../auth';
import {RubikaProvider,rubikaCall,rubikaConfigured} from './rubika';
import {EVENT_KEYS,type EventKey,pickTemplate,renderTemplate,dedupeKey,backoffMs,classifyFailure,MAX_SEND_ATTEMPTS,extractMessages,extractLinkCode,nextOffset,genLinkCode,hashCode,pepper,LINK_TTL_MS,LINK_OK_TEXT,STATUS_FA,eventsForStatus} from './messenger-core';
import {sendNotificationEmail} from './email-otp';
// منطق سمت سرور اتصال روبیکا: صف اعلان، ارسال با تلاش مجدد، دریافت پیام‌ها (polling) و اتصال حساب.
// اصل: هیچ خطای روبیکا نباید جریان اصلی ACMS را خراب کند؛ همهٔ توابع «بهترین تلاش» و بدون throw به بیرون‌اند.
const PROVIDER='RUBIKA';
const provider=new RubikaProvider();

export async function getSetting(){return db.botSetting.upsert({where:{id:PROVIDER},update:{},create:{id:PROVIDER}})}
export async function isActive(){if(!rubikaConfigured())return false;return !!(await getSetting()).enabled}
const parseJson=(s:string|null|undefined)=>{try{const v=JSON.parse(s||'{}');return v&&typeof v==='object'?v:{}}catch{return{}}};
export const activeLink=(userId:string)=>db.messengerLink.findFirst({where:{userId,provider:PROVIDER,active:true}});

// ---------------- اعلان‌ها ----------------
type Req={id:string;trackingCode:string;userId:string|null;service?:{title:string;code:string}|null};
/** رویداد را فقط در صف می‌گذارد (بدون شبکه)؛ ارسال واقعی توسط processQueue انجام می‌شود. */
const ROUTING_KEY='NOTIFICATION_ROUTING';
const routingEvent=(event:EventKey)=>event==='NEEDS_CORRECTION'||event==='DOCUMENT_REJECTED'?'INCOMPLETE':event==='REVIEW_COMPLETED'?'RESULT':event==='PASSPORT_READY'||event==='PASSPORT_READY_FOR_PICKUP'?'READY':'STATUS';
async function routedChannels(event:EventKey){
 try{const row=await db.botSetting.findUnique({where:{id:ROUTING_KEY}});const cfg=JSON.parse(row?.templates||'{}');const entry=cfg?.events?.[routingEvent(event)];return entry?.enabled===true&&Array.isArray(entry.channels)?['EMAIL']:[]}catch{return[]}}
/** Queue admin-selected channels (SMS/EMAIL) and preserve Rubika-linked notifications independently. */
export async function enqueueEvent(event:EventKey,req:Req,status:string,discriminator:string){
 try{
  if(!req.userId)return;
  const payload=JSON.stringify({tracking:req.trackingCode,service:req.service?.title??'',status:STATUS_FA[status]??status});
  const channels=await routedChannels(event);
  for(const channel of channels)await db.notification.create({data:{userId:req.userId,channel,language:'fa',templateKey:event,requestId:req.id,payload,status:'QUEUED',nextAttemptAt:new Date(),dedupeKey:dedupeKey(`${event}:${channel}`,req.id,discriminator)}}).catch((e:any)=>{if(e?.code!=='P2002')console.error('[notification] enqueue channel failed',e?.code||e?.name)});
  if(await isActive()&&await activeLink(req.userId))await db.notification.create({data:{userId:req.userId,channel:PROVIDER,language:'fa',templateKey:event,requestId:req.id,payload,status:'QUEUED',nextAttemptAt:new Date(),dedupeKey:dedupeKey(event,req.id,discriminator)}}).catch((e:any)=>{if(e?.code!=='P2002')console.error('[rubika] enqueue failed',e?.code||e?.name)});
 }catch(e:any){console.error('[notification] enqueue failed',e?.code||e?.name)}}
export async function enqueueStatusChange(req:Req,newStatus:string,discriminator:string){
 for(const ev of eventsForStatus(newStatus,req.service?.code||''))await enqueueEvent(ev,req,newStatus,discriminator)}

async function deliver(n:{id:string;userId:string|null;templateKey:string;payload:string;attempts:number},custom:Record<string,unknown>){
 const link=n.userId?await activeLink(n.userId):null;
 if(!link)return db.notification.update({where:{id:n.id},data:{status:'FAILED',errorCode:'NO_ACTIVE_LINK',attempts:n.attempts+1}});
 const ev=(EVENT_KEYS as readonly string[]).includes(n.templateKey)?n.templateKey as EventKey:null;
 if(!ev)return db.notification.update({where:{id:n.id},data:{status:'FAILED',errorCode:'UNKNOWN_TEMPLATE',attempts:n.attempts+1}});
 const text=renderTemplate(pickTemplate(ev,custom),parseJson(n.payload));
 const r=await provider.send({recipient:link.chatId,text,language:'fa',templateKey:n.templateKey});
 const attempts=n.attempts+1;
 if(r.ok)return db.notification.update({where:{id:n.id},data:{status:'SENT',sentAt:new Date(),providerMessageId:r.providerMessageId,errorCode:null,attempts}});
 const retry=classifyFailure(r.errorCode)==='RETRY'&&attempts<MAX_SEND_ATTEMPTS;
 return db.notification.update({where:{id:n.id},data:{status:retry?'RETRY':'FAILED',errorCode:r.errorCode,attempts,nextAttemptAt:retry?new Date(Date.now()+backoffMs(attempts)):null}})}

/** پردازش صف: ارسال QUEUED/RETRY سررسیده. ادعای رکورد با updateMany انجام می‌شود تا ارسال دوباره رخ ندهد. */
export async function processQueue(limit=20){
 let sent=0,failed=0;
 try{
  if(!(await isActive()))return{sent,failed,skipped:true};
  const custom=parseJson((await getSetting()).templates);const now=new Date();
  const due=await db.notification.findMany({where:{channel:PROVIDER,OR:[{status:{in:['QUEUED','RETRY']},nextAttemptAt:{lte:now}},{status:'SENDING',nextAttemptAt:{lte:new Date(now.getTime()-10*60_000)}}]},orderBy:{createdAt:'asc'},take:limit});
  for(const n of due){
   const c=await db.notification.updateMany({where:{id:n.id,status:n.status},data:{status:'SENDING',nextAttemptAt:new Date()}});if(c.count!==1)continue;
   const r=await deliver(n,custom).catch(()=>null);r&&r.status==='SENT'?sent++:failed++}}
 catch(e:any){console.error('[rubika] queue failed',e?.code||e?.name)}
 return{sent,failed,skipped:false}}

/** Email queue worker: sends only to verified user emails; no email address means fail closed. */
export async function processEmailQueue(limit=20){
 let sent=0,failed=0;try{const now=new Date();const due=await db.notification.findMany({where:{channel:'EMAIL',OR:[{status:{in:['QUEUED','RETRY']},nextAttemptAt:{lte:now}},{status:'SENDING',nextAttemptAt:{lte:new Date(now.getTime()-10*60_000)}}]},orderBy:{createdAt:'asc'},take:limit});
 for(const n of due){const claim=await db.notification.updateMany({where:{id:n.id,status:n.status},data:{status:'SENDING',nextAttemptAt:new Date()}});if(claim.count!==1)continue;
 const user=n.userId?await db.user.findUnique({where:{id:n.userId},select:{email:true,emailVerifiedAt:true}}):null;const recipient=user?.email&&user.emailVerifiedAt?user.email:null;const text=renderTemplate(pickTemplate((EVENT_KEYS as readonly string[]).includes(n.templateKey)?n.templateKey as EventKey:'STATUS_CHANGED',{}),parseJson(n.payload));
 const result=recipient?await sendNotificationEmail(recipient,'اطلاع‌رسانی پرونده ACMS',text):{ok:false as const,errorCode:'NO_VERIFIED_EMAIL'};const attempts=n.attempts+1;
 if(result.ok){await db.notification.update({where:{id:n.id},data:{status:'SENT',sentAt:new Date(),providerMessageId:result.messageId??null,errorCode:null,attempts}});sent++}else{const retry=result.errorCode!=='NO_VERIFIED_EMAIL'&&classifyFailure(result.errorCode)==='RETRY'&&attempts<MAX_SEND_ATTEMPTS;await db.notification.update({where:{id:n.id},data:{status:retry?'RETRY':'FAILED',errorCode:result.errorCode,attempts,nextAttemptAt:retry?new Date(Date.now()+backoffMs(attempts)):null}});failed++}}
 }catch(e:any){console.error('[email] queue failed',e?.code||e?.name)}return{sent,failed}}


export async function retryNotification(id:string,channel=PROVIDER){
 const allowed=['RUBIKA','EMAIL','SMS'];if(!allowed.includes(channel))return false;const r=await db.notification.updateMany({where:{id,channel,status:'FAILED'},data:{status:'QUEUED',attempts:0,errorCode:null,nextAttemptAt:new Date()}});return r.count===1}

/** ارسال فوری یک متن به حساب متصل (برای OTP و تأیید اتصال)؛ متن در دیتابیس ذخیره نمی‌شود. */
export async function sendDirect(userId:string,text:string,templateKey:string){
 if(!(await isActive()))return{ok:false as const,errorCode:'RUBIKA_DISABLED'};
 const link=await activeLink(userId);if(!link)return{ok:false as const,errorCode:'NO_ACTIVE_LINK'};
 const r=await provider.send({recipient:link.chatId,text,language:'fa',templateKey});
 await db.notification.create({data:{userId,channel:PROVIDER,language:'fa',templateKey,payload:'{}',status:r.ok?'SENT':'FAILED',sentAt:r.ok?new Date():null,providerMessageId:r.ok?r.providerMessageId:null,errorCode:r.ok?null:r.errorCode,attempts:1}}).catch(()=>{});
 return r}

// ---------------- اتصال حساب ----------------
export async function createLinkCode(userId:string){
 const recent=await db.messengerLinkCode.count({where:{userId,provider:PROVIDER,createdAt:{gt:new Date(Date.now()-10*60_000)}}});
 if(recent>=5)return{ok:false as const,error:'RATE'};
 await db.messengerLinkCode.deleteMany({where:{userId,provider:PROVIDER,consumedAt:null}});
 const code=genLinkCode();const expiresAt=new Date(Date.now()+LINK_TTL_MS);
 await db.messengerLinkCode.create({data:{userId,provider:PROVIDER,codeHash:hashCode(code,'LINK',pepper()),expiresAt}});
 return{ok:true as const,code,expiresAt}}
export async function unlink(userId:string){
 const r=await db.messengerLink.updateMany({where:{userId,provider:PROVIDER,active:true},data:{active:false,unlinkedAt:new Date()}});
 await db.messengerLinkCode.deleteMany({where:{userId,provider:PROVIDER,consumedAt:null}});return r.count>0}

/** کد اتصال دریافتی از چت را مصرف می‌کند. اگر آن چت قبلاً فعالانه به کاربر دیگری وصل است، هیچ‌چیز تغییر نمی‌کند (جلوگیری از تصاحب). */
export async function consumeLinkCode(code:string,chatId:string):Promise<'LINKED'|'INVALID'|'CONFLICT'>{
 const row=await db.messengerLinkCode.findUnique({where:{codeHash:hashCode(code,'LINK',pepper())}});
 if(!row||row.consumedAt||row.expiresAt<new Date())return 'INVALID';
 const existing=await db.messengerLink.findUnique({where:{provider_chatId:{provider:PROVIDER,chatId}}});
 if(existing&&existing.active&&existing.userId!==row.userId){await audit(row.userId,'MESSENGER_LINK_CONFLICT',PROVIDER).catch(()=>{});return 'CONFLICT'}
 const claimed=await db.messengerLinkCode.updateMany({where:{id:row.id,consumedAt:null},data:{consumedAt:new Date()}});if(claimed.count!==1)return 'INVALID';
 await db.$transaction(async tx=>{
  await tx.messengerLink.updateMany({where:{userId:row.userId,provider:PROVIDER,active:true},data:{active:false,unlinkedAt:new Date()}});
  if(existing)await tx.messengerLink.update({where:{id:existing.id},data:{userId:row.userId,active:true,unlinkedAt:null,linkedAt:new Date()}});
  else await tx.messengerLink.create({data:{userId:row.userId,provider:PROVIDER,chatId}})});
 await audit(row.userId,'MESSENGER_LINKED',PROVIDER).catch(()=>{});
 await provider.send({recipient:chatId,text:LINK_OK_TEXT,language:'fa',templateKey:'LINK_OK'}).catch(()=>{});
 return 'LINKED'}

// ---------------- دریافت پیام‌ها (polling با getUpdates رسمی) ----------------
export async function pollUpdates(){
 try{
  if(!(await isActive()))return{polled:false};
  const s=await getSetting();
  const r=await rubikaCall('getUpdates',{limit:50,...(s.pollOffset?{offset_id:s.pollOffset}:{})});
  if(!r.ok){await db.botSetting.update({where:{id:PROVIDER},data:{lastPollAt:new Date(),lastPollOk:false,lastError:r.errorCode}});return{polled:true,ok:false}}
  let linked=0;
  for(const m of extractMessages(r.body)){const code=extractLinkCode(m.text);if(code&&(await consumeLinkCode(code,m.chatId))==='LINKED')linked++}
  await db.botSetting.update({where:{id:PROVIDER},data:{lastPollAt:new Date(),lastPollOk:true,lastError:null,pollOffset:nextOffset(r.body)??s.pollOffset}});
  return{polled:true,ok:true,linked}}
 catch(e:any){console.error('[rubika] poll failed',e?.code||e?.name);return{polled:true,ok:false}}}

export async function tick(){await pollUpdates();const rubika=await processQueue();const email=await processEmailQueue();return{...rubika,email}}
