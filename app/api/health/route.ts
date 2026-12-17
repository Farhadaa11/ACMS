import { NextResponse } from 'next/server';
import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { bearerMatches } from '@/lib/http-core';
import { healthBody } from '@/lib/health-core';
import { existsSync, accessSync, constants, statSync } from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { requireAv } from '@/lib/upload-guard';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

/** ClamAV liveness (PING/PONG). Only consulted when AV is required (production fail-closed). */
function pingClamd(): Promise<boolean> {
  return new Promise((res) => {
    const host = process.env.CLAMD_HOST;
    if (!host) return res(false);
    const s = net.connect(Number(process.env.CLAMD_PORT || 3310), host);
    let settled = false;
    const done = (v: boolean) => { if (!settled) { settled = true; s.destroy(); res(v); } };
    const t = setTimeout(() => done(false), 3000);
    s.on('error', () => { clearTimeout(t); done(false); });
    s.on('connect', () => s.write('nPING\0'));
    s.on('data', (d) => { clearTimeout(t); done(d.toString().includes('PONG')); });
  });
}

export async function GET(req: NextRequest) {
  const started = Date.now();
  const checks: Record<string, boolean> = {
    database: false,
    backupStorage: false,
    documentStorage: false,
    antivirus: false,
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

  // Antivirus is part of readiness only where scanning is mandatory (production REQUIRE_AV=1).
  checks.antivirus = requireAv() ? await pingClamd() : true;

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
