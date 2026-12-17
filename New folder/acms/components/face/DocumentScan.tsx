'use client';
import {useEffect,useRef,useState} from 'react';
import {loadFaceApi} from '@/lib/face/client';
import {normalizeImage,scaled,release,looksLikeImage,MAX_FILE_BYTES} from '@/lib/face/image';
import {laplacianVariance,brightnessStats,scanIssues,SCAN_MESSAGES_FA,type ScanIssue} from '@/lib/identity/flow-core';
import {detect,type PhotoValue} from './PhotoField';
import {useI18n} from '@/components/i18n/I18nProvider';

export type ScanValue={file:File;previewUrl:string;descriptor:number[];warnings:ScanIssue[];/** فقط وقتی reference=true: چهرهٔ برش‌خوردهٔ ۳:۴ از روی مدرک */reference?:PhotoValue};
const BLOCKING:ScanIssue[]=['TOO_SMALL','BLURRY','DARK']; // انعکاس نور و روشنیِ زیاد فقط هشدار است؛ آستانه‌ها هنوز با مدارک واقعی کالیبره نشده‌اند.
const HINT:Record<string,string>={
 PASSPORT:'صفحهٔ مشخصات پاسپورت را کامل (همراه دو خط MRZ پایین صفحه) و صاف اسکن کنید.',
 TAZKIRA:'روی تذکره را کامل و صاف اسکن کنید؛ عکس و نوشته‌ها باید خوانا باشد.',
 AMAYESH:'روی کارت آمایش را کامل و صاف اسکن کنید؛ عکس و نوشته‌ها باید خوانا باشد.'};
const area=(d:any)=>d.detection.box.width*d.detection.box.height;

/**
 * اسکن مدرک هویتی: دوربین پشت گوشی یا گالری ← نرمال‌سازی ← بررسی کیفیت (تار/تاریک/ریز/انعکاس) ← پیداکردن عکس چهرهٔ روی مدرک ← بردار ویژگی.
 * اگر reference=true (مسیر غیرافغان)، چهرهٔ مدرک به نسبت ۳:۴ بریده می‌شود و مرجع تأیید زنده می‌شود (همان فرایند عکس ۳×۴).
 * اعتبارسنجی اینجا فقط راهنمای کاربر است؛ تصمیم نهایی در سرور و بررسی کارمند است.
 */
export default function DocumentScan({docType,reference,value,onChange,error}:{docType:string;reference?:boolean;value:ScanValue|null;onChange:(v:ScanValue|null)=>void;error?:string}){
 const {t}=useI18n();const [busy,setBusy]=useState(false);const [err,setErr]=useState('');
 const cam=useRef<HTMLInputElement>(null),gal=useRef<HTMLInputElement>(null);
 useEffect(()=>()=>{if(value?.previewUrl)URL.revokeObjectURL(value.previewUrl)},[value?.previewUrl]);
 async function pick(file:File|undefined){
  setErr('');if(!file)return;
  if(!looksLikeImage(file.name,file.type)){setErr(t('فقط فایل تصویری (JPEG/PNG/WebP) انتخاب کنید.'));return}
  if(file.size>MAX_FILE_BYTES){setErr(t('حجم فایل بسیار زیاد است. عکس کم‌حجم‌تری انتخاب کنید.'));return}
  setBusy(true);let big:HTMLCanvasElement|null=null,small:HTMLCanvasElement|null=null,probe:HTMLCanvasElement|null=null,out:HTMLCanvasElement|null=null;
  try{
   big=await normalizeImage(file,1600);
   // کیفیت روی نسخهٔ کوچک‌شده
   const p=scaled(big,480);probe=p.c===big?null:p.c;const g2=p.c.getContext('2d')!;const px=g2.getImageData(0,0,p.c.width,p.c.height).data;
   const gray=new Uint8Array(p.c.width*p.c.height);for(let i=0,j=0;i<px.length;i+=4,j++)gray[j]=(px[i]*299+px[i+1]*587+px[i+2]*114)/1000;
   const b=brightnessStats(gray);const issues=scanIssues({w:big.width,h:big.height,lap:laplacianVariance(gray,p.c.width,p.c.height),mean:b.mean,glare:b.glare});
   const block=issues.filter(i=>BLOCKING.includes(i));
   if(block.length)throw new Error(block.map(i=>t(SCAN_MESSAGES_FA[i])).join(' '));
   // عکس چهره روی مدرک
   const fa=await loadFaceApi('photo');const s=scaled(big,1000);small=s.c===big?null:s.c;const k=s.k;
   const faces=await detect(fa,s.c,true);
   if(!faces.length)throw new Error(t('عکس چهره روی مدرک پیدا نشد؛ مدرک را کامل، بدون انعکاس و با نور کافی اسکن کنید.'));
   faces.sort((a:any,c:any)=>area(c)-area(a));const f=faces[0];
   if(f.detection.box.height*k<60)throw new Error(t('عکس روی مدرک بسیار کوچک یا ناواضح است؛ نزدیک‌تر اسکن کنید.'));
   const descriptor=Array.from(f.descriptor as Float32Array);
   let ref:PhotoValue|undefined;
   if(reference){
    const bx=f.detection.box.x*k,by=f.detection.box.y*k,bw=f.detection.box.width*k,bh=f.detection.box.height*k;
    let ch=Math.min(big.height,bh/0.5),cw=ch*0.75;if(cw>big.width){cw=big.width;ch=cw/0.75}
    const cx=Math.min(Math.max(bx+bw/2-cw/2,0),big.width-cw),cy=Math.min(Math.max(by+bh/2-ch/2,0),big.height-ch);
    out=document.createElement('canvas');out.width=600;out.height=800;const g=out.getContext('2d')!;g.imageSmoothingQuality='high';g.drawImage(big,cx,cy,cw,ch,0,0,600,800);
    const fin=await detect(fa,out,true);if(fin.length<1)throw new Error(t('چهرهٔ مدرک پس از برش تأیید نشد؛ دوباره اسکن کنید.'));
    fin.sort((a:any,c:any)=>area(c)-area(a));
    ref={dataUrl:out.toDataURL('image/jpeg',0.9),descriptor:Array.from(fin[0].descriptor as Float32Array)}}
   // فایل ارسالی: نسخهٔ نرمال‌شده (جهت درست، حجم کم)
   const blob:Blob=await new Promise((res,rej)=>big!.toBlob(x=>x?res(x):rej(new Error('encode')),'image/jpeg',0.9));
   const jpeg=new File([blob],(docType.toLowerCase()||'document')+'.jpg',{type:'image/jpeg'});
   if(jpeg.size>5*1024*1024)throw new Error(t('حجم فایل بیش از ۵ مگابایت است.'));
   onChange({file:jpeg,previewUrl:URL.createObjectURL(jpeg),descriptor,warnings:issues.filter(i=>!BLOCKING.includes(i)),reference:ref})
  }catch(e:any){onChange(null);const m=String(e?.message||'');
   setErr(/out of memory|webgl|context lost|tensor/i.test(m)?t('حافظهٔ دستگاه برای تحلیل مدرک کافی نیست. برنامه‌های دیگر را ببندید.'):(m||t('پردازش مدرک ناموفق بود.')))}
  finally{release(big,small,probe,out);setBusy(false)}}
 const onFile=(e:React.ChangeEvent<HTMLInputElement>)=>{pick(e.target.files?.[0]);e.target.value=''};
 return <div className="docScan" style={{display:'grid',gap:10}}>
  <small>{t(HINT[docType]||'مدرک را کامل و صاف اسکن کنید.')}</small>
  <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
   <button type="button" className="btn" style={{flex:'1 1 150px'}} disabled={busy} onClick={()=>cam.current?.click()}>📷 {t('اسکن با دوربین')}</button>
   <button type="button" className="btn" style={{flex:'1 1 150px'}} disabled={busy} onClick={()=>gal.current?.click()}>🖼️ {t('انتخاب از گالری')}</button></div>
  <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={onFile}/>
  <input ref={gal} type="file" accept="image/*" hidden onChange={onFile}/>
  {busy&&<p role="status">{t('در حال بررسی کیفیت و عکس چهره…')}</p>}
  {value&&<div style={{border:'1px solid #d8dee8',borderRadius:10,padding:10,display:'grid',gap:8}}>
   <img src={value.previewUrl} alt={t('پیش‌نمایش مدرک')} style={{maxWidth:'100%',maxHeight:260,objectFit:'contain',justifySelf:'center',borderRadius:6}}/>
   <span className="faceOk">✓ {t('مدرک و عکس چهرهٔ آن خوانده شد')}</span>
   {value.warnings.map(w=><small key={w} style={{color:'#a34b24'}}>⚠ {t(SCAN_MESSAGES_FA[w])}</small>)}
   <button type="button" className="btn" onClick={()=>onChange(null)}>{t('حذف و اسکن دوباره')}</button></div>}
  {(err||error)&&<div className="errorBox" role="alert">{err||error}</div>}
 </div>}
