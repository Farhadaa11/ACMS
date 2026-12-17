import { NextRequest } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { requireRole } from '@/lib/auth';
import { requestScope } from '@/lib/access';
import { startWorkflow, performWorkflowAction } from '@/lib/workflow-engine';
import { STAFF, json, denied, invalid, fromResult, limited } from '@/lib/workflow-http';

const body = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('start'), definitionId: z.string().max(60) }),
  z.object({ kind: z.literal('action'), action: z.enum(['APPROVE', 'REJECT', 'RETURN']), reason: z.string().max(500).optional(), idempotencyKey: z.string().min(8).max(100) }),
]);

/** وضعیت Workflow و تاریخچهٔ اقدامات پرونده (فقط پروندهٔ در دامنهٔ دید کاربر). */
export async function GET(_r: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await requireRole(STAFF); if (!u) return denied();
  const sc = await requestScope(u); if (!sc) return denied();
  if (!(sc.perms as string[]).includes('case.review') && !(sc.perms as string[]).includes('workflow.manage')) return denied();
  const r = await db.consularRequest.findFirst({ where: { id, ...sc.where }, select: { id: true } }); if (!r) return json({ error: 'مورد یافت نشد.' }, 404);
  const inst = await db.workflowInstance.findMany({ where: { requestId: id }, orderBy: { startedAt: 'desc' }, take: 10, include: { actions: { orderBy: { createdAt: 'asc' } }, slaExtensions: { orderBy: { createdAt: 'asc' } }, version: { include: { definition: true, steps: { orderBy: { order: 'asc' } } } } } });
  return json(inst.map(row => ({ ...row, currentStep: row.version.steps.find(step => step.order === row.currentStepOrder) ?? null })) as any);
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await requireRole(STAFF); if (!u) return denied();
  const sc = await requestScope(u); if (!sc) return denied();
  const rl = await limited(req, u.id, 'wf-act', 30); if (rl) return rl;
  const p = body.safeParse(await req.json().catch(() => null)); if (!p.success) return invalid();
  // BOLA: پرونده باید در دامنهٔ دید (شعبه/بخش) همین کاربر باشد؛ شناسهٔ کلاینت به‌تنهایی کافی نیست.
  const r = await db.consularRequest.findFirst({ where: { id, ...sc.where }, select: { id: true } }); if (!r) return json({ error: 'مورد یافت نشد.' }, 404);
  if (p.data.kind === 'start') {
    if (!(sc.perms as string[]).includes('workflow.manage')) return denied();
    const s = await startWorkflow({ id: u.id, isSuper: sc.role === 'SUPER_ADMIN', consulateId: sc.consulateId }, { requestId: id, definitionId: p.data.definitionId });
    return s.ok ? json(s as any, 201) : fromResult(s);
  }
  const inst = await db.workflowInstance.findFirst({ where: { requestId: id, status: 'ACTIVE' }, select: { id: true } });
  if (!inst) return json({ error: 'گردش‌کار فعال وجود ندارد.', code: 'NOT_ACTIVE' }, 409);
  const out = await performWorkflowAction({ instanceId: inst.id, action: p.data.action, reason: p.data.reason, idempotencyKey: p.data.idempotencyKey, actor: { id: u.id, role: sc.role, permissions: sc.perms as string[] } });
  return out.ok ? json(out as any) : fromResult(out);
}
