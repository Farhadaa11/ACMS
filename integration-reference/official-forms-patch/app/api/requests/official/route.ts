// Stage 48 — فرم رسمی PDF هر خدمت: نمایش (GET) و ثبت عکس/امضا/ردیف‌ها/تولید (POST).
// دسترسی: نمایش برای مالک پرونده و کارمند در دامنهٔ خودش (مالی هرگز؛ فرم شامل هویت است)؛ ثبت عکس/امضا/ردیف فقط برای خود متقاضی.
import {NextRequest,NextResponse} from 'next/server';import {z} from 'zod';
import {db} from '@/lib/db';import {getSession,audit} from '@/lib/auth';import {accessibleRequest,hasPerm} from '@/lib/access';
import {readDecrypted,sha,saveEncrypted,removeStored} from '@/lib/docs';import {openField,CTX} from '@/lib/field-crypto';
import {rateLimitShared} from '@/lib/ratelimit-shared';
import {renderFormHtml} from '@/lib/official-forms/overlay-core';
import {formDefFor as officialFormFor,type FormLang} from '@/lib/official-forms/registry';
import {mapApplicantToForm} from '@/lib/official-forms/data-map';
import {RESERVED,evaluateOfficial,officialBlockers,officialFingerprintContext,readSignature,readPhotoSelection,readRows,readFormMarker,sanitizeRows,parseFormData} from '@/lib/official-forms/state-core';
import {renderCroppedPhoto,validatePhotoFile,validateCrop,defaultCrop,PhotoError} from '@/lib/official-forms/photo-core';
import {buildSignatureRecord,SignatureError} from '@/lib/official-forms/signature-core';
import {renderOfficialFormPdf,PdfRenderError} from '@/lib/official-forms/pdf-renderer';
import {createVersionedDocument,MAX_DOCS_PER_REQUEST,type DocClient} from '@/lib/document-version';
export const runtime='nodejs';export const dynamic='force-dynamic';
const err=(m:string,s:number,extra:Record<string,unknown>={})=>NextResponse.json({error:m,...extra},{status:s});
const HDR={'Content-Type':'text/html; charset=utf-8','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"};
const loadSharp=async()=>{try{return(await import('sharp')).default}catch{throw new PhotoError('SHARP_UNAVAILABLE','پردازش تصویر در این محیط در دسترس نیست.')}};
async function load(id:string){return db.consularRequest.findUnique({where:{id},include:{service:{select:{code:true,title:true}},documents:{select:{id:true,category:true,status:true,version:true,sha256:true,scan:true,storedName:true}},user:{select:{applicantProfile:true}}}})}
const missionName=async(id:string|null)=>id?(await db.consulate.findUnique({where:{id},select:{name:true}}))?.name??null:null;
const fingerprintContext=(full:NonNullable<Awaited<ReturnType<typeof load>>>)=>officialFingerprintContext({phone:full.phone,nationalId:full.nationalId,trackingCode:full.trackingCode,createdAt:full.createdAt,consulateId:full.consulateId,profile:full.user?.applicantProfile??null});
async function rollbackGeneratedDocument(id:string,storedName:string){const deleted=await db.document.delete({where:{id}}).then(()=>true).catch(()=>false);if(deleted)await removeStored(storedName)}

async function buildFormHtml(full: Awaited<ReturnType<typeof load>> & {}, lang: FormLang): Promise<{ html: string; pages: number[]; fingerprint: string }> {
 const def=officialFormFor(full.service.code);if(!def)throw new Error('FORM_NOT_MAPPED');
 const pages=[...(def.langPages[lang]||[])];if(!pages.length)throw new Error('LANG_NOT_MAPPED');
 const ev=evaluateOfficial({serviceCode:full.service.code,requestId:full.id,applicantName:full.applicantName,formDataJson:full.formData,docs:full.documents,context:fingerprintContext(full)});
 const sig=ev.signature==='VALID'?readSignature(ev.fd):null;
 let photo:string|null=null;
 if(ev.photoOk){const sel=readPhotoSelection(ev.fd)!;const d=full.documents.find(x=>x.id===sel.documentId);
  if(d&&d.scan!=='INFECTED'){const b=await readDecrypted(d.storedName);const out=await renderCroppedPhoto(b,sel.crop,loadSharp);photo='data:image/jpeg;base64,'+out.data.toString('base64')}}
 let nid:string|null=null;if(full.nationalId){try{nid=openField(full.nationalId,CTX.requestId)}catch{nid=null}}
 const values:Record<string,string>={};for(const[k,v]of Object.entries(ev.fd))if(!k.startsWith('__')&&typeof v==='string')values[k]=v;if((def as any).generic)values.serviceTitle=full.service.title;
 const data=mapApplicantToForm({applicantName:full.applicantName,phone:full.phone,nationalId:nid,trackingCode:full.trackingCode,createdAt:full.createdAt,missionName:await missionName(full.consulateId),
  profile:full.user?.applicantProfile?{...full.user.applicantProfile,identityDocumentType:full.user.applicantProfile.identityDocumentType}:null,values,signatureDataUri:sig?.svgDataUri??null,photoDataUri:photo,signedAt:sig?new Date(sig.signedAt):null});
 const pre=def.prefill?def.prefill(values):{};   // مقدار صریح مقدم است؛ پیش‌فرض فقط جای خالی را پر می‌کند
 for(const[k,x]of Object.entries(pre.values??{}))if(data[k]===undefined||data[k]==='')data[k]=x;
 const saved=readRows(ev.fd);const rows={...(pre.rows??{}),...Object.fromEntries(Object.entries(saved).filter(([,r])=>r.length))};
 return {html:renderFormHtml(def.spec,data,{pages,rows}),pages,fingerprint:ev.fingerprint};
}

export async function GET(req:NextRequest){
 const s=await getSession();if(!s)return err('ابتدا وارد شوید.',401);
 if(s.role!=='CITIZEN'&&!(await hasPerm(s,'case.review')))return err('دسترسی مجاز نیست.',404);
 const id=req.nextUrl.searchParams.get('id')||'';if(!id||id.length>64)return err('درخواست نامعتبر است.',400);
 if(req.nextUrl.searchParams.get('status')==='1'){
  const r0=await accessibleRequest(s,id);if(!r0)return err('پرونده یافت نشد یا دسترسی ندارید.',404);
  const f0=await load(r0.id);if(!f0)return err('پرونده یافت نشد.',404);
  const d0=officialFormFor(f0.service.code);if(!d0)return NextResponse.json({supported:false});
  const e0=evaluateOfficial({serviceCode:f0.service.code,requestId:f0.id,applicantName:f0.applicantName,formDataJson:f0.formData,docs:f0.documents,context:fingerprintContext(f0)});
  const ph=f0.documents.filter(x=>x.category==='PHOTO'&&x.scan!=='INFECTED').sort((a,b)=>b.version-a.version)[0];
  const tables:Record<string,{title:string;cols:{key:string;label:string}[]}>={};for(const pg of d0.spec.pages)for(const f of pg.fields)if(f.kind==='table'&&!tables[f.key])tables[f.key]={title:f.title,cols:f.cols.map(c=>({key:c.key,label:c.label}))};
  const langs=(['dari','english','pashto'] as FormLang[]).filter(l=>(d0.langPages[l]||[]).length>0);
  return NextResponse.json({supported:true,photo:d0.photo,photoDocId:ph?.id??null,photoConfirmed:e0.photoOk,signature:e0.signature,signedAt:readSignature(e0.fd)?.signedAt??null,formGenerated:e0.formGenerated,
   blocked:officialBlockers({serviceCode:f0.service.code,requestId:f0.id,applicantName:f0.applicantName,formDataJson:f0.formData,docs:f0.documents,context:fingerprintContext(f0)}),tables,rows:readRows(e0.fd),langs,owner:s.role==='CITIZEN'&&f0.userId===s.id,formDocumentId:e0.formGenerated?readFormMarker(e0.fd)?.documentId??null:null,formLanguage:e0.formGenerated?readFormMarker(e0.fd)?.language??null:null})}
 const lang=(req.nextUrl.searchParams.get('lang')||'dari') as FormLang;if(!['dari','english','pashto'].includes(lang))return err('زبان نامعتبر است.',400);
 const r=await accessibleRequest(s,id);if(!r)return err('پرونده یافت نشد یا دسترسی ندارید.',404);
 const full=await load(r.id);if(!full)return err('پرونده یافت نشد.',404);
 const def=officialFormFor(full.service.code);if(!def)return err('برای این خدمت هنوز فرم رسمی نقشه‌دار تعریف نشده است.',422,{code:'FORM_NOT_MAPPED'});
 try{const built=await buildFormHtml(full,lang);await audit(s.id,'OFFICIAL_FORM_VIEWED',full.trackingCode+':'+lang).catch(()=>{});return new NextResponse(built.html,{status:200,headers:HDR})}
 catch(e:any){if(e?.message==='LANG_NOT_MAPPED')return err('نقشهٔ این زبان برای این فرم هنوز آماده نیست.',422,{code:'LANG_NOT_MAPPED'});return err('ساخت پیش‌نمایش فرم ممکن نشد.',500)}}

const photoBody=z.object({action:z.literal('photo'),requestId:z.string().min(5).max(64),documentId:z.string().min(5).max(64),crop:z.object({x:z.number(),y:z.number(),w:z.number(),h:z.number()}).optional(),confirm:z.literal(true)});
const sigBody=z.object({action:z.literal('sign'),requestId:z.string().min(5).max(64),strokes:z.array(z.array(z.tuple([z.number(),z.number()]))).max(40),confirm:z.boolean()});
const unsignBody=z.object({action:z.literal('unsign'),requestId:z.string().min(5).max(64)});
const rowsBody=z.object({action:z.literal('rows'),requestId:z.string().min(5).max(64),rows:z.record(z.string(),z.array(z.record(z.string(),z.string().max(200))).max(50))});
const genBody=z.object({action:z.literal('generate'),requestId:z.string().min(5).max(64),lang:z.enum(['dari','english','pashto']).default('dari')});
const body=z.discriminatedUnion('action',[photoBody,sigBody,unsignBody,rowsBody,genBody]);

/** هر تغییر در formData با شرط «همان مقدار قبلی» (optimistic) اعمال می‌شود تا نوشتن هم‌زمان دو درخواست یکدیگر را پاک نکند. */
async function mutate(requestId:string,prevJson:string,fn:(fd:Record<string,unknown>)=>Record<string,unknown>){
 const next=JSON.stringify(fn(parseFormData(prevJson)));
 const r=await db.consularRequest.updateMany({where:{id:requestId,formData:prevJson},data:{formData:next}});return r.count===1}

export async function POST(req:NextRequest){
 const s=await getSession();if(!s)return err('ابتدا وارد شوید.',401);
 if(s.role!=='CITIZEN')return err('فقط متقاضی می‌تواند عکس/امضا/اطلاعات فرم خود را ثبت کند.',403);
 const rl=await rateLimitShared('official:'+s.id,40,10*60_000);if(!rl.ok)return err('تعداد درخواست‌ها زیاد است.',429);
 const p=body.safeParse(await req.json().catch(()=>null));if(!p.success)return err('اطلاعات نامعتبر است.',400);
 const full=await load(p.data.requestId);if(!full||full.userId!==s.id)return err('پرونده یافت نشد.',404);   // پرونده دیگران: همان پیام «یافت نشد» (IDOR)
 const def=officialFormFor(full.service.code);if(!def)return err('برای این خدمت فرم رسمی نقشه‌دار تعریف نشده است.',422,{code:'FORM_NOT_MAPPED'});
 if(['COMPLETED','ARCHIVED','ISSUED','REJECTED','READY_FOR_PICKUP'].includes(full.status))return err('پرونده بسته شده و تغییر نمی‌پذیرد.',409);
 const prev=full.formData||'{}';const d=p.data;
 try{
  if(d.action==='photo'){
   const doc=full.documents.filter(x=>x.category==='PHOTO'&&x.scan!=='INFECTED').sort((a,b)=>b.version-a.version)[0];
   if(!doc||doc.id!==d.documentId)return err('فقط آخرین نسخهٔ عکس همین پرونده قابل انتخاب است.',409);
   if(doc.status==='REJECTED'||doc.status==='NEEDS_CORRECTION')return err('این عکس رد شده است؛ عکس جدید بارگذاری کنید.',409);
   if(doc.scan==='INFECTED'||doc.scan==='ERROR'||(process.env.NODE_ENV==='production'&&doc.scan!=='CLEAN'))return err('اسکن امنیتی عکس کامل و پاک نیست؛ امکان انتخاب آن وجود ندارد.',409,{code:'PHOTO_SCAN_NOT_CLEAN'});
   const bytes=await readDecrypted(doc.storedName);const info=validatePhotoFile(bytes);const crop=d.crop?validateCrop(d.crop,info):defaultCrop(info);
   await renderCroppedPhoto(bytes,crop,loadSharp);   // اطمینان از قابل‌پردازش‌بودن پیش از ثبت
   const ok=await mutate(full.id,prev,fd=>({...fd,[RESERVED.photo]:{documentId:doc.id,version:doc.version,sha256:doc.sha256||sha(bytes),crop,confirmedAt:new Date().toISOString()},[RESERVED.form]:undefined}));
   if(!ok)return err('هم‌زمان تغییر کرد؛ دوباره تلاش کنید.',409);await audit(s.id,'OFFICIAL_PHOTO_CONFIRMED',full.trackingCode).catch(()=>{});return NextResponse.json({ok:true})}
  if(d.action==='sign'){
   const ev=evaluateOfficial({serviceCode:full.service.code,requestId:full.id,applicantName:full.applicantName,formDataJson:prev,docs:full.documents,context:fingerprintContext(full)});
   const rec=buildSignatureRecord({requestId:full.id,requestOwnerId:full.userId,signerUserId:s.id,strokes:d.strokes,confirm:d.confirm,fingerprint:ev.fingerprint});
   const ok=await mutate(full.id,prev,fd=>({...fd,[RESERVED.sig]:rec,[RESERVED.form]:undefined}));
   if(!ok)return err('هم‌زمان تغییر کرد؛ دوباره تلاش کنید.',409);await audit(s.id,'OFFICIAL_SIGNATURE_RECORDED',full.trackingCode).catch(()=>{});return NextResponse.json({ok:true,signedAt:rec.signedAt})}
  if(d.action==='unsign'){const ok=await mutate(full.id,prev,fd=>({...fd,[RESERVED.sig]:undefined,[RESERVED.form]:undefined}));if(!ok)return err('هم‌زمان تغییر کرد؛ دوباره تلاش کنید.',409);await audit(s.id,'OFFICIAL_SIGNATURE_CLEARED',full.trackingCode).catch(()=>{});return NextResponse.json({ok:true})}
  if(d.action==='rows'){
   const allowed:Record<string,string[]>={};for(const pg of def.spec.pages)for(const f of pg.fields)if(f.kind==='table')allowed[f.key]=Array.from(new Set([...(allowed[f.key]||[]),...f.cols.map(c=>c.key)]));
   const rows=sanitizeRows(d.rows,allowed);   // تغییر ردیف‌ها اثرانگشت را عوض می‌کند ⇒ امضا خودکار باطل (STALE) و تأیید مجدد لازم
   const ok=await mutate(full.id,prev,fd=>({...fd,[RESERVED.rows]:{...readRows(fd),...rows},[RESERVED.form]:undefined}));
   if(!ok)return err('هم‌زمان تغییر کرد؛ دوباره تلاش کنید.',409);await audit(s.id,'OFFICIAL_ROWS_SAVED',full.trackingCode).catch(()=>{});return NextResponse.json({ok:true})}
  // generate: فقط وقتی عکس (در صورت لزوم) و امضای معتبر دارد؛ نشانهٔ «فرم تولید شد» به اثرانگشت فعلی وصل می‌شود.
  const blockers=officialBlockers({serviceCode:full.service.code,requestId:full.id,applicantName:full.applicantName,formDataJson:prev,docs:full.documents,context:fingerprintContext(full)}).filter(c=>c!=='FORM_NOT_GENERATED');
  if(blockers.length)return err('پرونده ناقص است.',409,{code:'OFFICIAL_FORM_INCOMPLETE',blocked:blockers});
  const ev=evaluateOfficial({serviceCode:full.service.code,requestId:full.id,applicantName:full.applicantName,formDataJson:prev,docs:full.documents,context:fingerprintContext(full)});
  const built=await buildFormHtml(full,d.lang);const pdf=await renderOfficialFormPdf(built.html);
  const storedName=await saveEncrypted(pdf);let createdId:string|null=null;
  try{
   const created=await createVersionedDocument(db as unknown as DocClient,{requestId:full.id,category:'SIGNED_FORM',originalName:`ACMS-${full.service.code}-${d.lang}.pdf`,storedName,mimeType:'application/pdf',size:pdf.length,sha256:sha(pdf),scan:'CLEAN',uploadedById:s.id},MAX_DOCS_PER_REQUEST);
   if(!created.ok){await removeStored(storedName);return err('سقف مدارک این پرونده پر شده است.',409,{code:'DOCUMENT_CAP'})}
   createdId=created.id;
   const pdfHash=sha(pdf);const ok=await mutate(full.id,prev,fd=>({...fd,[RESERVED.form]:{fingerprint:ev.fingerprint,generatedAt:new Date().toISOString(),documentId:created.id,language:d.lang,sha256:pdfHash}}));
   if(!ok){await rollbackGeneratedDocument(created.id,storedName);return err('اطلاعات پرونده هم‌زمان تغییر کرد؛ PDF ثبت نشد، دوباره تلاش کنید.',409)}
   await audit(s.id,'OFFICIAL_FORM_GENERATED',full.trackingCode+':'+d.lang+':'+created.id).catch(()=>{});return NextResponse.json({ok:true,documentId:created.id,language:d.lang,bytes:pdf.length})
  }catch(e){if(createdId)await rollbackGeneratedDocument(createdId,storedName);else await removeStored(storedName);throw e}
 }catch(e:any){
  if(e instanceof PhotoError||e instanceof SignatureError)return err(e.message,400,{code:e.code});
  if(e instanceof PdfRenderError)return err(e.message,e.code==='BROWSER_NOT_FOUND'?503:500,{code:e.code});
  if(e?.message==='LANG_NOT_MAPPED')return err('نقشهٔ این زبان برای این فرم هنوز آماده نیست.',422,{code:'LANG_NOT_MAPPED'});
  if(typeof e?.message==='string'&&e.message.startsWith('ROWS_'))return err('اطلاعات جدول نامعتبر است.',400,{code:e.message});
  return err('عملیات انجام نشد.',500)}}
