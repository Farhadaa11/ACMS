// Stage 41: احراز هویت درخواست دستگاه (هدرها + HMAC) برای مسیرهای /api/device و /api/gate.
import {db} from '@/lib/db';
import {authenticateDeviceAsync,memoryNonceStore,parseDeviceSecrets,type NonceStore} from '@/lib/device-gateway-core';
// فعلاً حافظهٔ یک instance؛ برای چندسروری فقط همین یک خط با NonceStore مبتنی بر DB/Redis جایگزین می‌شود.
const store:NonceStore=memoryNonceStore();
export type DeviceCtx={ok:true;device:{id:string;serial:string;consulateId:string};rawBody:string}|{ok:false;status:number;error:string};
export async function authDevice(req:Request):Promise<DeviceCtx>{
 const rawBody=await req.text();if(rawBody.length>4096)return{ok:false,status:413,error:'TOO_LARGE'};
 const serial=req.headers.get('x-device-serial')||'',ts=req.headers.get('x-timestamp')||'',nonce=req.headers.get('x-nonce')||'',sig=req.headers.get('x-signature')||'';
 const secrets=parseDeviceSecrets(process.env.DEVICE_SECRETS);const secret=secrets[serial];
 // پاسخ یکسان برای دستگاه ناشناس و امضای غلط تا فهرست سریال‌ها لو نرود.
 if(!secret)return{ok:false,status:401,error:'UNAUTHORIZED'};
 const a=await authenticateDeviceAsync({secret,ts,nonce,rawBody,sig,store});if(!a.ok)return{ok:false,status:401,error:a.reason==='REPLAY'?'REPLAY':'UNAUTHORIZED'};
 const device=await db.biometricDevice.findFirst({where:{serial,active:true,status:'OPERATIONAL'},select:{id:true,serial:true,consulateId:true}});
 if(!device||!device.serial)return{ok:false,status:403,error:'DEVICE_NOT_OPERATIONAL'};
 return{ok:true,device:{id:device.id,serial:device.serial,consulateId:device.consulateId},rawBody}}
