// باز کردن دوربین با تلاش‌های تدریجی (محدودیت‌های سخت‌گیر ← ساده)، خطاهای دقیق، و پخش مطمئن ویدئو روی iOS/اندروید.
import {mapMediaError,MEDIA_MSG,MediaFail} from './env';
import {captureAttempts,type Facing} from './quality';
const FATAL=new Set(['DENIED','SECURITY','NO_DEVICE']);
export type CameraOpts={lowEnd?:boolean;facing?:Facing;deviceId?:string};
export async function openCamera(v:HTMLVideoElement,opts:CameraOpts={}):Promise<MediaStream>{
 if(!navigator.mediaDevices?.getUserMedia)throw new MediaFail('SECURITY',MEDIA_MSG.SECURITY.cam);
 let last:MediaFail|null=null;let stream:MediaStream|null=null;
 for(const c of captureAttempts(opts)){
  try{stream=await navigator.mediaDevices.getUserMedia(c);break}
  catch(e:any){const k=mapMediaError(e?.name);last=new MediaFail(k,MEDIA_MSG[k].cam);if(FATAL.has(k))throw last}}
 if(!stream)throw last??new MediaFail('UNKNOWN',MEDIA_MSG.UNKNOWN.cam);
 v.muted=true;v.playsInline=true;v.setAttribute('playsinline','true');v.setAttribute('webkit-playsinline','true');v.srcObject=stream;
 try{
  if(v.readyState<1)await new Promise<void>((ok,no)=>{const t=setTimeout(()=>no(new Error('timeout')),8000);v.onloadedmetadata=()=>{clearTimeout(t);ok()}});
  await v.play()}
 catch{stream.getTracks().forEach(t=>t.stop());throw new MediaFail('BUSY',MEDIA_MSG.BUSY.cam)}
 return stream}

/** همهٔ ترک‌ها را می‌بندد و ویدئو را رها می‌کند (چراغ دوربین خاموش می‌شود). */
export function stopStream(stream:MediaStream|null|undefined,v?:HTMLVideoElement|null){
 stream?.getTracks().forEach(t=>t.stop());if(v){try{v.pause()}catch{}v.srcObject=null}}
/** دوربین و مدل چهره هم‌زمان بارگذاری می‌شوند؛ اگر یکی شکست خورد و دوربین باز شده بود، بسته می‌شود (پیش‌تر Promise.all جریان را نشت می‌داد). */
export async function settleOpen<S extends {getTracks():{stop():void}[]},F>(open:Promise<S>,load:Promise<F>):Promise<[F,S]>{
 const [o,l]=await Promise.allSettled([open,load]);
 if(o.status==='rejected')throw o.reason;
 if(l.status==='rejected'){o.value.getTracks().forEach(t=>t.stop());throw l.reason}
 return[l.value,o.value]}
