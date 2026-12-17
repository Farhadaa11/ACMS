// انتخاب نرخ قابل استفاده — منطق خالص.
export type Cand={id:string;rate:number;source:string;fetchedAt:Date;status:string;isManual:boolean;expiresAt?:Date|null};
export type Policy={staleAfterMinutes:number;maxAgeMinutes:number};
export type Usable={rate:number;id:string;source:string;isManual:boolean;fetchedAt:Date;ageMinutes:number;level:'FRESH'|'STALE'};
export type Pick={usable:Usable|null;reason:'OK'|'NO_RATE'|'EXPIRED';lastKnownAgeMinutes?:number};
export function pickUsableRate(cands:Cand[],now:Date,p:Policy):Pick{
 const age=(c:Cand)=>Math.floor((now.getTime()-c.fetchedAt.getTime())/60000);
 // نرخ مدیریتی فعال (منقضی‌نشده) بر نرخ API اولویت دارد.
 const manual=cands.filter(c=>c.isManual&&c.status==='MANUAL'&&c.rate>0&&(!c.expiresAt||c.expiresAt>now)).sort((a,b)=>b.fetchedAt.getTime()-a.fetchedAt.getTime())[0];
 const api=cands.filter(c=>!c.isManual&&c.status==='VALID'&&c.rate>0).sort((a,b)=>b.fetchedAt.getTime()-a.fetchedAt.getTime())[0];
 if(manual)return{usable:{rate:manual.rate,id:manual.id,source:manual.source,isManual:true,fetchedAt:manual.fetchedAt,ageMinutes:age(manual),level:'FRESH'},reason:'OK'};
 if(!api)return{usable:null,reason:'NO_RATE'};
 const a=age(api);
 if(a>p.maxAgeMinutes)return{usable:null,reason:'EXPIRED',lastKnownAgeMinutes:a};
 return{usable:{rate:api.rate,id:api.id,source:api.source,isManual:false,fetchedAt:api.fetchedAt,ageMinutes:a,level:a>p.staleAfterMinutes?'STALE':'FRESH'},reason:'OK'}}
