import test from 'node:test';
import assert from 'node:assert/strict';
import { archiveRequestWith, issueRequestWith, normalizeRecordNumber, docsReadyForArchive, archiveEligibility, issuanceEligibility } from '../lib/archive-issuance-core';
import { canMoveRequest } from '../lib/request-status';

type S = { req: any; docs: any[]; archive: any[]; issuance: any[]; events: any[]; audits: any[] };
function mk(over: Partial<any> = {}, docs: any[] = []) {
  const st: S = { req: { id: 'r1', trackingCode: 'T-1', status: 'IN_PROGRESS', paymentStatus: 'PAID', consulateId: 'c1', service: { fee: 100, code: 'PASSPORT' }, ...over }, docs, archive: [], issuance: [], events: [], audits: [] };
  const txOf = (s: S) => ({
    consularRequest: {
      findUnique: async () => s.req,
      updateMany: async ({ where, data }: any) => { if (s.req.id === where.id && s.req.status === where.status) { Object.assign(s.req, data); return { count: 1 }; } return { count: 0 }; },
    },
    archiveRecord: {
      findUnique: async ({ where }: any) => s.archive.find(a => a.requestId === where.requestId) ?? null,
      create: async ({ data }: any) => { if (s.archive.some(a => a.archiveNumber === data.archiveNumber)) throw Object.assign(new Error('u'), { code: 'P2002' }); s.archive.push(data); },
    },
    issuanceRecord: {
      findUnique: async ({ where }: any) => s.issuance.find(a => a.requestId === where.requestId) ?? null,
      create: async ({ data }: any) => { if (s.issuance.some(a => a.docType === data.docType && a.documentNumber === data.documentNumber)) throw Object.assign(new Error('u'), { code: 'P2002' }); s.issuance.push(data); },
    },
    document: { findMany: async () => s.docs, findFirst: async ({ where }: any) => s.docs.find(d => d.id === where.id) ?? null },
    requestEvent: { create: async ({ data }: any) => { s.events.push(data); } },
  });
  let chain: Promise<any> = Promise.resolve(); // شبیه‌سازی قفل/سریال‌سازی تراکنش‌ها؛ هم‌زمانی واقعی روی PostgreSQL هنوز تست نشده
  const run = async (fn: any) => { const snap = JSON.stringify(st); try { return await fn(txOf(st)); } catch (e) { const o = JSON.parse(snap); for (const k of Object.keys(o)) (st as any)[k] = o[k]; throw e; } };
  const db = { $transaction: (fn: any) => { const p = chain.then(() => run(fn)); chain = p.catch(() => {}); return p; } };
  let failAudit = false;
  const deps = { db, retry: (f: any) => f(), audit: async (_t: any, u: string, action: string, target: string) => { if (failAudit) throw new Error('AUDIT_DOWN'); st.audits.push({ u, action, target }); } };
  return { st, deps, failAudit: () => { failAudit = true; } };
}
const actor = { id: 'u1', username: 'emp' };
const okDocs = [{ id: 'd1', category: 'ID', status: 'APPROVED', version: 1 }];

test('archive موفق: وضعیت ARCHIVED، رکورد، رویداد و Audit', async () => {
  const { st, deps } = mk({}, okDocs);
  const r = await archiveRequestWith(deps, { requestId: 'r1', archiveNumber: 'ARC-001', actor });
  assert.deepEqual(r, { ok: true, archiveNumber: 'ARC-001' });
  assert.equal(st.req.status, 'ARCHIVED'); assert.equal(st.archive.length, 1); assert.equal(st.events.length, 1); assert.equal(st.audits[0].action, 'CASE_ARCHIVED');
});
test('archive: پرداخت‌نشده، وضعیت نادرست و مدرک تأییدنشده رد می‌شوند', async () => {
  assert.equal((await archiveRequestWith(mk({ paymentStatus: 'UNPAID' }, okDocs).deps, { requestId: 'r1', archiveNumber: 'A-1', actor }) as any).code, 'PAYMENT_NOT_PAID');
  assert.equal((await archiveRequestWith(mk({ status: 'UNDER_REVIEW' }, okDocs).deps, { requestId: 'r1', archiveNumber: 'A-1', actor }) as any).code, 'BAD_STATUS');
  const bad = [{ id: 'd1', category: 'ID', status: 'PENDING', version: 1 }];
  assert.equal((await archiveRequestWith(mk({}, bad).deps, { requestId: 'r1', archiveNumber: 'A-1', actor }) as any).code, 'DOCS_NOT_APPROVED');
});
test('archive: idempotent با همان شماره؛ شمارهٔ دیگر = ALREADY_ARCHIVED', async () => {
  const { deps } = mk({}, okDocs);
  await archiveRequestWith(deps, { requestId: 'r1', archiveNumber: 'ARC-9', actor });
  const again = await archiveRequestWith(deps, { requestId: 'r1', archiveNumber: 'ARC-9', actor });
  assert.equal((again as any).replay, true);
  assert.equal((await archiveRequestWith(deps, { requestId: 'r1', archiveNumber: 'ARC-10', actor }) as any).code, 'ALREADY_ARCHIVED');
});
test('شکست Audit کل بایگانی را برمی‌گرداند (fail-closed)', async () => {
  const m = mk({}, okDocs); m.failAudit();
  await assert.rejects(archiveRequestWith(m.deps, { requestId: 'r1', archiveNumber: 'ARC-1', actor }), /AUDIT_DOWN/);
  assert.equal(m.st.req.status, 'IN_PROGRESS'); assert.equal(m.st.archive.length, 0);
});
test('صدور بدون بایگانی ممکن نیست؛ پس از بایگانی ممکن است', async () => {
  const { st, deps } = mk({}, okDocs);
  assert.equal((await issueRequestWith(deps, { requestId: 'r1', documentNumber: 'P-100', actor }) as any).code, 'NOT_ARCHIVED');
  st.req.status = 'ARCHIVED'; // وضعیت دستی بدون ArchiveRecord هم کافی نیست
  assert.equal((await issueRequestWith(deps, { requestId: 'r1', documentNumber: 'P-100', actor }) as any).code, 'NOT_ARCHIVED');
  st.req.status = 'IN_PROGRESS';
  await archiveRequestWith(deps, { requestId: 'r1', archiveNumber: 'ARC-2', actor });
  const r = await issueRequestWith(deps, { requestId: 'r1', documentNumber: 'P-100', actor, fileDocumentId: 'd1' });
  assert.deepEqual(r, { ok: true, documentNumber: 'P-100' });
  assert.equal(st.req.status, 'ISSUED'); assert.equal(st.issuance[0].fileDocumentId, 'd1');
});
test('صدور: فایل متعلق به پروندهٔ دیگر رد می‌شود و شمارهٔ تکراری ممنوع است', async () => {
  const { st, deps } = mk({}, okDocs);
  await archiveRequestWith(deps, { requestId: 'r1', archiveNumber: 'ARC-3', actor });
  assert.equal((await issueRequestWith(deps, { requestId: 'r1', documentNumber: 'P-1', actor, fileDocumentId: 'foreign' }) as any).code, 'FILE_NOT_IN_CASE');
  st.issuance.push({ requestId: 'other', docType: 'PASSPORT', documentNumber: 'P-1' });
  assert.equal((await issueRequestWith(deps, { requestId: 'r1', documentNumber: 'P-1', actor }) as any).code, 'DOCUMENT_NUMBER_TAKEN');
  assert.equal(st.req.status, 'ARCHIVED');
});
test('هم‌زمانی: دو بایگانی هم‌زمان با شمارهٔ متفاوت فقط یکی موفق می‌شود', async () => {
  const { st, deps } = mk({}, okDocs);
  const rs = await Promise.all([archiveRequestWith(deps, { requestId: 'r1', archiveNumber: 'X-1', actor }), archiveRequestWith(deps, { requestId: 'r1', archiveNumber: 'X-2', actor })]);
  assert.equal(rs.filter(r => r.ok && !(r as any).replay).length, 1);
  assert.equal(st.archive.length, 1);
});
test('ماشین وضعیت: ورود به ARCHIVED/ISSUED فقط با viaRecord (حتی override)', () => {
  assert.equal(canMoveRequest('IN_PROGRESS', 'ARCHIVED'), false);
  assert.equal(canMoveRequest('IN_PROGRESS', 'ARCHIVED', { override: true }), false);
  assert.equal(canMoveRequest('IN_PROGRESS', 'ARCHIVED', { viaRecord: true }), true);
  assert.equal(canMoveRequest('ARCHIVED', 'ISSUED', { viaRecord: true }), true);
  assert.equal(canMoveRequest('IN_PROGRESS', 'ISSUED', { viaRecord: true }), false);
  assert.equal(canMoveRequest('ISSUED', 'COMPLETED'), true);
});
test('توابع خالص', () => {
  assert.equal(normalizeRecordNumber(' ARC-2026/001 '), 'ARC-2026/001');
  assert.equal(normalizeRecordNumber('a'), null); assert.equal(normalizeRecordNumber("x'; drop"), null);
  assert.equal(docsReadyForArchive([{ category: 'A', status: 'REJECTED', version: 1 }, { category: 'A', status: 'APPROVED', version: 2 }]).ok, true);
  assert.equal(archiveEligibility({ status: 'IN_PROGRESS', fee: 0, paymentStatus: 'UNPAID' }).ok, true);
  assert.equal(issuanceEligibility({ status: 'ARCHIVED', hasArchive: true }).ok, true);
});
