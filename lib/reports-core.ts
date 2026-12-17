// موتور گزارش (هستهٔ خالص و آزمون‌پذیر): بازهٔ زمانی، مقایسه با دورهٔ قبل، شاخص‌ها و CSV امن. دسترسی/دیتابیس در app/api/admin/reports است.
export const PERIODS=['daily','weekly','monthly','yearly','custom'] as const;
export type PeriodKind=typeof PERIODS[number];
export type Range={kind:PeriodKind;from:Date;to:Date;prevFrom:Date;prevTo:Date}; // [from,to) و [prevFrom,prevTo)
const DAY=86_400_000,MAX_CUSTOM_DAYS=366;
const utc=(y:number,m:number,d:number)=>new Date(Date.UTC(y,m,d));
const isoDay=(s:string)=>{const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(s);if(!m)return null;const d=utc(+m[1],+m[2]-1,+m[3]);return d.getUTCFullYear()===+m[1]&&d.getUTCMonth()===+m[2]-1&&d.getUTCDate()===+m[3]?d:null};

/** بازه‌ها بر پایهٔ UTC‌اند. هفته از دوشنبه؛ ماه و سال تقویم میلادی؛ سفارشی: «از» شامل و «تا» شامل (حداکثر ۳۶۶ روز) و دورهٔ قبل = همان طول، بلافاصله پیش از آن. */
export function resolvePeriod(kind:string,now:Date,fromS?:string|null,toS?:string|null):Range|{error:string}{
 const y=now.getUTCFullYear(),m=now.getUTCMonth(),d=now.getUTCDate();
 switch(kind){
  case 'daily':{const from=utc(y,m,d);return{kind,from,to:new Date(+from+DAY),prevFrom:new Date(+from-DAY),prevTo:from}}
  case 'weekly':{const dow=(now.getUTCDay()+6)%7;const from=utc(y,m,d-dow);return{kind,from,to:new Date(+from+7*DAY),prevFrom:new Date(+from-7*DAY),prevTo:from}}
  case 'monthly':{const from=utc(y,m,1);return{kind,from,to:utc(y,m+1,1),prevFrom:utc(y,m-1,1),prevTo:from}}
  case 'yearly':{const from=utc(y,0,1);return{kind,from,to:utc(y+1,0,1),prevFrom:utc(y-1,0,1),prevTo:from}}
  case 'custom':{
   const a=isoDay(fromS||''),b=isoDay(toS||'');if(!a||!b)return{error:'بازهٔ سفارشی نامعتبر است (قالب YYYY-MM-DD).'};
   const to=new Date(+b+DAY);if(+to<=+a)return{error:'بازهٔ سفارشی نامعتبر است (قالب YYYY-MM-DD).'};
   const days=Math.round((+to-+a)/DAY);if(days>MAX_CUSTOM_DAYS)return{error:'بازهٔ سفارشی نباید بیش از ۳۶۶ روز باشد.'};
   return{kind,from:a,to,prevFrom:new Date(+a-days*DAY),prevTo:a}}
  default:return{error:'نوع بازهٔ گزارش نامعتبر است.'}}}

/** رشد درصدی نسبت به دورهٔ قبل؛ دورهٔ قبل صفر ← null (تقسیم بر صفر و درصد جعلی نمی‌سازیم). */
export const growthPct=(cur:number,prev:number):number|null=>prev>0?Math.round(((cur-prev)/prev)*1000)/10:null;

export type ReqRow={status:string;serviceCode:string;consulateId:string|null;processingConsulateId?:string|null};
export const COMPLETED=['COMPLETED','READY_FOR_PICKUP'];
/** دسته‌ها جدا از هم‌اند و جمعشان برابر کل است: ایجاد‌شده = تکمیل‌شده + ردشده + مدارک ناقص + در انتظار. */
export function summarizeRequests(rows:ReqRow[]){
 const created=rows.length;let completed=0,rejected=0,missingDocs=0; const byService:Record<string,number>={},byCenter:Record<string,{count:number;completed:number}>={},byProcessingCenter:Record<string,{count:number;completed:number}>={};
 for(const r of rows){
  const done=COMPLETED.includes(r.status);if(done)completed++;else if(r.status==='REJECTED')rejected++;else if(r.status==='NEEDS_CORRECTION')missingDocs++;
  byService[r.serviceCode]=(byService[r.serviceCode]||0)+1;
  const k=r.consulateId||'-';(byCenter[k]??={count:0,completed:0}).count++;if(done)byCenter[k].completed++
  const pk=r.processingConsulateId||r.consulateId||'-';(byProcessingCenter[pk]??={count:0,completed:0}).count++;if(done)byProcessingCenter[pk].completed++}
 return{created,completed,rejected,missingDocs,pending:created-completed-rejected-missingDocs,byService,byCenter,byProcessingCenter}}

export type Metric={current:number;previous:number;growthPct:number|null};
export const metric=(cur:number,prev:number):Metric=>({current:cur,previous:prev,growthPct:growthPct(cur,prev)});

/** سلول CSV امن: جلوگیری از CSV/Formula Injection در Excel (=,+,-,@,tab,CR) و نقل‌قول‌گذاری استاندارد. */
export function csvCell(v:unknown):string{let s=v===null||v===undefined?'':String(v);if(/^[=+\-@\t\r]/.test(s)&&!/^-?\d+(\.\d+)?$/.test(s))s="'"+s;return /[",\n\r]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s}
export const toCsv=(rows:unknown[][])=>'\uFEFF'+rows.map(r=>r.map(csvCell).join(',')).join('\r\n')+'\r\n';

/** خروجی Excel بدون وابستگی (SpreadsheetML 2003، UTF-8). متن‌ها همیشه String هستند و با پیشوند ' از اجرای فرمول محافظت می‌شوند. */
const xmlEsc=(s:string)=>s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
export function toExcelXml(rows:unknown[][],sheet='ACMS'):string{
 const cell=(v:unknown)=>{if(typeof v==='number'&&Number.isFinite(v))return `<Cell><Data ss:Type="Number">${v}</Data></Cell>`;
  let s=v===null||v===undefined?'':String(v);if(/^[=+\-@\t\r]/.test(s)&&!/^-?\d+(\.\d+)?$/.test(s))s="'"+s;return `<Cell><Data ss:Type="String">${xmlEsc(s)}</Data></Cell>`};
 const name=xmlEsc(sheet.replace(/[\\\/?*\[\]:]/g,' ').slice(0,31)||'ACMS');
 return '<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="'+name+'"><Table>'+rows.map(r=>'<Row>'+r.map(cell).join('')+'</Row>').join('')+'</Table></Worksheet></Workbook>'}
