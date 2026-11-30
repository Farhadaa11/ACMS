import { isDocumentReviewStep } from './document-review-core';
import { checklist, readiness } from './service-docs-core';
import { officialBlockers, officialFingerprintContext } from './official-forms/state-core';
import { requiresVerifiedPaymentBeforeStep, requiresDocumentApprovalBeforeLeavingStep, requiresDedicatedStatusFlow } from './workflow-gates-core';
import { pickTariff } from './tariff-core';
// موتور Workflow قابل‌پیکربندی و نسخه‌بندی‌شده (Stage 30) — منطق خالص + اجرای اتمی با تزریق db.
export type StepDef = { order: number; code: string; name: string; requiredPermission: string; approverRole?: string | null; requireDistinctApprover?: boolean; slaHours?: number | null; mapsToStatus?: string | null };
export type VersionStatus = 'DRAFT' | 'PUBLISHED' | 'RETIRED';
export type Action = 'APPROVE' | 'REJECT' | 'RETURN';
export type InstanceState = { id: string; requestId: string; versionId: string; status: 'ACTIVE' | 'COMPLETED' | 'REJECTED' | 'CANCELLED'; currentStepOrder: number; rev: number };

/** فقط پیش‌نویس قابل ویرایش است؛ نسخهٔ منتشرشده تغییرناپذیر است. */
export const canEditVersion = (s: string) => s === 'DRAFT';

/** مجموعه‌های مرجع اختیاری: با دادن آن‌ها مجوز/وضعیت/نقش ناشناخته (مثلاً غلط املایی) رد می‌شود و گام غیرقابل‌تأیید ساخته نمی‌شود. */
export type KnownSets = { permissions?: readonly string[]; statuses?: readonly string[]; roles?: readonly string[] };

export function validateSteps(steps: StepDef[], known: KnownSets = {}): string[] {
  const e: string[] = [];
  if (steps.length === 0) return ['NO_STEPS'];
  const sorted = [...steps].sort((a, b) => a.order - b.order);
  sorted.forEach((s, i) => { if (s.order !== i + 1) e.push('ORDER_NOT_CONTIGUOUS'); });
  if (new Set(steps.map(s => s.code)).size !== steps.length) e.push('DUPLICATE_CODE');
  for (const s of steps) {
    if (!s.requiredPermission) e.push(`NO_PERMISSION:${s.code}`);
    if (s.slaHours != null && !(s.slaHours > 0 && s.slaHours <= 24 * 365)) e.push(`BAD_SLA:${s.code}`);
    if (known.permissions && s.requiredPermission && !known.permissions.includes(s.requiredPermission)) e.push(`UNKNOWN_PERMISSION:${s.code}`);
    if (known.statuses && s.mapsToStatus && !known.statuses.includes(s.mapsToStatus)) e.push(`UNKNOWN_STATUS:${s.code}`);
    if (s.mapsToStatus && requiresDedicatedStatusFlow(s.mapsToStatus)) e.push(`DEDICATED_STATUS_FLOW_REQUIRED:${s.code}`);
    if (known.roles && s.approverRole && !known.roles.includes(s.approverRole)) e.push(`UNKNOWN_ROLE:${s.code}`);
  }
  return [...new Set(e)];
}

export type Actor = { id: string; role: string; permissions: readonly string[] };
export type DecideIn = { instance: InstanceState; steps: StepDef[]; action: Action; actor: Actor; priorApproverIds: readonly string[]; reason?: string };
export type DecideOut =
  | { ok: true; next: { status: InstanceState['status']; currentStepOrder: number }; targetStatus: string | null }
  | { ok: false; code: 'NOT_ACTIVE' | 'NO_STEP' | 'FORBIDDEN' | 'ROLE_MISMATCH' | 'SAME_APPROVER' | 'REASON_REQUIRED' | 'CANNOT_RETURN' };

export function decide(i: DecideIn): DecideOut {
  if (i.instance.status !== 'ACTIVE') return { ok: false, code: 'NOT_ACTIVE' };
  const steps = [...i.steps].sort((a, b) => a.order - b.order);
  const cur = steps.find(s => s.order === i.instance.currentStepOrder);
  if (!cur) return { ok: false, code: 'NO_STEP' };
  if (!i.actor.permissions.includes(cur.requiredPermission)) return { ok: false, code: 'FORBIDDEN' };
  if (cur.approverRole && i.actor.role !== cur.approverRole) return { ok: false, code: 'ROLE_MISMATCH' };
  const needReason = i.action !== 'APPROVE';
  if (needReason && (!i.reason || i.reason.trim().length < 5)) return { ok: false, code: 'REASON_REQUIRED' };
  if (i.action === 'REJECT') return { ok: true, next: { status: 'REJECTED', currentStepOrder: cur.order }, targetStatus: 'REJECTED' };
  if (i.action === 'RETURN') {
    const prev = steps.find(s => s.order === cur.order - 1);
    if (!prev) return { ok: false, code: 'CANNOT_RETURN' };
    return { ok: true, next: { status: 'ACTIVE', currentStepOrder: prev.order }, targetStatus: prev.mapsToStatus ?? null };
  }
  if (cur.requireDistinctApprover !== false && i.priorApproverIds.includes(i.actor.id)) return { ok: false, code: 'SAME_APPROVER' };
  const nxt = steps.find(s => s.order === cur.order + 1); // پرش از مرحله ممکن نیست: فقط مرحلهٔ بعدی
  if (!nxt) return { ok: true, next: { status: 'COMPLETED', currentStepOrder: cur.order }, targetStatus: cur.mapsToStatus ?? null };
  return { ok: true, next: { status: 'ACTIVE', currentStepOrder: nxt.order }, targetStatus: nxt.mapsToStatus ?? cur.mapsToStatus ?? null };
}

export type WfDeps = { db: any; retry: <T>(f: () => Promise<T>) => Promise<T>; canMove: (from: string, to: string) => boolean; addSlaHours?: (from: Date, h: number) => Date; now?: () => Date; serializable?: object; audit?: (tx: any, userId: string, action: string, target: string) => Promise<void> };
export type WfArgs = { instanceId: string; action: Action; actor: Actor; reason?: string; idempotencyKey: string };
export type WfResult = { ok: true; replay: boolean; status: string; currentStepOrder: number } | { ok: false; code: string };
class Abort extends Error { code: string; constructor(code: string) { super(code); this.code = code; } }

export async function performActionWith(deps: WfDeps, a: WfArgs): Promise<WfResult> {
  if (!a.idempotencyKey || a.idempotencyKey.length < 8 || a.idempotencyKey.length > 100) return { ok: false, code: 'IDEMPOTENCY_KEY_REQUIRED' };
  const now = deps.now ?? (() => new Date());
  try {
    return await deps.retry(() => deps.db.$transaction(async (tx: any): Promise<WfResult> => {
      const inst = await tx.workflowInstance.findUnique({ where: { id: a.instanceId } });
      if (!inst) return { ok: false, code: 'NOT_FOUND' };
      const dup = await tx.workflowAction.findUnique({ where: { instanceId_idempotencyKey: { instanceId: inst.id, idempotencyKey: a.idempotencyKey } }, select: { actorId: true, action: true } });
      if (dup) {
        // کلید تکراری فقط برای همان عامل و همان عملیات replay محسوب می‌شود؛ حدس کلید نباید پاسخ موفق بسازد.
        if (dup.actorId !== a.actor.id || dup.action !== a.action) return { ok: false, code: 'IDEMPOTENCY_KEY_CONFLICT' };
        return { ok: true, replay: true, status: inst.status, currentStepOrder: inst.currentStepOrder };
      }
      const steps: StepDef[] = await tx.workflowStep.findMany({ where: { versionId: inst.versionId }, orderBy: { order: 'asc' } });
      // تأیید قبلی همان گام پس از RETURN نباید کارشناس اصلی را برای بازبینی مجدد قفل کند؛ فقط تأییدکنندگان گام‌های دیگر متمایز شمرده می‌شوند.
      const prior = (await tx.workflowAction.findMany({ where: { instanceId: inst.id, action: 'APPROVE', stepOrder: { not: inst.currentStepOrder } }, select: { actorId: true } })).map((r: any) => r.actorId);
      const d = decide({ instance: inst, steps, action: a.action, actor: a.actor, priorApproverIds: prior, reason: a.reason });
      if (!d.ok) return { ok: false, code: d.code };
      // گیت‌های اجباری پرونده در Backend و داخل همان تراکنش گردش‌کار اجرا می‌شوند.
      // بررسی مدارک هنگام خروج از مرحلهٔ بازبینی؛ پرداخت هنگام ورود به بررسی/عملیات بخش.
      const currentStep = steps.find(s => s.order === inst.currentStepOrder);
      const nextStep = d.next.status === 'ACTIVE' ? steps.find(s => s.order === d.next.currentStepOrder) : undefined;
      const checkDocuments = a.action === 'APPROVE' && !!currentStep && (isDocumentReviewStep(currentStep.code) || requiresDocumentApprovalBeforeLeavingStep(currentStep));
      const checkPayment = a.action === 'APPROVE' && !!nextStep && requiresVerifiedPaymentBeforeStep(nextStep);
      if (a.action === 'APPROVE' && (checkDocuments || checkPayment)) {
        const request = await tx.consularRequest.findUnique({
          where: { id: inst.requestId },
          select: {
            id: true, serviceId: true, applicantName: true, phone: true, nationalId: true, trackingCode: true,
            createdAt: true, consulateId: true, formData: true, paymentStatus: true,
            user: { select: { applicantProfile: true } },
            service: { select: { code: true, fee: true } },
            invoices: { select: { id: true, status: true } },
            payments: { select: { id: true, status: true, invoiceId: true } },
          },
        });
        if (!request) throw new Abort('REQUEST_MISSING');
        if (checkDocuments) {
          const docs = await tx.document.findMany({ where: { requestId: inst.requestId }, select: { id: true, category: true, status: true, version: true, sha256: true, scan: true } });
          let fd: Record<string, unknown> = {}; try { fd = JSON.parse(request.formData || '{}'); } catch { fd = {}; }
          const rd = readiness(checklist(request.service?.code || 'OTHER', fd, docs), 'STAFF');
          if (!rd.ok) throw new Abort('DOCUMENTS_NOT_APPROVED:' + [...rd.missing, ...rd.pending, ...rd.blocked].join(','));
          // خدمات دارای فرم رسمی فقط با عکس تأییدشده، امضای معتبر و PDF تازه اجازهٔ عبور دارند.
          const of = officialBlockers({ serviceCode: request.service?.code || 'OTHER', requestId: request.id ?? inst.requestId, applicantName: request.applicantName ?? '', formDataJson: request.formData, docs: docs.map((d: any) => ({ id: d.id ?? '', category: d.category, status: d.status, version: d.version, sha256: d.sha256 ?? null, scan: d.scan ?? null })), context: officialFingerprintContext({ phone: request.phone, nationalId: request.nationalId, trackingCode: request.trackingCode, createdAt: request.createdAt, consulateId: request.consulateId, profile: request.user?.applicantProfile ?? null }) });
          if (of.length) throw new Abort('OFFICIAL_FORM_INCOMPLETE:' + of.join(','));
        }
        if (checkPayment) {
          const invoices = request.invoices ?? [];
          const payments = request.payments ?? [];
          const tariffs = await tx.tariff.findMany({ where: { serviceId: request.serviceId }, select: { id: true, serviceId: true, consulateId: true, priceUsdCents: true, startsAt: true, endsAt: true } });
          const tariff = pickTariff(tariffs, request.serviceId, request.consulateId, now());
          const hasCharge = Number(request.service?.fee ?? 0) > 0 || Number(tariff?.priceUsdCents ?? 0) > 0 || invoices.length > 0 || payments.length > 0;
          if (hasCharge) {
            if (!invoices.length) throw new Abort('INVOICE_NOT_ISSUED');
            if (!invoices.some((x: any) => x.status === 'PAID')) throw new Abort('INVOICE_NOT_PAID');
            if (request.paymentStatus !== 'PAID' || !payments.some((x: any) => x.status === 'APPROVED' && invoices.some((iv: any) => iv.id === x.invoiceId && iv.status === 'PAID'))) throw new Abort('PAYMENT_NOT_VERIFIED');
          }
        }
      }
      const t = now();
      const newStep = steps.find(s => s.order === d.next.currentStepOrder);
      const entering = d.next.status === 'ACTIVE' ? newStep : undefined;
      const dueAt = entering?.slaHours ? (deps.addSlaHours ?? ((f: Date, h: number) => new Date(f.getTime() + h * 3_600_000)))(t, entering.slaHours) : null;
      const upd = await tx.workflowInstance.updateMany({
        where: { id: inst.id, rev: inst.rev, status: 'ACTIVE' },
        data: { status: d.next.status, currentStepOrder: d.next.currentStepOrder, rev: { increment: 1 }, stepEnteredAt: t, stepDueAt: dueAt, finishedAt: d.next.status === 'ACTIVE' ? null : t },
      });
      if (upd.count !== 1) throw new Abort('CONFLICT'); // نمونه در این فاصله توسط دیگری تغییر کرد
      const cur = steps.find(s => s.order === inst.currentStepOrder)!;
      await tx.workflowAction.create({ data: { instanceId: inst.id, stepOrder: cur.order, action: a.action, actorId: a.actor.id, reason: a.reason?.trim() ?? null, idempotencyKey: a.idempotencyKey } });
      if (d.targetStatus) { // همگام‌سازی واقعی وضعیت پروندهٔ اصلی در همین تراکنش
        if (requiresDedicatedStatusFlow(d.targetStatus)) throw new Abort('REQUEST_STATUS_REQUIRES_DEDICATED_FLOW');
        const req = await tx.consularRequest.findUnique({ where: { id: inst.requestId }, select: { id: true, status: true, consulateId: true } });
        if (!req) throw new Abort('REQUEST_MISSING');
        if (req.status !== d.targetStatus) {
          if (!deps.canMove(req.status, d.targetStatus)) throw new Abort('REQUEST_TRANSITION_FORBIDDEN');
          const r = await tx.consularRequest.updateMany({ where: { id: req.id, status: req.status }, data: { status: d.targetStatus } });
          if (r.count !== 1) throw new Abort('CONFLICT');
          await tx.requestEvent.create({ data: { requestId: req.id, status: d.targetStatus, fromStatus: req.status, consulateId: req.consulateId, message: `WORKFLOW_${a.action}`, actor: a.actor.id } });
        }
      }
      if (deps.audit) await deps.audit(tx, a.actor.id, 'WORKFLOW_' + a.action, inst.requestId + ':' + inst.id + ':' + cur.code); // ممیزی در همان تراکنش
      return { ok: true, replay: false, status: d.next.status, currentStepOrder: d.next.currentStepOrder };
    }, deps.serializable ?? { isolationLevel: 'Serializable' }));
  } catch (e: any) {
    if (e instanceof Abort) return { ok: false, code: e.code };
    if (e?.code === 'P2002') {
      // در رقابت هم‌زمان نیز مالکیت کلید را از رکورد commit‌شده بررسی می‌کنیم؛ P2002 به‌تنهایی مجوز replay نیست.
      const dup = await deps.db.workflowAction.findUnique({ where: { instanceId_idempotencyKey: { instanceId: a.instanceId, idempotencyKey: a.idempotencyKey } }, select: { actorId: true, action: true } });
      if (!dup || dup.actorId !== a.actor.id || dup.action !== a.action) return { ok: false, code: 'IDEMPOTENCY_KEY_CONFLICT' };
      const current = await deps.db.workflowInstance.findUnique({ where: { id: a.instanceId }, select: { status: true, currentStepOrder: true } });
      if (!current) return { ok: false, code: 'NOT_FOUND' };
      return { ok: true, replay: true, status: current.status, currentStepOrder: current.currentStepOrder };
    }
    throw e;
  }
}
