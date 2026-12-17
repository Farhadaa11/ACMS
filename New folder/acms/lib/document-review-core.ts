export const DOCUMENT_REVIEW_STATUSES = ['PENDING','APPROVED','REJECTED','NEEDS_CORRECTION'] as const;
export type DocumentReviewStatus = typeof DOCUMENT_REVIEW_STATUSES[number];

export type ReviewDecision = Extract<DocumentReviewStatus,'APPROVED'|'REJECTED'|'NEEDS_CORRECTION'>;

/**
 * وضعیت مدرک باید fail-closed تغییر کند.
 * مدرک تأییدشده یا ردشده با درخواست «اصلاح» دوباره به‌صورت خام بازنویسی نمی‌شود؛
 * برای اصلاح، شهروند باید نسخه/مدرک جدید بارگذاری کند.
 */
export function canReviewDocument(from: DocumentReviewStatus, to: ReviewDecision): boolean {
  if (from === 'APPROVED') return false;
  if (from === 'REJECTED') return false;
  return from === 'PENDING' || from === 'NEEDS_CORRECTION';
}

export function reviewNoteRequired(to: ReviewDecision): boolean {
  return to === 'REJECTED' || to === 'NEEDS_CORRECTION';
}

export function normalizeReviewNote(note: unknown): string {
  return typeof note === 'string' ? note.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ' ').trim().slice(0, 500).trim() : '';
}

export function nextRequestDocumentStatus(statuses: string[], requiredTypes: string[]): 'APPROVED'|'REJECTED'|'NEEDS_CORRECTION'|'PENDING' {
  const latest = new Map<string,string>();
  for (const row of statuses) {
    const [type,status] = row.split(':',2);
    if (type && status && !latest.has(type)) latest.set(type,status);
  }
  const required = requiredTypes.map(t => latest.get(t));
  if (required.length && required.every(s => s === 'APPROVED')) return 'APPROVED';
  if (required.some(s => s === 'REJECTED')) return 'REJECTED';
  if (required.some(s => s === 'NEEDS_CORRECTION')) return 'NEEDS_CORRECTION';
  return 'PENDING';
}
