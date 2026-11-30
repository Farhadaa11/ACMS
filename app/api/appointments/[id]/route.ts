import {NextRequest,NextResponse} from 'next/server';
import {z} from 'zod';
import {db} from '@/lib/db';
import {getSession,audit} from '@/lib/auth';import {rateLimitShared} from '@/lib/ratelimit-shared';
import {withSerializableRetry,SERIALIZABLE} from '@/lib/tx-retry';
import {isBookable,canChangeAppointment,rescheduleViolation} from '@/lib/appointments-core';import {isHolidayAt} from '@/lib/appointment-holidays';

export const dynamic='force-dynamic';
const json=(body:object,status=200)=>NextResponse.json(body,{status});
const CHANGE_REFUSED='لغو یا جابه‌جایی نوبت فقط تا ۴ ساعت پیش از شروع ممکن است.';
const TOO_MANY='تعداد تغییر نوبت زیاد است. کمی بعد تلاش کنید.';
class Refuse extends Error{constructor(public msg:string,public code=409){super(msg)}}

async function mine(id:string){
 const s=await getSession();if(!s||s.role!=='CITIZEN')return{s:null,ap:null,limited:false};
 if(!(await rateLimitShared('apptchg:'+s.id,20,10*60_000)).ok)return{s,ap:null,limited:true};
 const ap=await db.appointment.findFirst({where:{id,userId:s.id,status:'BOOKED'}});
 return{s,ap,limited:false};
}

/** لغو نوبت توسط صاحب آن. */
export async function DELETE(_:NextRequest,{params}:{params:Promise<{id:string}>}){const {id}=await params;
 const {s,ap,limited}=await mine(id);
 if(!s)return json({error:'ابتدا وارد شوید.'},401);
 if(limited)return json({error:TOO_MANY},429);
 if(!ap)return json({error:'نوبت یافت نشد.'},404);
 if(!canChangeAppointment(ap.startsAt))return json({error:CHANGE_REFUSED},409);
 const r=await db.appointment.updateMany({where:{id:ap.id,status:'BOOKED'},data:{status:'CANCELLED',cancellationReason:'CITIZEN'}});
 if(r.count!==1)return json({error:'نوبت یافت نشد.'},404);
 await audit(s.id,'APPOINTMENT_CANCELLED',ap.reference);
 return json({ok:true});
}

/** جابه‌جایی به بازهٔ دیگرِ همان شعبه؛ ظرفیت بازهٔ جدید در تراکنش بررسی می‌شود. */
export async function PATCH(req:NextRequest,{params}:{params:Promise<{id:string}>}){const {id}=await params;
 const {s,ap,limited}=await mine(id);
 if(!s)return json({error:'ابتدا وارد شوید.'},401);
 if(limited)return json({error:TOO_MANY},429);
 if(!ap)return json({error:'نوبت یافت نشد.'},404);
 const p=z.object({slotId:z.string().min(5).max(40)}).safeParse(await req.json().catch(()=>null));
 if(!p.success)return json({error:'اطلاعات نامعتبر است.'},400);
 if(!canChangeAppointment(ap.startsAt))return json({error:CHANGE_REFUSED},409);
 try{
  const updated=await withSerializableRetry(()=>db.$transaction(async tx=>{
   const slot=await tx.appointmentSlot.findUnique({where:{id:p.data.slotId}});
   if(!slot||slot.consulateId!==ap.consulateId)throw new Refuse('بازهٔ نوبت یافت نشد.',404);
   if(slot.id===ap.slotId)throw new Refuse('این همان نوبت فعلی شماست.');
   const booked=await tx.appointment.count({where:{slotId:slot.id,status:'BOOKED'}});
   if(!isBookable(slot,booked))throw new Refuse('این بازه دیگر قابل رزرو نیست.');
   if(await isHolidayAt(tx,slot.consulateId,slot.startsAt))throw new Refuse('این روز تعطیل رسمی است و نوبت‌دهی ندارد.');
   // هم‌ارزی با رزرو اولیه: بازهٔ تکراری برای همین شهروند و سازگاری خدمت با پرونده.
   const dupe=await tx.appointment.count({where:{userId:s.id,slotId:slot.id,status:'BOOKED',id:{not:ap.id}}});
   const rq=ap.requestId?await tx.consularRequest.findFirst({where:{id:ap.requestId,userId:s.id},select:{serviceId:true}}):null;
   const v=rescheduleViolation({slotServiceId:slot.serviceId,requestServiceId:rq?.serviceId,hasOtherBookingInTargetSlot:dupe>0});
   if(v==='DUPLICATE_SLOT')throw new Refuse('برای این بازه قبلاً نوبت گرفته‌اید.');
   if(v==='WRONG_SERVICE')throw new Refuse('این نوبت برای خدمت پرونده نیست.');
   const r=await tx.appointment.updateMany({where:{id:ap.id,status:'BOOKED',slotId:ap.slotId},data:{slotId:slot.id,startsAt:slot.startsAt,endsAt:slot.endsAt}});
   if(r.count!==1)throw new Refuse('نوبت یافت نشد.',404);
   return slot;
  },SERIALIZABLE));
  await audit(s.id,'APPOINTMENT_RESCHEDULED',ap.reference);
  return json({ok:true,startsAt:updated.startsAt,endsAt:updated.endsAt});
 }catch(e){
  if(e instanceof Refuse)return json({error:e.msg},e.code);
  console.error('[appointments] reschedule failed',e instanceof Error?e.message:e);
  return json({error:'جابه‌جایی نوبت انجام نشد.'},500);
 }
}
