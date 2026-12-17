export interface VideoEvidence { videoId: string; requestId: string; citizenId: string; durationSec: number; recordedAt: string; storageKey: string; }

export interface VerificationResult { videoId: string; faceMatch: 'MATCH'|'MISMATCH'|'UNCERTAIN'; liveness: 'PASS'|'FAIL'|'UNKNOWN'; speechContent: 'OK'|'MISMATCH'|'UNKNOWN'; reviewRequired: boolean; }

/** Mandatory citizen verification-video window (owner directive 2026-12-13): 20–25 s inclusive
 *  on the ACTUAL probed media duration, with ±0.5 s measurement tolerance for recorder clock
 *  granularity (container timestamps vs UI timer). Client-declared durations are never trusted. */
export const VIDEO_MIN_SEC = 20;
export const VIDEO_MAX_SEC = 25;
export const VIDEO_TOLERANCE_SEC = 0.5;

export function durationInRange(actualSec: number): boolean {
  return Number.isFinite(actualSec) && actualSec >= VIDEO_MIN_SEC - VIDEO_TOLERANCE_SEC && actualSec <= VIDEO_MAX_SEC + VIDEO_TOLERANCE_SEC;
}

export function validateDuration(d: number): { ok: boolean; reason?: string } {
  if (!durationInRange(d)) return { ok: false, reason: 'INVALID_DURATION' };
  return { ok: true };
}

export function requiresManualReview(r: VerificationResult): boolean {
  return r.faceMatch !== 'MATCH' || r.liveness !== 'PASS' || r.speechContent !== 'OK';
}

export function canGenerateInvoice(r?: VerificationResult): boolean {
  if (!r) return false;
  return r.faceMatch === 'MATCH' && r.liveness === 'PASS' && r.speechContent === 'OK' && !r.reviewRequired;
}
