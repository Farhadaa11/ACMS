import { db } from '@/lib/db';
import { requireRole } from '@/lib/auth';
import { requestScope } from '@/lib/access';
import { STAFF, json, denied } from '@/lib/workflow-http';

/** همهٔ نمونه‌های فعال Workflow در دامنهٔ مجاز کاربر؛ نه فقط موارد معوق. */
export async function GET() {
  const u = await requireRole(STAFF); if (!u) return denied();
  const sc = await requestScope(u); if (!sc || !(sc.perms as string[]).includes('report.view')) return denied();

  // ابتدا دامنهٔ درخواست‌ها محدود می‌شود تا Workflowهای سایر شعب باعث اشغال سقف نتایج نشوند.
  const requests = await db.consularRequest.findMany({
    where: sc.where,
    orderBy: { createdAt: 'desc' },
    take: 1000,
    select: { id: true, trackingCode: true, status: true, service: { select: { title: true, code: true } } },
  });
  const requestIds = requests.map(row => row.id);
  const instances = requestIds.length ? await db.workflowInstance.findMany({
    where: { status: 'ACTIVE', requestId: { in: requestIds } },
    orderBy: [{ stepDueAt: 'asc' }, { startedAt: 'asc' }],
    take: 500,
    select: {
      id: true, requestId: true, currentStepOrder: true, stepEnteredAt: true, stepDueAt: true, startedAt: true,
      version: { select: { definition: { select: { name: true, code: true } }, steps: { select: { order: true, name: true, code: true } } } },
    },
  }) : [];
  const byId = new Map(requests.map(row => [row.id, row]));
  return json(instances.map(row => ({
    id: row.id, requestId: row.requestId, currentStepOrder: row.currentStepOrder,
    stepEnteredAt: row.stepEnteredAt, stepDueAt: row.stepDueAt, startedAt: row.startedAt,
    request: byId.get(row.requestId),
    workflow: row.version.definition,
    currentStep: row.version.steps.find(step => step.order === row.currentStepOrder) ?? null,
  })) as any);
}
