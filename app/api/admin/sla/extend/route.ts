import { NextRequest } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { requireRole } from '@/lib/auth';
import { requestScope } from '@/lib/access';
import { extendStepSla } from '@/lib/workflow-engine';
import { STAFF, json, denied, invalid, fromResult, limited } from '@/lib/workflow-http';

const body = z.object({ requestId: z.string().max(60), newDueAt: z.string().datetime(), reason: z.string().min(5).max(300) });

/** تمدید مهلت مرحلهٔ جاری (مجوز sla.extend + دلیل؛ تاریخچه و ممیزی ثبت می‌شود). */
export async function POST(req: NextRequest) {
  const u = await requireRole(STAFF); if (!u) return denied();
  const sc = await requestScope(u); if (!sc || !(sc.perms as string[]).includes('sla.extend')) return denied();
  const rl = await limited(req, u.id, 'sla-ext', 10); if (rl) return rl;
  const p = body.safeParse(await req.json().catch(() => null)); if (!p.success) return invalid();
  const r = await db.consularRequest.findFirst({ where: { id: p.data.requestId, ...sc.where }, select: { id: true } }); if (!r) return json({ error: 'مورد یافت نشد.' }, 404);
  const inst = await db.workflowInstance.findFirst({ where: { requestId: r.id, status: 'ACTIVE' }, select: { id: true } });
  if (!inst) return json({ error: 'گردش‌کار فعال وجود ندارد.', code: 'NOT_ACTIVE' }, 409);
  const out = await extendStepSla({ id: u.id, isSuper: sc.role === 'SUPER_ADMIN', consulateId: sc.consulateId, canExtend: true }, { instanceId: inst.id, newDueAt: new Date(p.data.newDueAt), reason: p.data.reason });
  return out.ok ? json(out as any) : fromResult(out);
}
