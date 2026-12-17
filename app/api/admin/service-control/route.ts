import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { requireRole, audit } from '@/lib/auth';
import { rateLimitShared } from '@/lib/ratelimit-shared';
import { clientIp } from '@/lib/ratelimit';
import {
  availabilityReason, effectiveActive, citizenUnavailableMessage,
  normalizeBulkIds, applyBulkFields,
} from '@/lib/service-availability-core';

export const dynamic = 'force-dynamic';
const ROLES = ['SUPER_ADMIN'];
const json = (b: object, s = 200) => NextResponse.json(b, { status: s });
const no = () => json({ error: 'دسترسی مجاز نیست؛ کنترل دسترس‌پذیری خدمات فقط برای مدیر کل سامانه است.' }, 403);

const AUDIT_ACTIONS = ['SERVICE_AVAILABILITY_CHANGED', 'SERVICE_ROUTING_CONFIGURED', 'SERVICE_UPDATED', 'SERVICE_CREATED'];

/** همهٔ خدمات (فعال و غیرفعال) با وضعیت مؤثر، پیام شهروند و آخرین تغییردهنده — فقط SUPER_ADMIN. */
export async function GET() {
  const u = await requireRole(ROLES); if (!u) return no();
  const now = new Date();
  const [services, consulates, audits] = await Promise.all([
    db.service.findMany({ orderBy: [{ active: 'desc' }, { title: 'asc' }] }),
    db.consulate.findMany({ where: { active: true }, orderBy: { name: 'asc' }, select: { id: true, name: true, code: true, city: true, active: true } }),
    db.auditLog.findMany({
      where: { action: { in: AUDIT_ACTIONS } },
      orderBy: { createdAt: 'desc' }, take: 400,
      select: { target: true, action: true, createdAt: true, user: { select: { fullName: true, username: true } } },
    }).catch(() => [] as any[]),
  ]);
  const lastByService = new Map<string, any>();
  for (const a of audits as any[]) {
    const key = a.target ?? '';
    if (key && !lastByService.has(key) && services.some((s) => s.id === key || s.code === key)) lastByService.set(key, a);
  }
  return json({
    services: services.map((s: any) => ({
      id: s.id, code: s.code, title: s.title, active: s.active,
      effectiveActive: effectiveActive(s, now), reason: availabilityReason(s, now),
      citizenMessage: citizenUnavailableMessage(s, now),
      unavailableMessage: s.unavailableMessage ?? '',
      centralized: !!s.centralized, centralConsulateId: s.centralConsulateId ?? null,
      activateAt: s.activateAt ?? null, deactivateAt: s.deactivateAt ?? null,
      lastChange: (() => { const a = lastByService.get(s.id) ?? lastByService.get(s.code); return a ? { action: a.action, at: a.createdAt, by: a.user?.fullName || a.user?.username || null } : null; })(),
    })),
    consulates,
  });
}

const dateField = z.string().datetime().nullable().optional();
const setSchema = z.object({
  action: z.literal('set'),
  ids: z.array(z.string().min(1)).max(200),
  active: z.boolean(),
  unavailableMessage: z.string().max(500).optional(),
  activateAt: dateField,
  deactivateAt: dateField,
}).strict();
const routingSchema = z.object({
  action: z.literal('routing'),
  serviceId: z.string().min(1),
  centralized: z.boolean(),
  centralConsulateId: z.string().min(1).nullable().optional(),
}).strict();
const schema = z.union([setSchema, routingSchema]);

function parseDate(v: string | null | undefined): Date | null | undefined {
  if (v === undefined) return undefined;
  if (v === null) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

/**
 * کنترل دسترس‌پذیری خدمات: فعال/غیرفعال‌سازی تکی و گروهی + زمان‌بندی + پیام نگهداری،
 * و پیکربندی پردازش متمرکز. فقط SUPER_ADMIN؛ همهٔ رویدادها در دفتر ممیزی ثبت می‌شوند.
 * غیرفعال‌کردن خدمت فقط از ثبت درخواست‌های جدید جلوگیری می‌کند؛ پرونده‌های موجود دست‌نخورده می‌مانند.
 */
export async function POST(req: NextRequest) {
  const u = await requireRole(ROLES); if (!u) return no();
  const rl = await rateLimitShared('service-control:' + u.id + ':' + clientIp(req), 30, 600_000);
  if (!rl.ok) return json({ error: 'تعداد درخواست‌ها زیاد است. کمی بعد تلاش کنید.' }, 429);
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: 'ورودی نامعتبر است.' }, 400);
  const d = parsed.data;

  if (d.action === 'routing') {
    const svc = await db.service.findUnique({ where: { id: d.serviceId } });
    if (!svc) return json({ error: 'خدمت یافت نشد.' }, 404);
    let centralId: string | null = null;
    if (d.centralized) {
      if (!d.centralConsulateId) return json({ error: 'برای پردازش متمرکز، مرکز پردازش را انتخاب کنید.' }, 400);
      const c = await db.consulate.findFirst({ where: { id: d.centralConsulateId, active: true }, select: { id: true } });
      if (!c) return json({ error: 'مرکز پردازش انتخاب‌شده فعال نیست.' }, 400);
      centralId = c.id;
    }
    const updated = await db.service.update({ where: { id: svc.id }, data: { centralized: d.centralized, centralConsulateId: centralId } });
    await audit(u.id, 'SERVICE_ROUTING_CONFIGURED', svc.id, JSON.stringify({ code: svc.code, centralized: d.centralized, centralConsulateId: centralId })).catch(() => {});
    return json({ service: { id: updated.id, code: updated.code, centralized: !!updated.centralized, centralConsulateId: updated.centralConsulateId ?? null } });
  }

  const norm = normalizeBulkIds(d.ids);
  if ('error' in norm) return json({ error: norm.error }, 400);
  const services = await db.service.findMany({ where: { id: { in: norm.ids } } });
  const found = new Set(services.map((s: any) => s.id));
  const missing = norm.ids.filter((id) => !found.has(id));
  if (missing.length) return json({ error: 'برخی خدمات یافت نشدند.', missingIds: missing }, 400);

  const change = {
    active: d.active,
    ...(d.unavailableMessage !== undefined ? { unavailableMessage: d.unavailableMessage } : {}),
    ...(d.activateAt !== undefined ? { activateAt: parseDate(d.activateAt) } : {}),
    ...(d.deactivateAt !== undefined ? { deactivateAt: parseDate(d.deactivateAt) } : {}),
  };
  const data = applyBulkFields(change);
  const now = new Date();
  await db.$transaction(services.map((s: any) => db.service.update({ where: { id: s.id }, data: data as any })));
  for (const s of services as any[]) {
    await audit(u.id, 'SERVICE_AVAILABILITY_CHANGED', s.id, JSON.stringify({
      code: s.code, active: d.active,
      unavailableMessage: d.unavailableMessage ?? null,
      activateAt: d.activateAt ?? null, deactivateAt: d.deactivateAt ?? null,
    })).catch(() => {});
  }
  const fresh = await db.service.findMany({ where: { id: { in: norm.ids } } });
  return json({
    updated: fresh.map((s: any) => ({ id: s.id, code: s.code, title: s.title, active: s.active, effectiveActive: effectiveActive(s, now), reason: availabilityReason(s, now), unavailableMessage: s.unavailableMessage ?? '', activateAt: s.activateAt ?? null, deactivateAt: s.deactivateAt ?? null })),
  });
}
