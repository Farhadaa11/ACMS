import type {NotificationProvider,OutboundMessage,DeliveryResult} from './provider';
// کلاینت Bot API روبیکا. روش‌ها و آدرس مطابق مستندات رسمی https://rubika.ir/botapi/methods :
//   POST https://botapi.rubika.ir/v3/{token}/{method}  با بدنهٔ JSON  (getMe, sendMessage, getUpdates, …)
// توکن فقط از RUBIKA_BOT_TOKEN (سرور) خوانده می‌شود و هرگز در پیام خطا، لاگ یا پاسخ API نمی‌آید.
const BASE=()=> (process.env.RUBIKA_API_BASE_URL||'https://botapi.rubika.ir').replace(/\/+$/,'');
export const rubikaConfigured=()=>!!(process.env.RUBIKA_BOT_TOKEN&&process.env.RUBIKA_BOT_TOKEN.length>=20);

export type RubikaCall={ok:true;body:any}|{ok:false;errorCode:string};
export async function rubikaCall(method:string,payload:Record<string,unknown>={},timeoutMs=10_000,f:typeof fetch=fetch):Promise<RubikaCall>{
 const token=process.env.RUBIKA_BOT_TOKEN;if(!token)return{ok:false,errorCode:'RUBIKA_NOT_CONFIGURED'};
 try{
  const r=await f(`${BASE()}/v3/${token}/${method}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(timeoutMs),cache:'no-store'} as RequestInit);
  if(!r.ok)return{ok:false,errorCode:`RUBIKA_HTTP_${r.status}`};
  const body=await r.json().catch(()=>null);
  // شکل پاسخ موفق در مستندات رسمی تعریف نشده؛ فقط شکست صریح (status غیر از OK) را خطا می‌گیریم.
  if(body==null||typeof body!=='object')return{ok:false,errorCode:'RUBIKA_BAD_RESPONSE'};
  if(typeof body.status==='string'&&body.status.toUpperCase()!=='OK')return{ok:false,errorCode:'RUBIKA_REJECTED'};
  return{ok:true,body}}
 catch(e:any){return{ok:false,errorCode:e?.name==='TimeoutError'||e?.name==='AbortError'?'RUBIKA_TIMEOUT':'RUBIKA_NETWORK'}}}

export class RubikaProvider implements NotificationProvider{
 readonly channel='RUBIKA' as const;
 constructor(private f:typeof fetch=fetch){}
 async send(m:OutboundMessage):Promise<DeliveryResult>{
  const r=await rubikaCall('sendMessage',{chat_id:m.recipient,text:m.text},10_000,this.f);
  if(!r.ok)return{ok:false,errorCode:r.errorCode};
  const id=r.body?.data?.message_id??r.body?.message_id;
  return{ok:true,providerMessageId:id!=null?String(id):undefined}}}
