import {NextRequest,NextResponse} from 'next/server';import {z} from 'zod';import {db} from '@/lib/db';import {audit} from '@/lib/auth';import {requirePerm,forbidden,badInput,tooMany} from '@/lib/guard';import {rateLimitShared} from '@/lib/ratelimit-shared';
import {usableRate,getSettings,refreshRate,setManualRate,clearManualRate,providerConfig} from '@/lib/rate/service';import {SANITY} from '@/lib/rate/parse';
export const dynamic='force-dynamic';
export async function GET(){const u=await requirePerm('rate.view');if(!u)return forbidden();
 const [pick,settings,history,logs,fetchLogs,lastApi]=await Promise.all([usableRate(),getSettings(),
  db.exchangeRate.findMany({orderBy:{fetchedAt:'desc'},take:200}),db.exchangeRateLog.findMany({orderBy:{changedAt:'desc'},take:50}),
  db.exchangeRateFetchLog.findMany({orderBy:{createdAt:'desc'},take:30}),db.exchangeRate.findFirst({where:{isManual:false,status:'VALID'},orderBy:{fetchedAt:'desc'}})]);
 const pc=providerConfig();const lastFetch=fetchLogs[0];
 return NextResponse.json({usable:pick.usable,reason:pick.reason,lastKnownAgeMinutes:pick.lastKnownAgeMinutes,lastApi,settings,history,logs,fetchLogs,
  provider:{configured:pc.configured,name:pc.name,unit:pc.parse.unit,apiStatus:!pc.configured?'NOT_CONFIGURED':lastFetch?(lastFetch.ok?'OK':'ERROR'):'UNKNOWN'},canManage:u.permissions.includes('rate.manage')})}
const manual=z.object({action:z.literal('manual'),rate:z.number().int().min(SANITY.min).max(SANITY.max),reason:z.string().trim().min(5).max(300),expiresInHours:z.number().int().min(1).max(720).optional()});
const settingsS=z.object({action:z.literal('settings'),autoFetch:z.boolean(),staleAfterMinutes:z.number().int().min(5).max(1440),maxAgeMinutes:z.number().int().min(10).max(10080),maxJumpPercent:z.number().int().min(1).max(100),roundingUnit:z.number().int().min(1).max(100000),invoiceValidHours:z.number().int().min(1).max(720)}).refine(d=>d.maxAgeMinutes>=d.staleAfterMinutes);
export async function POST(req:NextRequest){const u=await requirePerm('rate.manage');if(!u)return forbidden();
 const rl=await rateLimitShared('rate-admin:'+u.id,20,60_000);if(!rl.ok)return tooMany(rl.retryAfter);
 let b:any;try{b=await req.json()}catch{return badInput()}
 if(b?.action==='refresh'){const r=await refreshRate('MANUAL',u.username,true);await audit(u.id,'RATE_MANUAL_FETCH',r.ok?String(r.rate):'FAILED',r.message);return NextResponse.json(r,{status:r.ok?200:502})}
 if(b?.action==='clearManual'){const n=await clearManualRate(u);await audit(u.id,'RATE_MANUAL_CLEARED',String(n));return NextResponse.json({ok:true})}
 const m=manual.safeParse(b);if(m.success){const row=await setManualRate(m.data.rate,m.data.reason,u,m.data.expiresInHours?new Date(Date.now()+m.data.expiresInHours*3600e3):null);await audit(u.id,'RATE_MANUAL_SET',String(m.data.rate),m.data.reason);return NextResponse.json({ok:true,id:row.id})}
 const s=settingsS.safeParse(b);if(s.success){const {action:_a,...d}=s.data;await db.rateSetting.upsert({where:{id:'default'},update:{...d,updatedBy:u.username},create:{id:'default',...d,updatedBy:u.username}});await audit(u.id,'RATE_SETTINGS_CHANGED',undefined,JSON.stringify(d));return NextResponse.json({ok:true})}
 return badInput()}
