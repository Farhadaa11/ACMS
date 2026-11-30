import test from 'node:test';
import assert from 'node:assert/strict';

const enabled = process.env.ACMS_RUN_PG_PAYMENT_INTEGRATION === '1';

test('PostgreSQL: concurrent duplicate gateway transaction fails and releases only the losing reservation', { skip: !enabled }, async () => {
  const databaseUrl = process.env.DATABASE_URL;
  assert.ok(databaseUrl, 'DATABASE_URL is required');
  const parsed = new URL(databaseUrl);
  assert.ok(['localhost', '127.0.0.1', '::1'].includes(parsed.hostname), 'integration tests may only use a local PostgreSQL server');
  assert.equal(decodeURIComponent(parsed.pathname.replace(/^\//, '')), 'acms_payment_test', 'DATABASE_URL must target the dedicated acms_payment_test database');

  const { db } = await import('../lib/db');
  const { releaseFailed } = await import('../lib/payment');
  const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  const prefix = `pgpay_${suffix}`;
  const createdRequests: string[] = [];
  const createdInvoices: string[] = [];
  const createdPayments: string[] = [];
  let serviceId: string | undefined;

  try {
    const service = await db.service.create({ data: { code: `${prefix}_svc`, title: 'Payment integration fixture', description: 'Disposable test fixture' } });
    serviceId = service.id;

    const fixtures = [];
    for (const side of ['winner', 'loser'] as const) {
      const request = await db.consularRequest.create({ data: {
        trackingCode: `${prefix}_${side}`, applicantName: 'Integration Test', phone: '0000000000', serviceId,
        paymentStatus: 'PENDING_APPROVAL',
      } });
      createdRequests.push(request.id);
      const invoice = await db.invoice.create({ data: {
        number: `${prefix}_${side}`, requestId: request.id, originalAmount: 100, exchangeRate: 1,
        exchangeRateSource: 'TEST', convertedAmount: 100, validUntil: new Date(Date.now() + 60_000),
        status: 'PENDING_APPROVAL',
      } });
      createdInvoices.push(invoice.id);
      const payment = await db.payment.create({ data: {
        requestId: request.id, invoiceId: invoice.id, amount: 100, reference: `${prefix}_${side}`,
        status: 'PENDING', gateway: 'integration-test', gatewayRef: `${prefix}_${side}_gateway`,
      } });
      createdPayments.push(payment.id);
      fixtures.push({ request, invoice, payment });
    }

    const txId = `${prefix}_shared_bank_tx`;
    const attempts = await Promise.allSettled(fixtures.map(({ payment }) => db.payment.updateMany({
      where: { id: payment.id, status: 'PENDING' },
      data: { status: 'VERIFIED', gatewayTxId: txId, verifiedAt: new Date() },
    })));
    const winners = attempts.filter((item) => item.status === 'fulfilled' && item.value.count === 1);
    const losers = attempts.filter((item) => item.status === 'rejected');
    assert.equal(winners.length, 1, 'exactly one payment must claim the unique gateway transaction ID');
    assert.equal(losers.length, 1, 'the competing payment must hit the unique constraint');
    const rejected = losers[0] as PromiseRejectedResult;
    assert.equal((rejected.reason as { code?: string })?.code, 'P2002', 'losing update must be a Prisma unique-constraint error');

    const winnerIndex = attempts.findIndex((item) => item.status === 'fulfilled' && item.value.count === 1);
    const loserIndex = winnerIndex === 0 ? 1 : 0;
    const loser = fixtures[loserIndex];
    assert.equal(await releaseFailed(loser.payment.id, loser.request.id, loser.invoice.id, 'DUPLICATE_TRANSACTION'), true);

    const [payments, requests, invoices] = await Promise.all([
      db.payment.findMany({ where: { id: { in: createdPayments } }, orderBy: { reference: 'asc' } }),
      db.consularRequest.findMany({ where: { id: { in: createdRequests } } }),
      db.invoice.findMany({ where: { id: { in: createdInvoices } } }),
    ]);
    assert.equal(payments.filter((item) => item.status === 'VERIFIED' && item.gatewayTxId === txId).length, 1);
    assert.equal(payments.filter((item) => item.status === 'FAILED' && item.failureCode === 'DUPLICATE_TRANSACTION').length, 1);
    assert.equal(requests.find((item) => item.id === loser.request.id)?.paymentStatus, 'UNPAID');
    assert.equal(invoices.find((item) => item.id === loser.invoice.id)?.status, 'ISSUED');
  } finally {
    if (createdPayments.length) await db.payment.deleteMany({ where: { id: { in: createdPayments } } });
    if (createdInvoices.length) await db.invoice.deleteMany({ where: { id: { in: createdInvoices } } });
    if (createdRequests.length) await db.consularRequest.deleteMany({ where: { id: { in: createdRequests } } });
    if (serviceId) await db.service.deleteMany({ where: { id: serviceId } });
    await db.$disconnect();
  }
});
