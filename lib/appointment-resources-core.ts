// Stage 35.6 — ظرفیت واقعی نوبت‌دهی: کارمند، دستگاه بیومتریک و ساعات کاری. هستهٔ خالص و بدون دیتابیس.
export const DEVICE_STATUSES=['OPERATIONAL','MAINTENANCE','OUT_OF_SERVICE'] as const;
export type DeviceStatus=typeof DEVICE_STATUSES[number];
export const isDeviceStatus=(s:string):s is DeviceStatus=>(DEVICE_STATUSES as readonly string[]).includes(s);
export type SlotLike={id?:string;employeeId?:string|null;deviceId?:string|null;startsAt:Date;endsAt:Date;active?:boolean};
const overlaps=(a:SlotLike,b:SlotLike)=>a.startsAt.getTime()<b.endsAt.getTime()&&b.startsAt.getTime()<a.endsAt.getTime();
/** یک کارمند یا یک دستگاه هم‌زمان فقط در یک بازهٔ فعال می‌تواند باشد؛ وگرنه ظرفیت واقعی بیش از توان منابع اعلام می‌شود. */
export function resourceConflicts(candidate:SlotLike,existing:SlotLike[]):{resource:'EMPLOYEE'|'DEVICE';slotId?:string}[]{
 const out:{resource:'EMPLOYEE'|'DEVICE';slotId?:string}[]=[];
 for(const e of existing){if(e.active===false||!overlaps(candidate,e))continue;
  if(candidate.employeeId&&e.employeeId===candidate.employeeId)out.push({resource:'EMPLOYEE',slotId:e.id});
  if(candidate.deviceId&&e.deviceId===candidate.deviceId)out.push({resource:'DEVICE',slotId:e.id})}
 return out}
export type ResourceState={employee?:{active:boolean;consulateId:string|null;role:string}|null;device?:{active:boolean;status:string;consulateId:string}|null};
/** null = منابع بازه آماده‌اند؛ وگرنه دلیل فارسی. بازهٔ بدون منبع (قدیمی) همچنان مجاز است. */
export function resourceBlock(slot:{employeeId?:string|null;deviceId?:string|null;consulateId:string},r:ResourceState):string|null{
 if(slot.employeeId){const e=r.employee;if(!e||!e.active||e.role==='CITIZEN'||e.consulateId!==slot.consulateId)return'کارمند این بازه در دسترس نیست.'}
 if(slot.deviceId){const d=r.device;if(!d||!d.active||d.consulateId!==slot.consulateId)return'دستگاه این بازه در دسترس نیست.';if(d.status!=='OPERATIONAL')return'دستگاه بیومتریک این بازه در حال حاضر قابل استفاده نیست.'}
 return null}
const DAYS=['sun','mon','tue','wed','thu','fri','sat'] as const;
const HHMM=/^([01]\d|2[0-3]):([0-5]\d)$/;
const mm=(s:string)=>{const m=HHMM.exec(s);return m?+m[1]*60+ +m[2]:NaN};
/** قالب workingHours: {"sat":[["08:00","12:00"],["14:00","16:00"]],"sun":[...]} با کلیدهای sun..sat به وقت محلی مرکز. «{}» یا خالی = بدون محدودیت. روز بدون کلید = تعطیل هفتگی. */
export function parseWorkingHours(raw:string):Partial<Record<typeof DAYS[number],[number,number][]>>|null{
 let j:any;try{j=JSON.parse(raw||'{}')}catch{return null}
 if(!j||typeof j!=='object'||Array.isArray(j))return null;const out:Partial<Record<typeof DAYS[number],[number,number][]>>={};
 for(const k of Object.keys(j)){if(!(DAYS as readonly string[]).includes(k))return null;const arr=j[k];if(!Array.isArray(arr))return null;
  const rs:[number,number][]=[];for(const r of arr){if(!Array.isArray(r)||r.length!==2)return null;const a=mm(String(r[0])),b=mm(String(r[1]));if(isNaN(a)||isNaN(b)||b<=a)return null;rs.push([a,b])}out[k as typeof DAYS[number]]=rs}
 return out}
function localParts(d:Date,tz:string){const f=new Intl.DateTimeFormat('en-US',{timeZone:tz,weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(d);
 const g=(t:string)=>f.find(p=>p.type===t)!.value;return{day:`${g('year')}-${g('month')}-${g('day')}`,wd:g('weekday').toLowerCase().slice(0,3),min:+g('hour')*60+ +g('minute')}}
/** بازه باید کاملاً درون یکی از بازه‌های کاری همان روز محلی باشد. JSON نامعتبر = رد (fail-closed). */
export function withinWorkingHours(startsAt:Date,endsAt:Date,raw:string,tz:string):boolean{
 const wh=parseWorkingHours(raw);if(!wh)return false;if(!Object.keys(wh).length)return true;
 const s=localParts(startsAt,tz),e=localParts(new Date(endsAt.getTime()-1),tz);if(s.day!==e.day)return false;
 const ranges=wh[s.wd as typeof DAYS[number]]||[];const endMin=e.min+1;return ranges.some(([a,b])=>s.min>=a&&endMin<=b)}
