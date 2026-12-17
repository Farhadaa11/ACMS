import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { requireRole, audit } from '@/lib/auth';
import { requestScope } from '@/lib/access';
import { rateLimitShared } from '@/lib/ratelimit-shared';
import { clientIp } from '@/lib/ratelimit';
import { consulateEligibleForService, resolveProcessing } from '@/lib/service-availability-core';

export const dynamic = 'force-dynamic';
const ROLES = ['SUPER_ADMIN', 'CONSULAR_ADMIN'];
const json = (b: object, s = 200) => NextResponse.json(b, { status: s });
/** فقط مراحل آغازین: پس از شروع پردازش، دفتر/مرکز پرونده بی‌صدا تغییر نمی‌کند. */
const EARLY_STATUSES = ['DRAFT', 'SUBMITTED', 'DOCUMENTS_RECEIVED'];
const schema = z.object({ requestId: z.string().min(1).max(64), consulateId: z.string().min(1).max(64) }).strict();

/**
 * تغییر مجاز دفتر کنسولی انتخابی شهروند پس از ثبت — فقط مدیر کل / مدیر کنسولگری در
 * دامنهٔ دسترسی خودش، فقط پیش از آغاز پردازش، با اعتبارسنجی صلاحیت کنسولگری و ثبت ممیزی.
 * مرکز پردازش طبق قواعد مسیریابی خدمت دوباره محاسبه می‌شود (متمرکز ⇒ مرکز مرکزی ثابت).
 */
export async function PATCH(req: NextRequest) {
  const u = await requireRole(ROLES); if (!u) return json({ error: 'دسترسی مجاز نیست.' }, 403);
  const sc = await requestScope(u);
  if (!sc || (u.role !== 'SUPER_ADMIN' && !(sc.perms as string[]).includes('case.review'))) return json({ error: 'دسترسی مجاز نیست.' }, 403);
  const rl = await rateLimitShared('office-change:' + u.id + ':' + clientIp(req), 30, 600_000);
  if (!rl.ok) return json({ error: 'تعداد درخواست‌ها زیاد است. کمی بعد تلاش کنید.' }, 429);
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: 'ورودی نامعتبر است.' }, 400);
  const { requestId, consulateId } = parsed.data;

  const cur = await db.consularRequest.findFirst({ where: { id: requestId, ...sc.where }, include: { service: true } });
  if (!cur) return json({ error: 'پرونده یافت نشد یا خارج از دسترسی شماست.' }, 404);
  if (!EARLY_STATUSES.includes(cur.status)) return json({ error: 'پردازش این پرونده آغاز شده است؛ تغییر دفتر کنسولی امکان‌پذیر نیست.', code: 'PROCESSING_ALREADY_STARTED' }, 409);

  const link = await db.consulateService.findUnique({ where: { consulateId_serviceId: { consulateId, serviceId: cur.serviceId } }, select: { active: true } }).catch(() => null);
  const officeResult = await db.consulate.findFirst({ where: { id: consulateId, active: true } });
  if (!officeResult || !consulateEligibleForService({ consulateActive: true, linkActive: link ? link.active : null }))
    return json({ error: 'کنسولگری انتخاب‌شده برای این خدمت فعال نیست.', code: 'CONSULATE_NOT_ELIGIBLE' }, 400);
  const office = officeResult;

  const resolution = resolveProcessing({ service: cur.service, selectedConsulateId: office.id });
  if (!resolution.ok) return json({ error: 'مسیر پردازش این خدمت در سامانه پیکربندی نشده است.', code: 'SERVICE_ROUTING_NOT_CONFIGURED' }, 409);
  let processing = office;
  if (resolution.processingConsulateId && resolution.processingConsulateId !== office.id) {
    const processingResult = await db.consulate.findFirst({ where: { id: resolution.processingConsulateId, active: true } });
    if (!processingResult) return json({ error: 'مرکز پردازش متمرکز فعال نیست.', code: 'SERVICE_ROUTING_NOT_CONFIGURED' }, 409);
    processing = processingResult;
  }

  const before = { selected: cur.consulateId ?? null, processing: (cur as any).processingConsulateId ?? null };
  const actor = String((u as any).username ?? u.id);
  await db.$transaction(async (tx) => {
    await tx.consularRequest.update({
      where: { id: cur.id },
      data: { consulateId: office.id, processingConsulateId: processing!.id, assignedOffice: processing!.name },
    });
    await tx.requestEvent.create({
      data: { requestId: cur.id, status: cur.status, consulateId: processing!.id, message: `دفتر کنسولی انتخابی با مجوز کارمند به «${office.name}» تغییر کرد.`, actor },
    });
  });
  await audit(u.id, 'REQUEST_OFFICE_CHANGED', cur.trackingCode, JSON.stringify({ before, after: { selected: office.id, processing: processing!.id }, centralized: resolution.centralized })).catch(() => {});
  return json({ id: cur.id, trackingCode: cur.trackingCode, selectedConsulateId: office.id, selectedConsulateName: office.name, processingConsulateId: processing!.id, processingConsulateName: processing!.name });
}
