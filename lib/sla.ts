// مهلت رسیدگی (SLA) پرونده بر پایهٔ Service.estimatedDays؛ خالص و قابل آزمون.
const DAY=86_400_000;
export type SlaState='DONE'|'PAUSED'|'ON_TRACK'|'AT_RISK'|'BREACHED';

/** افزودن «روز کاری»؛ weekend شمارهٔ روز هفته (۰=یکشنبه … ۵=جمعه، UTC). پیش‌فرض: جمعه تعطیل. */
export function addBusinessDays(from:Date,days:number,weekend:readonly number[]=[5]):Date{
 const d=new Date(from.getTime());let left=Math.max(0,Math.floor(days));
 if(weekend.length>=7)return d;
 while(left>0){d.setTime(d.getTime()+DAY);if(!weekend.includes(d.getUTCDay()))left--}
 return d;
}

export const slaDueAt=(createdAt:Date,estimatedDays:number,weekend?:readonly number[])=>addBusinessDays(createdAt,estimatedDays,weekend);

export const DONE_STATUSES=['COMPLETED','READY_FOR_PICKUP'];
export const PAUSED_STATUSES=['NEEDS_CORRECTION']; // نوبت متقاضی است؛ ساعت SLA گزارش نمی‌شود

export function slaState(i:{createdAt:Date;estimatedDays:number;status:string;now?:Date;weekend?:readonly number[]}):{state:SlaState;dueAt:Date;remainingMs:number}{
 const now=i.now??new Date();
 const dueAt=slaDueAt(i.createdAt,i.estimatedDays,i.weekend);
 const remainingMs=dueAt.getTime()-now.getTime();
 if(DONE_STATUSES.includes(i.status))return{state:'DONE',dueAt,remainingMs};
 if(PAUSED_STATUSES.includes(i.status))return{state:'PAUSED',dueAt,remainingMs};
 if(remainingMs<=0)return{state:'BREACHED',dueAt,remainingMs};
 const total=dueAt.getTime()-i.createdAt.getTime();
 return{state:remainingMs<=Math.max(DAY,total*0.25)?'AT_RISK':'ON_TRACK',dueAt,remainingMs};
}
