// بایگانی و صدور پرونده (Stage 43) — منطق خالص + اجرای اتمی با تزریق db (همان الگوی workflow-engine-core).
// گردش: IN_PROGRESS → ARCHIVED (ثبت شمارهٔ بایگانی) → ISSUED (ثبت شمارهٔ سند صادرشده).
// قاعده: ISSUED فقط از ARCHIVED و فقط با ArchiveRecord موجود ممکن است؛ هر دو ثبت در همان تراکنش تغییر وضعیت و Audit انجام می‌شوند.
import { finalPaymentOk } from './request-status';

export type ArchiveResult =
  | { ok: true; replay?: boolean; archiveNumber: string }
  | { ok: false; code: string; detail?: string };
export type IssueResult =
  | { ok: true; replay?: boolean; documentNumber: string }
  | { ok: false; code: string; detail?: string };

const NUM_RE = /^[A-Za-z0-9\u06F0-\u06F9\u0660-\u0669][A-Za-z0-9\u06F0-\u06F9\u0660-\u0669\-\/_.]{1,39}$/;
export function normalizeRecordNumber(v: unknown): string | null {
  const s = typeof v === 'string' ? v.trim() : '';
  return NUM_RE.test(s) ? s : null;
}

/** برای هر category فقط آخرین نسخه شمرده می‌شود؛ همه باید APPROVED باشند. بدون مدرک = مجاز. */
export function docsReadyForArchive(rows: { category: string; status: string; version: number }[]): { ok: true } | { ok: false; pending: string[] } {
  const latest = new Map<string, { status: string; version: number }>();
  for (const r of rows) { const p = latest.get(r.category); if (!p || r.version > p.version) latest.set(r.category, { status: r.status, version: r.version }); }
  const pending = [...latest.entries()].filter(([, v]) => v.status !== 'APPROVED').map(([k]) => k);
  return pending.length ? { ok: false, pending } : { ok: true };
}

export function archiveEligibility(i: { status: string; fee: number; paymentStatus: string }): { ok: true } | { ok: false; code: string } {
  if (i.status !== 'IN_PROGRESS') return { ok: false, code: 'BAD_STATUS' };
  if (!finalPaymentOk(i.fee, i.paymentStatus)) return { ok: false, code: 'PAYMENT_NOT_PAID' };
  return { ok: true };
}
export function issuanceEligibility(i: { status: string; hasArchive: boolean }): { ok: true } | { ok: false; code: string } {
  if (!i.hasArchive) return { ok: false, code: 'NOT_ARCHIVED' };
  if (i.status !== 'ARCHIVED') return { ok: false, code: 'BAD_STATUS' };
  return { ok: true };
}

class Abort extends Error { code: string; detail?: string; constructor(code: string, detail?: string) { super(code); this.code = code; this.detail = detail; } }
export type Deps = {
  db: any;
  retry: <T>(fn: () => Promise<T>) => Promise<T>;
  audit: (tx: any, userId: string, action: string, target: string, detail?: string) => Promise<void>;
  serializable?: object; // سطح ایزولاسیون Serializable برای جلوگیری از دو بایگانی/صدور هم‌زمان
  now?: () => Date;
};
export type Actor = { id: string; username: string };

export async function archiveRequestWith(deps: Deps, a: { requestId: string; archiveNumber: string; actor: Actor; note?: string }): Promise<ArchiveResult> {
  const num = normalizeRecordNumber(a.archiveNumber);
  if (!num) return { ok: false, code: 'BAD_ARCHIVE_NUMBER' };
  const now = deps.now ?? (() => new Date());
  try {
    return await deps.retry(() => deps.db.$transaction(async (tx: any): Promise<ArchiveResult> => {
      const req = await tx.consularRequest.findUnique({ where: { id: a.requestId }, select: { id: true, trackingCode: true, status: true, paymentStatus: true, consulateId: true, service: { select: { fee: true } } } });
      if (!req) return { ok: false, code: 'NOT_FOUND' };
      const existing = await tx.archiveRecord.findUnique({ where: { requestId: req.id } });
      if (existing) return existing.archiveNumber === num ? { ok: true, replay: true, archiveNumber: existing.archiveNumber } : { ok: false, code: 'ALREADY_ARCHIVED' };
      const el = archiveEligibility({ status: req.status, fee: Number(req.service?.fee ?? 0), paymentStatus: req.paymentStatus });
      if (!el.ok) return el;
      const docs = await tx.document.findMany({ where: { requestId: req.id }, select: { category: true, status: true, version: true } });
      const dr = docsReadyForArchive(docs);
      if (!dr.ok) return { ok: false, code: 'DOCS_NOT_APPROVED', detail: dr.pending.join(',') };
      const t = now();
      const upd = await tx.consularRequest.updateMany({ where: { id: req.id, status: 'IN_PROGRESS' }, data: { status: 'ARCHIVED' } });
      if (upd.count !== 1) throw new Abort('CONFLICT');
      await tx.archiveRecord.create({ data: { requestId: req.id, archiveNumber: num, archivedById: a.actor.id, archivedAt: t, note: a.note ?? null } });
      await tx.requestEvent.create({ data: { requestId: req.id, status: 'ARCHIVED', fromStatus: 'IN_PROGRESS', message: 'پرونده بایگانی شد؛ شمارهٔ بایگانی ' + num, actor: a.actor.username, consulateId: req.consulateId } });
      await deps.audit(tx, a.actor.id, 'CASE_ARCHIVED', req.trackingCode, num);
      return { ok: true, archiveNumber: num };
    }, deps.serializable));
  } catch (e: any) {
    if (e instanceof Abort) return { ok: false, code: e.code, detail: e.detail };
    if (e?.code === 'P2002') return { ok: false, code: 'ARCHIVE_NUMBER_TAKEN' }; // یکتایی شمارهٔ بایگانی توسط DB
    throw e;
  }
}

export async function issueRequestWith(deps: Deps, a: { requestId: string; documentNumber: string; actor: Actor; fileDocumentId?: string | null; note?: string }): Promise<IssueResult> {
  const num = normalizeRecordNumber(a.documentNumber);
  if (!num) return { ok: false, code: 'BAD_DOCUMENT_NUMBER' };
  const now = deps.now ?? (() => new Date());
  try {
    return await deps.retry(() => deps.db.$transaction(async (tx: any): Promise<IssueResult> => {
      const req = await tx.consularRequest.findUnique({ where: { id: a.requestId }, select: { id: true, trackingCode: true, status: true, consulateId: true, service: { select: { code: true } } } });
      if (!req) return { ok: false, code: 'NOT_FOUND' };
      const existing = await tx.issuanceRecord.findUnique({ where: { requestId: req.id } });
      if (existing) return existing.documentNumber === num ? { ok: true, replay: true, documentNumber: existing.documentNumber } : { ok: false, code: 'ALREADY_ISSUED' };
      const archive = await tx.archiveRecord.findUnique({ where: { requestId: req.id } });
      const el = issuanceEligibility({ status: req.status, hasArchive: !!archive });
      if (!el.ok) return el;
      if (a.fileDocumentId) {
        const f = await tx.document.findFirst({ where: { id: a.fileDocumentId, requestId: req.id }, select: { id: true } });
        if (!f) return { ok: false, code: 'FILE_NOT_IN_CASE' }; // سند نهایی باید متعلق به همین پرونده باشد (IDOR)
      }
      const t = now();
      const upd = await tx.consularRequest.updateMany({ where: { id: req.id, status: 'ARCHIVED' }, data: { status: 'ISSUED' } });
      if (upd.count !== 1) throw new Abort('CONFLICT');
      await tx.issuanceRecord.create({ data: { requestId: req.id, docType: req.service?.code ?? 'UNKNOWN', documentNumber: num, issuedById: a.actor.id, issuedAt: t, fileDocumentId: a.fileDocumentId ?? null, note: a.note ?? null } });
      await tx.requestEvent.create({ data: { requestId: req.id, status: 'ISSUED', fromStatus: 'ARCHIVED', message: 'سند صادر شد؛ شمارهٔ سند ' + num, actor: a.actor.username, consulateId: req.consulateId } });
      await deps.audit(tx, a.actor.id, 'CASE_ISSUED', req.trackingCode, num);
      return { ok: true, documentNumber: num };
    }, deps.serializable));
  } catch (e: any) {
    if (e instanceof Abort) return { ok: false, code: e.code, detail: e.detail };
    if (e?.code === 'P2002') return { ok: false, code: 'DOCUMENT_NUMBER_TAKEN' };
    throw e;
  }
}
