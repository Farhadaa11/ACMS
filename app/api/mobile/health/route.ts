import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
export const dynamic = 'force-dynamic';
// سلامت سبک؛ برخلاف نسخهٔ قبلی فقط {"ok":true} ثابت نیست: اتصال واقعی دیتابیس آزموده می‌شود تا لودبالانسر نمونهٔ بدون DB را route نکند. هیچ اطلاعات داخلی/نسخه/راز برنمی‌گرداند.
export const GET = async () => {
  const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
  try {
    await db.$queryRawUnsafe('SELECT 1');
    return NextResponse.json({ ok: true }, { headers });
  } catch {
    return NextResponse.json({ ok: false }, { status: 503, headers });
  }
};
