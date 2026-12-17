// آماده‌سازی عکس بارگذاری‌شده در مرورگر: هر فرمت رایج، هر حجم، چرخش EXIF، و کوچک‌سازی پیش از تحلیل (حافظهٔ گوشی‌های ضعیف).
export const fitSize=(w:number,h:number,max:number)=>{const s=Math.min(1,max/Math.max(w,h,1));return{w:Math.max(1,Math.round(w*s)),h:Math.max(1,Math.round(h*s))}};
/** بعضی مدیر فایل‌های اندروید type خالی می‌دهند؛ پسوند هم بررسی می‌شود. */
export const looksLikeImage=(name:string,type:string)=>/^image\//i.test(type)||/\.(jpe?g|png|webp|heic|heif|bmp|gif|avif)$/i.test(name);
export const isHeic=(name:string,type:string)=>/hei[cf]/i.test(type)||/\.(heic|heif)$/i.test(name);
export const MAX_FILE_BYTES=40*1024*1024; // سقف عملی؛ عکس‌های ۱۲–۵۰ مگاپیکسلی گوشی‌ها بدون مشکل کوچک می‌شوند
export const HEIC_HELP='این فرمت (HEIC) در این مرورگر خوانده نشد. عکس را با گزینهٔ «گرفتن عکس با دوربین گوشی» بگیرید، یا در تنظیمات دوربین iPhone گزینهٔ «Most Compatible» را بزنید، یا عکس را به JPEG تبدیل کنید.';

async function decode(file:File):Promise<{src:CanvasImageSource;w:number;h:number;done:()=>void}>{
 if(typeof createImageBitmap==='function'){
  try{const b=await createImageBitmap(file,{imageOrientation:'from-image'} as any);return{src:b,w:b.width,h:b.height,done:()=>b.close?.()}}catch{}
  try{const b=await createImageBitmap(file);return{src:b,w:b.width,h:b.height,done:()=>b.close?.()}}catch{}}
 const url=URL.createObjectURL(file);
 try{const img=await new Promise<HTMLImageElement>((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=()=>no(new Error('decode'));i.src=url});
  return{src:img,w:img.naturalWidth,h:img.naturalHeight,done:()=>URL.revokeObjectURL(url)}}
 catch{URL.revokeObjectURL(url);throw new Error(isHeic(file.name,file.type)?HEIC_HELP:'تصویر خوانده نشد؛ فایل خراب یا فرمت ناشناخته است. عکس JPEG یا PNG انتخاب کنید.')}}

/** تصویر را رمزگشایی، با EXIF درست می‌چرخاند و به حداکثر `max` پیکسل ضلع بلند کوچک می‌کند. */
export async function normalizeImage(file:File,max=1600):Promise<HTMLCanvasElement>{
 const d=await decode(file);
 try{const {w,h}=fitSize(d.w,d.h,max);const c=document.createElement('canvas');c.width=w;c.height=h;
  const g=c.getContext('2d');if(!g)throw new Error('حافظهٔ دستگاه برای پردازش عکس کافی نیست.');
  g.imageSmoothingQuality='high';g.drawImage(d.src,0,0,w,h);return c}
 finally{d.done()}}
export function scaled(src:HTMLCanvasElement,max:number):{c:HTMLCanvasElement;k:number}{
 const {w,h}=fitSize(src.width,src.height,max);if(w===src.width)return{c:src,k:1};
 const c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d')!.drawImage(src,0,0,w,h);return{c,k:src.width/w}}
export const release=(...cs:(HTMLCanvasElement|null|undefined)[])=>cs.forEach(c=>{if(c){c.width=0;c.height=0}});
