import { db } from '@/lib/db';
import { requireRole } from '@/lib/auth';
import { requestScope } from '@/lib/access';
import { STAFF, json, denied } from '@/lib/workflow-http';
import { pickTariff } from '@/lib/tariff-core';

/** درخواست‌های باز فاقد نمونهٔ فعال؛ شروع نهایی همچنان در startInstanceWith کنترل می‌شود. */
export async function GET() {
  const u = await requireRole(STAFF); if (!u) return denied();
  const sc = await requestScope(u); if (!sc || !(sc.perms as string[]).includes('workflow.manage')) return denied();
  const candidates = await db.consularRequest.findMany({
    where: { AND: [sc.where, { status: { notIn: ['COMPLETED', 'READY_FOR_PICKUP', 'REJECTED', 'ARCHIVED', 'ISSUED', 'CANCELLED'] } }] },
    orderBy: { createdAt: 'asc' }, take: 1000,
    select: { id: true, serviceId: true, trackingCode: true, status: true, paymentStatus: true, consulateId: true, service: { select: { code: true, title: true, fee: true } }, invoices: { select: { id: true, status: true } }, payments: { select: { id: true, status: true, invoiceId: true } } },
  });
  const active = await db.workflowInstance.findMany({ where: { status: 'ACTIVE', requestId: { in: candidates.map(row => row.id) } }, select: { requestId: true } });
  const activeIds = new Set(active.map(row => row.requestId));
  const rows = candidates.filter(row => !activeIds.has(row.id)).slice(0, 200);
  const serviceIds = [...new Set(rows.map(row => row.serviceId))];
  const tariffs = await db.tariff.findMany({ where: { serviceId: { in: serviceIds } }, select: { id: true, serviceId: true, consulateId: true, priceUsdCents: true, startsAt: true, endsAt: true } });
  const now = new Date();
  return json(rows.map(row => {
    const tariff = pickTariff(tariffs, row.serviceId, row.consulateId, now);
    const hasCharge = Number(row.service.fee) > 0 || Number(tariff?.priceUsdCents ?? 0) > 0 || row.invoices.length > 0 || row.payments.length > 0;
    const paidInvoiceIds = row.invoices.filter(iv => iv.status === 'PAID').map(iv => iv.id);
    const paymentReady = !hasCharge || (row.paymentStatus === 'PAID' && row.payments.some(p => p.status === 'APPROVED' && p.invoiceId && paidInvoiceIds.includes(p.invoiceId)));
    return { id: row.id, trackingCode: row.trackingCode, status: row.status, paymentStatus: row.paymentStatus, consulateId: row.consulateId, service: row.service, paymentReady };
  }) as any);
}
