// Stage 41: امضای الکترونیکی سرور (Ed25519). مدارک صادره (برگهٔ نوبت، رسید) با کلید خصوصی مرکز امضا می‌شوند و هر کس با کلید عمومی می‌تواند اصالت را بسنجد.
// این «امضای الکترونیکی سازمانی» است و جایگزین امضای دیجیتال دارای گواهی رسمی (CA) نیست؛ برای اعتبار حقوقی باید با مرجع صدور گواهی هماهنگ شود.
import {createHash,createPrivateKey,createPublicKey,generateKeyPairSync,sign as edSign,verify as edVerify} from 'node:crypto';

export type SignedPayload={v:1;kind:string;ref:string;issuedAt:string;issuer:string;signerName:string;signerTitle:string;data:Record<string,string|number|boolean|null>};
const b64u=(b:Buffer)=>b.toString('base64url');
/** JSON با کلیدهای مرتب‌شده؛ تا امضا به ترتیب کلیدها وابسته نباشد. */
export function canonical(v:unknown):string{
 if(v===null||typeof v!=='object')return JSON.stringify(v);
 if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';
 const o=v as Record<string,unknown>;return '{'+Object.keys(o).sort().map(k=>JSON.stringify(k)+':'+canonical(o[k])).join(',')+'}'}
const pem=(s:string)=>s.includes('\\n')?s.replace(/\\n/g,'\n'):s;

export function generateSigningKeys(){const {publicKey,privateKey}=generateKeyPairSync('ed25519');
 return{publicKeyPem:publicKey.export({type:'spki',format:'pem'}).toString(),privateKeyPem:privateKey.export({type:'pkcs8',format:'pem'}).toString()}}

/** توکن: v1.<payload>.<signature>. */
export function signPayload(p:SignedPayload,privateKeyPem:string):string{
 const body=Buffer.from(canonical(p),'utf8');
 const sig=edSign(null,body,createPrivateKey(pem(privateKeyPem)));
 return 'v1.'+b64u(body)+'.'+b64u(sig)}

export type VerifyResult={ok:true;payload:SignedPayload;code:string}|{ok:false;reason:'MALFORMED'|'BAD_SIGNATURE'|'BAD_KEY'};
export function verifyToken(token:string,publicKeyPem:string):VerifyResult{
 const parts=String(token||'').split('.');if(parts.length!==3||parts[0]!=='v1'||!parts[1]||!parts[2]||token.length>6000)return{ok:false,reason:'MALFORMED'};
 let body:Buffer,sig:Buffer;try{body=Buffer.from(parts[1],'base64url');sig=Buffer.from(parts[2],'base64url')}catch{return{ok:false,reason:'MALFORMED'}}
 let key;try{key=createPublicKey(pem(publicKeyPem))}catch{return{ok:false,reason:'BAD_KEY'}}
 if(!edVerify(null,body,key,sig))return{ok:false,reason:'BAD_SIGNATURE'};
 let payload:SignedPayload;try{payload=JSON.parse(body.toString('utf8'))}catch{return{ok:false,reason:'MALFORMED'}}
 if(!payload||payload.v!==1||typeof payload.kind!=='string'||typeof payload.ref!=='string')return{ok:false,reason:'MALFORMED'};
 return{ok:true,payload,code:verificationCode(parts[2])}}

/** کد کوتاه قابل‌خواندن برای چاپ روی برگه (۱۲ نویسه از هش امضا، چهارتایی). */
export const verificationCode=(sigB64u:string)=>createHash('sha256').update(sigB64u).digest('hex').slice(0,12).toUpperCase().replace(/(.{4})/g,'$1-').slice(0,-1);
