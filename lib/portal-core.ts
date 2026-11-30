// هستهٔ خالص «پورتال شهروند»: تابعیت، مدارک شناسایی مجاز هر تابعیت، و گروه‌بندی پرونده‌ها برای «پرونده‌های من».
import type {ReqStatus} from './request-status';
export const NATIONALITIES=['AF','IR','OTHER'] as const;
export type Nationality=typeof NATIONALITIES[number];
export const NATIONALITY_FA:Record<Nationality,string>={AF:'افغانستان',IR:'ایران',OTHER:'سایر کشورها'};
export const isNationality=(x:unknown):x is Nationality=>typeof x==='string'&&(NATIONALITIES as readonly string[]).includes(x);

export const ID_DOC_TYPES=['PASSPORT','TAZKIRA','AMAYESH','ID_CARD','OTHER'] as const;
export type IdDocType=typeof ID_DOC_TYPES[number];
export const ID_DOC_FA:Record<IdDocType,string>={PASSPORT:'پاسپورت',TAZKIRA:'تذکره',AMAYESH:'کارت آمایش',ID_CARD:'کارت هویت / مدرک هویتی',OTHER:'سایر مدارک مجاز'};
/** تذکره فقط برای تابعیت افغانستان معنا دارد؛ «سایر» همیشه مجاز است تا هیچ‌کس بن‌بست نشود. */
const ALLOWED:Record<Nationality,readonly IdDocType[]>={AF:['PASSPORT','TAZKIRA','AMAYESH','ID_CARD','OTHER'],IR:['PASSPORT','ID_CARD','OTHER'],OTHER:['PASSPORT','ID_CARD','OTHER']};
export const allowedIdDocs=(n:Nationality)=>ALLOWED[n];
export const idDocAllowed=(n:unknown,d:unknown)=>isNationality(n)&&(ID_DOC_TYPES as readonly string[]).includes(d as string)&&ALLOWED[n].includes(d as IdDocType);
/** ثبت‌نام حداقل یک مدرک شناسایی مجاز می‌خواهد. */
export const signupDocsOk=(n:unknown,docs:unknown)=>isNationality(n)&&Array.isArray(docs)&&docs.length>0&&docs.every(d=>idDocAllowed(n,d));

export const MY_GROUPS=['REVIEW','NEEDS_DOCS','APPOINTMENT','DONE','REJECTED'] as const;
export type MyGroup=typeof MY_GROUPS[number];
export const MY_GROUP_FA:Record<MyGroup,string>={REVIEW:'در حال بررسی',NEEDS_DOCS:'نیازمند تکمیل مدارک',APPOINTMENT:'نوبت تعیین شده',DONE:'تکمیل شده',REJECTED:'رد شده'};
const BY_STATUS:Record<ReqStatus,MyGroup>={SUBMITTED:'REVIEW',DOCUMENTS_RECEIVED:'REVIEW',UNDER_REVIEW:'REVIEW',DOCUMENTS_COMPLETED:'REVIEW',EXPERT_APPROVED:'REVIEW',MANAGER_APPROVED:'REVIEW',IN_PROGRESS:'REVIEW',ARCHIVED:'REVIEW',ISSUED:'DONE',
 NEEDS_CORRECTION:'NEEDS_DOCS',READY_FOR_PICKUP:'DONE',COMPLETED:'DONE',REJECTED:'REJECTED'};
/** هر پرونده دقیقاً در یک گروه: «نیازمند مدارک» و «پایانی‌ها» بر نوبت اولویت دارند؛ نوبت فعال فقط پروندهٔ در جریان را به «نوبت تعیین شده» می‌برد. */
export function groupOf(status:string,hasActiveAppointment=false):MyGroup{
 const g=(BY_STATUS as Record<string,MyGroup>)[status]??'REVIEW';
 return g==='REVIEW'&&hasActiveAppointment?'APPOINTMENT':g}
export function groupCases<T extends {status:string;hasActiveAppointment?:boolean}>(rows:T[]):Record<MyGroup,T[]>{
 const o={REVIEW:[],NEEDS_DOCS:[],APPOINTMENT:[],DONE:[],REJECTED:[]} as Record<MyGroup,T[]>;
 for(const r of rows)o[groupOf(r.status,!!r.hasActiveAppointment)].push(r);return o}

/** متن آزاد تابعیت (فارسی/دری/پشتو/انگلیسی) ← کد استاندارد. هر مقدار ناشناختهٔ غیرخالی «OTHER» است (یعنی فقط ویزا)؛ خالی ← null. */
const AF_NAMES=new Set(['af','afg','afghan','afghanistan','afghani','افغانستان','افغان','افغانی','افغانستانی','د افغانستان','افغانستان']);
const IR_NAMES=new Set(['ir','irn','iran','iranian','ایران','ایرانی','ايران']);
const fold=(s:string)=>s.replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/[\u200c\s]+/g,' ').trim().toLowerCase();
export function normalizeNationality(x:unknown):Nationality|null{
 if(typeof x!=='string')return null;const v=fold(x);if(!v)return null;
 if(AF_NAMES.has(v))return 'AF';if(IR_NAMES.has(v))return 'IR';return 'OTHER'}
/** قاعدهٔ تابعیت (سمت سرور، fail-closed): افغان ← همهٔ خدمات به‌جز ویزا؛ غیرافغان ← فقط ویزا؛ تابعیت نامعتبر/نامشخص ← هیچ. */
/** مخاطب خدمت: AFGHAN (فقط اتباع افغانستان) یا NON_AFGHAN (فقط Visa Portal). مقدار تنظیم‌شده در Service.audience اولویت دارد؛ ردیف‌های قدیمی (خالی) به قاعدهٔ پیشین (کد VISA ← غیرافغان) برمی‌گردند تا هیچ خدمتی با مهاجرت باز نشود. */
export type Audience='AFGHAN'|'NON_AFGHAN';
export const audienceOf=(serviceCode:string,audience?:string|null):Audience=>audience==='AFGHAN'||audience==='NON_AFGHAN'?audience:(serviceCode==='VISA'?'NON_AFGHAN':'AFGHAN');
export const serviceAllowed=(serviceCode:string,n:unknown,audience?:string|null)=>isNationality(n)&&((audienceOf(serviceCode,audience)==='AFGHAN')===(n==='AF'));
export const filterServices=<T extends {code:string;audience?:string|null}>(rows:T[],n:unknown)=>rows.filter(r=>serviceAllowed(r.code,n,r.audience));

/** پورتال هر تابعیت: افغان ← پورتال شهروند افغانستان، غیرافغان ← فقط Visa Portal. تابعیتِ نامشخص (بدون پروفایل) ← پورتال افغان (که خودش بدون پروفایل هیچ خدمتی نمی‌دهد). */
export type PortalKind='AFGHAN'|'VISA';
export const portalOf=(n:unknown):PortalKind=>n==='IR'||n==='OTHER'?'VISA':'AFGHAN';
export const portalHome=(n:unknown)=>portalOf(n)==='VISA'?'/visa':'/account';

/** مسیر ثبت‌نام: دو دکمهٔ بالای صفحهٔ ثبت‌نام. AFGHAN = تبعهٔ افغانستان (خدمات کنسولی، بدون ویزا)؛ NON_AFGHAN = غیرافغان (فقط پورتال ویزا).
 * انتخاب کاربر تنها یک «ادعا» است: سرور آن را با تابعیت واردشده می‌سنجد و عدم‌تطابق را رد می‌کند؛ پس افغان نمی‌تواند خود را غیرافغان (و برعکس) ثبت کند. */
export const SIGNUP_TRACKS=['AFGHAN','NON_AFGHAN'] as const;
export type SignupTrack=typeof SIGNUP_TRACKS[number];
export const isTrack=(x:unknown):x is SignupTrack=>x==='AFGHAN'||x==='NON_AFGHAN';
export const trackOfNationality=(n:Nationality):SignupTrack=>n==='AF'?'AFGHAN':'NON_AFGHAN';
export const trackMatches=(track:unknown,n:unknown)=>isTrack(track)&&isNationality(n)&&trackOfNationality(n)===track;
