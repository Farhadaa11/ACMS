import {NextResponse} from 'next/server';import {requirePerm,forbidden} from '@/lib/guard';import {audit} from '@/lib/auth';import {allGovStates} from '@/lib/gov-integration-core';
export const dynamic='force-dynamic';
/** وضعیت اتصال به سامانه‌های دولتی؛ فقط برای IT. هیچ توکن یا نشانی در پاسخ نیست، فقط وضعیت و فیلدهای کم‌بود. */
export async function GET(){const a=await requirePerm('it.manage');if(!a)return forbidden();
 await audit(a.id,'GOV_INTEGRATION_VIEW','-').catch(()=>{});
 return NextResponse.json({systems:allGovStates(),note:'اتصال فقط با API رسمی، مجوز کتبی و احراز هویت موردتأیید سازمان مقصد معتبر است؛ تا آن زمان NOT CONNECTED.'})}
