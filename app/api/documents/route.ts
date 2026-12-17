import {DOC_CATEGORIES,checklist,readiness,categoryVisibleTo} from '@/lib/service-docs-core';import {NextRequest,NextResponse} from 'next/server';import {z} from 'zod';import {db} from '@/lib/db';import {getSession,audit} from '@/lib/auth';import {accessibleRequest,accessibleRequestForDocs,hasPerm} from '@/lib/access';import {saveEncrypted,sha} from '@/lib/docs';import {prepareUpload} from '@/lib/upload-guard';import {rateLimitShared} from '@/lib/ratelimit-shared';import {recordSecurityEvent} from '@/lib/security-events';
import {createVersionedDocument,MAX_DOCS_PER_REQUEST,type DocClient} from '@/lib/document-version';import {isSerializationConflict} from '@/lib/tx-retry';import {removeStored} from '@/lib/docs';
import {verifyUploadedDocument,wrongDocumentMessageFa,DOCREC_QUALITY_MESSAGE_FA,DOCREC_UNAVAILABLE_MESSAGE_FA} from '@/lib/document-verification';
import {processDocumentBytes} from '@/lib/identity/document-ocr';
import {saveEnhanced,sealOcrData} from '@/lib/identity/ocr-persist';
export const runtime='nodejs';
const CATS=[...DOC_CATEGORIES] as string[]; // FACE_CAPTURE در DOC_CATEGORIES نیست؛ فقط سامانه می‌سازد
const err=(m:string,s:number)=>NextResponse.json({error:m},{status:s});
export async function GET(req:NextRequest){const s=await getSession();if(!s)return err('ابتدا وارد شوید.',401);const rid=req.nextUrl.searchParams.get('requestId')||'';
 const r=await accessibleRequestForDocs(s,rid);if(!r)return err('پرونده یافت نشد یا دسترسی ندارید.',404);
 const docsAll=await db.document.findMany({where:{requestId:rid},select:{id:true,originalName:true,mimeType:true,size:true,category:true,version:true,status:true,reviewNote:true,scan:true,ocrStatus:true,ocrProcessedAt:true,enhancedStoredName:true,createdAt:true},orderBy:[{category:'asc'},{version:'desc'}]});
 const docs=docsAll.filter(d=>categoryVisibleTo(s.role,d.category)).map(({enhancedStoredName,...d})=>({...d,hasEnhanced:!!enhancedStoredName}));
 const full=await db.consularRequest.findUnique({where:{id:rid},select:{formData:true,service:{select:{code:true,title:true}}}});
 let fd:Record<string,unknown>={};try{fd=JSON.parse(full?.formData||'{}')}catch{fd={}}
 const items=checklist(full?.service.code||'OTHER',fd,docs.map(d=>({id:d.id,category:d.category,status:d.status,version:d.version,reviewNote:d.reviewNote}))).filter(i=>categoryVisibleTo(s.role,i.category));
 const staff=s.role!=='CITIZEN';const canCase=staff&&await hasPerm(s,'case.review');const canFin=staff&&await hasPerm(s,'finance.approve');
 return NextResponse.json({docs,checklist:items,serviceTitle:full?.service.title,ready:{finance:readiness(items,'FINANCE'),staff:readiness(items,'STAFF')},canReview:canCase||canFin,canReviewFinance:canFin,canReviewCase:canCase,trackingCode:r.trackingCode})}
export async function POST(req:NextRequest){const s=await getSession();if(!s)return err('ابتدا وارد شوید.',401);
 const rl=await rateLimitShared('upload:'+s.id,30,10*60_000);if(!rl.ok){await recordSecurityEvent('RATE_LIMITED',{req,userId:s.id,path:'/api/documents',detail:'upload'});return NextResponse.json({error:'تعداد بارگذاری‌ها زیاد است. کمی بعد تلاش کنید.'},{status:429,headers:{'retry-after':String(rl.retryAfter)}})}
 let storedName:string|null=null;
 try{const f=await req.formData();const {requestId,category}=z.object({requestId:z.string().min(5),category:z.enum(CATS as [string,...string[]])}).parse({requestId:f.get('requestId'),category:f.get('category')});
  const r=await accessibleRequest(s,requestId);if(!r)return err('پرونده یافت نشد یا دسترسی ندارید.',404);
  if(s.role==='FINANCE'&&category!=='PAYMENT_RECEIPT')return err('مجوز لازم ندارد.',403); // D-02: FINANCE uploads only payment receipts.
  const file=f.get('file');if(!(file instanceof File))return err('فایلی انتخاب نشده است.',400);
  const up=await prepareUpload(file);if(!up.ok){await recordSecurityEvent('ACCESS_DENIED',{req,userId:s.id,path:'/api/documents',detail:'upload-rejected:'+up.status});return err(up.error,up.status)}
  const buf=up.bytes;const t={mime:up.mime};
  // پیش‌بررسی سریع فقط برای ننوشتن فایل بی‌دلیل؛ تصمیم قطعی سقف/نسخه داخل تراکنش Serializable گرفته می‌شود.
  if(await db.document.count({where:{requestId}})>=MAX_DOCS_PER_REQUEST)return err('سقف تعداد مدارک این پرونده پر شده است.',409);
  const sc=up.scan;
  // بررسی نوع و کیفیت مدرک در سرور (سرویس داخلی تشخیص سند)؛ وقتی تنظیم نشده باشد رفتار قبلی حفظ می‌شود.
  const ver=await verifyUploadedDocument(buf,t.mime,category);
  if(ver.state==='WRONG_DOCUMENT'){await recordSecurityEvent('ACCESS_DENIED',{req,userId:s.id,path:'/api/documents',detail:'docrec-wrong:'+category});return NextResponse.json({error:wrongDocumentMessageFa(category),code:'DOCUMENT_KIND_MISMATCH',verification:ver},{status:422})}
  if(ver.state==='IMAGE_QUALITY_FAILED')return NextResponse.json({error:DOCREC_QUALITY_MESSAGE_FA,code:'IMAGE_QUALITY_FAILED',verification:ver},{status:422});
  if(ver.state==='PROCESSING_FAILED')return NextResponse.json({error:DOCREC_UNAVAILABLE_MESSAGE_FA,code:'DOCUMENT_RECOGNITION_UNAVAILABLE',verification:ver},{status:503});
  const name=(file.name||'file').replace(/[\\/\0]/g,'_').slice(0,120);const stored=await saveEncrypted(buf);storedName=stored;
  const res=await createVersionedDocument(db as unknown as DocClient,{requestId,category,originalName:name,storedName:stored,mimeType:t.mime,size:buf.length,sha256:sha(buf),scan:sc,uploadedById:s.id});
  if(!res.ok){await removeStored(stored);storedName=null;return err('سقف تعداد مدارک این پرونده پر شده است.',409)}
  storedName=null; // رکورد ثبت شد؛ فایل دیگر یتیم نیست
  // OCR ساخت‌یافته (پاسپورت/تذکره/...) غیرمسدودکننده است: خطا/عدم پیکربندی فقط یعنی بررسی دستی، هرگز رد خودکار.
  let ocrInfo='';
  if(category!=='PAYMENT_RECEIPT'&&/^image\//.test(t.mime)){
   try{const outcome=await processDocumentBytes(buf,t.mime,category);
    const enh=await saveEnhanced(outcome.enhanced);
    try{await db.document.update({where:{id:res.id},data:{ocrStatus:outcome.status,ocrData:sealOcrData({fields:outcome.fields,flat:outcome.flat,classification:outcome.classification,readability:outcome.readability,quality:outcome.quality,engine:outcome.engine,engineVersion:outcome.engineVersion,ocrLang:outcome.ocrLang,meanConfidence:outcome.meanConfidence}),enhancedStoredName:enh,ocrEngine:`${outcome.engine}@${outcome.engineVersion}`,ocrProcessedAt:outcome.engineVersion&&outcome.engineVersion!=='unknown'?new Date():null}});
     ocrInfo=`:ocr=${outcome.status}`;await audit(s.id,'DOC_OCR_PROCESSED',r.trackingCode+':'+res.id+':'+outcome.status).catch(()=>{});
    }catch{if(enh)await removeStored(enh)}
   }catch{/* OCR هرگز بارگذاری را نمی‌شکند */}
  }
  await audit(s.id,'DOC_UPLOADED',r.trackingCode+':'+category+':v'+res.version+(ver.state==='NOT_CONFIGURED'||ver.state==='NOT_APPLICABLE'?'':`:docrec=${ver.state}:${ver.detectedType||'-'}:${ver.confidence??'-'}`)+ocrInfo);return NextResponse.json({id:res.id,version:res.version,...(ver.state==='NOT_CONFIGURED'?{}:{verification:ver})},{status:201})}
 catch(e){if(storedName)await removeStored(storedName);
  if(isSerializationConflict(e))return err('تعارض هم‌زمان در ثبت مدرک؛ لطفاً دوباره تلاش کنید.',409);
  return err('اطلاعات نامعتبر است.',400)}}
