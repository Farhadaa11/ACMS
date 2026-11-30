import { NextRequest, NextResponse } from 'next/server';
import type { LoginDeps, Out } from './login-core';
import { getMobileDeps } from './deps';
import { pickClientIp, trustedHops } from '@/lib/http-core';
import { parseMobileAuthBody, mobileAuthError } from './request-core.mjs';

const clientIp = (req: NextRequest) => pickClientIp(req.headers.get('x-forwarded-for'), req.headers.get('x-real-ip'), trustedHops());
const baseHeaders = (requestId: string) => ({
  'Cache-Control': 'no-store, private',
  'Pragma': 'no-cache',
  'X-Content-Type-Options': 'nosniff',
  'X-Request-Id': requestId,
});

export async function runMobileRoute(req: NextRequest, handler: (d: LoginDeps, r: { body: unknown; ip: string; userAgent: string; requestId: string }) => Promise<Out>) {
  const requestId = crypto.randomUUID();
  const headers = baseHeaders(requestId);
  let raw: string;
  try { raw = await req.text(); } catch {
    const out = mobileAuthError(400, 'BAD_REQUEST', requestId);
    return NextResponse.json(out.body, { status: out.status, headers });
  }
  const parsed = parseMobileAuthBody(raw, req.headers.get('content-type'));
  if (!parsed.ok) {
    const out = mobileAuthError(parsed.status, parsed.code, requestId);
    return NextResponse.json(out.body, { status: out.status, headers });
  }
  try {
    const out = await handler(getMobileDeps(), {
      body: parsed.body,
      ip: clientIp(req),
      userAgent: (req.headers.get('user-agent') ?? '').slice(0, 200),
      requestId,
    });
    return NextResponse.json(out.body, { status: out.http, headers: { ...headers, ...out.headers } });
  } catch (error) {
    // Never expose configuration, database, token or adapter exceptions in an auth response.
    console.error('[mobile-auth-route] request failed', error instanceof Error ? error.message : 'unknown error');
    const out = mobileAuthError(503, 'SERVICE_UNAVAILABLE', requestId);
    return NextResponse.json(out.body, { status: out.status, headers });
  }
}
