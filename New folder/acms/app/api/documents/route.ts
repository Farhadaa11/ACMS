import {NextRequest,NextResponse} from 'next/server';import {z} from 'zod';import {db} from '@/lib/db';import {getSession,audit} from '@/lib/auth';import {accessibleRequest,hasPerm} from '@/lib/access';import {saveEncrypted,sha} from '@/lib/docs';import {prepareUpload} from '@/lib/upload-guard';import {rateLimitShared} from '@/lib/ratelimit-shared';import {recordSecurityEvent} from '@/lib/security-events';
import {createVersionedDocument,MAX_DOCS_PER_REQUEST,type DocClient} from '@/lib/document-version';import {isSerializationConflict} from '@/lib/tx-retry';import {removeStored} from '@/lib/docs';
export const runtime='nodejs';
const CATS=['PASSPORT','TAZKIRA','PHOTO','DOCUMENT','OTHER'];const err=(m:string,s:number)=>NextResponse.json({error:m},{status:s});
export async function GET(req:NextRequest){const s=await getSession();if(!s)return err('ابتدا وارد شوید.',401);const rid=req.nextUrl.searchParams.get('requestId')||'';
 const r=await accessibleRequest(s,rid);if(!r)return err('پرونده یافت نشد یا دسترسی ندارید.',404);
 const docs=await db.document.findMany({where:{requestId:rid},select:{id:true,originalName:true,mimeType:true,size:true,category:true,version:true,status:true,reviewNote:true,scan:true,createdAt:true},orderBy:[{category:'asc'},{version:'desc'}]});
 return NextResponse.json({docs,canReview:s.role!=='CITIZEN'&&await hasPerm(s,'case.review'),trackingCode:r.trackingCode})}
export async function POST(req:NextRequest){const s=await getSession();if(!s)return err('ابتدا وارد شوید.',401);
 const rl=await rateLimitShared('upload:'+s.id,30,10*60_000);if(!rl.ok){await recordSecurityEvent('RATE_LIMITED',{req,userId:s.id,path:'/api/documents',detail:'upload'});return NextResponse.json({error:'تعداد بارگذاری‌ها زیاد است. کمی بعد تلاش کنید.'},{status:429,headers:{'retry-after':String(rl.retryAfter)}})}
 let storedName:string|null=null;
 try{const f=await req.formData();const {requestId,category}=z.object({requestId:z.string().min(5),category:z.enum(CATS as [string,...string[]])}).parse({requestId:f.get('requestId'),category:f.get('category')});
  const r=await accessibleRequest(s,requestId);if(!r)return err('پرونده یافت نشد یا دسترسی ندارید.',404);
  const file=f.get('file');if(!(file instanceof File))return err('فایلی انتخاب نشده است.',400);
  const up=await prepareUpload(file);if(!up.ok){await recordSecurityEvent('ACCESS_DENIED',{req,userId:s.id,path:'/api/documents',detail:'upload-rejected:'+up.status});return err(up.error,up.status)}
  const buf=up.bytes;const t={mime:up.mime};
  // پیش‌بررسی سریع فقط برای ننوشتن فایل بی‌دلیل؛ تصمیم قطعی سقف/نسخه داخل تراکنش Serializable گرفته می‌شود.
  if(await db.document.count({where:{requestId}})>=MAX_DOCS_PER_REQUEST)return err('سقف تعداد مدارک این پرونده پر شده است.',409);
  const sc=up.scan;
  const name=(file.name||'file').replace(/[\\/\0]/g,'_').slice(0,120);const stored=await saveEncrypted(buf);storedName=stored;
  const res=await createVersionedDocument(db as unknown as DocClient,{requestId,category,originalName:name,storedName:stored,mimeType:t.mime,size:buf.length,sha256:sha(buf),scan:sc,uploadedById:s.id});
  if(!res.ok){await removeStored(stored);storedName=null;return err('سقف تعداد مدارک این پرونده پر شده است.',409)}
  storedName=null; // رکورد ثبت شد؛ فایل دیگر یتیم نیست
  await audit(s.id,'DOC_UPLOADED',r.trackingCode+':'+category+':v'+res.version);return NextResponse.json({id:res.id,version:res.version},{status:201})}
 catch(e){if(storedName)await removeStored(storedName);
  if(isSerializationConflict(e))return err('تعارض هم‌زمان در ثبت مدرک؛ لطفاً دوباره تلاش کنید.',409);
  return err('اطلاعات نامعتبر است.',400)}}
