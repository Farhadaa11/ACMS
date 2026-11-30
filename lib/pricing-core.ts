// قیمت جاری خدمت: تنها منبع نمایش قیمت = تعرفه‌ی معتبر (دلار) × نرخ قابل‌استفاده. بدون وابستگی به دیتابیس.
import {pickTariff,type TariffRow} from './tariff-core';
import {usdCentsToToman} from './money';
export type ServicePrice={priceAvailable:boolean;priceUsdCents:number|null;priceToman:number|null;fee:number};
/** اگر تعرفه یا نرخ معتبر نباشد، قیمت «در دسترس نیست» است؛ هرگز عدد ساختگی یا قیمت قدیمی نمی‌دهد. fee = تومان جاری (سازگاری با UI قدیمی؛ ۰ یعنی نامشخص). */
export function priceForService(rows:TariffRow[],serviceId:string,consulateId:string|null,rate:number|null,roundingUnit:number,now:Date):ServicePrice{
 const t=pickTariff(rows,serviceId,consulateId,now);
 if(!t)return{priceAvailable:false,priceUsdCents:null,priceToman:null,fee:0};
 let toman:number|null=null;
 if(rate!==null)try{toman=usdCentsToToman(t.priceUsdCents,rate,roundingUnit)}catch{toman=null}
 return{priceAvailable:toman!==null,priceUsdCents:t.priceUsdCents,priceToman:toman,fee:toman??0}}
