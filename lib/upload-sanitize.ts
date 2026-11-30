// بازکدگذاری تصویر آپلودی با sharp: حذف EXIF/متادیتا و هر بایت اضافه پس از پایان تصویر (polyglot)، چرخش طبق EXIF،
// و سقف ابعاد/پیکسل (ضدّ decompression bomb). خروجی همیشه JPEG/PNG سالم است؛ در خطا null (fail-closed).
import {UPLOAD_LIMITS} from './upload-policy-core';
/** اگر خود sharp بارگذاری نشود، خطای صریح SHARP_UNAVAILABLE پرتاب می‌شود (نه «تصویر نامعتبر»)؛ مسیر آپلود آن را 503 می‌کند. */
export async function sanitizeImage(bytes:Buffer,mime:'image/jpeg'|'image/png'):Promise<Buffer|null>{
 let sharp:any;
 try{sharp=(await import('sharp')).default}catch{throw new Error('SHARP_UNAVAILABLE')}
 try{
  const base=sharp(bytes,{limitInputPixels:UPLOAD_LIMITS.maxImagePixels,failOn:'error'});
  const m=await base.metadata();const w=m.width||0,h=m.height||0;
  if(!w||!h||w>UPLOAD_LIMITS.maxImageSide||h>UPLOAD_LIMITS.maxImageSide||w*h>UPLOAD_LIMITS.maxImagePixels)return null;
  const pipe=sharp(bytes,{limitInputPixels:UPLOAD_LIMITS.maxImagePixels,failOn:'error'}).rotate();
  const out=mime==='image/png'?await pipe.png().toBuffer():await pipe.jpeg({quality:92}).toBuffer();
  return out.length>0?out:null;
 }catch{return null}}
