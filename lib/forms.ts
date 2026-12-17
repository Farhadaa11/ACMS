// فرم‌ساز خدمات: طرح فیلدها به‌صورت JSON در Service.formSchema ذخیره می‌شود.
// یک منبع واحد برای کلاینت و سرور: همان cleanData هم در مرورگر (پیش از ارسال) و هم در API اجرا می‌شود.
export type FieldType='text'|'number'|'date'|'textarea'|'select'|'name'|'phone'|'tazkira'|'passport'|'year';
export type Field={key:string;label:string;type:FieldType;required?:boolean;options?:string[];
 /** فقط وقتی فیلد دیگری برابر مقدار مشخص است اجباری می‌شود، مثلاً شمارهٔ پاسپورت قبلی فقط برای «تمدید». */
 requiredWhen?:{key:string;in:string[]};
 /** past = تاریخ باید گذشته باشد، future = آینده (یا امروز) */
 when?:'past'|'future';min?:number;max?:number;hint?:string};
const TYPES:FieldType[]=['text','number','date','textarea','select','name','phone','tazkira','passport','year'];

/** ارقام فارسی/عربی را به لاتین برمی‌گرداند تا «۱۲۳» و «123» یکسان سنجیده شوند. */
export const faDigits=(v:string)=>v.replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-0x06F0)).replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-0x0660));

// الگوهای سخت‌گیرانهٔ هر نوع. فرمت دقیق مدارک را باید با اداره‌های مربوط تأیید کنید؛ این الگوها عمداً محتاطانه‌اند.
const NAME=/^[\p{L}\p{M}][\p{L}\p{M}\s.'\-‌]{1,79}$/u;     // فقط حرف (فارسی/لاتین)، فاصله و - . '
const PHONE=/^\+?[0-9]{8,15}$/;
const TAZKIRA=/^[0-9][0-9\-\/]{3,24}$/;                    // الکترونیکی (۱۳ رقم) یا کاغذی (جلد/صفحه/ثبت)
const PASSPORT=/^[A-Z]{1,2}[0-9]{6,9}$/;                   // مانند P01234567

export function parseFields(s:string|null|undefined):Field[]{try{const a=JSON.parse(s||'[]');if(!Array.isArray(a))return[];return a.filter((f:any)=>f&&/^[a-zA-Z0-9_]{1,30}$/.test(f.key||'')&&typeof f.label==='string'&&TYPES.includes(f.type)).slice(0,40).map((f:any):Field=>({key:f.key,label:String(f.label).slice(0,100),type:f.type,required:!!f.required,
 options:f.type==='select'?(Array.isArray(f.options)?f.options.map(String).slice(0,30):[]):undefined,
 requiredWhen:f.requiredWhen&&typeof f.requiredWhen.key==='string'&&Array.isArray(f.requiredWhen.in)?{key:f.requiredWhen.key,in:f.requiredWhen.in.map(String)}:undefined,
 when:f.when==='past'||f.when==='future'?f.when:undefined,min:typeof f.min==='number'?f.min:undefined,max:typeof f.max==='number'?f.max:undefined,hint:typeof f.hint==='string'?f.hint.slice(0,160):undefined}))}catch{return[]}}

// هر خط: برچسب|نوع|*   (نوع: text,number,date,textarea,name,phone,tazkira,passport,year یا select:الف,ب — ستاره یعنی اجباری)
export function textToSchema(t:string):string{return JSON.stringify(t.split('\n').map(x=>x.trim()).filter(Boolean).slice(0,40).map((l,i)=>{const [label,ty='text',req]=l.split('|').map(x=>x.trim());const [type,opts]=ty.split(':');return{key:'f'+(i+1),label,type:(TYPES as string[]).includes(type)?type:'text',required:req==='*',options:type==='select'?(opts||'').split(',').map(x=>x.trim()).filter(Boolean):undefined}}))}
export function schemaToText(s:string):string{return parseFields(s).map(f=>f.label+'|'+f.type+(f.options?.length?':'+f.options.join(','):'')+(f.required?'|*':'')).join('\n')}

/** بررسی یک مقدار تکی؛ پیام فارسی یا null. */
function check(f:Field,v:string):string|null{
 const L='«'+f.label+'» ';
 switch(f.type){
  case 'name':return NAME.test(v)?null:L+'فقط باید شامل حروف باشد (بدون رقم و نمادهای عجیب).';
  case 'phone':return PHONE.test(v.replace(/[\s\-()]/g,''))?null:L+'نامعتبر است (فقط رقم، با + اختیاری، ۸ تا ۱۵ رقم).';
  case 'tazkira':return TAZKIRA.test(v)?null:L+'نامعتبر است (فقط رقم و - یا /).';
  case 'passport':return PASSPORT.test(v.toUpperCase())?null:L+'نامعتبر است (یک یا دو حرف انگلیسی و ۶ تا ۹ رقم، مثل P01234567).';
  case 'number':{const n=Number(v);if(!/^-?[0-9]+(\.[0-9]+)?$/.test(v)||!Number.isFinite(n))return L+'باید عدد باشد.';if(f.min!==undefined&&n<f.min)return L+'نباید کمتر از '+f.min+' باشد.';if(f.max!==undefined&&n>f.max)return L+'نباید بیشتر از '+f.max+' باشد.';return null}
  case 'year':{if(!/^[0-9]{4}$/.test(v))return L+'باید سال چهار رقمی باشد.';const n=Number(v);return n>=1200&&n<=2200?null:L+'سال نامعتبر است.'}
  case 'select':return f.options?.includes(v)?null:L+'نامعتبر است؛ یکی از گزینه‌ها را انتخاب کنید.';
  case 'date':{const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(v);if(!m)return L+'نامعتبر است.';const d=new Date(Date.UTC(+m[1],+m[2]-1,+m[3]));if(d.getUTCFullYear()!==+m[1]||d.getUTCMonth()!==+m[2]-1||d.getUTCDate()!==+m[3]||+m[1]<1900)return L+'نامعتبر است.';const t=new Date();const today=Date.UTC(t.getUTCFullYear(),t.getUTCMonth(),t.getUTCDate());if(f.when==='past'&&d.getTime()>today)return L+'نمی‌تواند در آینده باشد.';if(f.when==='future'&&d.getTime()<today)return L+'نمی‌تواند در گذشته باشد.';return null}
  default:{if(v.length<2&&f.required)return L+'خیلی کوتاه است.';return null}}}

export function cleanData(fields:Field[],data:any):{ok:true,data:Record<string,string>}|{ok:false,error:string,errors:Record<string,string>}{
 const out:Record<string,string>={},errors:Record<string,string>={};
 const raw=(k:string)=>String(data?.[k]??'').trim();
 for(const f of fields){
  let v=raw(f.key).replace(/\s+/g,' ').slice(0,1000);
  if(['number','phone','tazkira','passport','year','date'].includes(f.type))v=faDigits(v);
  if(f.type==='phone')v=v.replace(/[\s\-()]/g,'');
  if(f.type==='passport')v=v.toUpperCase().replace(/\s/g,'');
  const need=!!f.required||(!!f.requiredWhen&&f.requiredWhen.in.includes(raw(f.requiredWhen.key)));
  if(!v){if(need)errors[f.key]='فیلد «'+f.label+'» الزامی است.';continue}
  const m=check(f,v);if(m){errors[f.key]=m;continue}
  out[f.key]=v}
 const ks=Object.keys(errors);
 return ks.length?{ok:false,error:errors[ks[0]],errors}:{ok:true,data:out}}

// ───────── فیلدهای هویتی مشترک برای همهٔ خدمات (تثبیت هویت) ─────────
const ID_DOC:Field[]=[
 {key:'idType',label:'نوع مدرک هویتی',type:'select',required:true,options:['تذکره الکترونیکی','تذکره کاغذی','پاسپورت']},
 {key:'idNo',label:'شمارهٔ مدرک هویتی',type:'text',required:true,hint:'دقیقاً مطابق مدرک؛ رقم/حرف انگلیسی'}];
const P=(o:Partial<Field>&Pick<Field,'key'|'label'|'type'>):Field=>o;

/** طرح پیش‌فرض هر خدمت؛ seed و پنل مدیر از همین استفاده می‌کنند. */
export const SERVICE_SCHEMAS:Record<string,Field[]>={
 PASSPORT:[P({key:'type',label:'نوع درخواست',type:'select',required:true,options:['صدور جدید','تمدید','مفقودی/سرقتی','تفکیک از پاسپورت والدین','الصاق عکس همسر/فرزند']}),
  P({key:'fatherName',label:'نام پدر',type:'name',required:true}),P({key:'birth',label:'تاریخ تولد',type:'date',required:true,when:'past'}),P({key:'ageGroup',label:'گروه سنی',type:'select',required:true,options:['بزرگسال','زیر ۱۰ سال'],hint:'گروه سنی برای تعیین مدارک تکمیلی کودک است و هنگام بررسی با تاریخ تولد تطبیق می‌شود.'}),P({key:'birthPlace',label:'محل تولد (ولایت)',type:'name',required:true}),
  P({key:'tazkiraNo',label:'شمارهٔ تذکره',type:'tazkira',required:true}),
  P({key:'oldNo',label:'شمارهٔ پاسپورت قبلی',type:'passport',requiredWhen:{key:'type',in:['تمدید','مفقودی/سرقتی']}}),
  P({key:'oldExpiry',label:'تاریخ انقضای پاسپورت قبلی',type:'date',requiredWhen:{key:'type',in:['تمدید']}}),
  P({key:'iranDoc',label:'مدرک اقامت در ایران',type:'select',required:true,options:['ویزا','کارت آمایش','برگهٔ سرشماری','دانشجویی','سایر']})],
 TAZKIRA:[P({key:'type',label:'نوع درخواست',type:'select',required:true,options:['صدور جدید','المثنی (مفقودی)','اصلاح مشخصات']}),
  P({key:'fatherName',label:'نام پدر',type:'name',required:true}),P({key:'grandFatherName',label:'نام پدربزرگ',type:'name',required:true}),
  P({key:'birth',label:'تاریخ تولد',type:'date',required:true,when:'past'}),P({key:'birthProvince',label:'ولایت محل تولد',type:'name',required:true}),P({key:'birthDistrict',label:'ولسوالی/ناحیه',type:'name',required:true}),
  P({key:'oldNo',label:'شمارهٔ تذکرهٔ قبلی',type:'tazkira',requiredWhen:{key:'type',in:['المثنی (مفقودی)','اصلاح مشخصات']}})],
 ATTESTATION:[P({key:'docType',label:'نوع سند',type:'select',required:true,options:['سند تحصیلی','سند ازدواج','گواهی تولد','سند ملکی','سند قضایی','سایر']}),
  P({key:'docNo',label:'شمارهٔ سند',type:'text',required:true}),P({key:'issuer',label:'مرجع صادرکننده',type:'text',required:true}),P({key:'issueDate',label:'تاریخ صدور سند',type:'date',required:true,when:'past'}),
  P({key:'count',label:'تعداد نسخه',type:'number',required:true,min:1,max:20}),P({key:'country',label:'کشور/مرجع ارائه',type:'name',required:true})],
 POWER_OF_ATTORNEY:[P({key:'kind',label:'نوع وکالت',type:'select',required:true,options:['خاص','عام','فروش ملک','دریافت مدرک/حقوق','سایر']}),
  P({key:'agent',label:'نام کامل وکیل',type:'name',required:true}),P({key:'agentFather',label:'نام پدر وکیل',type:'name',required:true}),
  P({key:'agentIdType',label:'نوع مدرک وکیل',type:'select',required:true,options:['تذکره','پاسپورت']}),P({key:'agentIdNo',label:'شمارهٔ مدرک وکیل',type:'text',required:true}),
  P({key:'agentPhone',label:'شمارهٔ تماس وکیل',type:'phone',required:true}),P({key:'subject',label:'موضوع و حدود اختیارات',type:'textarea',required:true}),
  P({key:'validUntil',label:'اعتبار وکالت تا',type:'date',required:true,when:'future'})],
 BIRTH:[P({key:'child',label:'نام کامل کودک',type:'name',required:true}),P({key:'gender',label:'جنسیت کودک',type:'select',required:true,options:['پسر','دختر']}),
  P({key:'birthDate',label:'تاریخ تولد',type:'date',required:true,when:'past'}),P({key:'birthPlace',label:'محل تولد (شهر/بیمارستان)',type:'text',required:true}),
  P({key:'fatherName',label:'نام کامل پدر',type:'name',required:true}),P({key:'fatherIdNo',label:'شمارهٔ تذکرهٔ پدر',type:'tazkira',required:true}),
  P({key:'motherName',label:'نام کامل مادر',type:'name',required:true}),P({key:'motherIdNo',label:'شمارهٔ تذکرهٔ مادر',type:'tazkira',required:true}),
  P({key:'hospitalDoc',label:'شمارهٔ سند ولادت (بیمارستان/ایران)',type:'text',required:true})],
 MARRIAGE:[P({key:'kind',label:'نوع درخواست',type:'select',required:true,options:['ثبت عقدنامه','تصدیق عقدنامه','المثنی عقدنامه']}),
  P({key:'groomName',label:'نام کامل داماد',type:'name',required:true}),P({key:'groomFather',label:'نام پدر داماد',type:'name',required:true}),P({key:'groomIdNo',label:'شمارهٔ تذکره/پاسپورت داماد',type:'text',required:true}),P({key:'groomBirth',label:'تاریخ تولد داماد',type:'date',required:true,when:'past'}),
  P({key:'brideName',label:'نام کامل عروس',type:'name',required:true}),P({key:'brideFather',label:'نام پدر عروس',type:'name',required:true}),P({key:'brideIdNo',label:'شمارهٔ تذکره/پاسپورت عروس',type:'text',required:true}),P({key:'brideBirth',label:'تاریخ تولد عروس',type:'date',required:true,when:'past'}),
  P({key:'marriageDate',label:'تاریخ عقد',type:'date',required:true,when:'past'}),P({key:'marriagePlace',label:'محل عقد',type:'text',required:true}),
  P({key:'mahr',label:'مهریه (مبلغ و واحد)',type:'text',required:true}),P({key:'witness1',label:'نام شاهد اول',type:'name',required:true}),P({key:'witness2',label:'نام شاهد دوم',type:'name',required:true}),
  P({key:'officiant',label:'نام عاقد/ثبت‌کننده',type:'name',required:true}),P({key:'regNo',label:'شمارهٔ عقدنامهٔ قبلی',type:'text',requiredWhen:{key:'kind',in:['تصدیق عقدنامه','المثنی عقدنامه']}})],
 VISA:[P({key:'visaType',label:'نوع ویزا',type:'select',required:true,options:['توریستی','تجاری','زیارتی','درمانی','کار','دانشجویی']}),
  P({key:'passportNo',label:'شمارهٔ پاسپورت',type:'passport',required:true}),P({key:'passportExpiry',label:'تاریخ انقضای پاسپورت',type:'date',required:true,when:'future'}),
  P({key:'dest',label:'مقصد سفر',type:'name',required:true}),P({key:'days',label:'مدت اقامت (روز)',type:'number',required:true,min:1,max:365}),
  P({key:'arrival',label:'تاریخ ورود',type:'date',required:true,when:'future'}),P({key:'purpose',label:'هدف سفر',type:'textarea',required:true})],
 STUDENT:[P({key:'kind',label:'نوع درخواست',type:'select',required:true,options:['تأیید مدرک تحصیلی','معادل‌سازی','تأیید دانشجویی','سایر']}),
  P({key:'university',label:'دانشگاه/مؤسسه',type:'text',required:true}),P({key:'field',label:'رشته تحصیلی',type:'text',required:true}),
  P({key:'level',label:'مقطع',type:'select',required:true,options:['دیپلم','کاردانی','کارشناسی','کارشناسی ارشد','دکتری']}),
  P({key:'studentNo',label:'شمارهٔ دانشجویی',type:'text',required:true}),P({key:'entryYear',label:'سال ورود',type:'year',required:true})],
 BANK_ACCOUNT:[P({key:'resDoc',label:'نوع مدرک اقامت در ایران',type:'select',required:true,options:['کارت آمایش','پاسپورت خانوار','پاسپورت با ویزا/اقامت','برگهٔ سرشماری','دانشجویی','سایر']}),
  P({key:'resNo',label:'شمارهٔ مدرک اقامت',type:'text',required:true}),P({key:'resExpiry',label:'تاریخ انقضای مدرک اقامت',type:'date',required:true,when:'future',hint:'مدرک منقضی‌شده پذیرفته نمی‌شود؛ ابتدا تمدید کنید.'}),
  P({key:'resOther',label:'توضیح (اگر «سایر» است)',type:'text',requiredWhen:{key:'resDoc',in:['سایر']}}),
  P({key:'bank',label:'بانک مقصد',type:'select',required:true,options:['بانک ملی ایران','بانک ملی افغانستان']}),
  P({key:'accType',label:'نوع حساب',type:'select',required:true,options:['قرض‌الحسنه/جاری','پس‌انداز','ارزی']}),
  P({key:'fatherName',label:'نام پدر',type:'name',required:true}),P({key:'birth',label:'تاریخ تولد',type:'date',required:true,when:'past'}),
  P({key:'residence',label:'کشور و شهر محل اقامت فعلی',type:'text',required:true}),P({key:'address',label:'نشانی کامل',type:'textarea',required:true}),
  P({key:'job',label:'شغل',type:'text',required:true}),P({key:'purpose',label:'هدف از افتتاح حساب',type:'textarea',required:true}),
  P({key:'agentName',label:'نام وکیل در محل بانک (در صورت وجود وکالت‌نامه)',type:'name'}),P({key:'agentPhone',label:'تماس وکیل',type:'phone'}),
  P({key:'consent',label:'موافقت با ارائهٔ مدارک و احراز هویت (KYC)',type:'select',required:true,options:['موافقم'],hint:'بانک ممکن است حضور شخص یا وکالت‌نامهٔ رسمی بخواهد.'})],
 MONEY_TRANSFER:[P({key:'resDoc',label:'نوع مدرک اقامت در ایران',type:'select',required:true,options:['کارت آمایش','پاسپورت خانوار','پاسپورت با ویزا/اقامت','برگهٔ سرشماری','دانشجویی','سایر']}),
  P({key:'resNo',label:'شمارهٔ مدرک اقامت',type:'text',required:true}),P({key:'resExpiry',label:'تاریخ انقضای مدرک اقامت',type:'date',required:true,when:'future',hint:'مدرک منقضی‌شده پذیرفته نمی‌شود؛ ابتدا تمدید کنید.'}),
  P({key:'resOther',label:'توضیح (اگر «سایر» است)',type:'text',requiredWhen:{key:'resDoc',in:['سایر']}}),
  P({key:'direction',label:'مسیر انتقال',type:'select',required:true,options:['ایران ← افغانستان','افغانستان ← ایران']}),
  P({key:'currency',label:'ارز مبلغ',type:'select',required:true,options:['تومان','ریال','دلار','افغانی']}),
  P({key:'amount',label:'مبلغ',type:'number',required:true,min:1}),
  P({key:'senderAcc',label:'شمارهٔ حساب/شبا فرستنده',type:'text',required:true}),
  P({key:'receiverName',label:'نام کامل گیرنده',type:'name',required:true}),P({key:'receiverBank',label:'بانک گیرنده',type:'select',required:true,options:['بانک ملی ایران','بانک ملی افغانستان','دریافت نقدی']}),
  P({key:'receiverAcc',label:'شمارهٔ حساب گیرنده',type:'text',requiredWhen:{key:'receiverBank',in:['بانک ملی ایران','بانک ملی افغانستان']}}),
  P({key:'receiverPhone',label:'تماس گیرنده',type:'phone',required:true}),
  P({key:'source',label:'منشأ وجه',type:'select',required:true,options:['حقوق/درآمد کاری','پس‌انداز','فروش دارایی','کمک خانوادگی','سایر']}),
  P({key:'purpose',label:'هدف از انتقال',type:'textarea',required:true})],
 IDENTITY_VERIFY:[P({key:'docType',label:'مدرک موجود',type:'select',required:true,options:['تذکره','پاسپورت','کارت آمایش','بدون مدرک']}),
  P({key:'docNo',label:'شمارهٔ مدرک',type:'text',requiredWhen:{key:'docType',in:['تذکره','پاسپورت','کارت آمایش']}}),
  P({key:'fatherName',label:'نام پدر',type:'name',required:true}),P({key:'birth',label:'تاریخ تولد',type:'date',required:true,when:'past'}),
  P({key:'birthPlace',label:'ولایت و ولسوالی محل تولد',type:'text',required:true}),
  P({key:'famRelation',label:'نسبت عضو فامیل',type:'select',required:true,options:['پدر','مادر','برادر','خواهر','فرزند','همسر','عمو','دایی','سایر']}),
  P({key:'famName',label:'نام کامل عضو فامیل',type:'name',required:true}),
  P({key:'famTazkira',label:'شمارهٔ تذکرهٔ کاغذی عضو فامیل',type:'tazkira',required:true}),
  P({key:'famTazkiraType',label:'نوع تذکرهٔ عضو فامیل',type:'select',required:true,options:['کاغذی'],hint:'فقط تذکرهٔ کاغذی پذیرفته می‌شود.'}),
  P({key:'amayeshNo',label:'شمارهٔ کارت آمایش متقاضی',type:'text',required:true,hint:'کارت آمایش معتبر الزامی است.'}),
  P({key:'witnessName',label:'نام کامل شاهد',type:'name',required:true}),P({key:'witnessFather',label:'نام پدر شاهد',type:'name',required:true}),
  P({key:'witnessIdType',label:'نوع مدرک شاهد',type:'select',required:true,options:['تذکره','پاسپورت','کارت آمایش']}),
  P({key:'witnessIdNo',label:'شمارهٔ مدرک شاهد',type:'text',required:true,hint:'شاهد باید در روز نوبت با اصل مدرک حضور داشته باشد.'}),
  P({key:'witnessPhone',label:'تلفن شاهد',type:'phone'})],
 IDENTITY_VERIFY_SPECIAL:[P({key:'reason',label:'دلیل درخواست ویژه',type:'textarea',required:true}),
  P({key:'docType',label:'مدرک موجود',type:'select',required:true,options:['تذکره','پاسپورت','کارت آمایش','بدون مدرک']}),
  P({key:'docNo',label:'شمارهٔ مدرک',type:'text',requiredWhen:{key:'docType',in:['تذکره','پاسپورت','کارت آمایش']}}),
  P({key:'fatherName',label:'نام پدر',type:'name',required:true}),P({key:'birth',label:'تاریخ تولد',type:'date',required:true,when:'past'}),
  P({key:'birthPlace',label:'ولایت و ولسوالی محل تولد',type:'text',required:true}),
  P({key:'famRelation',label:'نسبت عضو فامیل',type:'select',required:true,options:['پدر','مادر','برادر','خواهر','فرزند','همسر','عمو','دایی','سایر']}),
  P({key:'famName',label:'نام کامل عضو فامیل',type:'name',required:true}),
  P({key:'famTazkira',label:'شمارهٔ تذکرهٔ کاغذی عضو فامیل',type:'tazkira',required:true}),
  P({key:'famTazkiraType',label:'نوع تذکرهٔ عضو فامیل',type:'select',required:true,options:['کاغذی'],hint:'فقط تذکرهٔ کاغذی پذیرفته می‌شود.'}),
  P({key:'amayeshNo',label:'شمارهٔ کارت آمایش متقاضی',type:'text',required:true,hint:'کارت آمایش معتبر الزامی است.'}),
  P({key:'witnessName',label:'نام کامل شاهد',type:'name',required:true}),P({key:'witnessFather',label:'نام پدر شاهد',type:'name',required:true}),
  P({key:'witnessIdType',label:'نوع مدرک شاهد',type:'select',required:true,options:['تذکره','پاسپورت','کارت آمایش']}),
  P({key:'witnessIdNo',label:'شمارهٔ مدرک شاهد',type:'text',required:true,hint:'شاهد باید در روز نوبت با اصل مدرک حضور داشته باشد.'}),
  P({key:'witnessPhone',label:'تلفن شاهد',type:'phone'})],
 TAZKIRA_ABSENTEE:[P({key:'relRelation',label:'نسبت خویشاوند درجه یک',type:'select',required:true,options:['پدر','مادر','برادر','خواهر','فرزند']}),
  P({key:'relName',label:'نام کامل خویشاوند',type:'name',required:true}),P({key:'relFather',label:'نام پدر خویشاوند',type:'name',required:true}),
  P({key:'relTazkira',label:'شمارهٔ تذکرهٔ خویشاوند',type:'tazkira',required:true}),
  P({key:'relProvince',label:'ولایت خویشاوند در افغانستان',type:'text',required:true}),P({key:'relDistrict',label:'ولسوالی خویشاوند',type:'text',required:true}),
  P({key:'relInAfg',label:'خویشاوند در افغانستان ساکن است',type:'select',required:true,options:['بله'],hint:'بدون خویشاوند درجه یک در افغانستان، تذکره غیابی ثبت نمی‌شود.'}),
  P({key:'poaRef',label:'شمارهٔ وکالت‌نامه',type:'text',required:true}),
  P({key:'relTazkiraType',label:'نوع تذکرهٔ خویشاوند',type:'select',required:true,options:['کاغذی'],hint:'فقط تذکرهٔ کاغذی پذیرفته می‌شود.'}),
  P({key:'amayeshNo',label:'شمارهٔ کارت آمایش متقاضی',type:'text',required:true,hint:'کارت آمایش معتبر الزامی است.'}),
  P({key:'witnessName',label:'نام کامل شاهد',type:'name',required:true}),P({key:'witnessFather',label:'نام پدر شاهد',type:'name',required:true}),
  P({key:'witnessIdType',label:'نوع مدرک شاهد',type:'select',required:true,options:['تذکره','پاسپورت','کارت آمایش']}),
  P({key:'witnessIdNo',label:'شمارهٔ مدرک شاهد',type:'text',required:true,hint:'شاهد باید در روز نوبت با اصل مدرک حضور داشته باشد.'}),
  P({key:'witnessPhone',label:'تلفن شاهد',type:'phone'})],
 STUDENT_TRAVEL_DOC:[P({key:'gender',label:'جنسیت',type:'select',required:true,options:['مرد','زن']}),
  P({key:'university',label:'دانشگاه',type:'text',required:true}),P({key:'studentNo',label:'شمارهٔ دانشجویی',type:'text',required:true}),
  P({key:'idDoc',label:'مدرک تکمیلی سفر (علاوه بر کارت آمایش)',type:'select',required:true,options:['پاسپورت','وکالت‌نامه'],hint:'کارت آمایش، نامهٔ دانشگاه و کارت دانشجویی جداگانه الزامی‌اند؛ این گزینه مدرک تکمیلی سفر را مشخص می‌کند.'}),
  P({key:'mahramName',label:'نام محرم (برای متقاضی زن)',type:'name',requiredWhen:{key:'gender',in:['زن']}}),
  P({key:'mahramRelation',label:'نسبت محرم',type:'select',options:['پدر','برادر','همسر','پسر','عمو','دایی'],requiredWhen:{key:'gender',in:['زن']}}),
  P({key:'familyTravel',label:'همراهان خانواده (نام و نسبت، هر مورد در یک خط)',type:'textarea'})],
  OTHER:[P({key:'subject',label:'موضوع درخواست',type:'text',required:true}),P({key:'details',label:'شرح درخواست',type:'textarea',required:true})],
  CELIBACY:[P({key:'surname',label:'نام خانوادگی',type:'name',required:true}),P({key:'firstName',label:'نام',type:'name',required:true}),P({key:'fatherName',label:'نام پدر',type:'name',required:true}),P({key:'grandfatherName',label:'نام پدربزرگ',type:'name'}),P({key:'dob',label:'تاریخ تولد',type:'date',required:true,when:'past'}),P({key:'tazkiraNo',label:'شمارهٔ تذکره',type:'tazkira',required:true}),P({key:'passportNo',label:'شمارهٔ پاسپورت',type:'passport'}),P({key:'nationality',label:'تابعیت',type:'name',required:true}),P({key:'birthPlace',label:'محل تولد',type:'name',required:true}),P({key:'occupation',label:'شغل',type:'name',required:true}),P({key:'address',label:'نشانی',type:'text',required:true}),P({key:'phone',label:'تلفن',type:'phone',required:true}),P({key:'email',label:'پست الکترونیک',type:'text'}),P({key:'residenceCountry',label:'کشور اقامت',type:'name',required:true}),P({key:'residencePermit',label:'مدرک اقامت',type:'text'}),P({key:'purpose',label:'هدف درخواست',type:'textarea',required:true}),P({key:'requestingAuthority',label:'مرجع درخواست‌دهنده',type:'name',required:true})],
  CONFESSION:[P({key:'confessorName',label:'نام اعترف‌کننده',type:'name',required:true}),P({key:'confessorFather',label:'نام پدر اعترف‌کننده',type:'name',required:true}),P({key:'confessorDob',label:'تاریخ تولد اعترف‌کننده',type:'date',required:true,when:'past'}),P({key:'confessorId',label:'شماره مدرک اعترف‌کننده',type:'text',required:true}),P({key:'confessorAddress',label:'نشانی اعترف‌کننده',type:'text',required:true}),P({key:'confessorPhone',label:'تلفن اعترف‌کننده',type:'phone',required:true}),P({key:'volumePage',label:'جلد و صفحه',type:'text'}),P({key:'beneficiaryName',label:'نام مستفید',type:'name',required:true}),P({key:'beneficiaryFather',label:'نام پدر مستفید',type:'name',required:true}),P({key:'beneficiaryDob',label:'تاریخ تولد مستفید',type:'date',when:'past'}),P({key:'beneficiaryId',label:'شماره مدرک مستفید',type:'text'}),P({key:'beneficiaryAddress',label:'نشانی مستفید',type:'text'}),P({key:'beneficiaryPhone',label:'تلفن مستفید',type:'phone'}),P({key:'beneficiaryRelation',label:'نسبت به مستفید',type:'select',options:['خواهر','فرزند','همسر','پدر','مادر','برادر','سایر']}),P({key:'confessionText',label:'متن اقرار/اعتراف',type:'textarea',required:true})],
  CHARACTER_CERT:[P({key:'surname',label:'نام خانوادگی',type:'name',required:true}),P({key:'firstName',label:'نام',type:'name',required:true}),P({key:'fatherName',label:'نام پدر',type:'name',required:true}),P({key:'grandfatherName',label:'نام پدربزرگ',type:'name'}),P({key:'dob',label:'تاریخ تولد',type:'date',required:true,when:'past'}),P({key:'tazkiraNo',label:'شمارهٔ تذکره',type:'tazkira',required:true}),P({key:'passportNo',label:'شمارهٔ پاسپورت',type:'passport'}),P({key:'nationality',label:'تابعیت',type:'name',required:true}),P({key:'birthPlace',label:'محل تولد',type:'name',required:true}),P({key:'occupation',label:'شغل',type:'name',required:true}),P({key:'address',label:'نشانی',type:'text',required:true}),P({key:'phone',label:'تلفن',type:'phone',required:true}),P({key:'email',label:'پست الکترونیک',type:'text'}),P({key:'residenceCountry',label:'کشور اقامت',type:'name',required:true}),P({key:'residencePermit',label:'مدرک اقامت',type:'text'}),P({key:'purpose',label:'هدف درخواست',type:'textarea',required:true}),P({key:'requestingAuthority',label:'مرجع درخواست‌دهنده',type:'name',required:true}),P({key:'residencePeriod',label:'مدت اقامت',type:'text',required:true})],
  NO_PASSPORT:[P({key:'surname',label:'نام خانوادگی',type:'name',required:true}),P({key:'firstName',label:'نام',type:'name',required:true}),P({key:'fatherName',label:'نام پدر',type:'name',required:true}),P({key:'grandfatherName',label:'نام پدربزرگ',type:'name'}),P({key:'dob',label:'تاریخ تولد',type:'date',required:true,when:'past'}),P({key:'tazkiraNo',label:'شمارهٔ تذکره',type:'tazkira',required:true}),P({key:'passportNo',label:'شمارهٔ پاسپورت',type:'passport'}),P({key:'nationality',label:'تابعیت',type:'name',required:true}),P({key:'birthPlace',label:'محل تولد',type:'name',required:true}),P({key:'occupation',label:'شغل',type:'name',required:true}),P({key:'address',label:'نشانی',type:'text',required:true}),P({key:'phone',label:'تلفن',type:'phone',required:true}),P({key:'email',label:'پست الکترونیک',type:'text'}),P({key:'residenceCountry',label:'کشور اقامت',type:'name',required:true}),P({key:'residencePermit',label:'مدرک اقامت',type:'text'}),P({key:'requestingAuthority',label:'مرجع درخواست‌دهنده',type:'name',required:true}),P({key:'purpose',label:'هدف درخواست',type:'textarea',required:true}),P({key:'bankDate',label:'تاریخ مرجع بانکی',type:'date',when:'past'}),P({key:'bankRef',label:'شماره مرجع بانکی',type:'text'})],
  TAZKIRA_TRANSLATION:[P({key:'fullName',label:'نام کامل',type:'name',required:true}),P({key:'fatherName',label:'نام پدر',type:'name',required:true}),P({key:'dob',label:'تاریخ تولد',type:'date',required:true,when:'past'}),P({key:'idNo',label:'شماره شناسنامه',type:'text',required:true}),P({key:'address',label:'نشانی',type:'text',required:true}),P({key:'phone',label:'تلفن',type:'phone',required:true}),P({key:'email',label:'پست الکترونیک',type:'text'}),P({key:'residenceCountry',label:'کشور اقامت',type:'name',required:true}),P({key:'docTazkira',label:'تذکره مبدا',type:'text',required:true}),P({key:'docVolume',label:'جلد/صفحه',type:'text'}),P({key:'docIssue',label:'تاریخ صدور',type:'date',when:'past'}),P({key:'docName',label:'نام مالک مدرک',type:'name',required:true}),P({key:'docFather',label:'نام پدر مالک مدرک',type:'name',required:true}),P({key:'docGrandfather',label:'نام پدربزرگ مالک مدرک',type:'name'}),P({key:'docDob',label:'تاریخ تولد مالک مدرک',type:'date',when:'past'}),P({key:'targetLang',label:'زبان مقصد',type:'select',required:true,options:['انگلیسی','فرانسه','آلمانی','ترکی','عربی','سایر']}),P({key:'copies',label:'تعداد نسخه',type:'number',required:true,min:1,max:20}),P({key:'purpose',label:'هدف ترجمه',type:'textarea',required:true})],
  ENTRY_PERMIT:[P({key:'surname',label:'نام خانوادگی',type:'name',required:true}),P({key:'firstName',label:'نام',type:'name',required:true}),P({key:'fatherName',label:'نام پدر',type:'name',required:true}),P({key:'grandfatherName',label:'نام پدربزرگ',type:'name'}),P({key:'dob',label:'تاریخ تولد',type:'date',required:true,when:'past'}),P({key:'tazkiraNo',label:'شمارهٔ تذکره',type:'tazkira',required:true}),P({key:'passportNo',label:'شمارهٔ پاسپورت',type:'passport',required:true}),P({key:'nationality',label:'تابعیت',type:'name',required:true}),P({key:'birthPlace',label:'محل تولد',type:'name',required:true}),P({key:'occupation',label:'شغل',type:'name',required:true}),P({key:'address',label:'نشانی',type:'text',required:true}),P({key:'phone',label:'تلفن',type:'phone',required:true}),P({key:'email',label:'پست الکترونیک',type:'text'}),P({key:'residenceCountry',label:'کشور اقامت',type:'name',required:true}),P({key:'residencePermit',label:'مدرک اقامت',type:'text',required:true}),P({key:'otherNationality',label:'تابعیت دیگر',type:'name'}),P({key:'secondPassportNo',label:'شماره پاسپورت دوم',type:'passport'}),P({key:'issueDate',label:'تاریخ صدور',type:'date',required:true,when:'past'}),P({key:'expiryDate',label:'تاریخ انقضا',type:'date',required:true,when:'future'}),P({key:'arrivalDate',label:'تاریخ ورود',type:'date',required:true,when:'future'}),P({key:'departureDate',label:'تاریخ خروج',type:'date',required:true,when:'future'}),P({key:'afgAddress',label:'نشانی در افغانستان',type:'text',required:true})]};
export const schemaFor=(code:string)=>JSON.stringify(SERVICE_SCHEMAS[code]??[]);
export const COMMON_ID_FIELDS=ID_DOC;
