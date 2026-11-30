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

/**
 * قفل بازبینی اجباری: پرونده فقط وقتی از مرحلهٔ «بازبینی مدارک» عبور می‌کند که آخرین وضعیت هر مدرک الزامی APPROVED باشد.
 * statuses باید به‌صورت «نوع:وضعیت» و جدیدترین‌ها اول باشد (همان قرارداد nextRequestDocumentStatus).
 * سرویس بدون مدرک الزامی چیزی برای بازبینی ندارد و مجاز است.
 */
export function canLeaveDocumentReview(statuses: string[], requiredTypes: string[]): { ok: true } | { ok: false; reason: 'DOCS_NOT_APPROVED' | 'DOCS_REJECTED' | 'DOCS_NEED_CORRECTION' } {
  if (requiredTypes.length === 0) return { ok: true };
  const s = nextRequestDocumentStatus(statuses, requiredTypes);
  if (s === 'APPROVED') return { ok: true };
  return { ok: false, reason: s === 'REJECTED' ? 'DOCS_REJECTED' : s === 'NEEDS_CORRECTION' ? 'DOCS_NEED_CORRECTION' : 'DOCS_NOT_APPROVED' };
}

/** چک‌لیست پروندهٔ سند رفت‌وبرگشت دانشجویی؛ category همان نوع سند در مدل Document است.
 * برای هر category فقط آخرین نسخه معتبر شمرده می‌شود تا بارگذاری مجدد/اصلاح جای نسخه قبلی را بگیرد.
 */
export const STUDENT_TRAVEL_REQUIRED_TYPES = ['AMAYESH', 'UNIVERSITY_LETTER', 'STUDENT_CARD'] as const;
export function checkStudentTravelRequestDocuments(rows: { category: string; status: string; version: number }[]): { ok: true } | { ok: false; missing: string[] } {
  const latest = new Map<string, { status: string; version: number }>();
  for (const row of rows) {
    const prev = latest.get(row.category);
    if (!prev || row.version > prev.version) latest.set(row.category, { status: row.status, version: row.version });
  }
  const missing = STUDENT_TRAVEL_REQUIRED_TYPES.filter(type => latest.get(type)?.status !== 'APPROVED');
  return missing.length ? { ok: false, missing: [...missing] } : { ok: true };
}

/** نام مرحلهٔ بازبینی مدارک در Workflow باید از قراردادهای شناخته‌شده پیروی کند. */
export function isDocumentReviewStep(code: string): boolean {
  const normalized = String(code || '').trim().toUpperCase().replace(/[\s-]+/g, '_');
  return ['DOCUMENT_REVIEW', 'DOCUMENTS_REVIEW', 'DOC_REVIEW', 'CASE_REVIEW', 'CONSULAR_REVIEW', 'DEPARTMENT_REVIEW'].includes(normalized);
}
