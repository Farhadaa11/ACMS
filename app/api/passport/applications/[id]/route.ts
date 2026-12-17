import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { getSession, audit } from '@/lib/auth';
import { isPassportPath, validatePassportPath } from '@/lib/passport-paths-core';
import { accessibleRequestForDocs } from '@/lib/access';
import { videoGateActive, checkVerificationVideoGate } from '@/lib/identity/video-gate';
import { effectiveActive, citizenUnavailableMessage, consulateEligibleForService, resolveProcessing } from '@/lib/service-availability-core';

export const dynamic = 'force-dynamic';
const err = (m: string, s = 400) => NextResponse.json({ error: m }, { status: s });
const schema = z.object({ formData: z.record(z.string(), z.string()).optional(), submit: z.boolean().optional(), consulateId: z.string().optional() }).strict();

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return err('ابتدا وارد شوید.', 401);
  if (session.role !== 'CITIZEN') return err('فقط شهروند می‌تواند پیش‌نویس خود را ویرایش کند.', 403);
  const { id } = await params;
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return err('اطلاعات نامعتبر است.');
  const current = await accessibleRequestForDocs(session, id);
  if (!current || current.userId !== session.id) return err('پیش‌نویس یافت نشد.', 404);
  if (current.status !== 'DRAFT') return err('فقط پیش‌نویس قابل ویرایش یا ارسال است.', 409);
  const full = await db.consularRequest.findUnique({ where: { id }, select: { formData: true, documents: { select: { category: true, scan: true, status: true } } } });
  if (!full) return err('پیش‌نویس یافت نشد.', 404);
  let previous: Record<string, unknown> = {};
  try { previous = JSON.parse(full.formData || '{}') } catch { }
  const path = previous.passportPath;
  if (!isPassportPath(path)) return err('مسیر پاسپورت پرونده نامعتبر است.', 409);
  const data = { ...previous, ...(parsed.data.formData || {}) };
  const docs = full.documents.filter(d => d.scan !== 'INFECTED').map(d => d.category);
  const validation = validatePassportPath(path, data, docs);
  let officeData: { consulateId?: string; processingConsulateId?: string; assignedOffice?: string } | null = null;
  if (parsed.data.consulateId) {
    const svc0 = await db.service.findUnique({ where: { id: current.serviceId } });
    const link0 = svc0 ? await db.consulateService.findUnique({ where: { consulateId_serviceId: { consulateId: parsed.data.consulateId, serviceId: svc0.id } }, select: { active: true } }).catch(() => null) : null;
    const consulateResult = await db.consulate.findFirst({ where: { id: parsed.data.consulateId, active: true } });
    if (!svc0 || !consulateResult || !consulateEligibleForService({ consulateActive: true, linkActive: link0?.active ?? null })) return NextResponse.json({ error: 'کنسولگری انتخاب‌شده برای این خدمت فعال نیست.', code: 'CONSULATE_NOT_ELIGIBLE' }, { status: 400 });
    const res0 = resolveProcessing({ service: svc0, selectedConsulateId: consulateResult.id, routedConsulateId: null });
    if (!res0.ok) return NextResponse.json({ error: 'مسیر پردازش این خدمت در سامانه پیکربندی نشده است.', code: 'SERVICE_ROUTING_NOT_CONFIGURED' }, { status: 409 });
    let proc0 = { id: consulateResult.id, name: consulateResult.name };
    if (res0.processingConsulateId && res0.processingConsulateId !== consulateResult.id) {
      const processingResult = await db.consulate.findFirst({ where: { id: res0.processingConsulateId, active: true } });
      if (processingResult) proc0 = { id: processingResult.id, name: processingResult.name };
    }
    officeData = { consulateId: res0.selectedConsulateId ?? undefined, processingConsulateId: res0.processingConsulateId ?? undefined, assignedOffice: proc0.name ?? 'در انتظار بررسی و تخصیص' };
  }
  if (parsed.data.submit) {
    if (videoGateActive()) {
      const vg = await checkVerificationVideoGate(session.id);
      if (!vg.ok) return NextResponse.json({ error: 'برای ارسال نهایی ابتدا ویدئوی تأیید هویت (۲۰ تا ۲۵ ثانیه) را ضبط و ارسال کنید.', code: 'VIDEO_REQUIRED', reason: vg.reason }, { status: 409 });
    } else {
      const svc = await db.service.findUnique({ where: { id: current.serviceId } });
      if (svc && !effectiveActive(svc)) return NextResponse.json({ error: citizenUnavailableMessage(svc), code: 'SERVICE_UNAVAILABLE' }, { status: 409 });
    }
    const pathRules = path === 'OLD_FAMILY_HANDWRITTEN' || path === 'FAMILY_TO_EPASSPORT_CONVERSION';
    if (pathRules) {
      let members: any[] = [];
      try { members = JSON.parse(String(data.familyMembersJson || '[]')) } catch { }
      const residenceCount = full.documents.filter(d => d.category === 'RESIDENCE_DOC' && d.scan !== 'INFECTED').length;
      if (residenceCount < members.length) return NextResponse.json({ error: 'برای هر عضو خانواده باید مدرک اقامت بارگذاری شود.', required: members.length, uploaded: residenceCount }, { status: 409 });
    }
    if (!validation.ok) return NextResponse.json({ error: 'مدارک یا اطلاعات درخواست کامل نیست.', errors: validation.errors, missingDocuments: validation.missingDocuments }, { status: 409 });
    const nextStatus = path === 'SPECIAL_IDENTITY_VERIFICATION' ? 'IDENTITY_REVIEW' : 'SUBMITTED';
    const updated = await db.consularRequest.update({ where: { id }, data: { ...(officeData || {}), status: nextStatus, identityReview: path === 'SPECIAL_IDENTITY_VERIFICATION' ? 'PENDING' : undefined, formData: JSON.stringify({ ...data, passportDraft: false }), events: { create: { status: nextStatus, fromStatus: 'DRAFT', message: path === 'SPECIAL_IDENTITY_VERIFICATION' ? 'درخواست برای بررسی تخصصی تثبیت هویت ارسال شد.' : 'پیش‌نویس پاسپورت برای بررسی ارسال شد.', actor: session.username } } } });
    await audit(session.id, 'PASSPORT_APPLICATION_SUBMITTED', updated.trackingCode, `PATH:${path}`);
    if (officeData) await audit(session.id, 'PASSPORT_CONSULATE_CHANGED', updated.trackingCode, `SEL:${officeData.consulateId ?? '-'};PROC:${officeData.processingConsulateId ?? '-'}`).catch(() => { });
    return NextResponse.json({ id: updated.id, trackingCode: updated.trackingCode, status: updated.status });
  }
  const updated = await db.consularRequest.update({ where: { id }, data: { ...(officeData || {}), formData: JSON.stringify({ ...data, passportDraft: true }) } });
  await audit(session.id, 'PASSPORT_DRAFT_UPDATED', updated.trackingCode, `PATH:${path}`);
  if (officeData) await audit(session.id, 'PASSPORT_CONSULATE_CHANGED', updated.trackingCode, `SEL:${officeData.consulateId ?? '-'};PROC:${officeData.processingConsulateId ?? '-'}`).catch(() => { });
  return NextResponse.json({ id: updated.id, status: updated.status, errors: validation.errors, missingDocuments: validation.missingDocuments });
}