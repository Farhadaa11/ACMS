import {NextRequest,NextResponse} from 'next/server';import {db} from '@/lib/db';import {readMedia} from '@/lib/media';
export const dynamic='force-dynamic';
export async function GET(_:NextRequest,{params}:{params:Promise<{id:string}>}){const {id}=await params;
 if(!/^[a-z0-9]{20,40}$/.test(id))return new NextResponse('not found',{status:404});
 const m=await db.media.findUnique({where:{id:id}});if(!m)return new NextResponse('not found',{status:404});
 try{const b=await readMedia(m.storedName);return new NextResponse(new Uint8Array(b),{headers:{'content-type':m.mimeType,'cache-control':'public, max-age=86400, immutable','x-content-type-options':'nosniff','content-security-policy':"default-src 'none'; sandbox"}})}catch{return new NextResponse('not found',{status:404})}}
