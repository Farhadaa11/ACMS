// هستهٔ خالص (بدون دیتابیس و شبکه) برای اتصال پیام‌رسان: کدهای یک‌بارمصرف، قالب‌ها، تلاش مجدد و تجزیهٔ آپدیت‌ها.
import {createHmac,randomInt,timingSafeEqual} from 'crypto';

export const OTP_TTL_MS=5*60_000;          // اعتبار کد ورود: ۵ دقیقه
export const OTP_MAX_ATTEMPTS=5;           // حداکثر ورود اشتباه برای هر کد
export const OTP_REQUEST_LIMIT={max:3,windowMs:10*60_000}; // حداکثر ۳ کد در ۱۰ دقیقه برای هر کاربر
export const LINK_TTL_MS=10*60_000;        // اعتبار کد اتصال حساب: ۱۰ دقیقه
export const MAX_SEND_ATTEMPTS=5;

const ALPHABET='ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // بدون نویسه‌های مبهم (O/0، I/1/L)
export const genOtp=()=>String(randomInt(0,1_000_000)).padStart(6,'0');
export function genLinkCode(){let s='';for(let i=0;i<8;i++)s+=ALPHABET[randomInt(0,ALPHABET.length)];return 'ACMS-'+s}

export function pepper():string{
 const v=process.env.OTP_PEPPER;
 if(!v||Buffer.byteLength(v,'utf8')<32)throw new Error('OTP_PEPPER must be configured with at least 32 bytes.');
 return v}
/** HMAC-SHA256 با pepper سرور؛ کد خام هرگز ذخیره نمی‌شود. purpose از استفادهٔ متقابل کدها جلوگیری می‌کند. */
export const hashCode=(code:string,purpose:string,key:string)=>createHmac('sha256',key).update(purpose+':'+code).digest('hex');
export function codesMatch(aHex:string,bHex:string){const a=Buffer.from(aHex,'hex'),b=Buffer.from(bHex,'hex');return a.length>0&&a.length===b.length&&timingSafeEqual(a,b)}

const FA_DIGITS='۰۱۲۳۴۵۶۷۸۹',AR_DIGITS='٠١٢٣٤٥٦٧٨٩';
export const normalizeDigits=(s:string)=>s.replace(/[۰-۹]/g,c=>String(FA_DIGITS.indexOf(c))).replace(/[٠-٩]/g,c=>String(AR_DIGITS.indexOf(c)));
/** کد اتصال را از متن پیام کاربر بیرون می‌کشد (فاصله/حروف کوچک/ارقام فارسی تحمل می‌شود)؛ در غیر این صورت null. */
export function extractLinkCode(text:string|null|undefined):string|null{
 if(!text)return null;const t=normalizeDigits(text).toUpperCase().replace(/[\s_]/g,'');
 const m=t.match(/ACMS-?([ABCDEFGHJKMNPQRSTUVWXYZ2-9]{8})/);return m?'ACMS-'+m[1]:null}
export const normalizeOtp=(s:string)=>normalizeDigits(String(s)).replace(/\D/g,'');

// ======================= رویدادها و قالب‌ها =======================
export const EVENT_KEYS=['REQUEST_SUBMITTED','STATUS_CHANGED','NEEDS_CORRECTION','DOCUMENT_APPROVED','DOCUMENT_REJECTED','REVIEW_COMPLETED','PASSPORT_READY','PASSPORT_READY_FOR_PICKUP'] as const;
export type EventKey=typeof EVENT_KEYS[number];
export const EVENT_LABELS:Record<EventKey,string>={REQUEST_SUBMITTED:'ثبت درخواست جدید',STATUS_CHANGED:'تغییر وضعیت پرونده',NEEDS_CORRECTION:'نیاز به اصلاح یا تکمیل مدارک',DOCUMENT_APPROVED:'تأیید مدرک',DOCUMENT_REJECTED:'رد مدرک',REVIEW_COMPLETED:'تکمیل بررسی پرونده',PASSPORT_READY:'آماده شدن گذرنامه',PASSPORT_READY_FOR_PICKUP:'آماده بودن گذرنامه برای تحویل'};
// فقط کد رهگیری، عنوان خدمت و وضعیت؛ هیچ نام، شماره سند یا توضیح کارشناس در پیام نمی‌آید.
export const DEFAULT_TEMPLATES:Record<EventKey,string>={
 REQUEST_SUBMITTED:'درخواست شما در سامانهٔ ACMS ثبت شد.\nکد رهگیری: {tracking}',
 STATUS_CHANGED:'وضعیت پرونده {tracking} ({service}) به «{status}» تغییر کرد.',
 NEEDS_CORRECTION:'پرونده {tracking} نیازمند اصلاح یا تکمیل مدارک است. لطفاً وارد حساب خود شوید.',
 DOCUMENT_APPROVED:'یکی از مدارک پرونده {tracking} تأیید شد.',
 DOCUMENT_REJECTED:'یکی از مدارک پرونده {tracking} رد شد. جزئیات را در حساب خود ببینید.',
 REVIEW_COMPLETED:'بررسی پرونده {tracking} ({service}) تکمیل شد.',
 PASSPORT_READY:'گذرنامهٔ پرونده {tracking} آماده شد.',
 PASSPORT_READY_FOR_PICKUP:'گذرنامهٔ پرونده {tracking} برای تحویل آماده است.'};
export const OTP_TEXT=(code:string)=>`کد ورود به ACMS: ${code}\nاعتبار: ۵ دقیقه. این کد را به هیچ‌کس ندهید.`;
export const LINK_OK_TEXT='حساب روبیکای شما با موفقیت به سامانهٔ ACMS متصل شد.';

export const STATUS_FA:Record<string,string>={SUBMITTED:'ثبت درخواست',DOCUMENTS_RECEIVED:'دریافت مدارک',UNDER_REVIEW:'بررسی مدارک',NEEDS_CORRECTION:'نقص مدارک',DOCUMENTS_COMPLETED:'تکمیل مدارک',EXPERT_APPROVED:'تأیید کارشناسی',MANAGER_APPROVED:'تأیید مدیر',IN_PROGRESS:'در حال انجام',COMPLETED:'تکمیل درخواست',READY_FOR_PICKUP:'آماده تحویل'};

export type Vars={tracking?:string;service?:string;status?:string};
/** جای‌گذاری {tracking} {service} {status}؛ جای‌نگهدار ناشناخته حذف می‌شود؛ طول محدود. */
export function renderTemplate(tpl:string,v:Vars):string{
 const map:Record<string,string>={tracking:v.tracking??'',service:v.service??'',status:v.status??''};
 return tpl.replace(/\{(\w+)\}/g,(_,k)=>map[k]??'').slice(0,1000)}
/** قالب سفارشی مدیر فقط اگر متن معتبر باشد؛ وگرنه پیش‌فرض. */
export function pickTemplate(event:EventKey,custom:Record<string,unknown>|null|undefined):string{
 const c=custom?.[event];return typeof c==='string'&&c.trim().length>=5&&c.length<=1000?c:DEFAULT_TEMPLATES[event]}

/** تبدیل تغییر وضعیت پرونده به رویدادهای اعلان. گذرنامه: COMPLETED=آماده شد، READY_FOR_PICKUP=آمادهٔ تحویل. */
export function eventsForStatus(status:string,serviceCode:string):EventKey[]{
 const passport=serviceCode==='PASSPORT';
 switch(status){
  case 'NEEDS_CORRECTION':return['NEEDS_CORRECTION'];
  case 'MANAGER_APPROVED':return['REVIEW_COMPLETED'];
  case 'COMPLETED':return[passport?'PASSPORT_READY':'STATUS_CHANGED'];
  case 'READY_FOR_PICKUP':return[passport?'PASSPORT_READY_FOR_PICKUP':'STATUS_CHANGED'];
  case 'SUBMITTED':return[];
  default:return['STATUS_CHANGED']}}
export const dedupeKey=(event:string,requestId:string,discriminator:string)=>`${event}:${requestId}:${discriminator}`;

// ======================= تلاش مجدد =======================
const BACKOFF=[60_000,5*60_000,30*60_000,2*3600_000];
export const backoffMs=(attemptsSoFar:number)=>BACKOFF[Math.min(Math.max(attemptsSoFar-1,0),BACKOFF.length-1)];
/** خطای موقت (شبکه/۴۲۹/۵xx) → RETRY؛ خطای دائمی (توکن/چت نامعتبر ۴xx) → PERMANENT. */
export function classifyFailure(code:string):'RETRY'|'PERMANENT'{
 if(/_(TIMEOUT|NETWORK|HTTP_429|HTTP_5\d\d)$/.test(code))return 'RETRY';
 if(/NOT_CONFIGURED|DISABLED/.test(code))return 'PERMANENT';
 return /_HTTP_4\d\d$/.test(code)||/REJECTED|BAD_RESPONSE/.test(code)?'PERMANENT':'RETRY'}

// ======================= آپدیت‌های دریافتی =======================
export type InboundMsg={chatId:string;senderId:string|null;text:string;type:string};
/**
 * استخراج پیام‌های متنی از پاسخ getUpdates. ساختار ‌Update در صفحهٔ رسمی متدها تعریف نشده و از نمونه‌های منتشرشده
 * (type/chat_id/new_message.text/sender_id/sender_type) گرفته شده؛ بنابراین تحمل‌پذیر و fail-closed است:
 * هر چیز نامطمئن نادیده گرفته می‌شود. پیام فرستندهٔ غیرکاربر (sender_type≠User) رد می‌شود.
 */
export function extractMessages(raw:any):InboundMsg[]{
 const root=raw?.data??raw;const list=root?.updates;if(!Array.isArray(list))return[];const out:InboundMsg[]=[];
 for(const u of list){
  const m=u?.new_message;const chatId=u?.chat_id;
  if(typeof chatId!=='string'||!chatId||!m||typeof m.text!=='string')continue;
  if(m.sender_type&&String(m.sender_type).toLowerCase()!=='user')continue;
  out.push({chatId,senderId:typeof m.sender_id==='string'?m.sender_id:null,text:m.text.slice(0,500),type:String(u.type||'')})}
 return out}
export const nextOffset=(raw:any):string|null=>{const v=(raw?.data??raw)?.next_offset_id;return typeof v==='string'&&v?v:null};
