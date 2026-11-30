// دروازهٔ واحد آپلود مدارک (سمت سرور): اعتبارسنجی خالص → بازکدگذاری تصویر → اسکن ClamAV. هر دو مسیر آپلود از همین‌جا می‌گذرند.
import {validateUpload,UPLOAD_LIMITS,requiresAntivirus} from './upload-policy-core';
import {sanitizeImage} from './upload-sanitize';
import {scan} from './docs';
export type Prepared={ok:true;bytes:Buffer;mime:string;ext:string;pages?:number;scan:'CLEAN'|'NOT_SCANNED'}|{ok:false;status:number;error:string};
// Production همیشه fail-closed است؛ خاموش‌کردن AV با REQUIRE_AV=0 مجاز نیست.
export const requireAv=()=>requiresAntivirus(process.env.NODE_ENV,process.env.REQUIRE_AV);
export async function prepareUpload(file:File):Promise<Prepared>{
 if(file.size<1)return{ok:false,status:400,error:'فایل خالی است.'};
 if(file.size>UPLOAD_LIMITS.maxBytes)return{ok:false,status:413,error:'حجم فایل بیش از ۵ مگابایت است.'};// پیش از خواندن در حافظه
 const raw=Buffer.from(await file.arrayBuffer());
 const v=validateUpload({bytes:raw,declaredMime:file.type,fileName:file.name||''});
 if(v.ok===false)return{ok:false,status:v.status,error:v.error};
 let bytes:Buffer=raw;
 if(v.kind.mime!=='application/pdf'){
  let clean:Buffer|null;
  try{clean=await sanitizeImage(raw,v.kind.mime)}catch{return{ok:false,status:503,error:'پردازش امن تصویر در این استقرار در دسترس نیست (بستهٔ sharp).'}}
  if(!clean)return{ok:false,status:415,error:'تصویر معتبر نیست یا ابعاد آن بیش از حد مجاز است.'};
  bytes=clean}
 const sc=await scan(bytes);
 if(sc==='INFECTED')return{ok:false,status:422,error:'فایل از بررسی امنیتی (آنتی‌ویروس) عبور نکرد.'};
 if(sc==='ERROR')return{ok:false,status:503,error:'اسکن امنیتی فایل ممکن نشد؛ بعداً تلاش کنید.'};
 if(sc==='NOT_SCANNED'&&requireAv())return{ok:false,status:503,error:'اسکن امنیتی فایل در این استقرار فعال نیست.'};
 return{ok:true,bytes,mime:v.kind.mime,ext:v.kind.ext,pages:v.pages,scan:sc};}
