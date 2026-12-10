export interface VideoEvidence { videoId: string; requestId: string; citizenId: string; durationSec: number; recordedAt: string; storageKey: string; }

export interface VerificationResult { videoId: string; faceMatch: 'MATCH'|'MISMATCH'|'UNCERTAIN'; liveness: 'PASS'|'FAIL'|'UNKNOWN'; speechContent: 'OK'|'MISMATCH'|'UNKNOWN'; reviewRequired: boolean; }

export function validateDuration(d: number): { ok: boolean; reason?: string } {
  if (d < 15 || d > 20) return { ok: false, reason: 'INVALID_DURATION' };
  return { ok: true };
}

export function requiresManualReview(r: VerificationResult): boolean {
  return r.faceMatch !== 'MATCH' || r.liveness !== 'PASS' || r.speechContent !== 'OK';
}

export function canGenerateInvoice(r?: VerificationResult): boolean {
  if (!r) return false;
  return r.faceMatch === 'MATCH' && r.liveness === 'PASS' && r.speechContent === 'OK' && !r.reviewRequired;
}
