import {NextRequest,NextResponse} from 'next/server';
import {db} from '@/lib/db';import {requireRole} from '@/lib/auth';import {requireAfghanCitizen} from '@/lib/portal-guard';import {readDecrypted} from '@/lib/docs';
export const runtime='nodejs';
export async function GET(_:NextRequest,{params}:{params:Promise<{id:string;docId:string}>}){const {id, docId}=await params;
 const s=await requireAfghanCitizen();if(!s)return new NextResponse(null,{status:401});
 const row=await db.familyIdentityDocument.findFirst({where:{id:docId,familyMemberId:id,member:{guardianId:s.id}},select:{storedName:true,mimeType:true,originalName:true}});
 if(!row)return new NextResponse(null,{status:404});
 try{const b=await readDecrypted(row.storedName);return new NextResponse(new Uint8Array(b),{headers:{'content-type':row.mimeType,'content-disposition':`inline; filename="${encodeURIComponent(row.originalName)}"`,'cache-control':'private, no-store','x-content-type-options':'nosniff'}})}catch{return new NextResponse(null,{status:404})}
}
