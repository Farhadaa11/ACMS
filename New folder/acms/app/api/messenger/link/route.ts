import {NextResponse} from 'next/server';
import {db} from '@/lib/db';import {getSession,audit} from '@/lib/auth';import {rateLimitShared} from '@/lib/ratelimit-shared';
import {createLinkCode,unlink,activeLink,isActive} from '@/lib/notifications/service';
import {LINK_TTL_MS} from '@/lib/notifications/messenger-core';
export const dynamic='force-dynamic';
// اتصال حساب روبیکای خودِ کاربر وارد‌شده؛ هر کاربر فقط وضعیت و اتصال خودش را می‌بیند/تغییر می‌دهد (userId از نشست، نه از ورودی).
async function me(){const s=await getSession();if(!s)return null;const u=await db.user.findUnique({where:{id:s.id},select:{id:true,active:true}});return u?.active?u.id:null}
export async function GET(){const id=await me();if(!id)return NextResponse.json({error:'ابتدا وارد شوید.'},{status:401});
 const l=await activeLink(id);return NextResponse.json({enabled:await isActive(),linked:!!l,linkedAt:l?.linkedAt??null,botUsername:process.env.RUBIKA_BOT_USERNAME||null})}
export async function POST(){const id=await me();if(!id)return NextResponse.json({error:'ابتدا وارد شوید.'},{status:401});
 if(!(await isActive()))return NextResponse.json({error:'اتصال روبیکا در حال حاضر فعال نیست.',code:'NOT_CONFIGURED'},{status:503});
 const rl=await rateLimitShared('link:'+id,5,10*60_000);if(!rl.ok)return NextResponse.json({error:'تعداد درخواست زیاد است. کمی بعد تلاش کنید.'},{status:429});
 const r=await createLinkCode(id);if(!r.ok)return NextResponse.json({error:'تعداد درخواست زیاد است. کمی بعد تلاش کنید.'},{status:429});
 return NextResponse.json({code:r.code,expiresAt:r.expiresAt,ttlMinutes:LINK_TTL_MS/60000,botUsername:process.env.RUBIKA_BOT_USERNAME||null},{headers:{'cache-control':'no-store'}})}
export async function DELETE(){const id=await me();if(!id)return NextResponse.json({error:'ابتدا وارد شوید.'},{status:401});
 const ok=await unlink(id);await audit(id,'MESSENGER_UNLINKED','RUBIKA').catch(()=>{});return NextResponse.json({ok})}
