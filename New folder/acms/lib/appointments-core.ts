// منطق خالص نوبت‌دهی: تولید بازه‌ها، ظرفیت، قواعد لغو و جابه‌جایی.
import {randomBytes} from 'crypto';

export type SlotSpec={date:string;start:string;end:string;durationMinutes:number;capacity:number;breaks?:{from:string;to:string}[];tzOffsetMinutes?:number};
const HHMM=/^([01]\d|2[0-3]):([0-5]\d)$/;
const toMin=(s:string)=>{const m=HHMM.exec(s);return m?Number(m[1])*60+Number(m[2]):NaN};

/** بازه‌های یک روز را می‌سازد. tzOffsetMinutes اختلاف ساعت محلی شعبه با UTC است (کابل ۲۷۰، تهران ۲۱۰). ورودی نامعتبر → خطا. */
export function generateSlots(s:SlotSpec):{startsAt:Date;endsAt:Date;capacity:number}[]{
 const dm=/^(\d{4})-(\d{2})-(\d{2})$/.exec(s.date);
 const a=toMin(s.start),b=toMin(s.end);
 if(!dm||isNaN(a)||isNaN(b)||b<=a)throw new Error('INVALID_RANGE');
 if(!Number.isInteger(s.durationMinutes)||s.durationMinutes<5||s.durationMinutes>240)throw new Error('INVALID_DURATION');
 if(!Number.isInteger(s.capacity)||s.capacity<1||s.capacity>50)throw new Error('INVALID_CAPACITY');
 const breaks=(s.breaks??[]).map(x=>[toMin(x.from),toMin(x.to)] as const);
 if(breaks.some(([f,t])=>isNaN(f)||isNaN(t)||t<=f))throw new Error('INVALID_BREAK');
 const dayStart=Date.UTC(+dm[1],+dm[2]-1,+dm[3])-(s.tzOffsetMinutes??0)*60_000;
 const out:{startsAt:Date;endsAt:Date;capacity:number}[]=[];
 for(let t=a;t+s.durationMinutes<=b;t+=s.durationMinutes){
  const e=t+s.durationMinutes;
  if(breaks.some(([f,to])=>t<to&&e>f))continue;
  out.push({startsAt:new Date(dayStart+t*60_000),endsAt:new Date(dayStart+e*60_000),capacity:s.capacity});
 }
 return out;
}

export const remainingCapacity=(capacity:number,booked:number)=>Math.max(0,capacity-booked);
export const isBookable=(slot:{active:boolean;startsAt:Date;capacity:number},booked:number,now=new Date(),leadMinutes=60)=>
 slot.active&&remainingCapacity(slot.capacity,booked)>0&&slot.startsAt.getTime()-now.getTime()>=leadMinutes*60_000;

/** لغو/جابه‌جایی فقط تا minHours ساعت پیش از شروع نوبت مجاز است. */
export const canChangeAppointment=(startsAt:Date,now=new Date(),minHours=4)=>startsAt.getTime()-now.getTime()>=minHours*3_600_000;
export const MAX_ACTIVE_APPOINTMENTS=3;
export const appointmentReference=()=>'APT-'+randomBytes(4).toString('hex').toUpperCase();

/**
 * قواعد جابه‌جایی نوبت که باید با رزرو اولیه هم‌ارز باشند (جابه‌جایی نباید راه دورزدن قواعد رزرو شود):
 * ۱) شهروند نباید دو نوبت فعال در یک بازه داشته باشد؛ ۲) بازهٔ مقصد باید با خدمت پروندهٔ مرتبط سازگار باشد (بازهٔ بدون خدمت = عمومی).
 */
export function rescheduleViolation(i:{slotServiceId:string|null;requestServiceId?:string|null;hasOtherBookingInTargetSlot:boolean}):'DUPLICATE_SLOT'|'WRONG_SERVICE'|null{
 if(i.hasOtherBookingInTargetSlot)return 'DUPLICATE_SLOT';
 if(i.requestServiceId&&i.slotServiceId!==null&&i.slotServiceId!==i.requestServiceId)return 'WRONG_SERVICE';
 return null;
}
