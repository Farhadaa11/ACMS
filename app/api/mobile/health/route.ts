import { NextResponse } from 'next/server';
export const dynamic = 'force-dynamic';
// سلامت سبک برای dev و load balancer؛ هیچ اطلاعات داخلی/نسخه/راز برنمی‌گرداند.
export const GET = () => NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
