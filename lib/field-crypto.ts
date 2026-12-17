// رمزنگاری AEAD فیلدهای حساس (شمارهٔ پاسپورت/تذکره/آمایش) + blind index برای تشخیص تکراری بودن بدون ذخیرهٔ متن آشکار.
// فرمت: enc:v1:<keyId>:<iv>:<tag>:<ciphertext> (base64url). الگوریتم AES-256-GCM؛ context به‌عنوان AAD می‌نشیند، پس انتقال
// مقدار رمزشده به فیلد/مدل دیگر در بازکردن شکست می‌خورد. کلیدها فقط از محیط خوانده می‌شوند.
//   ID_ENC_KEY       کلید فعلی رمزنگاری (≥۳۲ بایت). قابل چرخش.
//   ID_ENC_KEY_PREV  کلید(های) قبلی فقط برای رمزگشایی، جداشده با ویرگول (هنگام چرخش).
//   ID_HASH_KEY      کلید blind index (≥۳۲ بایت). مستقل و پایدار: تغییر آن شاخص‌های تکراری را بی‌اعتبار می‌کند.
import {createCipheriv,createDecipheriv,createHash,createHmac,hkdfSync,randomBytes} from 'crypto';
const PREFIX='enc:v1:';
export const CTX={profileId:'ApplicantProfile.identityDocumentNumber',familyId:'FamilyMember.identityDocumentNumber',requestId:'ConsularRequest.nationalId',transferSenderId:'Transfer.sender.idNo',documentOcr:'Document.ocrData'} as const;
export const isSealed=(v:unknown):v is string=>typeof v==='string'&&v.startsWith(PREFIX);

type Env=Record<string,string|undefined>;
function material(raw:string|undefined,name:string):Buffer{
 if(!raw||Buffer.byteLength(raw,'utf8')<32)throw new Error(`${name} باید حداقل ۳۲ بایت باشد (openssl rand -base64 48).`);
 return Buffer.from(raw,'utf8')}
const aesKey=(raw:string)=>Buffer.from(hkdfSync('sha256',material(raw,'ID_ENC_KEY'),Buffer.alloc(0),'acms/field-enc/v1',32));
const keyId=(k:Buffer)=>createHash('sha256').update(k).digest('hex').slice(0,8);
function ring(env:Env){
 const cur=aesKey(env.ID_ENC_KEY||'');const m=new Map<string,Buffer>([[keyId(cur),cur]]);
 for(const p of (env.ID_ENC_KEY_PREV||'').split(',').map(x=>x.trim()).filter(Boolean)){const k=aesKey(p);m.set(keyId(k),k)}
 return{cur,curId:keyId(cur),all:m}}

export function sealField(plain:string,context:string,env:Env=process.env):string{
 const {cur,curId}=ring(env);const iv=randomBytes(12);const c=createCipheriv('aes-256-gcm',cur,iv);c.setAAD(Buffer.from(context,'utf8'));
 const ct=Buffer.concat([c.update(plain,'utf8'),c.final()]);
 return PREFIX+[curId,iv.toString('base64url'),c.getAuthTag().toString('base64url'),ct.toString('base64url')].join(':')}

/** مقدار رمزنشده (داده‌ی قدیمی پیش از مهاجرت) همان‌طور برمی‌گردد؛ مقدار رمزشدهٔ دستکاری‌شده/با context اشتباه خطا می‌دهد (هرگز متن اشتباه برنمی‌گرداند). */
export function openField(stored:string|null|undefined,context:string,env:Env=process.env):string{
 if(stored==null)return '';if(!isSealed(stored))return stored;
 const [id,iv,tag,ct]=stored.slice(PREFIX.length).split(':');if(!id||!iv||!tag||!ct)throw new Error('FIELD_CORRUPT');
 const key=ring(env).all.get(id);if(!key)throw new Error('FIELD_KEY_UNKNOWN');
 const d=createDecipheriv('aes-256-gcm',key,Buffer.from(iv,'base64url'));d.setAAD(Buffer.from(context,'utf8'));d.setAuthTag(Buffer.from(tag,'base64url'));
 return Buffer.concat([d.update(Buffer.from(ct,'base64url')),d.final()]).toString('utf8')}
/** برای چرخش کلید: رمزگشایی با هر کلید شناخته‌شده و رمزنگاری دوباره با کلید فعلی. */
export const reseal=(stored:string,context:string,env:Env=process.env)=>sealField(openField(stored,context,env),context,env);
export const needsReseal=(stored:string,env:Env=process.env)=>!isSealed(stored)||stored.slice(PREFIX.length).split(':')[0]!==ring(env).curId;

export const normalizeIdNumber=(n:string)=>String(n??'').normalize('NFKC').replace(/\s+/g,'').toUpperCase();
/** blind index: HMAC-SHA256(نوع|شماره). فقط برای برابری؛ از روی آن شماره قابل بازیابی نیست. */
export const idHash=(type:string,number:string,env:Env=process.env)=>createHmac('sha256',material(env.ID_HASH_KEY,'ID_HASH_KEY')).update(`${type}|${normalizeIdNumber(number)}`).digest('hex');
/** شرط تکراری‌بودن که هم ردیف‌های مهاجرت‌شده (hash) و هم ردیف‌های قدیمیِ هنوز رمزنشده را می‌گیرد. */
export const dupWhere=(type:string,number:string,env:Env=process.env)=>({OR:[{identityDocumentHash:idHash(type,number,env)},{identityDocumentType:type,identityDocumentNumber:number}]});
