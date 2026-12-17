import { NextResponse } from 'next/server';
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { bearerMatches } from '@/lib/http-core';
import { healthBody } from '@/lib/health-core';
import { existsSync, accessSync, constants, statSync } from 'node:fs';
import path from 'node:path';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(req: NextRequest) {
  const started = Date.now();
  const checks: Record<string, boolean> = {
    database: false,
    backupStorage: false,
    documentStorage: false,
  };

  try {
    await db.$queryRaw`SELECT 1`;
    checks.database = true;
  } catch {}

  for (const [name, rel] of [
    ['backupStorage', 'storage/backups'],
    ['documentStorage', 'storage/documents'],
  ] as const) {
    const p = path.join(process.cwd(), rel);
    try {
      if (!existsSync(p)) throw new Error('required storage directory is missing');
      const st = statSync(p);
      if (!st.isDirectory()) throw new Error('storage path is not a directory');
      accessSync(p, constants.R_OK | constants.W_OK);
      checks[name] = true;
    } catch {}
  }

  const detailed = bearerMatches(req.headers.get('authorization'), process.env.CRON_SECRET);
  const { body, httpStatus } = healthBody({ checks, latencyMs: Date.now() - started, uptimeSeconds: Math.floor(process.uptime()), now: new Date(), detailed });

  return NextResponse.json(body, {
    status: httpStatus,
    headers: {
      'cache-control': 'no-store, max-age=0',
      'x-content-type-options': 'nosniff',
    },
  });
}
