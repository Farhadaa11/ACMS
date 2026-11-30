import { db } from '@/lib/db';
import { requireRole } from '@/lib/auth';
import { requestScope } from '@/lib/access';
import { STAFF, json, denied } from '@/lib/workflow-http';

/** پرونده‌های معوق (مهلت مرحله گذشته) فقط در دامنهٔ دید کاربر. */
export async function GET() {
  const u = await requireRole(STAFF); if (!u) return denied();
  const sc = await requestScope(u); if (!sc || !(sc.perms as string[]).includes('report.view')) return denied();
  const late = await db.workflowInstance.findMany({ where: { status: 'ACTIVE', stepDueAt: { lt: new Date() } }, orderBy: { stepDueAt: 'asc' }, take: 500, select: { id: true, requestId: true, currentStepOrder: true, stepDueAt: true } });
  const visible = await db.consularRequest.findMany({ where: { id: { in: late.map(l => l.requestId) }, ...sc.where }, select: { id: true, trackingCode: true, status: true } });
  const byId = new Map(visible.map(v => [v.id, v]));
  return json(late.filter(l => byId.has(l.requestId)).map(l => ({ ...l, request: byId.get(l.requestId) })) as any);
}
