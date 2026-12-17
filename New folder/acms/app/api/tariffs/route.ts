import {NextResponse} from 'next/server';import {db} from '@/lib/db';import {pickTariff} from '@/lib/tariff-core';import {usableRate} from '@/lib/rate/service';import {usdCentsToToman} from '@/lib/money';import {getSettings} from '@/lib/rate/service';
export const dynamic='force-dynamic';
// تعرفه‌ی عمومی (بدون شعبه‌ی اختصاصی): دلار + معادل تومانی با نرخ قابل‌استفاده؛ اگر نرخ معتبر نباشد تومان null است (هرگز عدد ساختگی نمی‌دهد).
export async function GET(){const [services,rows,pick,st]=await Promise.all([db.service.findMany({where:{active:true},orderBy:{title:'asc'}}),db.tariff.findMany({where:{consulateId:null}}),usableRate(),getSettings()]);const now=new Date();
 const items=services.map(s=>{const t=pickTariff(rows,s.id,null,now);let toman:number|null=null;if(t&&pick.usable)try{toman=usdCentsToToman(t.priceUsdCents,pick.usable.rate,st.roundingUnit)}catch{}
  return{serviceId:s.id,code:s.code,title:s.title,estimatedDays:s.estimatedDays,requirements:s.requirements,usdCents:t?.priceUsdCents??null,toman}});
 return NextResponse.json({rate:pick.usable?{value:pick.usable.rate,ageMinutes:pick.usable.ageMinutes,stale:pick.usable.level==='STALE',manual:pick.usable.isManual,fetchedAt:pick.usable.fetchedAt}:null,rateReason:pick.reason,items},{headers:{'cache-control':'public, max-age=30, s-maxage=60, stale-while-revalidate=120'}})}
