'use client';
// Stage 49 — بازطراحی کامل پنل فرم رسمی برای متقاضی (فقط رابط؛ API و اعتبارسنجی سرور بدون تغییر).
// مراحل: عکس ۴×۵ ← امضا ← جدول‌ها ← تولید و پیش‌نمایش. هر مرحله وضعیت زنده، راهنما و پیام موفقیت/خطا دارد.
import {useCallback,useEffect,useRef,useState} from 'react';

const MSG:Record<string,string>={PHOTO_MISSING:'عکس تأییدنشده است',SIGNATURE_MISSING:'امضا ثبت نشده است',SIGNATURE_STALE:'اطلاعات بعد از امضا تغییر کرده؛ دوباره امضا کنید',FORM_NOT_GENERATED:'فرم هنوز تولید نشده است'};
const LANG:Record<string,string>={dari:'دری',english:'English',pashto:'پښتو'};
const ASPECT=0.8;
type Notice={t:'ok'|'err';m:string}|null;
async function post(b:any){const x=await fetch('/api/requests/official',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)});const j=await x.json().catch(()=>({}));return{ok:x.ok,j}}

const CSS=`
.ofp{--bg:#fff;--bg2:#f5f7fb;--bd:#d9dfec;--tx:#0f1b3d;--mut:#5b6785;--pri:#1f3a8a;--pri2:#c8962e;--ok:#0e8f5b;--okbg:#e6f6ee;--er:#b42318;--erbg:#fdecea;--wr:#9a6700;--wrbg:#fff4d6;
 direction:rtl;font-family:inherit;color:var(--tx);background:var(--bg);border:1px solid var(--bd);border-radius:20px;overflow:hidden;box-shadow:0 10px 30px -12px rgba(15,27,61,.25);margin-bottom:24px}
@media(prefers-color-scheme:dark){.ofp{--bg:#101728;--bg2:#17203a;--bd:#2a3556;--tx:#eef2ff;--mut:#9aa6c7;--pri:#8fb0ff;--pri2:#e0b455;--ok:#4fd19a;--okbg:#0f2c22;--er:#ff8f85;--erbg:#3a1815;--wr:#f1c35a;--wrbg:#33280c}}
.ofp *{box-sizing:border-box}
.ofp-head{padding:20px 22px;background:linear-gradient(135deg,#14275f,#1f3a8a 60%,#2d52b8);color:#fff;position:relative}
.ofp-head:after{content:"";position:absolute;inset-inline:0;bottom:0;height:3px;background:linear-gradient(90deg,#c8962e,#f0d58a,#c8962e)}
.ofp-head h3{margin:0 0 4px;font-size:1.15rem;font-weight:800}
.ofp-head p{margin:0;opacity:.85;font-size:.85rem}
.ofp-prog{display:flex;align-items:center;gap:10px;margin-top:14px}
.ofp-bar{flex:1;height:8px;border-radius:99px;background:rgba(255,255,255,.2);overflow:hidden}
.ofp-bar i{display:block;height:100%;background:linear-gradient(90deg,#f0d58a,#fff);border-radius:99px;transition:width .5s}
.ofp-prog b{font-size:.85rem;min-width:44px;text-align:left;direction:ltr}
.ofp-steps{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:6px;padding:14px 16px 0;overflow-x:auto}
.ofp-st{display:flex;flex-direction:column;align-items:center;gap:6px;padding:10px 6px;border-radius:14px;border:1px solid transparent;background:transparent;color:var(--mut);cursor:pointer;font:inherit;font-size:.78rem;min-width:76px;transition:.2s}
.ofp-st:hover{background:var(--bg2)}
.ofp-st[aria-current=true]{background:var(--bg2);border-color:var(--pri);color:var(--tx)}
.ofp-dot{width:34px;height:34px;border-radius:50%;display:grid;place-items:center;font-weight:800;background:var(--bg2);border:2px solid var(--bd);color:var(--mut)}
.ofp-st.done .ofp-dot{background:var(--ok);border-color:var(--ok);color:#fff}
.ofp-st.warn .ofp-dot{background:var(--wrbg);border-color:var(--wr);color:var(--wr)}
.ofp-body{padding:18px 22px 22px;display:grid;gap:16px}
.ofp-card{border:1px solid var(--bd);border-radius:16px;padding:16px;background:var(--bg)}
.ofp-card h4{margin:0 0 4px;font-size:1rem}
.ofp-hint{margin:0 0 12px;color:var(--mut);font-size:.84rem;line-height:1.7}
.ofp-chip{display:inline-flex;align-items:center;gap:6px;padding:3px 10px;border-radius:99px;font-size:.75rem;font-weight:700;margin-inline-start:8px}
.ofp-chip.ok{background:var(--okbg);color:var(--ok)}.ofp-chip.wr{background:var(--wrbg);color:var(--wr)}.ofp-chip.no{background:var(--bg2);color:var(--mut)}
.ofp-note{display:flex;gap:10px;align-items:flex-start;padding:12px 14px;border-radius:12px;font-size:.88rem;line-height:1.7;animation:ofpin .25s}
.ofp-note.ok{background:var(--okbg);color:var(--ok)}.ofp-note.err{background:var(--erbg);color:var(--er)}.ofp-note.wr{background:var(--wrbg);color:var(--wr)}
@keyframes ofpin{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}
.ofp-photo{display:flex;gap:20px;flex-wrap:wrap;align-items:flex-start}
.ofp-frame{position:relative;width:200px;aspect-ratio:4/5;border-radius:14px;overflow:hidden;border:2px solid var(--pri);background:#0b1020;touch-action:none;cursor:grab;box-shadow:0 8px 20px -10px rgba(0,0,0,.5)}
.ofp-frame:active{cursor:grabbing}
.ofp-frame canvas{width:100%;height:100%;display:block}
.ofp-guide{position:absolute;inset:0;pointer-events:none}
.ofp-guide:before{content:"";position:absolute;left:50%;top:48%;width:56%;height:62%;transform:translate(-50%,-50%);border:2px dashed rgba(255,255,255,.75);border-radius:50%}
.ofp-guide:after{content:"4×5 cm";position:absolute;bottom:6px;inset-inline:0;text-align:center;color:#fff;font-size:.7rem;text-shadow:0 1px 3px #000;direction:ltr}
.ofp-ctl{flex:1;min-width:220px;display:grid;gap:12px}
.ofp-ctl label{display:grid;gap:4px;font-size:.82rem;color:var(--mut)}
.ofp input[type=range]{width:100%;accent-color:var(--pri)}
.ofp-btn{font:inherit;font-weight:700;border-radius:12px;padding:10px 18px;border:1px solid var(--bd);background:var(--bg2);color:var(--tx);cursor:pointer;transition:.15s}
.ofp-btn:hover:not(:disabled){transform:translateY(-1px);border-color:var(--pri)}
.ofp-btn:disabled{opacity:.45;cursor:not-allowed}
.ofp-btn.pri{background:linear-gradient(135deg,#1f3a8a,#2d52b8);border-color:transparent;color:#fff;box-shadow:0 6px 16px -6px rgba(31,58,138,.7)}
.ofp-btn.gold{background:linear-gradient(135deg,#c8962e,#e6bc5a);border-color:transparent;color:#2a1d00}
.ofp-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.ofp-sign{position:relative;border:2px dashed var(--bd);border-radius:14px;background:#fff;max-width:480px}
.ofp-sign canvas{width:100%;display:block;aspect-ratio:400/160;touch-action:none;cursor:crosshair}
.ofp-sign:before{content:"";position:absolute;inset-inline:7%;bottom:30%;border-bottom:1px solid #c9d1e6;pointer-events:none}
.ofp-sign span{position:absolute;top:8px;inset-inline-start:12px;font-size:.72rem;color:#8a94b3;pointer-events:none}
.ofp-check{display:flex;gap:8px;align-items:center;font-size:.88rem;cursor:pointer}
.ofp-check input{width:18px;height:18px;accent-color:var(--pri)}
.ofp-tbl{display:grid;gap:8px;margin:8px 0}
.ofp-tr{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr)) auto;gap:6px;padding:10px;border:1px solid var(--bd);border-radius:12px;background:var(--bg2)}
.ofp-tr input{font:inherit;padding:9px 10px;border-radius:9px;border:1px solid var(--bd);background:var(--bg);color:var(--tx);min-width:0}
.ofp-tr input:focus{outline:2px solid var(--pri);outline-offset:0}
.ofp-x{border:0;background:transparent;color:var(--er);cursor:pointer;font-size:1.1rem;padding:0 8px}
.ofp-lang{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}
.ofp-lang a{display:flex;flex-direction:column;gap:2px;padding:14px;border-radius:14px;text-decoration:none;color:var(--tx);border:1px solid var(--bd);background:var(--bg2);transition:.15s}
.ofp-lang a:hover{border-color:var(--pri2);transform:translateY(-2px)}
.ofp-lang b{font-size:1rem}.ofp-lang small{color:var(--mut)}
.ofp-sk{height:120px;border-radius:16px;background:linear-gradient(90deg,var(--bg2),var(--bd),var(--bg2));background-size:200% 100%;animation:ofpsk 1.2s infinite}
@keyframes ofpsk{to{background-position:-200% 0}}
@media(max-width:560px){.ofp-head,.ofp-body{padding-inline:14px}.ofp-frame{width:100%;max-width:240px}}
@media(prefers-reduced-motion:reduce){.ofp *{animation:none!important;transition:none!important}}
`;

function Note({n}:{n:Notice}){return n?<div className={'ofp-note '+n.t} role={n.t==='err'?'alert':'status'}><span aria-hidden>{n.t==='ok'?'✓':'!'}</span><span>{n.m}</span></div>:null}
function Chip({k,children}:{k:'ok'|'wr'|'no';children:React.ReactNode}){return <span className={'ofp-chip '+k}>{children}</span>}

function PhotoBox({requestId,docId,onDone,setN}:{requestId:string;docId:string;onDone:()=>void;setN:(n:Notice)=>void}){
 const cv=useRef<HTMLCanvasElement>(null);const img=useRef<HTMLImageElement|null>(null);const drag=useRef<{x:number;y:number;px:number;py:number}|null>(null);
 const [z,setZ]=useState(1);const [px,setPx]=useState(0.5);const [py,setPy]=useState(0.5);const [ready,setReady]=useState(false);const [busy,setBusy]=useState(false);
 const crop=useCallback(()=>{const i=img.current;if(!i)return null;const W=i.naturalWidth,H=i.naturalHeight;let bw=1,bh=1;if(W/H>ASPECT)bw=(H*ASPECT)/W;else bh=(W/ASPECT)/H;const w=bw/z,h=bh/z;return{x:(1-w)*px,y:(1-h)*py,w,h}},[z,px,py]);
 useEffect(()=>{const i=new Image();i.onload=()=>{img.current=i;setReady(true)};i.onerror=()=>setN({t:'err',m:'عکس بارگذاری‌شده نمایش داده نشد.'});i.src='/api/documents/'+docId+'?view=1'},[docId,setN]);
 useEffect(()=>{const c=crop(),i=img.current,k=cv.current;if(!c||!i||!k)return;const ctx=k.getContext('2d')!;ctx.clearRect(0,0,k.width,k.height);ctx.drawImage(i,c.x*i.naturalWidth,c.y*i.naturalHeight,c.w*i.naturalWidth,c.h*i.naturalHeight,0,0,k.width,k.height)},[crop,ready]);
 const clamp=(v:number)=>Math.min(1,Math.max(0,v));
 const down=(e:React.PointerEvent)=>{(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);drag.current={x:e.clientX,y:e.clientY,px,py}};
 const move=(e:React.PointerEvent)=>{const d=drag.current;if(!d)return;const r=(e.currentTarget as HTMLElement).getBoundingClientRect();setPx(clamp(d.px-(e.clientX-d.x)/r.width*1.2));setPy(clamp(d.py-(e.clientY-d.y)/r.height*1.2))};
 async function confirm(){const c=crop();if(!c||busy)return;setBusy(true);const r=await post({action:'photo',requestId,documentId:docId,crop:c,confirm:true});setBusy(false);setN(r.ok?{t:'ok',m:'عکس تأیید شد و در کادر ۴×۵ فرم قرار می‌گیرد.'}:{t:'err',m:r.j.error||'ثبت نشد'});if(r.ok)onDone()}
 return <div className="ofp-photo">
  <div className="ofp-frame" onPointerDown={down} onPointerMove={move} onPointerUp={()=>{drag.current=null}} onPointerCancel={()=>{drag.current=null}} aria-label="پیش‌نمایش عکس؛ برای جابه‌جایی بکشید">
   <canvas ref={cv} width={472} height={591}/><div className="ofp-guide"/></div>
  <div className="ofp-ctl">
   <p className="ofp-hint" style={{margin:0}}>تصویر را بکشید یا با لغزنده‌ها تنظیم کنید. صورت باید داخل بیضی و وسط کادر باشد؛ تصویر کشیده نمی‌شود.</p>
   <label>بزرگ‌نمایی<input type="range" min={1} max={3} step={0.05} value={z} onChange={e=>setZ(+e.target.value)}/></label>
   <label>چپ / راست<input type="range" min={0} max={1} step={0.01} value={px} onChange={e=>setPx(+e.target.value)}/></label>
   <label>بالا / پایین<input type="range" min={0} max={1} step={0.01} value={py} onChange={e=>setPy(+e.target.value)}/></label>
   <div className="ofp-row"><button type="button" className="ofp-btn" onClick={()=>{setZ(1);setPx(.5);setPy(.5)}}>بازنشانی</button>
    <button type="button" className="ofp-btn pri" onClick={confirm} disabled={!ready||busy}>{busy?'در حال ثبت…':'تأیید این عکس'}</button></div>
  </div></div>}

function SignPad({requestId,onDone,setN}:{requestId:string;onDone:()=>void;setN:(n:Notice)=>void}){
 const cv=useRef<HTMLCanvasElement>(null);const strokes=useRef<[number,number][][]>([]);const cur=useRef<[number,number][]|null>(null);const [ok,setOk]=useState(false);const [n,setCount]=useState(0);const [busy,setBusy]=useState(false);
 const pt=(e:React.PointerEvent):[number,number]=>{const r=cv.current!.getBoundingClientRect();return[(e.clientX-r.left)*400/r.width,(e.clientY-r.top)*160/r.height]};
 const draw=()=>{const k=cv.current!;const c=k.getContext('2d')!;c.clearRect(0,0,400,160);c.strokeStyle='#0b1f4d';c.lineWidth=2.2;c.lineCap='round';c.lineJoin='round';for(const s of strokes.current){c.beginPath();s.forEach((p,i)=>i?c.lineTo(p[0],p[1]):c.moveTo(p[0],p[1]));if(s.length===1)c.lineTo(s[0][0]+0.1,s[0][1]);c.stroke()}};
 const down=(e:React.PointerEvent)=>{e.preventDefault();cv.current!.setPointerCapture(e.pointerId);cur.current=[pt(e)];strokes.current.push(cur.current);setCount(strokes.current.reduce((a,s)=>a+s.length,0));draw()};
 const move=(e:React.PointerEvent)=>{if(!cur.current||cur.current.length>=600)return;cur.current.push(pt(e));setCount(x=>x+1);draw()};
 const up=()=>{cur.current=null};
 const clear=()=>{strokes.current=[];setCount(0);setOk(false);draw()};
 async function save(){if(busy)return;setBusy(true);const r=await post({action:'sign',requestId,strokes:strokes.current,confirm:ok});setBusy(false);setN(r.ok?{t:'ok',m:'امضا با زمان ثبت و به همین درخواست متصل شد.'}:{t:'err',m:r.j.error||'ثبت نشد'});if(r.ok)onDone()}
 return <div style={{display:'grid',gap:12}}>
  <div className="ofp-sign"><span>اینجا امضا کنید (ماوس، لمس یا قلم)</span>
   <canvas ref={cv} width={400} height={160} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} aria-label="بوم امضا"/></div>
  <label className="ofp-check"><input type="checkbox" checked={ok} onChange={e=>setOk(e.target.checked)}/> امضای بالا را تأیید می‌کنم و درستی اطلاعات فرم را می‌پذیرم</label>
  <div className="ofp-row"><button type="button" className="ofp-btn" onClick={clear}>پاک کردن</button>
   <button type="button" className="ofp-btn pri" onClick={save} disabled={!ok||n<2||busy}>{busy?'در حال ثبت…':'ثبت امضا'}</button></div></div>}

function Rows({requestId,tables,rows,onDone,setN}:{requestId:string;tables:any;rows:any;onDone:()=>void;setN:(n:Notice)=>void}){
 const [data,setData]=useState<any>(()=>JSON.parse(JSON.stringify(rows||{})));const [busy,setBusy]=useState(false);
 const keys=Object.keys(tables);if(!keys.length)return null;
 const set=(t:string,i:number,c:string,v:string)=>setData((d:any)=>{const n={...d};n[t]=[...(n[t]||[])];n[t][i]={...n[t][i],[c]:v};return n});
 async function save(){if(busy)return;setBusy(true);const r=await post({action:'rows',requestId,rows:data});setBusy(false);setN(r.ok?{t:'ok',m:'جدول ذخیره شد. اگر قبلاً امضا کرده‌اید، باید دوباره امضا کنید.'}:{t:'err',m:r.j.error||'ثبت نشد'});if(r.ok)onDone()}
 return <div>{keys.map(t=><div key={t} style={{marginBottom:14}}><b>{tables[t].title}</b>
  <div className="ofp-tbl">{(data[t]||[]).length===0&&<p className="ofp-hint" style={{margin:0}}>هنوز ردیفی اضافه نشده است.</p>}
   {(data[t]||[]).map((row:any,i:number)=><div key={i} className="ofp-tr">{tables[t].cols.map((c:any)=><input key={c.key} aria-label={c.label} placeholder={c.label} value={row?.[c.key]||''} maxLength={120} onChange={e=>set(t,i,c.key,e.target.value)}/>)}
    <button type="button" className="ofp-x" aria-label="حذف ردیف" onClick={()=>setData((d:any)=>({...d,[t]:d[t].filter((_:any,j:number)=>j!==i)}))}>✕</button></div>)}</div>
  <button type="button" className="ofp-btn" onClick={()=>setData((d:any)=>({...d,[t]:[...(d[t]||[]),{}]}))} disabled={(data[t]||[]).length>=50}>+ افزودن ردیف</button></div>)}
  <button type="button" className="ofp-btn pri" onClick={save} disabled={busy}>{busy?'در حال ذخیره…':'ذخیرهٔ جدول‌ها'}</button></div>}

export default function OfficialFormPanel({requestId}:{requestId:string}){
 const [s,setS]=useState<any>(null);const [n,setN]=useState<Notice>(null);const [tab,setTab]=useState('photo');const [busy,setBusy]=useState(false);const [lang,setLang]=useState('dari');
 const load=useCallback(async()=>{const x=await fetch('/api/requests/official?id='+requestId+'&status=1');if(x.ok)setS(await x.json())},[requestId]);
 useEffect(()=>{load()},[load]);
 useEffect(()=>{if(n?.t==='ok'){const t=setTimeout(()=>setN(null),6000);return()=>clearTimeout(t)}},[n]);
 if(!s)return <><style>{CSS}</style><div className="ofp-sk" aria-busy="true"/></>;
 if(!s.supported)return null;
 if(!s.owner)return <section className="ofp" aria-label="بازبینی فرم رسمی پرونده"><style>{CSS}</style><header className="ofp-head"><h3>بازبینی فرم رسمی پرونده</h3><p>نمایش فقط‌خواندنی برای کارمند مجاز؛ ثبت یا تغییر اطلاعات از این بخش امکان‌پذیر نیست.</p></header><div className="ofp-body"><div className="ofp-row"><Chip k={s.photo==='NONE'||s.photoConfirmed?'ok':'wr'}>عکس: {s.photo==='NONE'?'لازم نیست':s.photoConfirmed?'تأیید انتخاب':'در انتظار'}</Chip><Chip k={s.signature==='VALID'?'ok':'wr'}>امضا: {s.signature==='VALID'?'معتبر':s.signature==='STALE'?'نیازمند امضای مجدد':'ثبت نشده'}</Chip><Chip k={s.formGenerated?'ok':'wr'}>PDF: {s.formGenerated?'ذخیره‌شده':'تولید نشده'}</Chip></div>{s.formDocumentId&&<p><a href={'/api/documents/'+s.formDocumentId} target="_blank" rel="noreferrer">دانلود PDF ذخیره‌شدهٔ فرم رسمی ↗</a></p>}<div className="ofp-lang">{(s.langs||[]).map((l:string)=><a key={l} href={'/api/requests/official?id='+requestId+'&lang='+l} target="_blank" rel="noreferrer"><b>{LANG[l]||l}</b><small>مشاهدهٔ فرم برای بازبینی ↗</small></a>)}</div></div></section>;
 const hasPhoto=s.photo!=='NONE';const hasRows=Object.keys(s.tables||{}).length>0;
 const photoOk=!hasPhoto||!!s.photoConfirmed;const sigOk=s.signature==='VALID';const genOk=!!s.formGenerated;
 const steps=[...(hasPhoto?[{k:'photo',l:'عکس ۴×۵',done:photoOk,warn:false}]:[]),{k:'sign',l:'امضا',done:sigOk,warn:s.signature==='STALE'},...(hasRows?[{k:'rows',l:'جدول‌ها',done:true,warn:false}]:[]),{k:'gen',l:'تولید فرم',done:genOk,warn:false}];
 const doneCount=(photoOk&&hasPhoto?1:0)+(sigOk?1:0)+(genOk?1:0);const total=(hasPhoto?1:0)+2;const pct=Math.round(doneCount/total*100);
 const cur=steps.find(x=>x.k===tab)?tab:steps[0].k;
 const gen=async()=>{if(busy)return;setBusy(true);const r=await post({action:'generate',requestId,lang});setBusy(false);setN(r.ok?{t:'ok',m:'PDF واقعی فرم رسمی تولید و به مدارک همین پرونده ذخیره شد.'}:{t:'err',m:r.j.blocked?'موارد ناقص: '+r.j.blocked.map((c:string)=>MSG[c]||c).join('، '):(r.j.error||'انجام نشد')});await load()};
 return <section className="ofp" aria-label="فرم رسمی خدمت"><style>{CSS}</style>
  <header className="ofp-head"><h3>فرم رسمی خدمت</h3><p>اطلاعات شما روی فرم اصلی سفارت درج می‌شود؛ فقط عکس و امضا را تکمیل کنید.</p>
   <div className="ofp-prog" aria-label={'پیشرفت '+pct+' درصد'}><div className="ofp-bar"><i style={{width:pct+'%'}}/></div><b>{pct}%</b></div></header>
  <nav className="ofp-steps" aria-label="مراحل">{steps.map((st,i)=><button key={st.k} type="button" className={'ofp-st'+(st.done?' done':'')+(st.warn?' warn':'')} aria-current={cur===st.k} onClick={()=>setTab(st.k)}><span className="ofp-dot">{st.done?'✓':st.warn?'!':i+1}</span>{st.l}</button>)}</nav>
  <div className="ofp-body">
   <Note n={n}/>
   {s.blocked?.length>0&&<div className="ofp-note wr" role="status"><span aria-hidden>!</span><span>موارد ناقص: {s.blocked.map((c:string)=>MSG[c]||c).join('، ')}</span></div>}
   {cur==='photo'&&<div className="ofp-card"><h4>عکس پرسنلی{photoOk?<Chip k="ok">✓ تأیید شد</Chip>:<Chip k="no">در انتظار</Chip>}</h4>
    <p className="ofp-hint">عکس رنگی با پس‌زمینهٔ سفید، صورت کامل و روبه‌رو. این عکس در همین فرم رسمی چاپ می‌شود.</p>
    {s.photoDocId?<PhotoBox requestId={requestId} docId={s.photoDocId} onDone={load} setN={setN}/>:<div className="ofp-note wr"><span aria-hidden>↑</span><span>ابتدا عکس را در بخش «مدارک» (دستهٔ عکس) بارگذاری کنید.</span></div>}</div>}
   {cur==='sign'&&<div className="ofp-card"><h4>امضای متقاضی{sigOk?<Chip k="ok">✓ ثبت شد</Chip>:s.signature==='STALE'?<Chip k="wr">باطل شد؛ دوباره امضا کنید</Chip>:<Chip k="no">در انتظار</Chip>}</h4>
    <p className="ofp-hint">زمان امضا و هویت درخواست ثبت می‌شود. اگر بعد از امضا اطلاعات فرم تغییر کند، امضا باطل می‌شود.</p><SignPad requestId={requestId} onDone={load} setN={setN}/></div>}
   {cur==='rows'&&<div className="ofp-card"><h4>جدول‌های فرم</h4><p className="ofp-hint">شاهدان، وارثان و ردیف‌های مشابه را اینجا وارد کنید.</p><Rows requestId={requestId} tables={s.tables} rows={s.rows} onDone={load} setN={setN}/></div>}
   {cur==='gen'&&<div className="ofp-card"><h4>تولید و پیش‌نمایش{genOk?<Chip k="ok">✓ به‌روز</Chip>:<Chip k="no">تولید نشده</Chip>}</h4>
    <p className="ofp-hint">پس از تکمیل عکس و امضا، زبان را انتخاب کنید. سامانه PDF واقعی می‌سازد و نسخهٔ رمزگذاری‌شده را به مدارک همین پرونده متصل می‌کند.</p>
    <div className="ofp-row" style={{marginBottom:14}}><label>زبان PDF<select value={lang} onChange={e=>setLang(e.target.value)} className="ofp-btn">{(s.langs||[]).map((l:string)=><option key={l} value={l}>{LANG[l]||l}</option>)}</select></label><button type="button" className="ofp-btn gold" onClick={gen} disabled={busy}>{busy?'در حال تولید PDF…':genOk?'تولید و ذخیرهٔ مجدد PDF':'تولید و ذخیرهٔ PDF'}</button></div>
    {genOk&&s.formDocumentId&&<div className="ofp-note ok"><span>✓</span><span>نسخهٔ PDF در پرونده ذخیره شده است. <a href={'/api/documents/'+s.formDocumentId} target="_blank" rel="noreferrer">دانلود PDF ({LANG[s.formLanguage]||s.formLanguage})</a></span></div>}
    {(s.langs||[]).length>0&&<div className="ofp-lang">{(s.langs||[]).map((l:string)=><a key={l} href={'/api/requests/official?id='+requestId+'&lang='+l} target="_blank" rel="noreferrer"><b>{LANG[l]||l}</b><small>مشاهده و چاپ ↗</small></a>)}</div>}</div>}
  </div></section>}
