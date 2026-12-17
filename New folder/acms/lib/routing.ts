// اتصال Smart Routing به دیتابیس. منطق انتخاب در routing-core است (خالص و آزمون‌شده)؛ اینجا فقط دادهٔ مراکز خوانده می‌شود.
import {db} from '@/lib/db';
import {routeRequest,countryCodeOf,type Center,type RouteResult} from '@/lib/routing-core';
const startOfDay=()=>{const d=new Date();d.setHours(0,0,0,0);return d};
/** مرکز مناسب برای خدمت و محل اقامت؛ بار هر مرکز = پرونده‌های ثبت‌شدهٔ امروز. */
export async function routeForApplicant(serviceCode:string,residenceCountry:string|null|undefined,residenceCity:string|null|undefined):Promise<RouteResult>{
 const rows=await db.consulate.findMany({where:{active:true},include:{jurisdictions:true,services:{include:{service:{select:{code:true}}}}}});
 const loads=await db.consularRequest.groupBy({by:['consulateId'],where:{createdAt:{gte:startOfDay()},consulateId:{in:rows.map(r=>r.id)}},_count:{_all:true}});
 const load=new Map(loads.map(l=>[l.consulateId,l._count._all]));
 const centers:Center[]=rows.map(r=>({id:r.id,code:r.code,name:r.name,type:r.type,active:r.active,dailyCapacity:r.dailyCapacity,load:load.get(r.id)??0,
  jurisdictions:r.jurisdictions.map(j=>({countryCode:j.countryCode,region:j.region,priority:j.priority,active:j.active})),
  services:r.services.map(s=>({serviceCode:s.service.code,active:s.active,dailyCapacity:s.dailyCapacity}))}));
 const cc=countryCodeOf(residenceCountry);if(!cc)return{ok:false,reason:'BAD_INPUT',skipped:[]};
 return routeRequest(serviceCode,{countryCode:cc,region:residenceCity??null},centers)}

/** متن رویداد «ثبت درخواست» همراه با نتیجهٔ مسیریابی (در تاریخچهٔ پرونده ذخیره می‌شود). */
export function submittedMessage(rt:RouteResult|null,centerName:string,routed:boolean):string{
 const base='درخواست با موفقیت ثبت شد. ';
 if(!routed||!rt||!rt.ok)return base+'مسیریابی خودکار نتیجه نداد؛ به مرکز پیش‌فرض ارجاع شد.';
 return base+(rt.waitlist?'همهٔ مراکز پر است؛ پرونده در لیست انتظار '+centerName+' قرار گرفت.':'درخواست به '+centerName+' ارجاع شد.')}
