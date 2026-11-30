import {NextRequest,NextResponse} from 'next/server';
import {db} from '@/lib/db';
import {getSession} from '@/lib/auth';
import {clientIp} from '@/lib/ratelimit';import {rateLimitShared} from '@/lib/ratelimit-shared';
import {remainingCapacity} from '@/lib/appointments-core';import {holidaysBetween} from '@/lib/appointment-holidays';import {isHoliday} from '@/lib/appointment-calendar-core';

export const dynamic='force-dynamic';
const json=(body:object,status=200)=>NextResponse.json(body,{status});

/** بازه‌های آزاد نوبت: ?consulateId=…&serviceId=…&from=YYYY-MM-DD&days=7 (حداکثر ۳۱ روز). */
export async function GET(req:NextRequest){
 const s=await getSession();if(!s)return json({error:'ابتدا وارد شوید.'},401);
 const rl=await rateLimitShared('slots:'+clientIp(req),60,60_000);if(!rl.ok)return json({error:'تعداد درخواست‌ها زیاد است. کمی بعد تلاش کنید.'},429);
 const q=req.nextUrl.searchParams;
 const consulateId=q.get('consulateId');if(!consulateId)return json({error:'اطلاعات نامعتبر است.'},400);
 const serviceId=q.get('serviceId');
 const from=q.get('from')&&/^\d{4}-\d{2}-\d{2}$/.test(q.get('from')!)?new Date(q.get('from')+'T00:00:00Z'):new Date();
 const days=Math.min(31,Math.max(1,Number(q.get('days'))||7));
 const to=new Date(from.getTime()+days*86_400_000);
 const slots=await db.appointmentSlot.findMany({
  where:{consulateId,active:true,startsAt:{gte:new Date(Math.max(from.getTime(),Date.now())),lt:to},...(serviceId?{OR:[{serviceId},{serviceId:null}]}:{})},
  orderBy:{startsAt:'asc'},take:500,
 });
 const booked=await db.appointment.groupBy({by:['slotId'],where:{slotId:{in:slots.map(x=>x.id)},status:'BOOKED'},_count:{_all:true}});
 const count=new Map(booked.map(b=>[b.slotId,b._count._all]));
 const holidays=await holidaysBetween(db,consulateId,from,to);
 return json(slots.filter(x=>!isHoliday(x.startsAt,consulateId,holidays)).map(x=>({id:x.id,startsAt:x.startsAt,endsAt:x.endsAt,serviceId:x.serviceId,remaining:remainingCapacity(x.capacity,count.get(x.id)??0)})).filter(x=>x.remaining>0));
}
