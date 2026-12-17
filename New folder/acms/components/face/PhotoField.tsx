'use client';
import {useState} from 'react';
import {loadFaceApi} from '@/lib/face/client';
import {normalizeImage,scaled,release,looksLikeImage,MAX_FILE_BYTES} from '@/lib/face/image';
import {yawRatio,type Pt} from '@/lib/face/liveness';import {useI18n} from '@/components/i18n/I18nProvider';

export type PhotoValue={dataUrl:string;descriptor:number[]};
const W=600,H=800; // خروجی دقیقاً ۳:۴
const DETECT_MAX=640; // تشخیص روی نسخهٔ کوچک (سریع و کم‌مصرف برای گوشی)

/** عکس ۳×۴: هر عکس (گالری یا دوربین گوشی، هر حجم/فرمت رایج) → نرمال‌سازی (EXIF، کوچک‌سازی) → تشخیص یک چهرهٔ روبه‌رو → برش ۳:۴ → بردار ویژگی. */
export async function detect(fa:any,cv:HTMLCanvasElement,desc:boolean){
 const run=async(o:any)=>{let q=fa.detectAllFaces(cv,o).withFaceLandmarks();if(desc)q=q.withFaceDescriptors();return q};
 let r=await run(new fa.SsdMobilenetv1Options({minConfidence:0.5}));
 if(!r.length)r=await run(new fa.TinyFaceDetectorOptions({inputSize:416,scoreThreshold:0.4})); // پشتیبان: برای چهره‌های کوچک/نور کم
 return r}
export default function PhotoField({value,onChange,error}:{value:PhotoValue|null;onChange:(v:PhotoValue|null)=>void;error?:string}){
 const {t}=useI18n();const [busy,setBusy]=useState(false);const [err,setErr]=useState('');
 async function pick(file:File|undefined){
  setErr('');if(!file)return;
  if(!looksLikeImage(file.name,file.type)){setErr(t('فقط فایل تصویری (JPEG/PNG/WebP) انتخاب کنید.'));return}
  if(file.size>MAX_FILE_BYTES){setErr(t('حجم فایل بسیار زیاد است. عکس کم‌حجم‌تری انتخاب کنید.'));return}
  setBusy(true);let big:HTMLCanvasElement|null=null,small:HTMLCanvasElement|null=null,out:HTMLCanvasElement|null=null;
  try{
   big=await normalizeImage(file,1600);
   const fa=await loadFaceApi('photo');
   const s=scaled(big,DETECT_MAX);small=s.c===big?null:s.c;const k=s.k;
   const all=await detect(fa,s.c,false);
   if(all.length===0)throw new Error(t('چهره‌ای در عکس پیدا نشد. عکس روبه‌رو، واضح و با نور کافی بگیرید.'));
   const area=(d:any)=>d.detection.box.width*d.detection.box.height;all.sort((a:any,b:any)=>area(b)-area(a));
   if(all.length>1&&area(all[1])>0.35*area(all[0]))throw new Error(t('در عکس ۳×۴ فقط یک نفر باید باشد.'));
   const pts:Pt[]=all[0].landmarks.positions,yaw=yawRatio(pts);
   if(yaw<0.38||yaw>0.62)throw new Error(t('چهره باید روبه‌رو باشد (بدون چرخش سر).'));
   const b=all[0].detection.box,bx=b.x*k,by=b.y*k,bw=b.width*k,bh=b.height*k;
   let ch=Math.min(big.height,Math.max(bh/0.5,0)),cw=ch*0.75;
   if(cw>big.width){cw=big.width;ch=cw/0.75}
   const cx=Math.min(Math.max(bx+bw/2-cw/2,0),big.width-cw),cy=Math.min(Math.max(by+bh/2-ch/2,0),big.height-ch);
   if(cw<300||ch<400)throw new Error(t('وضوح عکس کم است. عکسی با کیفیت‌تر یا نزدیک‌تر به چهره بارگذاری کنید.'));
   out=document.createElement('canvas');out.width=W;out.height=H;const g=out.getContext('2d')!;g.imageSmoothingQuality='high';g.drawImage(big,cx,cy,cw,ch,0,0,W,H);
   const fin=await detect(fa,out,true);
   if(fin.length<1)throw new Error(t('پس از برش، چهره تأیید نشد؛ عکس دیگری انتخاب کنید.'));
   fin.sort((a:any,b:any)=>area(b)-area(a));
   if(fin.length>1&&area(fin[1])>0.35*area(fin[0]))throw new Error(t('در عکس ۳×۴ فقط یک نفر باید باشد.'));
   const fh=fin[0].detection.box.height/H;if(fh<0.28||fh>0.8)throw new Error(fh<0.28?t('چهره در عکس خیلی کوچک است؛ نزدیک‌تر عکس بگیرید.'):t('چهره در عکس خیلی بزرگ است؛ کمی دورتر عکس بگیرید.'));
   onChange({dataUrl:out.toDataURL('image/jpeg',0.9),descriptor:Array.from(fin[0].descriptor as Float32Array)});
  }catch(e:any){onChange(null);
   const m=String(e?.message||'');
   setErr(/out of memory|webgl|context lost|tensor/i.test(m)?t('حافظهٔ دستگاه برای تحلیل عکس کافی نیست. برنامه‌های دیگر را ببندید یا از دستگاه دیگری استفاده کنید.'):(m||t('پردازش عکس ناموفق بود.')))}
  finally{release(big,small,out);setBusy(false)}}
 const onFile=(e:React.ChangeEvent<HTMLInputElement>)=>{pick(e.target.files?.[0]);e.target.value=''};
 return <div className="photoField">
  <div className="photoBox">{value?<img src={value.dataUrl} alt={t('پیش‌نمایش عکس ۳×۴')}/>:<span>{busy?t('در حال تحلیل چهره…'):t('۳×۴')}</span>}</div>
  <div className="photoSide" style={{display:'flex',flexWrap:'wrap',gap:8,alignItems:'center'}}>
   {/* انتخاب از گالری: بدون محدودیت نوع/حجم (همهٔ فرمت‌های تصویری) */}
   <label className="btn">{value?t('تعویض عکس'):t('انتخاب عکس ۳×۴ *')}<input type="file" accept="image/*" hidden disabled={busy} onChange={onFile}/></label>
   {/* دوربین بومی گوشی: به HTTPS/getUserMedia/مرورگر داخلی پیام‌رسان وابسته نیست */}
   <label className="btn">{t('گرفتن عکس با دوربین گوشی')}<input type="file" accept="image/*" capture="user" hidden disabled={busy} onChange={onFile}/></label>
   {value&&<button type="button" className="btn" onClick={()=>onChange(null)}>{t('حذف')}</button>}
   <small style={{flexBasis:'100%'}}>{t('روبه‌رو، پس‌زمینهٔ ساده، بدون عینک تیره/ماسک؛ فقط یک نفر. هر حجمی پذیرفته می‌شود؛ سامانه خودکار کوچک و به نسبت ۳:۴ برش می‌دهد.')}</small>
   {(err||error)&&<div className="errorBox" style={{flexBasis:'100%'}}>{err||error}</div>}</div></div>}
