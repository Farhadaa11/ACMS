// ذخیره و بازیابی امن عکس ۳×۴ و الگوی چهره (فقط سمت سرور).
import sharp from 'sharp';
import {db} from '../db';
import {saveEncrypted,readDecrypted,sniff,sha,encText,decText,removeStored} from '../docs';
import {validDescriptor} from './core';
import {parseGallery,planUpdate,type GalleryEntry} from './gallery-core';
import {scan} from '../docs';
import {requiresAntivirus} from '../upload-policy-core';

export const PHOTO={ratio:0.75,tol:0.03,minW:450,minH:600,maxBytes:1_500_000,minLuma:45,maxLuma:215};
const RE=/^data:image\/(jpeg|png);base64,([A-Za-z0-9+/=]+)$/;
export function parseDataUrl(u:unknown):Buffer|null{
 if(typeof u!=='string'||u.length>PHOTO.maxBytes*1.4+100)return null;const m=RE.exec(u);if(!m)return null;
 const b=Buffer.from(m[2],'base64');return b.length>0&&b.length<=PHOTO.maxBytes?b:null}

/** بررسی سمت سرور: نوع واقعی فایل، نسبت ۳:۴، حداقل وضوح، روشنایی. (حضور چهره را مرورگر و بردار ویژگی تضمین می‌کنند.) */
export async function inspectPhoto(b:Buffer):Promise<{ok:true;mime:string}|{ok:false;error:string}>{
 const t=sniff(b);if(!t||t.mime==='application/pdf')return{ok:false,error:'عکس باید JPEG یا PNG معتبر باشد.'};
 try{const m=await sharp(b).metadata();const w=m.width||0,h=m.height||0;
  if(!w||!h)return{ok:false,error:'تصویر خوانده نشد.'};
  if(Math.abs(w/h-PHOTO.ratio)>PHOTO.tol)return{ok:false,error:'نسبت عکس باید ۳ به ۴ (عرض به ارتفاع) باشد.'};
  if(w<PHOTO.minW||h<PHOTO.minH)return{ok:false,error:`وضوح عکس کم است (حداقل ${PHOTO.minW}×${PHOTO.minH} پیکسل).`};
  const luma=(await sharp(b).greyscale().stats()).channels[0].mean;
  if(luma<PHOTO.minLuma)return{ok:false,error:'عکس بیش از حد تاریک است.'};if(luma>PHOTO.maxLuma)return{ok:false,error:'عکس بیش از حد روشن است.'};
  return{ok:true,mime:t.mime}}catch{return{ok:false,error:'فایل تصویر معتبر نیست.'}}}

export type Prepared={storedName:string;sha:string;mime:string;descriptorEnc:string};
/** عکس را بررسی و رمزنگاری‌شده روی دیسک می‌گذارد؛ خروجی برای create/upsert در Prisma. در صورت خطای دیتابیس discard صدا زده شود. */
export async function prepareFace(photo:Buffer,descriptor:unknown):Promise<{ok:true;prep:Prepared}|{ok:false;error:string}>{
 if(!validDescriptor(descriptor))return{ok:false,error:'چهرهٔ مشخص در عکس ۳×۴ شناسایی نشد؛ عکس روبه‌رو و واضح بارگذاری کنید.'};
 const r=await inspectPhoto(photo);if(!r.ok)return r;
 const scanResult=await scan(photo);
 if(scanResult==='INFECTED')return{ok:false,error:'فایل به بدافزار آلوده تشخیص داده شد.'};
 if(scanResult==='ERROR'||(requiresAntivirus(process.env.NODE_ENV,process.env.REQUIRE_AV)&&scanResult!=='CLEAN'))return{ok:false,error:'اسکن آنتی‌ویروس برای این تصویر کامل نشد؛ بارگذاری در این محیط مجاز نیست.'};
 return{ok:true,prep:{storedName:await saveEncrypted(photo),sha:sha(photo),mime:r.mime,descriptorEnc:encText(JSON.stringify(descriptor))}}}
export const discard=(p:Prepared)=>removeStored(p.storedName);
export const faceData=(p:Prepared,by:string|null)=>({photoStoredName:p.storedName,photoSha256:p.sha,photoMime:p.mime,descriptorEnc:p.descriptorEnc,consentAt:new Date(),enrolledBy:by});

/** ثبت یا جایگزینی چهرهٔ یک کاربر موجود (عکس قبلی از دیسک حذف می‌شود). */
export async function upsertFace(userId:string,p:Prepared,by:string|null){
 const old=await db.faceProfile.findUnique({where:{userId},select:{photoStoredName:true}});
 await db.faceProfile.upsert({where:{userId},create:{userId,...faceData(p,by)},update:{...faceData(p,by),galleryEnc:null}}); // عکس اصلی عوض شد ← الگوهای تطبیقی قبلی بی‌اعتبارند
 if(old&&old.photoStoredName!==p.storedName)await removeStored(old.photoStoredName)}

export async function hasFace(userId:string){return !!(await db.faceProfile.findUnique({where:{userId},select:{id:true}}))}
export async function loadTemplate(userId:string):Promise<number[]|null>{
 const r=await db.faceProfile.findUnique({where:{userId},select:{descriptorEnc:true}});if(!r)return null;
 try{const d=JSON.parse(decText(r.descriptorEnc));return validDescriptor(d)?d:null}catch{return null}}
/** الگوهای تطبیقی (ظاهر تازه) کاربر؛ خالی اگر هنوز نباشد. */
export async function loadGallery(userId:string):Promise<GalleryEntry[]>{
 const r=await db.faceProfile.findUnique({where:{userId},select:{galleryEnc:true}});if(!r?.galleryEnc)return[];
 try{return parseGallery(JSON.parse(decText(r.galleryEnc)))}catch{return[]}}
/** پس از ورود ACCEPT با ریسک کم، یک نمونهٔ تازه (طبق gallery-core) به گالری افزوده/جایگزین می‌شود. الگوی اصلی هرگز تغییر نمی‌کند. */
export async function adaptGallery(userId:string,cand:number[]):Promise<string>{
 const r=await db.faceProfile.findUnique({where:{userId},select:{descriptorEnc:true,galleryEnc:true}});if(!r)return'NO_PROFILE';
 let anchor:unknown=null,g:GalleryEntry[]=[];
 try{anchor=JSON.parse(decText(r.descriptorEnc))}catch{return'BAD_ANCHOR'}
 try{g=r.galleryEnc?parseGallery(JSON.parse(decText(r.galleryEnc))):[]}catch{g=[]}
 const plan=planUpdate(anchor,g,cand,Date.now());if(plan.action==='SKIP')return'SKIP:'+plan.reason;
 await db.faceProfile.update({where:{userId},data:{galleryEnc:encText(JSON.stringify(plan.gallery))}});return plan.action}
export async function loadPhoto(userId:string){
 const r=await db.faceProfile.findUnique({where:{userId},select:{photoStoredName:true,photoMime:true}});if(!r)return null;
 try{return{buf:await readDecrypted(r.photoStoredName),mime:r.photoMime}}catch{return null}}
