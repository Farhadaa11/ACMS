import { NextRequest } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { requireRole } from '@/lib/auth';
import { requestScope } from '@/lib/access';
import { createWorkflowDefinition, replaceWorkflowDraft, newWorkflowDraft } from '@/lib/workflow-engine';
import { STAFF, json, denied, invalid, fromResult, limited } from '@/lib/workflow-http';

const step = z.object({ order: z.number().int().min(1).max(50), code: z.string().regex(/^[A-Z0-9_]{2,40}$/), name: z.string().min(2).max(120), requiredPermission: z.string().min(3).max(60), approverRole: z.string().max(40).nullish(), requireDistinctApprover: z.boolean().optional(), slaHours: z.number().int().min(1).max(24 * 365).nullish(), mapsToStatus: z.string().max(40).nullish() });
const body = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('create'), code: z.string().regex(/^[A-Z0-9_-]{3,40}$/), name: z.string().min(2).max(120), serviceCode: z.string().max(40).nullish(), consulateId: z.string().max(60).nullish(), steps: z.array(step).min(1).max(50) }),
  z.object({ kind: z.literal('replace-draft'), versionId: z.string().max(60), steps: z.array(step).min(1).max(50) }),
  z.object({ kind: z.literal('new-draft'), definitionId: z.string().max(60) }),
]);

/** فهرست Workflowها در دامنهٔ کاربر (مدیر شعبه فقط شعبهٔ خود). */
export async function GET() {
  const u = await requireRole(STAFF); if (!u) return denied();
  const sc = await requestScope(u); if (!sc || !(sc.perms as string[]).includes('workflow.manage')) return denied();
  const rows = await db.workflowDefinition.findMany({ where: sc.role === 'SUPER_ADMIN' ? {} : { OR: [{ consulateId: sc.consulateId ?? '__none__' }, { consulateId: null }] }, orderBy: { createdAt: 'desc' }, take: 100,
    include: { versions: { orderBy: { version: 'desc' }, include: { steps: { orderBy: { order: 'asc' } } } } } });
  return json(rows as any);
}

export async function POST(req: NextRequest) {
  const u = await requireRole(STAFF); if (!u) return denied();
  const sc = await requestScope(u); if (!sc || !(sc.perms as string[]).includes('workflow.manage')) return denied();
  const rl = await limited(req, u.id, 'wf-admin', 20); if (rl) return rl;
  const p = body.safeParse(await req.json().catch(() => null)); if (!p.success) return invalid();
  const w = { id: u.id, isSuper: sc.role === 'SUPER_ADMIN', consulateId: sc.consulateId };
  const d = p.data;
  const r = d.kind === 'create' ? await createWorkflowDefinition(w, { code: d.code, name: d.name, serviceCode: d.serviceCode ?? null, consulateId: w.isSuper ? (d.consulateId ?? null) : sc.consulateId, steps: d.steps as any })
    : d.kind === 'replace-draft' ? await replaceWorkflowDraft(w, { versionId: d.versionId, steps: d.steps as any })
    : await newWorkflowDraft(w, { definitionId: d.definitionId });
  return r.ok ? json(r as any, d.kind === 'create' ? 201 : 200) : fromResult(r);
}
