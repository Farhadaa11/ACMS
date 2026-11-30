import {promises as fs} from 'fs';import path from 'path';import {randomBytes} from 'crypto';import dns from 'dns/promises';import net from 'net';import https from 'https';import {db} from './db';import {parsePublicHttpsUrl,assertPublicAddresses,createPinnedLookup} from './ssrf-core';import {optimizeMediaImage} from './media-image-core';import {scan} from './docs';import {canApproveScannedFile} from './upload-policy-core';
const DIR=path.join(process.cwd(),'storage','media');export const MAX_UPLOAD=4*1024*1024,MAX_REMOTE=8*1024*1024;
export function sniffImage(b:Buffer):{mime:string;ext:string}|null{
 if(b.length>3&&b[0]===0xFF&&b[1]===0xD8&&b[2]===0xFF)return{mime:'image/jpeg',ext:'jpg'};
 if(b.length>8&&b.subarray(0,8).equals(Buffer.from([0x89,0x50,0x4E,0x47,0x0D,0x0A,0x1A,0x0A])))return{mime:'image/png',ext:'png'};
 if(b.length>12&&b.subarray(0,4).toString('latin1')==='RIFF'&&b.subarray(8,12).toString('latin1')==='WEBP')return{mime:'image/webp',ext:'webp'};return null} // SVG عمداً پذیرفته نمی‌شود (خطر XSS)
/** تصویر را اعتبارسنجی، (در صورت نصب بودن sharp) کوچک و فشرده می‌کند (حداکثر ۱۹۲۰px، WebP، حذف EXIF) و در storage/media ذخیره می‌کند. */
export async function saveImage(buf:Buffer,alt:string,createdBy?:string){
 const t=sniffImage(buf);if(!t)throw new Error('فقط تصویر JPG/PNG/WebP پذیرفته می‌شود.');
 const scanResult=await scan(buf);if(!canApproveScannedFile(scanResult,process.env.NODE_ENV,process.env.REQUIRE_AV))throw new Error('اسکن آنتی‌ویروس تصویر کامل یا پاک نیست.');
 let transformed:{data:Buffer;width:number;height:number};
 try{transformed=await optimizeMediaImage(buf,async()=>(await import('sharp')).default)}
 catch{throw new Error('تصویر معتبر نیست یا بازکدگذاری امن آن در دسترس نیست؛ فایل ذخیره نشد.')}
 const out=transformed.data,mime='image/webp',ext='webp',width=transformed.width,height=transformed.height;
 await fs.mkdir(DIR,{recursive:true});const storedName=randomBytes(16).toString('hex')+'.'+ext;const filePath=path.join(DIR,storedName);
 try{await fs.writeFile(filePath,out,{mode:0o600,flag:'wx'})}catch(error){await fs.unlink(filePath).catch(()=>{});throw new Error('ذخیره امن تصویر انجام نشد.')}
 try{const m=await db.media.create({data:{storedName,mimeType:mime,size:out.length,width,height,alt:alt.slice(0,200),createdBy}});return{media:m,optimized:true}}
 catch(error){await fs.unlink(filePath).catch(()=>{});throw error}}
export async function readMedia(storedName:string){if(!/^[a-f0-9]{32}\.(jpg|png|webp)$/.test(storedName))throw new Error('bad');return fs.readFile(path.join(DIR,storedName))}
export const mediaUrl=(id:string|null|undefined)=>id?'/api/media/'+id:null;
// ---- درخواست HTTPS عمومی با DNS pinning: تمام پاسخ‌های DNS بررسی و IP انتخابی به socket تزریق می‌شود.
async function resolvePinned(hostname:string){
 const host=hostname.replace(/^\[|\]$/g,'');
 if(host.endsWith('.localhost')||host.endsWith('.local')||host.endsWith('.internal'))throw new Error('نشانی محلی مجاز نیست.');
 const rows=net.isIP(host)?[{address:host,family:net.isIP(host)}]:await dns.lookup(host,{all:true,verbatim:true});
 assertPublicAddresses(rows);
 return rows[0];
}
async function pinnedRequest(raw:string,method:'GET'|'HEAD',maxBytes:number):Promise<{status:number;headers:import('http').IncomingHttpHeaders;body:Buffer}>{
 const x=parsePublicHttpsUrl(raw),host=x.hostname.replace(/^\[|\]$/g,'');const pin=await resolvePinned(host);
 return new Promise((resolve,reject)=>{
  const req=https.request({protocol:'https:',hostname:host,port:443,path:x.pathname+x.search,method,servername:net.isIP(host)?undefined:host,rejectUnauthorized:true,lookup:createPinnedLookup(pin) as any,headers:{'user-agent':'ACMS-safe-fetch/1.0'},timeout:15000},res=>{
   const status=res.statusCode||0;if(status>=300&&status<400){res.resume();reject(new Error('ریدایرکت در دریافت خارجی مجاز نیست.'));return}
   const declared=Number(res.headers['content-length']||0);if(method==='GET'&&declared>maxBytes){res.destroy();reject(new Error('حجم پاسخ خارجی بیش از حد مجاز است.'));return}
   if(method==='HEAD'){res.resume();resolve({status,headers:res.headers,body:Buffer.alloc(0)});return}
   const chunks:Buffer[]=[];let size=0;res.on('data',(chunk:Buffer)=>{size+=chunk.length;if(size>maxBytes){req.destroy(new Error('حجم پاسخ خارجی بیش از حد مجاز است.'));return}chunks.push(Buffer.from(chunk))});
   res.on('end',()=>resolve({status,headers:res.headers,body:Buffer.concat(chunks)}));res.on('error',reject);
  });
  req.on('timeout',()=>req.destroy(new Error('مهلت درخواست خارجی پایان یافت.')));req.on('error',reject);req.end();
 });
}
export async function headPublicHttps(u:string):Promise<number>{const r=await pinnedRequest(u,'HEAD',0);return r.status}
export async function fetchRemoteImage(u:string):Promise<Buffer>{const r=await pinnedRequest(u,'GET',MAX_REMOTE);if(r.status<200||r.status>=300)throw new Error('HTTP '+r.status);const type=String(r.headers['content-type']||'').split(';')[0].trim().toLowerCase();if(!['image/jpeg','image/png','image/webp'].includes(type))throw new Error('پاسخ مقصد تصویر مجاز نیست.');return r.body}
