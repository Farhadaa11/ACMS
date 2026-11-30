// بارگذاری face-api (IIFE) و مدل‌ها از /vendor/face-api؛ فایل‌ها با scripts/setup-face-assets.mjs از بستهٔ npm کپی می‌شوند (بدون CDN).
export const FACE_BASE='/vendor/face-api';
let script:Promise<any>|null=null;
export type FaceKind='live'|'photo';
const withTimeout=<T,>(p:Promise<T>,ms:number,msg:string)=>new Promise<T>((ok,no)=>{const t=setTimeout(()=>no(new Error(msg)),ms);p.then(v=>{clearTimeout(t);ok(v)},e=>{clearTimeout(t);no(e)})});
function loadScript():Promise<any>{
 if(typeof window==='undefined')return Promise.reject(new Error('client only'));
 if((window as any).faceapi)return Promise.resolve((window as any).faceapi);
 if(script)return script;
 script=new Promise((res,rej)=>{const fail=(m:string)=>{script=null;rej(new Error(m))};
  const sc=document.createElement('script');sc.src=FACE_BASE+'/face-api.js';sc.async=true;
  sc.onload=()=>(window as any).faceapi?res((window as any).faceapi):fail('face-api بارگذاری نشد.');
  sc.onerror=()=>fail('بارگذاری ماژول چهره ناموفق بود؛ اتصال اینترنت را بررسی کنید و دوباره تلاش کنید.');document.head.appendChild(sc)});
 return script}
/** فقط مدل‌های لازم هر کاربرد بارگذاری می‌شود (live ≈ ۳ مدل سبک؛ photo شامل SSD سنگین‌تر). مدل‌های بارگذاری‌شده دوباره دانلود نمی‌شوند؛ شکست قابل تکرار است. */
export async function loadFaceApi(kind:FaceKind='live'):Promise<any>{
 const f=await withTimeout(loadScript(),45_000,'بارگذاری ماژول چهره بیش از حد طول کشید؛ اتصال اینترنت را بررسی کنید.');
 const b=FACE_BASE+'/models';
 const need=[f.nets.tinyFaceDetector,f.nets.faceLandmark68Net,f.nets.faceRecognitionNet,...(kind==='photo'?[f.nets.ssdMobilenetv1]:[])].filter((n:any)=>!n.isLoaded);
 if(need.length){
  try{await withTimeout(Promise.all(need.map((n:any)=>n.loadFromUri(b))),90_000,'timeout')}
  catch{throw new Error('مدل‌های چهره بارگذاری نشدند؛ اتصال اینترنت را بررسی کنید و دوباره تلاش کنید.')}}
 // پشتیبان: اگر WebGL گوشی ناپایدار بود به CPU برگرد (کندتر ولی کار می‌کند).
 try{if(f.tf?.getBackend?.()!=='webgl'&&f.tf?.getBackend?.()!=='cpu'){if(!(await f.tf.setBackend('webgl')))await f.tf.setBackend('cpu')}await f.tf?.ready?.()}catch{try{await f.tf.setBackend('cpu')}catch{}}
 return f}

// ───────── نمونه‌برداری فریم برای تحلیل حرکت و ضدجعل (فقط مرورگر) ─────────
import {yawRatio,pitchRatio,rollDeg,mouthAspect,FRAME_KEYS,type Frame,type Pt} from './liveness';
export {FRAME_KEYS};
const GW=64,GH=48;
export type Tick={faces:0|1|2;frame?:Frame;pts?:Pt[]};
/** از ویدئوی زنده یک نمونه می‌گیرد: نقاط چهره + ویژگی‌های تصویر (روشنایی، وضوح، اختلاف با فریم قبل در چهره/پس‌زمینه). ویدئو هرگز ارسال نمی‌شود. */
export class FrameSampler{
 private cv=document.createElement('canvas');private prev:Uint8ClampedArray|null=null;private t0=performance.now();
 constructor(private v:HTMLVideoElement,private fa:any){this.cv.width=GW;this.cv.height=GH}
 reset(){this.prev=null;this.t0=performance.now()}
 now(){return Math.round(performance.now()-this.t0)}
 async tick():Promise<Tick>{
  /* ۲۲۴ به‌جای ۳۲۰: ≈۲ برابر سریع‌تر؛ نرخ فریم بیشتر یعنی حرکت سر دقیق‌تر دیده می‌شود. چهره دست‌کم ۲۲٪ عرض تصویر است پس دقت کافی است. scoreThreshold پایین‌تر: چرخش سر امتیاز آشکارساز را کم می‌کند. */
  const opt=new this.fa.TinyFaceDetectorOptions({inputSize:224,scoreThreshold:0.4});
  const all=await this.fa.detectAllFaces(this.v,opt).withFaceLandmarks();const t=this.now();
  if(all.length===0)return{faces:0};if(all.length>1)return{faces:2};
  const ctx=this.cv.getContext('2d',{willReadFrequently:true})!;ctx.drawImage(this.v,0,0,GW,GH);const px=ctx.getImageData(0,0,GW,GH).data;
  const g=new Uint8ClampedArray(GW*GH);let sum=0;for(let i=0;i<g.length;i++){g[i]=(px[i*4]*0.299+px[i*4+1]*0.587+px[i*4+2]*0.114);sum+=g[i]}
  const d=all[0],b=d.detection.box,vw=this.v.videoWidth,vh=this.v.videoHeight;
  const x0=Math.max(0,Math.floor(b.x/vw*GW)),x1=Math.min(GW,Math.ceil((b.x+b.width)/vw*GW)),y0=Math.max(0,Math.floor(b.y/vh*GH)),y1=Math.min(GH,Math.ceil((b.y+b.height)/vh*GH));
  let fd=0,fn=0,bd=0,bn=0,sh=0,sn=0;
  for(let y=0;y<GH;y++)for(let x=0;x<GW;x++){const i=y*GW+x,inF=x>=x0&&x<x1&&y>=y0&&y<y1;
   if(this.prev){const df=Math.abs(g[i]-this.prev[i]);if(inF){fd+=df;fn++}else{bd+=df;bn++}}
   if(inF&&x+1<x1&&y+1<y1){sh+=Math.abs(g[i]-g[i+1])+Math.abs(g[i]-g[i+GW]);sn++}}
  const diff=this.prev?(fd+bd)/Math.max(1,fn+bn):9,fc=fn?fd/fn:0,bg=bn?bd/bn:0;this.prev=g;
  const pts:Pt[]=d.landmarks.positions;
  return{faces:1,pts,frame:{t,yaw:yawRatio(pts),pitch:pitchRatio(pts),roll:rollDeg(pts),w:b.width/vw,mar:mouthAspect(pts),lum:sum/g.length,sharp:sn?sh/(2*sn):0,diff,bg,fc}}}
 async describe():Promise<number[]|null>{
  const opt=new this.fa.TinyFaceDetectorOptions({inputSize:320,scoreThreshold:0.5});
  const one=await this.fa.detectSingleFace(this.v,opt).withFaceLandmarks().withFaceDescriptor();return one?Array.from(one.descriptor as Float32Array):null}}
export function cameraInfo(stream:MediaStream){
 const tr=stream.getVideoTracks()[0];const s:any=tr?.getSettings?.()??{};
 return{label:tr?.label??'',width:s.width,height:s.height,frameRate:s.frameRate,webdriver:!!(navigator as any).webdriver,deviceKind:'videoinput'}}
