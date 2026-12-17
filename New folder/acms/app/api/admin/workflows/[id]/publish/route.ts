import { NextRequest } from 'next/server';
import { requireRole } from '@/lib/auth';
import { requestScope } from '@/lib/access';
import { publishWorkflowVersion } from '@/lib/workflow-engine';
import { STAFF, json, denied, fromResult, limited } from '@/lib/workflow-http';

/** انتشار یک پیش‌نویس (id = شناسهٔ نسخه). نسخهٔ منتشرشده بعداً تغییرناپذیر است. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await requireRole(STAFF); if (!u) return denied();
  const sc = await requestScope(u); if (!sc || !(sc.perms as string[]).includes('workflow.manage')) return denied();
  const rl = await limited(req, u.id, 'wf-publish', 10); if (rl) return rl;
  const r = await publishWorkflowVersion({ id: u.id, isSuper: sc.role === 'SUPER_ADMIN', consulateId: sc.consulateId }, { versionId: id });
  return r.ok ? json(r as any) : fromResult(r);
}
