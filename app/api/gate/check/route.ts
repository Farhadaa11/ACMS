import {NextResponse} from 'next/server';import {db} from '@/lib/db';import {audit} from '@/lib/auth';
import {authDevice} from '@/lib/device-http';import {evaluateBiometrics,type StoredEvent,EVENT_TTL_MS} from '@/lib/device-gateway-core';import {decideGate} from '@/lib/consular-units-core';
export const dynamic='force-dynamic';
/** دستگاه گیت می‌پرسد: برای این نوبت باز کنم؟ تصمیم همیشه سمت سرور و fail-closed است. */
export async function POST(req:Request){
 const c=await authDevice(req);if(!c.ok)return NextResponse.json({open:false,reason:c.error},{status:c.status});
 let ref='';try{const b=JSON.parse(c.rawBody);ref=typeof b?.appointmentRef==='string'?b.appointmentRef:''}catch{}
 if(!/^[A-Za-z0-9-]{4,40}$/.test(ref))return NextResponse.json({open:false,reason:'BAD_APPOINTMENT_REF'},{status:400});
 const now=new Date();
 const ap=await db.appointment.findFirst({where:{reference:ref},select:{status:true,consulateId:true,startsAt:true,endsAt:true}});
 const rows=await db.auditLog.findMany({where:{action:'DEVICE_BIOMETRIC',target:ref,createdAt:{gte:new Date(now.getTime()-EVENT_TTL_MS)}},orderBy:{createdAt:'desc'},take:20,select:{detail:true,createdAt:true}});
 const events:StoredEvent[]=[];for(const r of rows){try{const d=JSON.parse(r.detail||'{}');events.push({appointmentRef:ref,kind:d.kind,result:d.result,score:Number(d.score),liveness:d.liveness===true,at:r.createdAt})}catch{}}
 const bio=evaluateBiometrics(events,now);
 const d=decideGate(ap,c.device.consulateId,now,bio);
 await audit(undefined,d.open?'GATE_OPENED':'GATE_DENIED',ref,JSON.stringify({reason:d.reason,device:c.device.serial})).catch(()=>{});
 return NextResponse.json(d)}
