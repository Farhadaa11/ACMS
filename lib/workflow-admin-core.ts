// مدیریت Workflow (تعریف، پیش‌نویس، انتشار، شروع) + تمدید و اسکن SLA مرحله‌ای — با تزریق db؛ همه در تراکنش.
import { validateSteps, type StepDef, type KnownSets } from './workflow-engine-core.ts';
import { validateExtension, scanSla } from './sla-engine-core.ts';
import { isWorkflowStartableStatus, requiresVerifiedPaymentBeforeStep } from './workflow-gates-core';
import { pickTariff } from './tariff-core';

type Audit = (tx: any, userId: string, action: string, target: string) => Promise<void>;
export type AdminDeps = { known?: KnownSets; db: any; retry: <T>(f: () => Promise<T>) => Promise<T>; serializable?: object; audit?: Audit; now?: () => Date; addSlaHours?: (f: Date, h: number) => Date };
export type Who = { id: string; isSuper: boolean; consulateId: string | null };
export type Res<T = {}> = ({ ok: true } & T) | { ok: false; code: string; detail?: string };
const SER = { isolationLevel: 'Serializable' };
const inScope = (w: Who, defConsulateId: string | null) => w.isSuper || (defConsulateId !== null && defConsulateId === w.consulateId); // مدیر شعبه فقط Workflow شعبهٔ خودش
const stepRows = (versionId: string, steps: StepDef[]) => steps.map(s => ({ versionId, order: s.order, code: s.code, name: s.name, requiredPermission: s.requiredPermission, approverRole: s.approverRole ?? null, requireDistinctApprover: s.requireDistinctApprover !== false, slaHours: s.slaHours ?? null, mapsToStatus: s.mapsToStatus ?? null }));

export async function createDefinitionWith(d: AdminDeps, w: Who, a: { code: string; name: string; serviceCode?: string | null; consulateId: string | null; steps: StepDef[] }): Promise<Res<{ definitionId: string; versionId: string }>> {
  if (!inScope(w, a.consulateId)) return { ok: false, code: 'FORBIDDEN_SCOPE' };
  const errs = validateSteps(a.steps, d.known); if (errs.length) return { ok: false, code: 'INVALID_STEPS', detail: errs.join(',') };
  try {
    return await d.retry(() => d.db.$transaction(async (tx: any) => {
      const def = await tx.workflowDefinition.create({ data: { code: a.code, name: a.name, serviceCode: a.serviceCode ?? null, consulateId: a.consulateId, createdById: w.id } });
      const v = await tx.workflowVersion.create({ data: { definitionId: def.id, version: 1, status: 'DRAFT' } });
      await tx.workflowStep.createMany({ data: stepRows(v.id, a.steps) });
      if (d.audit) await d.audit(tx, w.id, 'WORKFLOW_DEFINED', def.code);
      return { ok: true as const, definitionId: def.id, versionId: v.id };
    }, d.serializable ?? SER));
  } catch (e: any) { if (e?.code === 'P2002') return { ok: false, code: 'CODE_EXISTS' }; throw e; }
}

/** جایگزینی گام‌های یک پیش‌نویس؛ نسخهٔ منتشرشده هرگز ویرایش نمی‌شود. */
export async function replaceDraftStepsWith(d: AdminDeps, w: Who, a: { versionId: string; steps: StepDef[] }): Promise<Res> {
  const errs = validateSteps(a.steps, d.known); if (errs.length) return { ok: false, code: 'INVALID_STEPS', detail: errs.join(',') };
  return d.retry(() => d.db.$transaction(async (tx: any): Promise<Res> => {
    const v = await tx.workflowVersion.findUnique({ where: { id: a.versionId }, include: { definition: true } });
    if (!v) return { ok: false, code: 'NOT_FOUND' };
    if (!inScope(w, v.definition.consulateId)) return { ok: false, code: 'FORBIDDEN_SCOPE' };
    if (v.status !== 'DRAFT') return { ok: false, code: 'VERSION_IMMUTABLE' };
    await tx.workflowStep.deleteMany({ where: { versionId: v.id } });
    await tx.workflowStep.createMany({ data: stepRows(v.id, a.steps) });
    if (d.audit) await d.audit(tx, w.id, 'WORKFLOW_DRAFT_UPDATED', v.definition.code + ':v' + v.version);
    return { ok: true };
  }, d.serializable ?? SER));
}

/** پیش‌نویس جدید از آخرین نسخه (برای تغییر Workflow منتشرشده). */
export async function newDraftWith(d: AdminDeps, w: Who, a: { definitionId: string }): Promise<Res<{ versionId: string; version: number }>> {
  try {
    return await d.retry(() => d.db.$transaction(async (tx: any): Promise<Res<{ versionId: string; version: number }>> => {
      const def = await tx.workflowDefinition.findUnique({ where: { id: a.definitionId } });
      if (!def) return { ok: false, code: 'NOT_FOUND' };
      if (!inScope(w, def.consulateId)) return { ok: false, code: 'FORBIDDEN_SCOPE' };
      const vs = await tx.workflowVersion.findMany({ where: { definitionId: def.id }, orderBy: { version: 'desc' }, include: { steps: { orderBy: { order: 'asc' } } } });
      if (vs.some((x: any) => x.status === 'DRAFT')) return { ok: false, code: 'DRAFT_EXISTS' };
      const last = vs[0];
      const nv = await tx.workflowVersion.create({ data: { definitionId: def.id, version: (last?.version ?? 0) + 1, status: 'DRAFT' } });
      if (last?.steps?.length) await tx.workflowStep.createMany({ data: stepRows(nv.id, last.steps) });
      if (d.audit) await d.audit(tx, w.id, 'WORKFLOW_DRAFT_CREATED', def.code + ':v' + nv.version);
      return { ok: true, versionId: nv.id, version: nv.version };
    }, d.serializable ?? SER));
  } catch (e: any) { if (e?.code === 'P2002') return { ok: false, code: 'CONFLICT' }; throw e; }
}

export async function publishVersionWith(d: AdminDeps, w: Who, a: { versionId: string }): Promise<Res<{ version: number }>> {
  return d.retry(() => d.db.$transaction(async (tx: any): Promise<Res<{ version: number }>> => {
    const v = await tx.workflowVersion.findUnique({ where: { id: a.versionId }, include: { definition: true, steps: { orderBy: { order: 'asc' } } } });
    if (!v) return { ok: false, code: 'NOT_FOUND' };
    if (!inScope(w, v.definition.consulateId)) return { ok: false, code: 'FORBIDDEN_SCOPE' };
    if (v.status !== 'DRAFT') return { ok: false, code: 'ALREADY_PUBLISHED' };
    const errs = validateSteps(v.steps, d.known); if (errs.length) return { ok: false, code: 'INVALID_STEPS', detail: errs.join(',') };
    const c = await tx.workflowVersion.updateMany({ where: { id: v.id, status: 'DRAFT' }, data: { status: 'PUBLISHED', publishedAt: (d.now ?? (() => new Date()))(), publishedById: w.id } });
    if (c.count !== 1) return { ok: false, code: 'CONFLICT' };
    await tx.workflowVersion.updateMany({ where: { definitionId: v.definitionId, status: 'PUBLISHED', id: { not: v.id } }, data: { status: 'RETIRED' } }); // نمونه‌های در جریان همان نسخهٔ قبلی را ادامه می‌دهند
    if (d.audit) await d.audit(tx, w.id, 'WORKFLOW_PUBLISHED', v.definition.code + ':v' + v.version);
    return { ok: true, version: v.version };
  }, d.serializable ?? SER));
}

/** شروع Workflow برای پرونده با آخرین نسخهٔ منتشرشده؛ هر پرونده یک نمونهٔ فعال (یکتایی در DB). */
export async function startInstanceWith(d: AdminDeps, w: Who, a: { requestId: string; definitionId: string }): Promise<Res<{ instanceId: string; version: number }>> {
  try {
    return await d.retry(() => d.db.$transaction(async (tx: any): Promise<Res<{ instanceId: string; version: number }>> => {
      const def = await tx.workflowDefinition.findUnique({ where: { id: a.definitionId } });
      if (!def) return { ok: false, code: 'NOT_FOUND' };
      const req = await tx.consularRequest.findUnique({ where: { id: a.requestId }, select: { id: true, serviceId: true, consulateId: true, status: true, paymentStatus: true, service: { select: { code: true, fee: true } }, invoices: { select: { id: true, status: true } }, payments: { select: { id: true, status: true, invoiceId: true } } } });
      if (!req) return { ok: false, code: 'NOT_FOUND' };
      if (def.serviceCode && def.serviceCode !== req.service?.code) return { ok: false, code: 'SERVICE_MISMATCH' };
      if (def.consulateId && def.consulateId !== req.consulateId) return { ok: false, code: 'DEFINITION_SCOPE_MISMATCH' };
      if (!w.isSuper && w.consulateId !== req.consulateId) return { ok: false, code: 'FORBIDDEN_SCOPE' };
      if (!isWorkflowStartableStatus(req.status)) return { ok: false, code: 'CLOSED' };
      const v = await tx.workflowVersion.findFirst({ where: { definitionId: def.id, status: 'PUBLISHED' }, include: { steps: { orderBy: { order: 'asc' } } } });
      if (!v || !v.steps.length) return { ok: false, code: 'NO_PUBLISHED_VERSION' };
      const first = v.steps[0];
      const startedAt = (d.now ?? (() => new Date()))();
      if (requiresVerifiedPaymentBeforeStep(first)) {
        const invoices = req.invoices ?? [], payments = req.payments ?? [];
        const tariffs = await tx.tariff.findMany({ where: { serviceId: req.serviceId }, select: { id: true, serviceId: true, consulateId: true, priceUsdCents: true, startsAt: true, endsAt: true } });
        const tariff = pickTariff(tariffs, req.serviceId, req.consulateId, startedAt);
        const hasCharge = Number(req.service?.fee ?? 0) > 0 || Number(tariff?.priceUsdCents ?? 0) > 0 || invoices.length > 0 || payments.length > 0;
        if (hasCharge && !invoices.length) return { ok: false, code: 'INVOICE_NOT_ISSUED' };
        if (hasCharge && !invoices.some((x: any) => x.status === 'PAID')) return { ok: false, code: 'INVOICE_NOT_PAID' };
        if (hasCharge && (req.paymentStatus !== 'PAID' || !payments.some((x: any) => x.status === 'APPROVED' && invoices.some((iv: any) => iv.id === x.invoiceId && iv.status === 'PAID')))) return { ok: false, code: 'PAYMENT_NOT_VERIFIED' };
      }
      if (await tx.workflowInstance.findFirst({ where: { requestId: req.id, status: 'ACTIVE' }, select: { id: true } })) return { ok: false, code: 'ALREADY_ACTIVE' };
      const t = startedAt;
      const due = first.slaHours ? (d.addSlaHours ?? ((f: Date, h: number) => new Date(f.getTime() + h * 3_600_000)))(t, first.slaHours) : null;
      const inst = await tx.workflowInstance.create({ data: { requestId: req.id, versionId: v.id, status: 'ACTIVE', currentStepOrder: first.order, stepEnteredAt: t, stepDueAt: due } });
      if (d.audit) await d.audit(tx, w.id, 'WORKFLOW_STARTED', req.id + ':' + def.code + ':v' + v.version);
      return { ok: true, instanceId: inst.id, version: v.version };
    }, d.serializable ?? SER));
  } catch (e: any) { if (e?.code === 'P2002') return { ok: false, code: 'ALREADY_ACTIVE' }; throw e; }
}

/** تمدید مهلت مرحلهٔ جاری: مجوز + دلیل + سقف؛ با تاریخچه، رویداد EXTENDED و ممیزی. */
export async function extendSlaWith(d: AdminDeps, w: Who & { canExtend: boolean }, a: { instanceId: string; newDueAt: Date; reason: string; maxExtensionHours?: number; tz?: string; weekend?: readonly number[] }): Promise<Res<{ newDueAt: Date }>> {
  const now = (d.now ?? (() => new Date()))();
  return d.retry(() => d.db.$transaction(async (tx: any): Promise<Res<{ newDueAt: Date }>> => {
    const inst = await tx.workflowInstance.findUnique({ where: { id: a.instanceId } });
    if (!inst || inst.status !== 'ACTIVE' || !inst.stepDueAt) return { ok: false, code: 'NOT_ACTIVE' };
    const req = await tx.consularRequest.findUnique({ where: { id: inst.requestId }, select: { consulateId: true } });
    if (!req || (!w.isSuper && w.consulateId !== req.consulateId)) return { ok: false, code: 'FORBIDDEN_SCOPE' };
    const errs = validateExtension({ currentDueAt: inst.stepDueAt, newDueAt: a.newDueAt, reason: a.reason, canExtend: w.canExtend, maxExtensionHours: a.maxExtensionHours, now, tz: a.tz, weekend: a.weekend });
    if (errs.length) return { ok: false, code: errs[0], detail: errs.join(',') };
    const u = await tx.workflowInstance.updateMany({ where: { id: inst.id, rev: inst.rev, status: 'ACTIVE' }, data: { stepDueAt: a.newDueAt, rev: { increment: 1 } } });
    if (u.count !== 1) return { ok: false, code: 'CONFLICT' };
    const ext = await tx.slaExtension.create({ data: { instanceId: inst.id, stepOrder: inst.currentStepOrder, previousDueAt: inst.stepDueAt, newDueAt: a.newDueAt, reason: a.reason.trim(), grantedById: w.id } });
    await tx.slaEvent.create({ data: { instanceId: inst.id, stepOrder: inst.currentStepOrder, type: 'EXTENDED', dedupeKey: 'ext:' + ext.id } });
    if (d.audit) await d.audit(tx, w.id, 'SLA_EXTENDED', inst.requestId + ':' + inst.id);
    return { ok: true, newDueAt: a.newDueAt };
  }, d.serializable ?? SER));
}

/** اسکن دوره‌ای: رویدادهای WARNED/BREACHED را یک‌بار (به ازای مهلت جاری) ثبت می‌کند؛ اجرای مکرر امن است. */
export async function scanStepSlaWith(d: AdminDeps, o: { tz?: string; weekend?: readonly number[]; limit?: number } = {}): Promise<{ scanned: number; created: number }> {
  const now = (d.now ?? (() => new Date()))();
  const rows = await d.db.workflowInstance.findMany({ where: { status: 'ACTIVE', stepDueAt: { not: null } }, orderBy: { stepDueAt: 'asc' }, take: o.limit ?? 500 });
  const evs = scanSla(rows.map((r: any) => ({ instanceId: r.id, stepOrder: r.currentStepOrder, enteredAt: r.stepEnteredAt, dueAt: r.stepDueAt, tz: o.tz, weekend: o.weekend })), now);
  let created = 0;
  for (const e of evs) {
    try { await d.db.slaEvent.create({ data: { instanceId: e.instanceId, stepOrder: e.stepOrder, type: e.type, dedupeKey: e.dedupeKey } }); created++; }
    catch (err: any) { if (err?.code !== 'P2002') throw err; }
  }
  return { scanned: rows.length, created };
}
