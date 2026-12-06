import { createHash } from 'node:crypto';
import { requirementsFor } from './required-docs-core';

export type IdentityDocumentForVerification = {
  documentType: string;
  reviewStatus: string;
  scan: string;
};

/** Verification is gated by staff-approved identity documents, never merely uploaded or pending documents. */
export function approvedIdentityGate(nationality: unknown, documents: readonly IdentityDocumentForVerification[]) {
  const requirements = requirementsFor(nationality);
  if (!requirements.length) return { ok: false as const, missing: ['NATIONALITY'] };

  const approvedTypes = new Set(
    documents
      .filter(document => document.reviewStatus === 'APPROVED' && document.scan !== 'INFECTED' && document.scan !== 'ERROR')
      .map(document => document.documentType),
  );
  const missing = requirements.filter(requirement => !requirement.anyOf.some(type => approvedTypes.has(type))).map(requirement => requirement.id);
  return missing.length ? { ok: false as const, missing } : { ok: true as const, missing: [] };
}

export const REQUEST_VERIFICATION_SESSION_TTL_MS = 15 * 60_000;
export const REQUEST_VERIFICATION_CHALLENGE_TTL_MS = 2 * 60_000;
export const REQUEST_VERIFICATION_CONSENT_VERSION = 'request-biometric-v1';

export function hashChallengeToken(token: string) {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

export function hashVoiceChallenge(token: string, text: string) {
  const normalized = text.normalize('NFKC')
    .replace(/[۰-۹]/g, digit => String(digit.charCodeAt(0) - 0x06F0))
    .replace(/[٠-٩]/g, digit => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[\s-]/g, '');
  return createHash('sha256').update(`${token}:${normalized}`, 'utf8').digest('hex');
}
