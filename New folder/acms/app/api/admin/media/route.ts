import {NextRequest,NextResponse} from 'next/server';import {db} from '@/lib/db';import {audit} from '@/lib/auth';import {actor,forbidden,badInput,tooMany} from '@/lib/guard';import {saveImage,MAX_UPLOAD} from '@/lib/media';import {rateLimitShared} from '@/lib/ratelimit-shared';
export const dynamic='force-dynamic';
const can=(a:any)=>a&&['media.upload','design.manage','gallery.manage'].some(p=>a.permissions.includes(p));
export async function GET(){const a=await actor();if(!can(a))return forbidden();return NextResponse.json(await db.media.findMany({orderBy:{createdAt:'desc'},take:100}))}
export async function POST(req:NextRequest){const a=await actor();if(!can(a))return forbidden();const rl=await rateLimitShared('upload:'+a!.id,30,60_000);if(!rl.ok)return tooMany(rl.retryAfter);
 const f=await req.formData().catch(()=>null);const file=f?.get('file');const alt=String(f?.get('alt')||'').trim();
 if(!(file instanceof File)||!alt||alt.length<3)return badInput('فایل و متن جایگزین (alt) الزامی است.');if(file.size>MAX_UPLOAD)return badInput('حداکثر حجم ۴ مگابایت است.');
 try{const {media,optimized}=await saveImage(Buffer.from(await file.arrayBuffer()),alt,a!.id);await audit(a!.id,'MEDIA_UPLOADED',media.id,JSON.stringify({size:media.size,optimized}));return NextResponse.json({id:media.id,url:'/api/media/'+media.id,optimized},{status:201})}catch(e:any){return badInput(e?.message||'آپلود انجام نشد.')}}
