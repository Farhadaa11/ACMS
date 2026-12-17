import {NextRequest,NextResponse} from 'next/server';
import {db} from '@/lib/db';import {getSession,audit} from '@/lib/auth';import {readDecrypted,removeStored} from '@/lib/docs';
export const runtime='nodejs';export const dynamic='force-dynamic';
async function mine(id:string){const s=await getSession();if(!s||s.role!=='CITIZEN')return null;const d=await db.applicantIdentityDocument.findFirst({where:{id,userId:s.id}});return d?{s,d}:null}
export async function GET(req:NextRequest,{params}:{params:Promise<{id:string}>}){const {id}=await params;
 const m=await mine(id);if(!m)return new NextResponse(null,{status:404});
 const enhanced=req.nextUrl.searchParams.get('variant')==='enhanced';
 try{const b=await readDecrypted(enhanced&&m.d.enhancedStoredName?m.d.enhancedStoredName:m.d.storedName);await audit(m.s.id,'OWN_ID_DOCUMENT_VIEWED',m.d.id+(enhanced?':enhanced':''));
  return new NextResponse(new Uint8Array(b),{headers:{'content-type':enhanced&&m.d.enhancedStoredName?'image/png':m.d.mimeType,'content-disposition':"inline; filename*=UTF-8''"+encodeURIComponent(enhanced&&m.d.enhancedStoredName?'enhanced.png':m.d.originalName),'cache-control':'private, no-store','x-content-type-options':'nosniff','content-security-policy':"sandbox; default-src 'none'; img-src 'self' data:"}})}
 catch{return new NextResponse(null,{status:404})}}
/** حذف مدرک پیش از تأیید؛ مدرک تأییدشده را فقط کارمند می‌تواند عوض کند. */
export async function DELETE(_:NextRequest,{params}:{params:Promise<{id:string}>}){const {id}=await params;
 const m=await mine(id);if(!m)return NextResponse.json({error:'مدرک یافت نشد.'},{status:404});
 if(m.d.reviewStatus==='APPROVED')return NextResponse.json({error:'مدرک تأییدشده قابل حذف نیست.'},{status:409});
 await db.applicantIdentityDocument.delete({where:{id:m.d.id}});await removeStored(m.d.storedName);if(m.d.enhancedStoredName)await removeStored(m.d.enhancedStoredName);await audit(m.s.id,'OWN_ID_DOCUMENT_DELETED',m.d.id);
 return NextResponse.json({ok:true})}
