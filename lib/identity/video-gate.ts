import { db } from '@/lib/db';
import { durationInRange } from './video-verification';

/**
 * Server-side gate: a citizen may submit an application only after uploading a
 * verification video whose ACTUAL probed duration is within the mandatory window
 * and which is still fresh. The gate reads the same audit-ledger evidence the
 * upload route writes (`VERIFICATION_VIDEO_UPLOADED`); legacy entries without a
 * probed `actualDurationSec` never satisfy the gate.
 *
 * Activation: `ACMS_REQUIRE_VERIFICATION_VIDEO=1` forces on; `=0` forces off;
 * unset ⇒ on in production, off otherwise. The production env validator requires
 * the explicit `=1` so a deployed instance cannot silently run ungated.
 */
export const VERIFICATION_VIDEO_ACTION = 'VERIFICATION_VIDEO_UPLOADED';

export interface LatestVideoEvidence {
  at: Date;
  actualDurationSec: number | null;
  scan: string | null;
}

export function videoGateActive(env: NodeJS.ProcessEnv = process.env): boolean {
  const v = env.ACMS_REQUIRE_VERIFICATION_VIDEO;
  if (v === '1') return true;
  if (v === '0') return false;
  return env.NODE_ENV === 'production';
}

export function videoFreshHours(env: NodeJS.ProcessEnv = process.env): number {
  const n = Number(env.ACMS_VERIFICATION_VIDEO_FRESH_HOURS);
  if (!Number.isFinite(n) || n <= 0) return 24;
  return Math.min(720, Math.max(1, Math.floor(n)));
}

export async function findLatestVerificationVideo(userId: string): Promise<LatestVideoEvidence | null> {
  const row = await db.auditLog.findFirst({
    where: { userId, action: VERIFICATION_VIDEO_ACTION },
    orderBy: { createdAt: 'desc' },
    select: { detail: true, createdAt: true },
  });
  if (!row || !row.detail) return null;
  try {
    const j = JSON.parse(row.detail) as Record<string, unknown>;
    const actual = typeof j.actualDurationSec === 'number' && Number.isFinite(j.actualDurationSec) ? j.actualDurationSec : null;
    return { at: row.createdAt, actualDurationSec: actual, scan: typeof j.scan === 'string' ? j.scan : null };
  } catch {
    return null;
  }
}

export type GateVerdict =
  | { ok: true; evidence: LatestVideoEvidence }
  | { ok: false; reason: 'MISSING' | 'STALE' | 'DURATION' | 'SCAN' };

export async function checkVerificationVideoGate(
  userId: string,
  opts: {
    now?: Date;
    env?: NodeJS.ProcessEnv;
    findLatest?: (userId: string) => Promise<LatestVideoEvidence | null>;
  } = {},
): Promise<GateVerdict> {
  const env = opts.env ?? process.env;
  const now = opts.now ?? new Date();
  const findLatest = opts.findLatest ?? findLatestVerificationVideo;
  const latest = await findLatest(userId).catch(() => null);
  if (!latest) return { ok: false, reason: 'MISSING' };
  if (latest.scan === 'INFECTED' || latest.scan === 'ERROR') return { ok: false, reason: 'SCAN' };
  if (latest.actualDurationSec === null || !durationInRange(latest.actualDurationSec)) return { ok: false, reason: 'DURATION' };
  const maxAgeMs = videoFreshHours(env) * 3_600_000;
  if (now.getTime() - latest.at.getTime() > maxAgeMs) return { ok: false, reason: 'STALE' };
  return { ok: true, evidence: latest };
}
