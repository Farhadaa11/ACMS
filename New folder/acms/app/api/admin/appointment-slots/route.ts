import {NextRequest,NextResponse} from 'next/server';
import {z} from 'zod';
import {db} from '@/lib/db';
import {audit} from '@/lib/auth';
import {requirePerm,forbidden,badInput} from '@/lib/guard';
import {generateSlots} from '@/lib/appointments-core';import {resourceConflicts,resourceBlock,withinWorkingHours} from '@/lib/appointment-resources-core';import {zonedToUtc,offsetMinutesAt} from '@/lib/tz-core';import {isHolidayAt} from '@/lib/appointment-holidays';

export const dynamic='force-dynamic';
const HHMM=/^([01]\d|2[0-3]):[0-5]\d$/;
const schema=z.object({
 consulateId:z.string().min(5).max(40),serviceId:z.string().min(5).max(40).optional(),
 date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),start:z.string().regex(HHMM),end:z.string().regex(HHMM),
 durationMinutes:z.number().int().min(5).max(240).optional(),capacity:z.number().int().min(1).max(50).default(1),employeeId:z.string().min(5).max(40).optional(),deviceId:z.string().min(5).max(40).optional(),
 breaks:z.array(z.object({from:z.string().regex(HHMM),to:z.string().regex(HHMM)})).max(6).optional(),
});

/** بازه‌های نوبت یک روز را می‌سازد (تکراری‌ها نادیده گرفته می‌شوند). مدیر شعبه فقط برای شعبهٔ خودش. */
export async function POST(req:NextRequest){
 const a=await requirePerm('case.approve');if(!a)return forbidden();
 const p=schema.safeParse(await req.json().catch(()=>null));if(!p.success)return badInput();
 const d=p.data;
 if(a.role!=='SUPER_ADMIN'&&a.consulateId!==d.consulateId)return forbidden();
 const cons=await db.consulate.findUnique({where:{id:d.consulateId},select:{timeZone:true,workingHours:true}});
 if(!cons)return badInput('شعبهٔ انتخاب‌شده معتبر نیست.');
 const dayStart=zonedToUtc(d.date,0,cons.timeZone);
 if(!dayStart)return badInput('تاریخ نامعتبر است.');
 const tzOffsetMinutes=offsetMinutesAt(cons.timeZone,dayStart); // از منطقهٔ ثبت‌شدهٔ مرکز، نه ورودی کلاینت
 let duration=d.durationMinutes??30;
 if(d.serviceId){
  const cs=await db.consulateService.findUnique({where:{consulateId_serviceId:{consulateId:d.consulateId,serviceId:d.serviceId}}});
  if(!cs||!cs.active)return badInput('این خدمت در شعبهٔ انتخاب‌شده فعال نیست.');
  duration=d.durationMinutes??cs.durationMinutes;
 }
 let specs;try{specs=generateSlots({date:d.date,start:d.start,end:d.end,durationMinutes:duration,capacity:d.capacity,breaks:d.breaks,tzOffsetMinutes})}
 catch{return badInput('بازهٔ زمانی نامعتبر است.')}
 if(!specs.length)return badInput('بازهٔ زمانی نامعتبر است.');
 if(await isHolidayAt(db,d.consulateId,specs[0].startsAt))return NextResponse.json({error:'این روز تعطیل رسمی است و نوبت‌دهی ندارد.'},{status:409});
 // ساعات کاری مرکز (در صورت تنظیم) و منابع واقعی (کارمند/دستگاه) پیش از ساخت بررسی می‌شوند.
 if(specs.some(x=>!withinWorkingHours(x.startsAt,x.endsAt,cons.workingHours,cons.timeZone)))return NextResponse.json({error:'بازه‌ها خارج از ساعات کاری ثبت‌شدهٔ مرکز است.'},{status:409});
 if(d.employeeId||d.deviceId){
  const [employee,device]=await Promise.all([d.employeeId?db.user.findUnique({where:{id:d.employeeId},select:{active:true,consulateId:true,role:true}}):null,d.deviceId?db.biometricDevice.findUnique({where:{id:d.deviceId},select:{active:true,status:true,consulateId:true}}):null]);
  const block=resourceBlock({employeeId:d.employeeId,deviceId:d.deviceId,consulateId:d.consulateId},{employee,device});if(block)return NextResponse.json({error:block},{status:409});
  const others=await db.appointmentSlot.findMany({where:{active:true,OR:[...(d.employeeId?[{employeeId:d.employeeId}]:[]),...(d.deviceId?[{deviceId:d.deviceId}]:[])],startsAt:{lt:specs[specs.length-1].endsAt},endsAt:{gt:specs[0].startsAt}},select:{id:true,employeeId:true,deviceId:true,startsAt:true,endsAt:true,active:true}});
  const clash=specs.find(x=>resourceConflicts({employeeId:d.employeeId,deviceId:d.deviceId,startsAt:x.startsAt,endsAt:x.endsAt},others).length);
  if(clash)return NextResponse.json({error:'کارمند یا دستگاه انتخاب‌شده در این ساعت‌ها بازهٔ فعال دیگری دارد.'},{status:409});
 }
 const existing=await db.appointmentSlot.findMany({where:{consulateId:d.consulateId,serviceId:d.serviceId??null,startsAt:{in:specs.map(x=>x.startsAt)}},select:{startsAt:true}});
 const have=new Set(existing.map(e=>e.startsAt.getTime()));
 const fresh=specs.filter(x=>!have.has(x.startsAt.getTime()));
 // بدون skipDuplicates (SQLite آن را ندارد): هر ردیف جدا ساخته می‌شود و تکراریِ هم‌زمان (P2002، قید یکتای دیتابیس) نادیده گرفته می‌شود.
 let createdCount=0;
 for(const x of fresh){try{await db.appointmentSlot.create({data:{consulateId:d.consulateId,serviceId:d.serviceId??null,startsAt:x.startsAt,endsAt:x.endsAt,capacity:x.capacity,employeeId:d.employeeId??null,deviceId:d.deviceId??null},select:{id:true}});createdCount++}catch(e){if((e as {code?:string})?.code!=='P2002')throw e}}
 await audit(a.id,'APPOINTMENT_SLOTS_CREATED',d.consulateId+':'+d.date,String(createdCount));
 return NextResponse.json({created:createdCount,skipped:specs.length-createdCount},{status:201});
}
