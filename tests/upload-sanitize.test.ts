import test from 'node:test';
import assert from 'node:assert/strict';
import {sanitizeImage} from '../lib/upload-sanitize';
import {validateUpload} from '../lib/upload-policy-core';
// این آزمون به بستهٔ sharp نیاز دارد (وابستگی پروژه)؛ بدون آن SKIP می‌شود و نتیجه‌ی «موفق» جعل نمی‌شود.
let sharp:any=null;try{sharp=require('sharp')}catch{}
const canImport=async()=>{try{await import('sharp');return true}catch{return false}};
const t=(name:string,fn:()=>Promise<void>)=>test(name,async ctx=>{if(!sharp||!(await canImport())){ctx.skip('sharp در این محیط قابل بارگذاری نیست (npm install لازم است)');return}await fn()});
const make=async(w:number,h:number,fmt:'jpeg'|'png')=>sharp({create:{width:w,height:h,channels:3,background:{r:120,g:90,b:60}}})[fmt]().toBuffer() as Promise<Buffer>;

t('تصویر واقعی JPEG/PNG: بازکدگذاری و معتبر می‌ماند',async()=>{
 for(const f of ['jpeg','png'] as const){const src=await make(300,200,f);const out=await sanitizeImage(src,f==='jpeg'?'image/jpeg':'image/png');
  assert.ok(out);const m=await sharp(out).metadata();assert.equal(m.width,300);assert.equal(m.format,f)}});
t('polyglot: بایت‌های اضافهٔ پس از تصویر (PHP/اسکریپت) در خروجی نیست',async()=>{
 const payload=Buffer.from('<?php system($_GET["c"]);?>');const src=Buffer.concat([await make(120,120,'jpeg'),payload]);
 assert.ok(src.includes(payload));
 const out=await sanitizeImage(src,'image/jpeg');assert.ok(out);assert.ok(!out!.includes(payload));assert.ok(!out!.includes('<?php'))});
t('EXIF/متادیتا (مثلاً GPS/توضیح) حذف می‌شود',async()=>{
 const src=await sharp({create:{width:100,height:100,channels:3,background:'#888'}}).jpeg().withMetadata({exif:{IFD0:{ImageDescription:'SECRET-LOCATION-NOTE'}}}).toBuffer();
 assert.ok(src.includes('SECRET-LOCATION-NOTE'));
 const out=await sanitizeImage(src,'image/jpeg');assert.ok(out);assert.ok(!out!.includes('SECRET-LOCATION-NOTE'))});
t('تصویر خراب/کوتاه‌شده و بمب پیکسلی رد می‌شود (null)',async()=>{
 const good=await make(400,400,'png');
 assert.ok(await sanitizeImage(good,'image/png'),'کنترل مثبت: تصویر سالم باید پذیرفته شود تا null بودن بقیه به‌خاطر خطای بارگذاری نباشد');
 assert.equal(await sanitizeImage(good.subarray(0,Math.floor(good.length/2)),'image/png'),null);
 const huge=await sharp({create:{width:9000,height:9000,channels:3,background:'#000'}}).png({compressionLevel:9}).toBuffer(); // 81M پیکسل > سقف ۴۰M
 assert.equal(await sanitizeImage(huge,'image/png'),null)});
t('مسیر کامل: PNG واقعی با نام .jpg رد، با نام درست پذیرفته می‌شود',async()=>{
 const png=await make(64,64,'png');
 assert.equal(validateUpload({bytes:png,declaredMime:'image/png',fileName:'id.jpg'}).ok,false);
 assert.equal(validateUpload({bytes:png,declaredMime:'image/png',fileName:'id.png'}).ok,true)});
