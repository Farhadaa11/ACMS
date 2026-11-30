// جست‌وجوی تصاویر دارای مجوز از طریق API رسمی Openverse (سرویس بنیاد وردپرس؛ هر نتیجه با مجوز، پدیدآورنده و منبع).
// توجه: نتایج Google Images فاقد داده‌ی مجوز قابل اتکا هستند؛ بنابراین عمداً استفاده نشده‌اند.
const BASE='https://api.openverse.org/v1';
export type FoundImage={id:string;title:string;thumbnail:string;url:string;creator:string;license:string;licenseVersion:string;licenseUrl:string;source:string;landingUrl:string;attribution:string;width?:number;height?:number};
const H=()=>({accept:'application/json','user-agent':'ACMS-gallery/2.0 (consular-site)',...(process.env.OPENVERSE_TOKEN?{authorization:'Bearer '+process.env.OPENVERSE_TOKEN}:{})});
const map=(r:any):FoundImage=>({id:String(r.id),title:String(r.title||'').slice(0,200),thumbnail:String(r.thumbnail||''),url:String(r.url||''),creator:String(r.creator||''),license:String(r.license||''),licenseVersion:String(r.license_version||''),licenseUrl:String(r.license_url||''),source:String(r.source||r.provider||''),landingUrl:String(r.foreign_landing_url||''),attribution:String(r.attribution||''),width:r.width,height:r.height});
export async function searchImages(q:string,page=1):Promise<{ok:true;results:FoundImage[];total:number}|{ok:false;error:string}>{
 const u=new URL(BASE+'/images/');u.searchParams.set('q',q.slice(0,120));u.searchParams.set('page',String(Math.max(1,Math.min(page,20))));u.searchParams.set('page_size','20');u.searchParams.set('license','cc0,pdm,by,by-sa'); // فقط مجوزهای باز مجاز به بازنشر/اصلاح
 try{const r=await fetch(u,{headers:H(),cache:'no-store',signal:AbortSignal.timeout(12000)});if(!r.ok)return{ok:false,error:'Openverse پاسخ ناموفق داد (HTTP '+r.status+').'};const j:any=await r.json();return{ok:true,results:(j.results||[]).map(map),total:Number(j.result_count||0)}}
 catch{return{ok:false,error:'اتصال به Openverse برقرار نشد.'}}}
export async function imageDetail(id:string):Promise<FoundImage|null>{if(!/^[0-9a-f-]{36}$/i.test(id))return null;
 try{const r=await fetch(BASE+'/images/'+id+'/',{headers:H(),cache:'no-store',signal:AbortSignal.timeout(12000)});if(!r.ok)return null;return map(await r.json())}catch{return null}}
