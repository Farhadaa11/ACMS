import {NextResponse} from 'next/server';import {db} from '@/lib/db';import {audit} from '@/lib/auth';
import {authDevice} from '@/lib/device-http';import {parseEvent} from '@/lib/device-gateway-core';
export const dynamic='force-dynamic';
/** دستگاه چهره/اثر انگشت نتیجهٔ تطبیق را می‌فرستد (نه قالب بیومتریک). نتیجه در Audit زنجیره‌ای ثبت می‌شود. */
export async function POST(req:Request){
 const c=await authDevice(req);if(!c.ok)return NextResponse.json({error:c.error},{status:c.status});
 let body:unknown;try{body=JSON.parse(c.rawBody)}catch{return NextResponse.json({error:'BAD_BODY'},{status:400})}
 const p=parseEvent(body);if(!p.ok){await audit(undefined,'DEVICE_EVENT_REJECTED',c.device.serial,p.error).catch(()=>{});return NextResponse.json({error:p.error},{status:400})}
 const ap=await db.appointment.findFirst({where:{reference:p.event.appointmentRef,status:'BOOKED'},select:{id:true,consulateId:true}});
 // نوبت باید متعلق به مرکز همین دستگاه باشد.
 if(!ap||ap.consulateId!==c.device.consulateId){await audit(undefined,'DEVICE_EVENT_REJECTED',c.device.serial,'APPOINTMENT_MISMATCH').catch(()=>{});return NextResponse.json({error:'APPOINTMENT_MISMATCH'},{status:404})}
 await audit(undefined,'DEVICE_BIOMETRIC',p.event.appointmentRef,JSON.stringify({kind:p.event.kind,result:p.event.result,score:p.event.score,liveness:p.event.liveness===true,device:c.device.serial}));
 return NextResponse.json({ok:true},{status:202})}
