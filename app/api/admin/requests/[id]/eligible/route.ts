import { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { requireRole } from '@/lib/auth';
import { requestScope } from '@/lib/access';
import { listEligibleAssignees } from '@/lib/workflow-engine';
import { STAFF, json, denied, invalid, fromResult, limited } from '@/lib/workflow-http';

export const dynamic = 'force-dynamic';

/** فهرست کارمندان قابل تخصیص برای یک پرونده (با دلیل ردشدن و بار/ظرفیت واقعی). فقط با مجوز «case.assign» و در دامنهٔ دید کاربر. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await requireRole(STAFF); if (!u) return denied();
  const sc = await requestScope(u); if (!sc || !(sc.perms as string[]).includes('case.assign')) return denied();
  const rl = await limited(req, u.id, 'assign-list', 60); if (rl) return rl;
  const skill = req.nextUrl.searchParams.get('skill');
  if (skill !== null && !/^[A-Za-z0-9_-]{1,40}$/.test(skill)) return invalid();
  const r = await db.consularRequest.findFirst({ where: { id, ...sc.where }, select: { id: true } }); if (!r) return json({ error: 'مورد یافت نشد.' }, 404);
  const out = await listEligibleAssignees({ requestId: id, skill: skill || null });
  // مدیر بخش حق عبور از ظرفیت ندارد (هم‌راستا با POST assign)؛ UI از این پرچم برای نمایش گزینه استفاده می‌کند.
  return out.ok ? json({ currentAssigneeId: out.currentAssigneeId, rows: out.rows, canOverrideCapacity: sc.role === 'SUPER_ADMIN' || sc.role === 'CONSULAR_ADMIN' }) : fromResult(out);
}
