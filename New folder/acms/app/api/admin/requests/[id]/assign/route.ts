import { NextRequest } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { requireRole } from '@/lib/auth';
import { requestScope } from '@/lib/access';
import { assignRequest } from '@/lib/workflow-engine';
import { STAFF, json, denied, invalid, fromResult, limited } from '@/lib/workflow-http';

const body = z.object({ mode: z.enum(['AUTO', 'MANUAL']), assigneeId: z.string().max(60).optional(), reason: z.string().min(3).max(300), skill: z.string().max(40).nullish(), overrideCapacity: z.boolean().optional() });

/** تاریخچهٔ تخصیص پرونده. */
export async function GET(_r: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await requireRole(STAFF); if (!u) return denied();
  const sc = await requestScope(u); if (!sc) return denied();
  const r = await db.consularRequest.findFirst({ where: { id, ...sc.where }, select: { id: true } }); if (!r) return json({ error: 'مورد یافت نشد.' }, 404);
  return json(await db.requestAssignment.findMany({ where: { requestId: id }, orderBy: { createdAt: 'desc' }, take: 50 }) as any);
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await requireRole(STAFF); if (!u) return denied();
  const sc = await requestScope(u); if (!sc || !(sc.perms as string[]).includes('case.assign')) return denied();
  const rl = await limited(req, u.id, 'assign', 30); if (rl) return rl;
  const p = body.safeParse(await req.json().catch(() => null)); if (!p.success) return invalid();
  const r = await db.consularRequest.findFirst({ where: { id, ...sc.where }, select: { id: true } }); if (!r) return json({ error: 'مورد یافت نشد.' }, 404);
  // عبور از ظرفیت فقط برای نقش‌های شعبه/مدیرکل؛ مدیر بخش نمی‌تواند ظرفیت را نادیده بگیرد.
  const canOverride = sc.role === 'SUPER_ADMIN' || sc.role === 'CONSULAR_ADMIN';
  const out = await assignRequest({ requestId: id, actorId: u.id, actorCanAssign: true, mode: p.data.mode, assigneeId: p.data.assigneeId, reason: p.data.reason, skill: p.data.skill, overrideCapacity: !!p.data.overrideCapacity && canOverride });
  return out.ok ? json(out as any) : fromResult(out);
}
