// Stage 30–32 — آزمون یکپارچه‌ی واقعی Workflow / Assignment / SLA روی PostgreSQL موقت.
// فقط با ACMS_RUN_PG_ENGINE_INTEGRATION=1 و فقط روی دیتابیس محلی acms_payment_test اجرا می‌شود (همان compose.stage34-payment-test.yaml).
// وضعیت: NOT VERIFIED — در محیط ساخت اجرا نشده؛ اولین اجرا روی ماشین کاربر است.
import test from 'node:test';
import assert from 'node:assert/strict';

const enabled = process.env.ACMS_RUN_PG_ENGINE_INTEGRATION === '1';

function guardDb() {
  const databaseUrl = process.env.DATABASE_URL;
  assert.ok(databaseUrl, 'DATABASE_URL is required');
  const parsed = new URL(databaseUrl);
  assert.ok(['localhost', '127.0.0.1', '::1'].includes(parsed.hostname), 'integration tests may only use a local PostgreSQL server');
  assert.equal(decodeURIComponent(parsed.pathname.replace(/^\//, '')), 'acms_payment_test', 'DATABASE_URL must target the dedicated acms_payment_test database');
}

async function load() {
  guardDb();
  const { db } = await import('../lib/db');
  const eng = await import('../lib/workflow-engine');
  return { db: db as any, eng };
}

const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

async function mkUser(db: any, p: string, name: string, extra: Record<string, unknown> = {}) {
  return db.user.create({ data: { username: `${p}_${name}`, passwordHash: 'x', fullName: `${p} ${name}`, role: 'OFFICER', ...extra } });
}
async function mkRequest(db: any, p: string, serviceId: string, n: string, consulateId: string | null = null) {
  return db.consularRequest.create({ data: { trackingCode: `${p}_${n}`, applicantName: 'Integration Test', phone: '0000000000', serviceId, consulateId } });
}
const STEPS = [
  { order: 1, code: 'REVIEW', name: 'Review', requiredPermission: 'wf.review', mapsToStatus: 'UNDER_REVIEW', slaHours: null },
  { order: 2, code: 'EXPERT', name: 'Expert', requiredPermission: 'wf.expert', mapsToStatus: 'EXPERT_APPROVED', slaHours: 24 },
  { order: 3, code: 'MANAGER', name: 'Manager', requiredPermission: 'wf.manager', mapsToStatus: 'MANAGER_APPROVED', slaHours: null },
];
const actorOf = (u: any, ...permissions: string[]) => ({ id: u.id, role: 'OFFICER', permissions });

test('PostgreSQL Workflow: steps, permissions, distinct approver, idempotency, return/reject, immutability, concurrency', { skip: !enabled }, async () => {
  const { db, eng } = await load();
  const p = `pgwf_${uid()}`;
  const root = await mkUser(db, p, 'root');
  const [a, b, c, m1, m2] = await Promise.all(['a', 'b', 'c', 'm1', 'm2'].map((n) => mkUser(db, p, n)));
  const who = { id: root.id, isSuper: true, consulateId: null };
  const service = await db.service.create({ data: { code: `${p}_svc`, title: 'Engine fixture', description: 'Disposable' } });

  const def = await eng.createWorkflowDefinition(who, { code: `${p}_def`, name: 'Fixture flow', consulateId: null, steps: STEPS });
  assert.equal(def.ok, true, JSON.stringify(def));
  const { definitionId, versionId } = def as any;

  // انتشار: بعد از انتشار نسخه تغییرناپذیر است و انتشار دوباره رد می‌شود
  assert.equal((await eng.publishWorkflowVersion(who, { versionId })).ok, true);
  const edit = await eng.replaceWorkflowDraft(who, { versionId, steps: STEPS });
  assert.deepEqual([edit.ok, (edit as any).code], [false, 'VERSION_IMMUTABLE']);
  assert.deepEqual((await eng.publishWorkflowVersion(who, { versionId }) as any).code, 'ALREADY_PUBLISHED');
  // کد تکراری
  assert.equal(((await eng.createWorkflowDefinition(who, { code: `${p}_def`, name: 'dup', consulateId: null, steps: STEPS })) as any).code, 'CODE_EXISTS');

  // --- مسیر موفق ---
  const r1 = await mkRequest(db, p, service.id, 'r1');
  const st = await eng.startWorkflow(who, { requestId: r1.id, definitionId });
  assert.equal(st.ok, true, JSON.stringify(st));
  const instanceId = (st as any).instanceId;
  // شروع هم‌زمان دوم برای همان پرونده
  assert.equal(((await eng.startWorkflow(who, { requestId: r1.id, definitionId })) as any).code, 'ALREADY_ACTIVE');

  const A = actorOf(a, 'wf.review', 'wf.expert', 'wf.manager');
  const s1 = await eng.performWorkflowAction({ instanceId, action: 'APPROVE', actor: A, idempotencyKey: `${p}-k1-aaaa` });
  assert.deepEqual([s1.ok, (s1 as any).replay, (s1 as any).currentStepOrder], [true, false, 2]);
  assert.equal((await db.consularRequest.findUnique({ where: { id: r1.id } })).status, 'UNDER_REVIEW', 'وضعیت پرونده با Workflow همگام شود');
  // تکرار با همان کلید: بدون اثر دوباره
  const rep = await eng.performWorkflowAction({ instanceId, action: 'APPROVE', actor: A, idempotencyKey: `${p}-k1-aaaa` });
  assert.deepEqual([rep.ok, (rep as any).replay], [true, true]);
  assert.equal(await db.workflowAction.count({ where: { instanceId } }), 1);
  // همان فرد در مرحله‌ی بعد، بدون مجوز، و بدون دلیل
  assert.equal(((await eng.performWorkflowAction({ instanceId, action: 'APPROVE', actor: A, idempotencyKey: `${p}-k2-aaaa` })) as any).code, 'SAME_APPROVER');
  assert.equal(((await eng.performWorkflowAction({ instanceId, action: 'APPROVE', actor: actorOf(c, 'wf.review'), idempotencyKey: `${p}-k3-aaaa` })) as any).code, 'FORBIDDEN');
  assert.equal(((await eng.performWorkflowAction({ instanceId, action: 'RETURN', actor: actorOf(b, 'wf.expert'), idempotencyKey: `${p}-k4-aaaa` })) as any).code, 'REASON_REQUIRED');
  assert.equal(((await eng.performWorkflowAction({ instanceId, action: 'APPROVE', actor: A, idempotencyKey: 'short' })) as any).code, 'IDEMPOTENCY_KEY_REQUIRED');

  // بازگشت با دلیل، سپس تأیید مجدد مرحله‌ی ۱ توسط فرد دیگر مجاز نیست (SAME_APPROVER فقط برای همان فرد)
  const ret = await eng.performWorkflowAction({ instanceId, action: 'RETURN', actor: actorOf(b, 'wf.expert'), reason: 'مدارک ناقص است', idempotencyKey: `${p}-k5-aaaa` });
  assert.deepEqual([ret.ok, (ret as any).currentStepOrder], [true, 1]);
  const again1 = await eng.performWorkflowAction({ instanceId, action: 'APPROVE', actor: actorOf(c, 'wf.review'), idempotencyKey: `${p}-k6-aaaa` });
  assert.deepEqual([again1.ok, (again1 as any).currentStepOrder], [true, 2]);
  const s2 = await eng.performWorkflowAction({ instanceId, action: 'APPROVE', actor: actorOf(b, 'wf.expert'), idempotencyKey: `${p}-k7-aaaa` });
  assert.deepEqual([s2.ok, (s2 as any).currentStepOrder], [true, 3]);
  assert.equal((await db.consularRequest.findUnique({ where: { id: r1.id } })).status, 'EXPERT_APPROVED');

  // هم‌زمانی روی مرحله‌ی آخر: فقط یکی موفق می‌شود
  const race = await Promise.allSettled([
    eng.performWorkflowAction({ instanceId, action: 'APPROVE', actor: actorOf(m1, 'wf.manager'), idempotencyKey: `${p}-m1-aaaa` }),
    eng.performWorkflowAction({ instanceId, action: 'APPROVE', actor: actorOf(m2, 'wf.manager'), idempotencyKey: `${p}-m2-aaaa` }),
  ]);
  assert.ok(race.every((x) => x.status === 'fulfilled'), 'هیچ‌کدام نباید با خطای پردازش نشده رد شوند: ' + JSON.stringify(race));
  const wins = race.filter((x: any) => x.value.ok === true && x.value.replay === false);
  assert.equal(wins.length, 1, 'دقیقاً یک تأیید نهایی');
  const inst = await db.workflowInstance.findUnique({ where: { id: instanceId } });
  assert.equal(inst.status, 'COMPLETED');
  assert.equal((await db.consularRequest.findUnique({ where: { id: r1.id } })).status, 'MANAGER_APPROVED');
  assert.equal(await db.workflowAction.count({ where: { instanceId, action: 'APPROVE', stepOrder: 3 } }), 1);
  // پس از اتمام: عملیات دیگر رد می‌شود
  assert.equal(((await eng.performWorkflowAction({ instanceId, action: 'APPROVE', actor: actorOf(m1, 'wf.manager'), idempotencyKey: `${p}-m3-aaaa` })) as any).code, 'NOT_ACTIVE');

  // --- رد پرونده با دلیل ---
  const r2 = await mkRequest(db, p, service.id, 'r2');
  const st2 = await eng.startWorkflow(who, { requestId: r2.id, definitionId });
  const i2 = (st2 as any).instanceId;
  assert.equal((await eng.performWorkflowAction({ instanceId: i2, action: 'APPROVE', actor: A, idempotencyKey: `${p}-r2a-aaaa` })).ok, true);
  assert.equal(((await eng.performWorkflowAction({ instanceId: i2, action: 'REJECT', actor: actorOf(b, 'wf.expert'), idempotencyKey: `${p}-r2b-aaaa` })) as any).code, 'REASON_REQUIRED');
  const rej = await eng.performWorkflowAction({ instanceId: i2, action: 'REJECT', actor: actorOf(b, 'wf.expert'), reason: 'مدرک جعلی', idempotencyKey: `${p}-r2c-aaaa` });
  assert.equal(rej.ok, true);
  assert.equal((await db.workflowInstance.findUnique({ where: { id: i2 } })).status, 'REJECTED');
  assert.equal((await db.consularRequest.findUnique({ where: { id: r2.id } })).status, 'REJECTED');
  const hist = await db.workflowAction.findMany({ where: { instanceId: i2 }, orderBy: { createdAt: 'asc' } });
  assert.deepEqual(hist.map((h: any) => h.action), ['APPROVE', 'REJECT']);
  assert.equal(hist[1].reason, 'مدرک جعلی');

  // شروع هم‌زمان دو نمونه برای یک پرونده‌ی تازه: فقط یکی
  const r3 = await mkRequest(db, p, service.id, 'r3');
  const dual = await Promise.allSettled([eng.startWorkflow(who, { requestId: r3.id, definitionId }), eng.startWorkflow(who, { requestId: r3.id, definitionId })]);
  assert.ok(dual.every((x) => x.status === 'fulfilled'));
  assert.equal(dual.filter((x: any) => x.value.ok === true).length, 1);
  assert.equal(await db.workflowInstance.count({ where: { requestId: r3.id, status: 'ACTIVE' } }), 1);
});

test('PostgreSQL Assignment: eligibility, real capacity, history, concurrent last slot', { skip: !enabled }, async () => {
  const { db, eng } = await load();
  const p = `pgas_${uid()}`;
  const root = await mkUser(db, p, 'root');
  const service = await db.service.create({ data: { code: `${p}_svc`, title: 'Assign fixture', description: 'Disposable' } });
  const cons = await db.consulate.create({ data: { name: `${p}_c1`, city: 'T' } });
  const other = await db.consulate.create({ data: { name: `${p}_c2`, city: 'T' } });
  const e1 = await mkUser(db, p, 'e1', { consulateId: cons.id, maxActiveCases: 1 });
  const e2 = await mkUser(db, p, 'e2', { consulateId: cons.id, maxActiveCases: 1 });
  const e3 = await mkUser(db, p, 'e3', { consulateId: cons.id, maxActiveCases: 1 });
  const off = await mkUser(db, p, 'inactive', { consulateId: cons.id, active: false, maxActiveCases: 5 });
  const foreign = await mkUser(db, p, 'foreign', { consulateId: other.id, maxActiveCases: 5 });
  const base = { actorId: root.id, actorCanAssign: true, reason: 'تخصیص آزمایشی' };

  const reqs = [];
  for (const n of ['1', '2', '3', '4']) reqs.push(await mkRequest(db, p, service.id, n, cons.id));
  // مجوز و دلیل
  assert.equal(((await eng.assignRequest({ ...base, requestId: reqs[0].id, mode: 'AUTO', actorCanAssign: false })) as any).code, 'FORBIDDEN');
  assert.equal(((await eng.assignRequest({ ...base, requestId: reqs[0].id, mode: 'AUTO', reason: '' })) as any).code, 'REASON_REQUIRED');
  // تخصیص دستی به غیرفعال/شعبه‌ی دیگر رد می‌شود
  assert.equal(((await eng.assignRequest({ ...base, requestId: reqs[0].id, mode: 'MANUAL', assigneeId: off.id })) as any).code, 'INELIGIBLE');
  assert.equal(((await eng.assignRequest({ ...base, requestId: reqs[0].id, mode: 'MANUAL', assigneeId: foreign.id })) as any).code, 'INELIGIBLE');

  // ظرفیت واقعی: سه کارمند با ظرفیت ۱ → سه تخصیص به سه نفر متمایز؛ چهارمی NO_ELIGIBLE
  const got: string[] = [];
  for (const r of reqs.slice(0, 3)) {
    const res: any = await eng.assignRequest({ ...base, requestId: r.id, mode: 'AUTO' });
    assert.equal(res.ok, true, JSON.stringify(res));
    got.push(res.assigneeId);
  }
  assert.deepEqual([...new Set(got)].sort(), [e1.id, e2.id, e3.id].sort());
  assert.ok(!got.includes(off.id) && !got.includes(foreign.id));
  assert.equal(((await eng.assignRequest({ ...base, requestId: reqs[3].id, mode: 'AUTO' })) as any).code, 'NO_ELIGIBLE');

  // تغییر مسئول: تاریخچه نگه داشته می‌شود و فقط یک ردیف فعال می‌ماند
  const first = reqs[0];
  const cur = await db.requestAssignment.findFirst({ where: { requestId: first.id, active: true } });
  const newOwner = [e1, e2, e3].find((u) => u.id !== cur.assigneeId)!;
  assert.equal(((await eng.assignRequest({ ...base, requestId: first.id, mode: 'MANUAL', assigneeId: cur.assigneeId })) as any).code, 'UNCHANGED');
  assert.equal(((await eng.assignRequest({ ...base, requestId: first.id, mode: 'MANUAL', assigneeId: newOwner.id })) as any).code, 'INELIGIBLE', 'ظرفیت پر است');
  const moved: any = await eng.assignRequest({ ...base, requestId: first.id, mode: 'MANUAL', assigneeId: newOwner.id, overrideCapacity: true });
  assert.equal(moved.ok, true, JSON.stringify(moved));
  const rows = await db.requestAssignment.findMany({ where: { requestId: first.id }, orderBy: { createdAt: 'asc' } });
  assert.equal(rows.length, 2);
  assert.deepEqual(rows.map((r: any) => r.active), [false, true]);

  // آخرین جای خالی: دو تخصیص هم‌زمان برای دو پرونده، یک کارمند با ظرفیت ۱ → فقط یکی
  const c2 = await db.consulate.create({ data: { name: `${p}_c3`, city: 'T' } });
  const solo = await mkUser(db, p, 'solo', { consulateId: c2.id, maxActiveCases: 1 });
  const x1 = await mkRequest(db, p, service.id, 'x1', c2.id), x2 = await mkRequest(db, p, service.id, 'x2', c2.id);
  const race = await Promise.allSettled([x1, x2].map((r) => eng.assignRequest({ ...base, requestId: r.id, mode: 'AUTO' })));
  assert.ok(race.every((x) => x.status === 'fulfilled'), JSON.stringify(race));
  const oks = race.filter((x: any) => x.value.ok === true);
  assert.equal(oks.length, 1, 'ظرفیت واقعی نباید با تخصیص هم‌زمان رد شود');
  assert.equal(await db.requestAssignment.count({ where: { assigneeId: solo.id, active: true } }), 1);
});

test('PostgreSQL SLA: breach event once per due time, extension history and permission', { skip: !enabled }, async () => {
  const { db, eng } = await load();
  const p = `pgsla_${uid()}`;
  const root = await mkUser(db, p, 'root');
  const who = { id: root.id, isSuper: true, consulateId: null };
  const service = await db.service.create({ data: { code: `${p}_svc`, title: 'SLA fixture', description: 'Disposable' } });
  const def: any = await eng.createWorkflowDefinition(who, { code: `${p}_def`, name: 'SLA flow', consulateId: null, steps: [
    { order: 1, code: 'S1', name: 'S1', requiredPermission: 'wf.s1', slaHours: 24, mapsToStatus: null },
    { order: 2, code: 'S2', name: 'S2', requiredPermission: 'wf.s2', slaHours: null, mapsToStatus: null }] });
  assert.equal(def.ok, true, JSON.stringify(def));
  assert.equal((await eng.publishWorkflowVersion(who, { versionId: def.versionId })).ok, true);
  const req = await mkRequest(db, p, service.id, 'r1');
  const st: any = await eng.startWorkflow(who, { requestId: req.id, definitionId: def.definitionId });
  assert.equal(st.ok, true, JSON.stringify(st));
  const instanceId = st.instanceId;
  const before = await db.workflowInstance.findUnique({ where: { id: instanceId } });
  assert.ok(before.stepDueAt, 'مهلت مرحله‌ی اول باید محاسبه شده باشد');

  // مهلت را به گذشته می‌بریم → اسکن، یک رویداد BREACHED؛ اسکن دوم چیزی اضافه نمی‌کند
  const past = new Date(Date.now() - 3_600_000);
  await db.workflowInstance.update({ where: { id: instanceId }, data: { stepDueAt: past, stepEnteredAt: new Date(Date.now() - 30 * 3_600_000) } });
  await eng.scanStepSla();
  assert.equal(await db.slaEvent.count({ where: { instanceId, type: 'BREACHED' } }), 1);
  await eng.scanStepSla();
  assert.equal(await db.slaEvent.count({ where: { instanceId, type: 'BREACHED' } }), 1, 'اسکن مکرر باید idempotent باشد');

  // تمدید: بدون مجوز، بدون دلیل → رد؛ با مجوز و دلیل → ثبت تاریخچه + رویداد EXTENDED
  const newDue = new Date(Date.now() + 2 * 3_600_000);
  assert.equal(((await eng.extendStepSla({ ...who, canExtend: false }, { instanceId, newDueAt: newDue, reason: 'درخواست مدیر' })) as any).code, 'FORBIDDEN');
  assert.equal(((await eng.extendStepSla({ ...who, canExtend: true }, { instanceId, newDueAt: newDue, reason: 'x' })) as any).code, 'REASON_REQUIRED');
  const ok: any = await eng.extendStepSla({ ...who, canExtend: true }, { instanceId, newDueAt: newDue, reason: 'درخواست مدیر شعبه' });
  assert.equal(ok.ok, true, JSON.stringify(ok));
  const ext = await db.slaExtension.findMany({ where: { instanceId } });
  assert.equal(ext.length, 1);
  assert.equal(ext[0].grantedById, root.id);
  assert.equal(await db.slaEvent.count({ where: { instanceId, type: 'EXTENDED' } }), 1);
  assert.equal((await db.workflowInstance.findUnique({ where: { id: instanceId } })).stepDueAt.getTime(), newDue.getTime());
});
