import {categoryVisibleTo} from '@/lib/service-docs-core';
import {NextRequest,NextResponse} from 'next/server';
import {db} from '@/lib/db';
import {getSession,audit} from '@/lib/auth';
import {accessibleRequestForDocs,hasPerm} from '@/lib/access';
import {readDecrypted,removeStored} from '@/lib/docs';
import {rateLimitShared} from '@/lib/ratelimit-shared';
import {recordSecurityEvent} from '@/lib/security-events';
import {processDocumentBytes} from '@/lib/identity/document-ocr';
import {saveEnhanced,sealOcrData,openOcrData} from '@/lib/identity/ocr-persist';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const err=(m:string,s:number)=>NextResponse.json({error:m},{status:s});

async function load(id:string){
  const s=await getSession();if(!s)return{e:err('ابتدا وارد شوید.',401)};
  const d=await db.document.findUnique({where:{id}});if(!d)return{e:err('یافت نشد.',404)};
  const r=await accessibleRequestForDocs(s,d.requestId);
  if(!r||!categoryVisibleTo(s.role,d.category))return{e:err('یافت نشد.',404)};
  return{s,d,r};
}

async function isStaffViewer(s:any,d:any):Promise<boolean>{
  if(s.role==='CITIZEN')return false;
  return hasPerm(s,d.category==='PAYMENT_RECEIPT'?'finance.approve':'case.review');
}

/** وضعیت OCR مدرک. شهروند فقط وضعیت/خوانایی را می‌بیند؛ کارمند مجاز فیلدهای استخراج‌شده را هم می‌بیند. */
export async function GET(_req:NextRequest,{params}:{params:Promise<{id:string}>}){
  const {id}=await params;const x=await load(id);if(x.e)return x.e;
  const {s,d}=x as any;
  const base={id:d.id,category:d.category,ocrStatus:d.ocrStatus,ocrProcessedAt:d.ocrProcessedAt,ocrEngine:d.ocrEngine,hasEnhanced:!!d.enhancedStoredName};
  if(!(await isStaffViewer(s,d))){
    const payload=openOcrData(d.ocrData);
    return NextResponse.json({...base,readability:(payload?.readability as string)||undefined,classification:(payload?.classification as any)||undefined});
  }
  return NextResponse.json({...base,ocr:openOcrData(d.ocrData)});
}

/** پردازش مجدد OCR روی فایل ذخیره‌شده (محدودیت نرخ + ثبت در Audit). نتیجه هرگز وضعیت بررسی مدرک را خودکار عوض نمی‌کند. */
export async function POST(req:NextRequest,{params}:{params:Promise<{id:string}>}){
  const {id}=await params;const x=await load(id);if(x.e)return x.e;
  const {s,d,r}=x as any;
  const rl=await rateLimitShared('doc-ocr:'+s.id,10,10*60_000);
  if(!rl.ok){await recordSecurityEvent('RATE_LIMITED',{req,userId:s.id,path:'/api/documents/'+id+'/ocr',detail:'reprocess'});return NextResponse.json({error:'تعداد پردازش مجدد زیاد است. کمی بعد تلاش کنید.'},{status:429,headers:{'retry-after':String(rl.retryAfter)}})}
  if(d.category==='PAYMENT_RECEIPT'||!/^image\//.test(d.mimeType||''))return err('OCR برای این مدرک قابل اجرا نیست.',422);
  let bytes:Buffer;
  try{bytes=await readDecrypted(d.storedName)}catch{return err('خواندن فایل ممکن نشد.',500)}
  const outcome=await processDocumentBytes(bytes,d.mimeType,d.category);
  const enh=await saveEnhanced(outcome.enhanced);
  try{
    await db.document.update({where:{id:d.id},data:{
      ocrStatus:outcome.status,
      ocrData:sealOcrData({fields:outcome.fields,flat:outcome.flat,classification:outcome.classification,readability:outcome.readability,quality:outcome.quality,engine:outcome.engine,engineVersion:outcome.engineVersion,ocrLang:outcome.ocrLang,meanConfidence:outcome.meanConfidence}),
      enhancedStoredName:enh,ocrEngine:`${outcome.engine}@${outcome.engineVersion}`,
      ocrProcessedAt:outcome.engineVersion&&outcome.engineVersion!=='unknown'?new Date():null,
    }});
  }catch{if(enh)await removeStored(enh);return err('ذخیره نتیجه OCR انجام نشد.',500)}
  if(d.enhancedStoredName&&enh&&d.enhancedStoredName!==enh)await removeStored(d.enhancedStoredName).catch(()=>{});
  await audit(s.id,'DOC_OCR_PROCESSED',r.trackingCode+':'+d.id+':'+outcome.status);
  const staff=await isStaffViewer(s,d);
  return NextResponse.json({id:d.id,ocrStatus:outcome.status,hasEnhanced:!!enh,readability:outcome.readability,classification:outcome.classification,...(staff?{fields:outcome.fields,meanConfidence:outcome.meanConfidence}: {})});
}
