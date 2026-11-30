import {createCipheriv,createDecipheriv,randomBytes,scryptSync,createHash} from 'crypto';import {promises as fs} from 'fs';import path from 'path';import net from 'net';
// ذخیره‌ی خصوصی و رمزگذاری‌شده (AES-256-GCM) خارج از پوشه‌ی public؛ دسترسی فقط از طریق API.
const DIR=path.join(process.cwd(),'storage','documents');
let keyCache:{secret:string;key:Buffer}|null=null;
/** کلید AES از DOC_ENC_KEY؛ scrypt سنگین است، پس نتیجه برای هر مقدار secret فقط یک‌بار محاسبه و نگه‌داری می‌شود. */
const key=():Buffer=>{
 const secret=process.env.DOC_ENC_KEY;
 if(!secret || Buffer.byteLength(secret,'utf8')<32) {
  throw new Error('DOC_ENC_KEY must be configured with at least 32 bytes before document storage is used.');
 }
 const cached=keyCache;
 if(cached&&cached.secret===secret)return cached.key;
 const derived=scryptSync(secret,'acms-docs-salt',32);
 keyCache={secret,key:derived};
 return derived;
};
export const MAX_BYTES=5*1024*1024;
// تشخیص نوع واقعی فایل از روی بایت‌های ابتدایی (نه پسوند و نه نوع اعلام‌شده)
export function sniff(b:Buffer):{mime:string;ext:string}|null{
 if(b.length>5&&b.subarray(0,5).toString('latin1')==='%PDF-')return{mime:'application/pdf',ext:'pdf'};
 if(b.length>3&&b[0]===0xFF&&b[1]===0xD8&&b[2]===0xFF)return{mime:'image/jpeg',ext:'jpg'};
 if(b.length>8&&b.subarray(0,8).equals(Buffer.from([0x89,0x50,0x4E,0x47,0x0D,0x0A,0x1A,0x0A])))return{mime:'image/png',ext:'png'};return null}
// اسکن بدافزار با ClamAV؛ نبود CLAMD_HOST در Production توسط upload guard و environment validation مسدود می‌شود.
export async function scan(b:Buffer):Promise<'CLEAN'|'INFECTED'|'NOT_SCANNED'|'ERROR'>{const host=process.env.CLAMD_HOST;if(!host)return'NOT_SCANNED';
 return new Promise(res=>{const s=net.connect(Number(process.env.CLAMD_PORT||3310),host);let out='';const t=setTimeout(()=>{s.destroy();res('ERROR')},15000);
  s.on('error',()=>{clearTimeout(t);res('ERROR')});s.on('data',d=>out+=d);s.on('close',()=>{clearTimeout(t);res(/FOUND/.test(out)?'INFECTED':/OK/.test(out)?'CLEAN':'ERROR')});
  s.write('zINSTREAM\0');for(let i=0;i<b.length;i+=65536){const c=b.subarray(i,i+65536),l=Buffer.alloc(4);l.writeUInt32BE(c.length);s.write(l);s.write(c)}s.write(Buffer.alloc(4))})}
export async function saveEncrypted(b:Buffer){await fs.mkdir(DIR,{recursive:true});const name=randomBytes(16).toString('hex'),iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key(),iv),enc=Buffer.concat([c.update(b),c.final()]);
 await fs.writeFile(path.join(DIR,name),Buffer.concat([iv,c.getAuthTag(),enc]),{mode:0o600});return name}
export async function readDecrypted(name:string){if(!/^[a-f0-9]{32}$/.test(name))throw new Error('bad name');const f=await fs.readFile(path.join(DIR,name)),d=createDecipheriv('aes-256-gcm',key(),f.subarray(0,12));d.setAuthTag(f.subarray(12,28));return Buffer.concat([d.update(f.subarray(28)),d.final()])}
export const sha=(b:Buffer)=>createHash('sha256').update(b).digest('hex');

// ---- رمزنگاری متن کوتاه (بردار چهره) و حذف فایل ذخیره‌شده ----
export function encText(t:string):string{const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key(),iv),enc=Buffer.concat([c.update(t,'utf8'),c.final()]);return Buffer.concat([iv,c.getAuthTag(),enc]).toString('base64')}
export function decText(b64:string):string{const f=Buffer.from(b64,'base64'),d=createDecipheriv('aes-256-gcm',key(),f.subarray(0,12));d.setAuthTag(f.subarray(12,28));return Buffer.concat([d.update(f.subarray(28)),d.final()]).toString('utf8')}
export async function removeStored(name:string){if(/^[a-f0-9]{32}$/.test(name))await fs.unlink(path.join(DIR,name)).catch(()=>{})}
