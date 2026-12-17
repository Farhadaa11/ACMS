import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  availabilityReason, effectiveActive, citizenUnavailableMessage,
  normalizeBulkIds, applyBulkFields, consulateEligibleForService, resolveProcessing,
} from '../lib/service-availability-core';
import { buildScopeWhere } from '../lib/access';
import { summarizeRequests } from '../lib/reports-core';

const NOW = new Date('2026-12-13T12:00:00Z');
const H = 3_600_000;
const read = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('scenario 1+2: bulk validation dedupes and bounds selections', () => {
  assert.deepEqual(normalizeBulkIds(['a', 'a', ' b ']), { ids: ['a', 'b'] });
  assert.ok('error' in normalizeBulkIds([]));
  assert.ok('error' in normalizeBulkIds('nope'));
  assert.ok('error' in normalizeBulkIds(Array.from({ length: 101 }, (_, i) => 's' + i)));
});

test('scenario 1: activating one service makes it effectively active and clears a passed deactivateAt', () => {
  const data: any = applyBulkFields({ active: true });
  assert.equal(data.active, true);
  assert.equal(data.deactivateAt, null);
  assert.equal(effectiveActive({ active: true }, NOW), true);
  assert.equal(effectiveActive({ active: data.active, deactivateAt: data.deactivateAt }, NOW), true);
});

test('scenario 2: deactivating several services clears scheduled activation and blocks new submissions', () => {
  const data: any = applyBulkFields({ active: false });
  assert.equal(data.active, false);
  assert.equal(data.activateAt, null);
  assert.equal(effectiveActive({ active: data.active }, NOW), false);
  assert.equal(availabilityReason({ active: false }, NOW), 'INACTIVE');
});

test('scenario 3: disabled/scheduled-out services reject with a citizen message (custom message wins)', () => {
  assert.equal(citizenUnavailableMessage({ active: false }, NOW), 'این خدمت در حال حاضر در دسترس نیست.');
  assert.equal(citizenUnavailableMessage({ active: false, unavailableMessage: 'به‌زودی بازمی‌گردیم.' }, NOW), 'به‌زودی بازمی‌گردیم.');
  assert.equal(availabilityReason({ active: true, activateAt: new Date(NOW.getTime() + H) }, NOW), 'NOT_YET_ACTIVE');
  assert.equal(availabilityReason({ active: true, activateAt: new Date(NOW.getTime() - H) }, NOW), 'OK');
  assert.equal(availabilityReason({ active: true, deactivateAt: new Date(NOW.getTime() + H) }, NOW), 'OK');
  assert.equal(availabilityReason({ active: true, deactivateAt: new Date(NOW.getTime() - H) }, NOW), 'SCHEDULE_ENDED');
});

test('scenario 4: deactivation never filters existing applications out of staff scope', () => {
  const branch: any = buildScopeWhere({ role: 'CONSULAR_ADMIN', consulateId: 'MHD' });
  assert.ok(branch);
  assert.deepEqual(branch.OR, [{ consulateId: 'MHD' }, { processingConsulateId: 'MHD' }]);
  assert.equal('service' in branch, false);
  const dept: any = buildScopeWhere({ role: 'OFFICER', departmentId: 'PASSPORT', consulateId: 'MHD' });
  assert.deepEqual(dept.service, { departmentId: 'PASSPORT' });
  assert.equal(dept.service.active, undefined, 'scope must not depend on Service.active');
});

test('scenario 5+6: consulate eligibility (active office + active service link; no link rows = eligible)', () => {
  assert.equal(consulateEligibleForService({ consulateActive: true, linkActive: true }), true);
  assert.equal(consulateEligibleForService({ consulateActive: true, linkActive: null }), true);
  assert.equal(consulateEligibleForService({ consulateActive: true, linkActive: false }), false);
  assert.equal(consulateEligibleForService({ consulateActive: false, linkActive: true }), false);
});

test('scenario 7+8: Special Identity Confirmation routes to configured Mashhad center; selected office stays distinct', () => {
  const r = resolveProcessing({ service: { centralized: true, centralConsulateId: 'cons-mhd' }, selectedConsulateId: 'cons-thr' });
  assert.deepEqual(r, { ok: true, selectedConsulateId: 'cons-thr', processingConsulateId: 'cons-mhd', centralized: true, source: 'CENTRAL' });
  const noChoice = resolveProcessing({ service: { centralized: true, centralConsulateId: 'cons-mhd' }, selectedConsulateId: null });
  assert.equal(noChoice.ok && noChoice.processingConsulateId, 'cons-mhd');
  const unconfigured = resolveProcessing({ service: { centralized: true, centralConsulateId: null }, selectedConsulateId: 'cons-thr' });
  assert.deepEqual(unconfigured, { ok: false, reason: 'CENTRAL_NOT_CONFIGURED' });
});

test('non-centralized: explicit selection wins over smart routing; no selection falls back to routed/queue', () => {
  assert.deepEqual(
    resolveProcessing({ service: {}, selectedConsulateId: 'cons-zah', routedConsulateId: 'cons-thr' }),
    { ok: true, selectedConsulateId: 'cons-zah', processingConsulateId: 'cons-zah', centralized: false, source: 'SELECTED' },
  );
  assert.equal(resolveProcessing({ service: {}, routedConsulateId: 'cons-thr' }).ok && (resolveProcessing({ service: {}, routedConsulateId: 'cons-thr' }) as any).source, 'ROUTED');
  assert.deepEqual(
    resolveProcessing({ service: {} }),
    { ok: true, selectedConsulateId: null, processingConsulateId: null, centralized: false, source: 'QUEUE' },
  );
});

test('scenario 9+10: central-center staff see routed cases via processingConsulateId; other departments fail closed', () => {
  const mhd: any = buildScopeWhere({ role: 'CONSULAR_ADMIN', consulateId: 'cons-mhd' });
  assert.ok(mhd.OR.some((c: any) => c.processingConsulateId === 'cons-mhd'), 'Mashhad branch must match centrally routed requests');
  assert.equal(buildScopeWhere({ role: 'OFFICER', departmentId: null, consulateId: 'cons-mhd' }), null);
  assert.equal(buildScopeWhere({ role: 'OFFICER', departmentId: 'PASSPORT', consulateId: null }), null);
  assert.equal(buildScopeWhere({ role: 'FINANCE', consulateId: null }), null);
  assert.ok(buildScopeWhere({ role: 'FINANCE', consulateId: 'cons-mhd' }));
  assert.deepEqual(buildScopeWhere({ role: 'SUPER_ADMIN' }), {});
  assert.equal(buildScopeWhere({ role: 'CITIZEN', consulateId: 'cons-mhd' }), null);
});

test('scenario 11: reports summarize by selected office and by processing center', () => {
  const s = summarizeRequests([
    { status: 'SUBMITTED', serviceCode: 'IDENTITY_VERIFY_SPECIAL', consulateId: 'cons-thr', processingConsulateId: 'cons-mhd' },
    { status: 'COMPLETED', serviceCode: 'IDENTITY_VERIFY_SPECIAL', consulateId: 'cons-thr', processingConsulateId: 'cons-mhd' },
    { status: 'SUBMITTED', serviceCode: 'PASSPORT', consulateId: 'cons-mhd', processingConsulateId: null },
  ] as any);
  assert.equal(s.byCenter['cons-thr'].count, 2);
  assert.equal(s.byProcessingCenter['cons-mhd'].count, 3);
  assert.equal(s.byProcessingCenter['cons-mhd'].completed, 1);
});

test('scenario 12: audit wiring exists in service-control, requests routing and reports routes', () => {
  const control = read('app/api/admin/service-control/route.ts');
  assert.match(control, /const ROLES = \['SUPER_ADMIN'\]/);
  assert.match(control, /requireRole\(ROLES\)/);
  assert.match(control, /SERVICE_AVAILABILITY_CHANGED/);
  assert.match(control, /SERVICE_ROUTING_CONFIGURED/);
  const requests = read('app/api/requests/route.ts');
  assert.match(requests, /SERVICE_UNAVAILABLE/);
  assert.match(requests, /CONSULATE_NOT_ELIGIBLE/);
  assert.match(requests, /REQUEST_ROUTED/);
  const reports = read('app/api/admin/reports/route.ts');
  assert.match(reports, /REPORT_EXPORT_CSV/);
  assert.match(reports, /byProcessingCenter/);
  const office = read('app/api/admin/requests/office/route.ts');
  assert.match(office, /REQUEST_OFFICE_CHANGED/);
  assert.match(office, /PROCESSING_ALREADY_STARTED/);
});

test('scenario 13: passport form offers explicit consulate choice; PATCH revalidates while DRAFT', () => {
  const page = read('app/passport/page.tsx');
  assert.match(page, /fetch\('\/api\/consulates'\)/);
  assert.match(page, /codes\.includes\('PASSPORT'\)/);
  assert.match(page, /consulateId/);
  assert.ok((page.match(/consulateId\?\{consulateId\}/g) || []).length >= 3, 'selection sent on draft create, draft edit and submit');
  assert.match(page, /useState\(''\)/);
  const patch = read('app/api/passport/applications/[id]/route.ts');
  assert.match(patch, /consulateId:z\.string\(\)\.optional\(\)/);
  assert.match(patch, /CONSULATE_NOT_ELIGIBLE/);
  assert.match(patch, /resolveProcessing/);
  assert.match(patch, /PASSPORT_CONSULATE_CHANGED/);
  assert.equal((patch.match(/officeData\|\|\{\}/g) || []).length, 2, 'office fields applied on submit and draft-edit updates');
});

test('scenario 14: report payments respect the same filters; FINANCE keeps report.view without export.data', () => {
  const reports = read('app/api/admin/reports/route.ts');
  assert.match(reports, /request:\{\.\.\.sc\.where,\.\.\.extra\}/);
  const rbac = read('lib/rbac-core.ts');
  const fin = rbac.match(/FINANCE: \[[^\]]*\]/);
  assert.ok(fin, 'FINANCE permission list found');
  assert.match(fin[0], /report\.view/);
  assert.doesNotMatch(fin[0], /export\.data/);
});
