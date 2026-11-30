// Stage 30-32 (بخش مدیریت): تعریف/انتشار/شروع/تمدید/اسکن با DB درون‌حافظه (مدل، نه PostgreSQL).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createDefinitionWith, replaceDraftStepsWith, newDraftWith, publishVersionWith, startInstanceWith, extendSlaWith, scanStepSlaWith } from '../lib/workflow-admin-core.ts';

const S1 = [{ order: 1, code: 'REVIEW', name: 'بررسی', requiredPermission: 'case.review', slaHours: 8 }, { order: 2, code: 'APPROVE', name: 'تأیید', requiredPermission: 'case.approve' }];
const SUPER = { id: 'sa', isSuper: true, consulateId: null }, MGR = { id: 'm1', isSuper: false, consulateId: 'c1' }, OTHER = { id: 'm2', isSuper: false, consulateId: 'c2' };
let seq = 0; const id = (p: string) => p + (++seq);

function mem() {
  const T: any = { defs: [], vers: [], steps: [], inst: [], ext: [], ev: [], reqs: [{ id: 'r1', serviceId: 'svc1', consulateId: 'c1', status: 'UNDER_REVIEW', paymentStatus: 'UNPAID', service: { code: 'PASSPORT', fee: 0 }, invoices: [], payments: [] }, { id: 'r2', serviceId: 'svc1', consulateId: 'c2', status: 'UNDER_REVIEW', paymentStatus: 'UNPAID', service: { code: 'PASSPORT', fee: 0 }, invoices: [], payments: [] }] };
  const dup = () => Object.assign(new Error('unique'), { code: 'P2002' });
  const match = (o: any, w: any) => Object.entries(w ?? {}).every(([k, v]: any) => v && typeof v === 'object' && 'not' in v ? o[k] !== v.not : v && typeof v === 'object' && 'lt' in v ? o[k] < v.lt : v && typeof v === 'object' && 'in' in v ? v.in.includes(o[k]) : o[k] === v);
  const tx: any = {
    workflowDefinition: {
      async create({ data }: any) { if (T.defs.some((d: any) => d.code === data.code)) throw dup(); const r = { id: id('d'), ...data }; T.defs.push(r); return r; },
      async findUnique({ where }: any) { return T.defs.find((d: any) => d.id === where.id) ?? null; },
    },
    workflowVersion: {
      async create({ data }: any) { if (T.vers.some((v: any) => v.definitionId === data.definitionId && v.version === data.version)) throw dup(); const r = { id: id('v'), ...data }; T.vers.push(r); return r; },
      async findUnique({ where }: any) { const v = T.vers.find((x: any) => x.id === where.id); return v ? { ...v, definition: T.defs.find((d: any) => d.id === v.definitionId), steps: T.steps.filter((s: any) => s.versionId === v.id).sort((a: any, b: any) => a.order - b.order) } : null; },
      async findMany({ where }: any) { return T.vers.filter((v: any) => v.definitionId === where.definitionId).sort((a: any, b: any) => b.version - a.version).map((v: any) => ({ ...v, steps: T.steps.filter((s: any) => s.versionId === v.id) })); },
      async findFirst({ where }: any) { const v = T.vers.find((x: any) => match(x, where)); return v ? { ...v, steps: T.steps.filter((s: any) => s.versionId === v.id).sort((a: any, b: any) => a.order - b.order) } : null; },
      async updateMany({ where, data }: any) { const rows = T.vers.filter((v: any) => match(v, where)); rows.forEach((r: any) => Object.assign(r, data)); return { count: rows.length }; },
    },
    workflowStep: {
      async createMany({ data }: any) { data.forEach((s: any) => T.steps.push({ id: id('s'), ...s })); return { count: data.length }; },
      async deleteMany({ where }: any) { const n = T.steps.length; T.steps = T.steps.filter((s: any) => s.versionId !== where.versionId); return { count: n - T.steps.length }; },
    },
    consularRequest: { async findUnique({ where }: any) { return T.reqs.find((r: any) => r.id === where.id) ?? null; } },
    tariff: { async findMany() { return []; } },
    workflowInstance: {
      async findFirst({ where }: any) { return T.inst.find((i: any) => match(i, where)) ?? null; },
      async findUnique({ where }: any) { return T.inst.find((i: any) => i.id === where.id) ?? null; },
      async findMany({ where }: any) { return T.inst.filter((i: any) => i.status === where.status && i.stepDueAt); },
      async create({ data }: any) { if (data.status === 'ACTIVE' && T.inst.some((i: any) => i.requestId === data.requestId && i.status === 'ACTIVE')) throw dup(); const r = { id: id('i'), rev: 0, ...data }; T.inst.push(r); return r; },
      async updateMany({ where, data }: any) { const i = T.inst.find((x: any) => x.id === where.id && x.rev === where.rev && x.status === where.status); if (!i) return { count: 0 }; const { rev, ...rest } = data; Object.assign(i, rest, { rev: i.rev + 1 }); return { count: 1 }; },
    },
    slaExtension: { async create({ data }: any) { const r = { id: id('x'), ...data }; T.ext.push(r); return r; } },
    slaEvent: { async create({ data }: any) { if (T.ev.some((e: any) => e.dedupeKey === data.dedupeKey)) throw dup(); T.ev.push(data); return data; } },
  };
  const audits: string[] = [];
  return { T, audits, deps: { db: { slaEvent: tx.slaEvent, workflowInstance: tx.workflowInstance, $transaction: (fn: any) => fn(tx) }, retry: <R>(f: () => Promise<R>) => f(), audit: async (_t: any, _u: string, a: string) => { audits.push(a); }, now: () => new Date('2026-11-14T06:00:00Z') } };
}
async function published(m: ReturnType<typeof mem>, who = SUPER, consulateId: string | null = 'c1') {
  const c: any = await createDefinitionWith(m.deps, who, { code: 'STD-' + (++seq), name: 'استاندارد', consulateId, steps: S1 });
  const p: any = await publishVersionWith(m.deps, who, { versionId: c.versionId });
  return { c, p };
}

test('تعریف: گام نامعتبر و کد تکراری و خارج از شعبه رد می‌شود', async () => {
  const m = mem();
  assert.equal(((await createDefinitionWith(m.deps, SUPER, { code: 'A-1', name: 'x', consulateId: 'c1', steps: [] })) as any).code, 'INVALID_STEPS');
  assert.equal(((await createDefinitionWith(m.deps, OTHER, { code: 'A-2', name: 'x', consulateId: 'c1', steps: S1 })) as any).code, 'FORBIDDEN_SCOPE');
  assert.equal((await createDefinitionWith(m.deps, MGR, { code: 'A-3', name: 'x', consulateId: 'c1', steps: S1 })).ok, true);
  assert.equal(((await createDefinitionWith(m.deps, MGR, { code: 'A-3', name: 'x', consulateId: 'c1', steps: S1 })) as any).code, 'CODE_EXISTS');
});
test('انتشار: نسخهٔ منتشرشده تغییرناپذیر؛ انتشار مجدد رد؛ ممیزی ثبت می‌شود', async () => {
  const m = mem(); const { c, p } = await published(m);
  assert.equal(p.ok, true);
  assert.equal(((await replaceDraftStepsWith(m.deps, SUPER, { versionId: c.versionId, steps: S1 })) as any).code, 'VERSION_IMMUTABLE');
  assert.equal(((await publishVersionWith(m.deps, SUPER, { versionId: c.versionId })) as any).code, 'ALREADY_PUBLISHED');
  assert.ok(m.audits.includes('WORKFLOW_PUBLISHED'));
  assert.equal(((await publishVersionWith(m.deps, OTHER, { versionId: c.versionId })) as any).code, 'FORBIDDEN_SCOPE');
});
test('نسخهٔ جدید: ۲ پیش‌نویس هم‌زمان ممنوع؛ انتشار v2 نسخهٔ v1 را RETIRED می‌کند', async () => {
  const m = mem(); const { c } = await published(m);
  const d = m.T.defs[0].id;
  const n: any = await newDraftWith(m.deps, SUPER, { definitionId: d });
  assert.equal(n.version, 2);
  assert.equal(m.T.steps.filter((s: any) => s.versionId === n.versionId).length, 2); // گام‌ها از نسخهٔ قبل کپی شد
  assert.equal(((await newDraftWith(m.deps, SUPER, { definitionId: d })) as any).code, 'DRAFT_EXISTS');
  await publishVersionWith(m.deps, SUPER, { versionId: n.versionId });
  assert.deepEqual(m.T.vers.map((v: any) => v.status), ['RETIRED', 'PUBLISHED']);
  assert.equal(c.ok, true);
});
test('شروع: بدون نسخهٔ منتشرشده رد؛ یک نمونهٔ فعال؛ مهلت گام اول محاسبه می‌شود؛ شعبهٔ دیگر رد', async () => {
  const m = mem();
  const c: any = await createDefinitionWith(m.deps, SUPER, { code: 'S-1', name: 'x', consulateId: 'c1', steps: S1 });
  assert.equal(((await startInstanceWith(m.deps, SUPER, { requestId: 'r1', definitionId: m.T.defs[0].id })) as any).code, 'NO_PUBLISHED_VERSION');
  await publishVersionWith(m.deps, SUPER, { versionId: c.versionId });
  assert.equal(((await startInstanceWith(m.deps, SUPER, { requestId: 'r2', definitionId: m.T.defs[0].id })) as any).code, 'DEFINITION_SCOPE_MISMATCH');
  assert.equal(((await startInstanceWith(m.deps, OTHER, { requestId: 'r1', definitionId: m.T.defs[0].id })) as any).code, 'FORBIDDEN_SCOPE');
  const s: any = await startInstanceWith(m.deps, MGR, { requestId: 'r1', definitionId: m.T.defs[0].id });
  assert.equal(s.ok, true);
  assert.equal(m.T.inst[0].stepDueAt.getTime(), new Date('2026-11-14T06:00:00Z').getTime() + 8 * 3600_000);
  assert.equal(((await startInstanceWith(m.deps, MGR, { requestId: 'r1', definitionId: m.T.defs[0].id })) as any).code, 'ALREADY_ACTIVE');
});
async function withInstance() { const m = mem(); await published(m); await startInstanceWith(m.deps, SUPER, { requestId: 'r1', definitionId: m.T.defs[0].id }); return m; }
test('تمدید SLA: مجوز/دلیل/شعبه؛ موفق ⇒ تاریخچه + رویداد EXTENDED + ممیزی + مهلت جدید', async () => {
  const m = await withInstance(); const inst = m.T.inst[0]; const nd = new Date(inst.stepDueAt.getTime() + 12 * 3600_000);
  const base = { instanceId: inst.id, newDueAt: nd, reason: 'مدرک دیر رسید' };
  assert.equal(((await extendSlaWith(m.deps, { ...MGR, canExtend: false }, base)) as any).code, 'FORBIDDEN');
  assert.equal(((await extendSlaWith(m.deps, { ...OTHER, canExtend: true }, base)) as any).code, 'FORBIDDEN_SCOPE');
  assert.equal(((await extendSlaWith(m.deps, { ...MGR, canExtend: true }, { ...base, reason: '' })) as any).code, 'REASON_REQUIRED');
  assert.equal((await extendSlaWith(m.deps, { ...MGR, canExtend: true }, base)).ok, true);
  assert.equal(m.T.inst[0].stepDueAt.getTime(), nd.getTime());
  assert.equal(m.T.ext.length, 1); assert.equal(m.T.ev[0].type, 'EXTENDED'); assert.ok(m.audits.includes('SLA_EXTENDED'));
  assert.equal(((await extendSlaWith(m.deps, { ...MGR, canExtend: true }, { ...base, newDueAt: nd })) as any).code, 'MUST_EXTEND_FORWARD'); // دوباره همان تاریخ: جلو نمی‌رود
});
test('اسکن SLA: هشدار/نقض فقط یک‌بار ثبت می‌شود (اجرای مکرر امن)', async () => {
  const m = await withInstance();
  const at = (h: number) => ({ ...m.deps, now: () => new Date(new Date('2026-11-14T06:00:00Z').getTime() + h * 3600_000) });
  assert.deepEqual(await scanStepSlaWith(at(1)), { scanned: 1, created: 0 });
  assert.equal((await scanStepSlaWith(at(7))).created, 1);
  assert.equal((await scanStepSlaWith(at(7))).created, 0); // تکراری
  assert.equal((await scanStepSlaWith(at(20))).created, 1); // BREACHED
  assert.equal((await scanStepSlaWith(at(21))).created, 0);
  assert.deepEqual(m.T.ev.map((e: any) => e.type), ['WARNED', 'BREACHED']);
});

// ---- wiring ایستا (نه تست HTTP): مجوز، دامنهٔ دید و محدودیت نرخ در routeهای جدید ----
const root = path.resolve(import.meta.dirname, '..');
const R = (p: string) => fs.readFileSync(path.join(root, p), 'utf8');
test('wiring: routeهای تغییردهنده مجوز، دامنهٔ دید (BOLA) و rate limit دارند', () => {
  const must: Record<string, RegExp[]> = {
    'app/api/admin/workflows/route.ts': [/workflow\.manage/, /limited\(/],
    'app/api/admin/workflows/[id]/publish/route.ts': [/workflow\.manage/, /limited\(/],
    'app/api/admin/requests/[id]/workflow/route.ts': [/\.\.\.sc\.where/, /limited\(/],
    'app/api/admin/requests/[id]/assign/route.ts': [/case\.assign/, /\.\.\.sc\.where/, /limited\(/],
    'app/api/admin/sla/extend/route.ts': [/sla\.extend/, /\.\.\.sc\.where/, /limited\(/],
    'app/api/admin/sla/overdue/route.ts': [/\.\.\.sc\.where/],
    'app/api/cron/sla-steps/route.ts': [/bearerMatches/],
  };
  for (const [f, res] of Object.entries(must)) for (const re of res) assert.match(R(f), re, f + ' ' + re);
});
test('wiring: سرویس‌ها ممیزی را هم‌تراکنشی تزریق می‌کنند و نقش/مجوز از DB خوانده می‌شود', () => {
  assert.match(R('lib/workflow-engine.ts'), /writeAuditTx\(tx/);
  assert.doesNotMatch(R('app/api/admin/requests/[id]/workflow/route.ts'), /body\.(role|permissions)/);
  const rbac = R('lib/rbac-core.ts'); for (const p of ['workflow.manage', 'case.assign', 'sla.extend']) assert.match(rbac, new RegExp(`'${p}'`));
});
