// آزمون هم‌زمانی رزرو نوبت روی دیتابیس واقعی (staging). دادهٔ آزمایشی می‌سازد و در پایان پاک می‌کند.
// اجرا: DATABASE_URL=... npx tsx scripts/test-booking-concurrency.ts --yes-write-test-data
// انتظار: برای ظرفیت ۱ دقیقاً ۱ رزرو موفق و برای ظرفیت ۳ دقیقاً ۳ رزرو موفق (بقیه رد منطقی). هر مقدار دیگر = رقابت/overbooking.
import {loadPostgresEnv} from './env-bootstrap.mjs';loadPostgresEnv();
import {PrismaClient} from '@prisma/client';
import {bookAppointment,Refuse} from '../lib/appointments-book';
if(!process.argv.includes('--yes-write-test-data')){console.error('این اسکریپت دادهٔ آزمایشی می‌نویسد؛ با --yes-write-test-data تأیید کنید و فقط روی staging اجرا کنید.');process.exit(1)}
const db=new PrismaClient();
const USERS=20;
async function round(capacity:number,tag:string){
  const consulate=await db.consulate.create({data:{name:`ZZ-concurrency-${tag}-${Date.now()}`,city:'test'}});
  const starts=new Date(Date.now()+3*86400_000);
  const slot=await db.appointmentSlot.create({data:{consulateId:consulate.id,startsAt:starts,endsAt:new Date(starts.getTime()+1800_000),capacity}});
  const users=await Promise.all(Array.from({length:USERS},(_,i)=>db.user.create({data:{username:`zz-conc-${tag}-${i}-${Date.now()}`,passwordHash:'x',fullName:'ZZ test'}})));
  try{
    const res=await Promise.allSettled(users.map(u=>bookAppointment(db,{userId:u.id,slotId:slot.id})));
    const ok=res.filter(r=>r.status==='fulfilled').length;
    const refused=res.filter(r=>r.status==='rejected'&&(r as PromiseRejectedResult).reason instanceof Refuse).length;
    const other=res.filter(r=>r.status==='rejected'&&!((r as PromiseRejectedResult).reason instanceof Refuse)).map(r=>String((r as PromiseRejectedResult).reason?.message||(r as PromiseRejectedResult).reason).slice(0,120));
    const inDb=await db.appointment.count({where:{slotId:slot.id,status:'BOOKED'}});
    const pass=ok===capacity&&inDb===capacity;
    console.log(`${pass?'PASS':'FAIL'} capacity=${capacity} success=${ok} refused=${refused} otherErrors=${other.length} inDb=${inDb}`);
    if(other.length)console.log('  خطاهای غیرمنطقی (مثلاً تعارض پس از سقف تکرار):',[...new Set(other)].join(' | '));
    return pass;
  }finally{
    await db.appointment.deleteMany({where:{slotId:slot.id}});
    await db.appointmentSlot.deleteMany({where:{consulateId:consulate.id}});
    await db.user.deleteMany({where:{id:{in:users.map(u=>u.id)}}});
    await db.consulate.delete({where:{id:consulate.id}});
  }
}
(async()=>{
  console.log('DB host:',(()=>{try{return new URL(process.env.DATABASE_URL||'').host||'sqlite'}catch{return 'sqlite/local'}})());
  const a=await round(1,'c1'),b=await round(3,'c3');
  await db.$disconnect();process.exit(a&&b?0:2);
})().catch(async e=>{console.error(e instanceof Error?e.message:e);await db.$disconnect();process.exit(1)});
