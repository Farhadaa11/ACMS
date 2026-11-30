import {NextRequest,NextResponse} from 'next/server';
import {getSession,audit} from '@/lib/auth';import {actor} from '@/lib/guard';import {loadPhoto} from '@/lib/face/store';import {canViewStaffBiometricPhoto} from '@/lib/biometric-access-core';import {recordSecurityEvent} from '@/lib/security-events';
export const dynamic='force-dynamic';export const runtime='nodejs';
/** نمایش عکس مرجع بیومتریک (رمزگشایی‌شده، بدون کش): فقط خود شخص یا مدیر کل. مدیر شعبه می‌تواند ثبت/جایگزین کند ولی هرگز نمی‌خواند. */
export async function GET(_:NextRequest,{params}:{params:Promise<{userId:string}>}){const {userId}=await params;
 const s=await getSession();if(!s)return new NextResponse(null,{status:401});
 const a=await actor();const ok=!!a&&canViewStaffBiometricPhoto(a,userId);
 if(!ok){await recordSecurityEvent('ACCESS_DENIED',{userId:s.id,path:'/api/face/photo',detail:'biometric-photo'});await audit(s.id,'BIOMETRIC_PHOTO_DENIED',userId);return new NextResponse(null,{status:404})}
 await audit(s.id,'BIOMETRIC_PHOTO_VIEWED',userId);
 const p=await loadPhoto(userId);if(!p)return new NextResponse(null,{status:404});
 return new NextResponse(new Uint8Array(p.buf),{headers:{'content-type':p.mime,'cache-control':'private, no-store','x-content-type-options':'nosniff'}})}
