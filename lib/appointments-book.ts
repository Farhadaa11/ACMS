// رزرو نوبت (هستهٔ مشترک بین مسیر API و آزمون هم‌زمانی). تراکنش Serializable با تکرار روی تعارض.
import type {PrismaClient} from '@prisma/client';
import {isBookable,appointmentReference,MAX_ACTIVE_APPOINTMENTS} from './appointments-core';
import {isAppointmentEligible} from './appointment-smart-core';
import {isHolidayAt} from './appointment-holidays';
import {resourceBlock} from './appointment-resources-core';
import {withSerializableRetry,SERIALIZABLE} from './tx-retry';
import {resolveAppointmentCenter} from './consular-units-core';
export class Refuse extends Error{constructor(public msg:string,public code=409){super(msg)}}
export async function bookAppointment(db:PrismaClient,i:{userId:string;slotId:string;requestId?:string}){
 return withSerializableRetry(()=>db.$transaction(async tx=>{
  const slot=await tx.appointmentSlot.findUnique({where:{id:i.slotId}});
  if(!slot)throw new Refuse('بازهٔ نوبت یافت نشد.',404);
  const booked=await tx.appointment.count({where:{slotId:slot.id,status:'BOOKED'}});
  if(!isBookable(slot,booked))throw new Refuse('این بازه دیگر قابل رزرو نیست.');
  if(await isHolidayAt(tx,slot.consulateId,slot.startsAt))throw new Refuse('این روز تعطیل رسمی است و نوبت‌دهی ندارد.');
  // ظرفیت واقعی: کارمند و دستگاه بازه باید همین حالا فعال/سالم باشند (بازهٔ قدیمیِ بدون منبع بدون تغییر مجاز است).
  if(slot.employeeId||slot.deviceId){
   const [employee,device]=await Promise.all([slot.employeeId?tx.user.findUnique({where:{id:slot.employeeId},select:{active:true,consulateId:true,role:true}}):null,slot.deviceId?tx.biometricDevice.findUnique({where:{id:slot.deviceId},select:{active:true,status:true,consulateId:true}}):null]);
   const block=resourceBlock(slot,{employee,device});if(block)throw new Refuse(block);
  }
  if(i.requestId){
   const request=await tx.consularRequest.findFirst({where:{id:i.requestId,userId:i.userId},select:{status:true,serviceId:true,consulateId:true}});
   if(!request)throw new Refuse('پرونده یافت نشد.',404);
   if(!isAppointmentEligible(request.status))throw new Refuse('این پرونده هنوز آمادهٔ نوبت‌دهی نیست.');
   if(request.consulateId&&request.consulateId!==slot.consulateId){
    // Stage 40: مسیر نوبت بین مراکز (مثلاً زاهدان ← مشهد برای پاسپورت و تثبیت هویت). فقط مسیرهای تعریف‌شده مجازند؛ بقیه مثل قبل رد می‌شوند.
    const [rc,sc,svc]=await Promise.all([tx.consulate.findUnique({where:{id:request.consulateId},select:{code:true}}),tx.consulate.findUnique({where:{id:slot.consulateId},select:{code:true}}),tx.service.findUnique({where:{id:request.serviceId},select:{code:true}})]);
    const target=rc?.code&&svc?.code?resolveAppointmentCenter(rc.code,svc.code):null;
    if(!target||!sc?.code||target!==sc.code)throw new Refuse('این نوبت متعلق به شعبهٔ پرونده نیست.');
   }
   if(request.serviceId!==slot.serviceId&&slot.serviceId!==null)throw new Refuse('این نوبت برای خدمت پرونده نیست.');
   const existing=await tx.appointment.count({where:{requestId:i.requestId,status:'BOOKED',startsAt:{gte:new Date()}}});
   if(existing)throw new Refuse('برای این پرونده قبلاً نوبت فعال ثبت شده است.');
  }
  const mine=await tx.appointment.findMany({where:{userId:i.userId,status:'BOOKED',startsAt:{gte:new Date()}},select:{slotId:true}});
  if(mine.some(m=>m.slotId===slot.id))throw new Refuse('برای این بازه قبلاً نوبت گرفته‌اید.');
  if(mine.length>=MAX_ACTIVE_APPOINTMENTS)throw new Refuse('سقف نوبت‌های فعال شما پر شده است.');
  return tx.appointment.create({data:{reference:appointmentReference(),userId:i.userId,consulateId:slot.consulateId,requestId:i.requestId,slotId:slot.id,startsAt:slot.startsAt,endsAt:slot.endsAt}});
 },SERIALIZABLE));
}
