import {db} from './db';
import {usableRate,getSettings} from './rate/service';
import {priceForService,type ServicePrice} from './pricing-core';
/** قیمت جاری فهرست خدمات (تعرفه‌ی عمومی)؛ همه‌ی صفحات از همین‌جا قیمت می‌گیرند. */
export async function withCurrentPrices<T extends {id:string}>(services:T[],consulateId:string|null=null):Promise<(T&ServicePrice)[]>{
 const [rows,pick,st]=await Promise.all([db.tariff.findMany({where:{serviceId:{in:services.map(s=>s.id)}}}),usableRate(),getSettings()]);
 const now=new Date(),rate=pick.usable?.rate??null;
 return services.map(s=>({...s,...priceForService(rows,s.id,consulateId,rate,st.roundingUnit,now)}))}
