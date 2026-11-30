// Stage 30-32: تست‌های منطق Workflow/Assignment/SLA با دیتابیس درون‌حافظه (مدل، نه PostgreSQL).
// رفتار قفل خوش‌بینانه/یکتایی را مدل می‌کند؛ اجرای واقعی روی PostgreSQL هنوز NOT VERIFIED است.
import test from 'node:test';
import assert from 'node:assert/strict';
import { decide, validateSteps, canEditVersion, performActionWith, type StepDef } from '../lib/workflow-engine-core.ts';
import { pickAssignee, eligibility, assignWith, type Candidate } from '../lib/assignment-core.ts';
import { addSlaHours, workingMsBetween, slaStatus, validateExtension, scanSla } from '../lib/sla-engine-core.ts';

const steps: StepDef[] = [
  { order: 1, code: 'REVIEW', name: 'بررسی', requiredPermission: 'req.review', mapsToStatus: 'UNDER_REVIEW', slaHours: 8 },
  { order: 2, code: 'EXPERT', name: 'کارشناس', requiredPermission: 'req.approve', mapsToStatus: 'EXPERT_APPROVED', slaHours: 8 },
  { order: 3, code: 'MANAGER', name: 'مدیر', requiredPermission: 'req.final', approverRole: 'DEPT_MANAGER', mapsToStatus: 'MANAGER_APPROVED' },
];
const A = (id: string, role = 'OFFICER', permissions = ['req.review', 'req.approve', 'req.final']) => ({ id, role, permissions });
const inst = (o = {}) => ({ id: 'i1', requestId: 'r1', versionId: 'v1', status: 'ACTIVE' as const, currentStepOrder: 1, rev: 0, ...o });

test('validateSteps: ترتیب پیوسته، کد یکتا، SLA معتبر', () => {
  assert.deepEqual(validateSteps(steps), []);
  assert.ok(validateSteps([]).includes('NO_STEPS'));
  assert.ok(validateSteps([{ ...steps[0], order: 2 }]).includes('ORDER_NOT_CONTIGUOUS'));
  assert.ok(validateSteps([steps[0], { ...steps[1], code: 'REVIEW' }]).includes('DUPLICATE_CODE'));
  assert.ok(validateSteps([{ ...steps[0], slaHours: 0 }]).some(e => e.startsWith('BAD_SLA')));
});
test('نسخهٔ منتشرشده قابل ویرایش نیست', () => {
  assert.equal(canEditVersion('DRAFT'), true);
  assert.equal(canEditVersion('PUBLISHED'), false);
  assert.equal(canEditVersion('RETIRED'), false);
});
test('decide: تأیید گام‌به‌گام، بدون پرش، با تأییدکنندهٔ متمایز', () => {
  const r1 = decide({ instance: inst(), steps, action: 'APPROVE', actor: A('u1'), priorApproverIds: [] });
  assert.deepEqual(r1, { ok: true, next: { status: 'ACTIVE', currentStepOrder: 2 }, targetStatus: 'EXPERT_APPROVED' });
  const same = decide({ instance: inst({ currentStepOrder: 2 }), steps, action: 'APPROVE', actor: A('u1'), priorApproverIds: ['u1'] });
  assert.deepEqual(same, { ok: false, code: 'SAME_APPROVER' });
  const last = decide({ instance: inst({ currentStepOrder: 3 }), steps, action: 'APPROVE', actor: A('u9', 'DEPT_MANAGER'), priorApproverIds: ['u1', 'u2'] });
  assert.deepEqual(last, { ok: true, next: { status: 'COMPLETED', currentStepOrder: 3 }, targetStatus: 'MANAGER_APPROVED' });
});
test('decide: مجوز و نقش اجباری؛ رد/بازگشت نیازمند دلیل', () => {
  assert.equal((decide({ instance: inst(), steps, action: 'APPROVE', actor: A('u1', 'OFFICER', []), priorApproverIds: [] }) as any).code, 'FORBIDDEN');
  assert.equal((decide({ instance: inst({ currentStepOrder: 3 }), steps, action: 'APPROVE', actor: A('u1', 'OFFICER'), priorApproverIds: [] }) as any).code, 'ROLE_MISMATCH');
  assert.equal((decide({ instance: inst(), steps, action: 'REJECT', actor: A('u1'), priorApproverIds: [], reason: 'x' }) as any).code, 'REASON_REQUIRED');
  assert.equal((decide({ instance: inst(), steps, action: 'RETURN', actor: A('u1'), priorApproverIds: [], reason: 'کامل نیست' }) as any).code, 'CANNOT_RETURN');
  const ret = decide({ instance: inst({ currentStepOrder: 2 }), steps, action: 'RETURN', actor: A('u1'), priorApproverIds: [], reason: 'مدرک ناقص' });
  assert.deepEqual(ret, { ok: true, next: { status: 'ACTIVE', currentStepOrder: 1 }, targetStatus: 'UNDER_REVIEW' });
  assert.equal((decide({ instance: inst({ status: 'COMPLETED' as any }), steps, action: 'APPROVE', actor: A('u1'), priorApproverIds: [] }) as any).code, 'NOT_ACTIVE');
});

// ---------- DB درون‌حافظه (مدل قفل خوش‌بینانه + یکتایی) ----------
function makeDb(opts: { barrier?: boolean } = {}) {
  const S: any = { inst: { ...inst() }, actions: [] as any[], req: { id: 'r1', status: 'SUBMITTED', consulateId: 'c1' }, events: [] as any[] };
  let waiting: Array<() => void> = [];
  const db: any = {
    S,
    async $transaction(fn: any) {
      // rollback فقط تغییرات همین تراکنش را برمی‌گرداند (snapshot در اولین نوشتن گرفته می‌شود)
      const ctx: any = { snap: null, touch() { if (!ctx.snap) ctx.snap = JSON.parse(JSON.stringify(S)); }, undo() {
        if (!ctx.snap) return; const sn = ctx.snap;
        // فقط ردیف‌های متعلق به همین تراکنش برگردانده می‌شوند
        S.actions.splice(0, S.actions.length, ...S.actions.filter((a: any) => !ctx.ownActions.includes(a)));
        S.events.splice(0, S.events.length, ...S.events.filter((a: any) => !ctx.ownEvents.includes(a)));
        if (ctx.instChanged) S.inst = sn.inst; if (ctx.reqChanged) S.req = sn.req; }, ownActions: [], ownEvents: [], instChanged: false, reqChanged: false };
      try { return await fn(mkTx(ctx)); } catch (e) { ctx.undo(); throw e; }
    },
  };
  const mkTx = (ctx: any): any => ({
    workflowInstance: {
      async findUnique() {
        const copy = { ...S.inst };
        if (opts.barrier) await new Promise<void>(res => { waiting.push(res); if (waiting.length === 2) { const w = waiting; waiting = []; w.forEach(f => f()); } });
        return copy;
      },
      async updateMany({ where, data }: any) {
        if (S.inst.rev !== where.rev || S.inst.status !== where.status) return { count: 0 };
        ctx.touch(); ctx.instChanged = true;
        const { rev, ...rest } = data; Object.assign(S.inst, rest, { rev: S.inst.rev + 1 }); return { count: 1 };
      },
    },
    workflowAction: {
      async findUnique({ where }: any) { const k = where.instanceId_idempotencyKey; return S.actions.find((a: any) => a.instanceId === k.instanceId && a.idempotencyKey === k.idempotencyKey) ?? null; },
      async findMany({ where }: any = {}) { return S.actions.filter((a: any) => a.action === 'APPROVE' && (where?.stepOrder?.not === undefined || a.stepOrder !== where.stepOrder.not)).map((a: any) => ({ actorId: a.actorId })); },
      async create({ data }: any) { if (S.actions.some((a: any) => a.instanceId === data.instanceId && a.idempotencyKey === data.idempotencyKey)) throw Object.assign(new Error('u'), { code: 'P2002' }); ctx.touch(); const row = { ...data }; ctx.ownActions.push(row); S.actions.push(row); return row; },
    },
    workflowStep: { async findMany() { return steps.map((s: any) => s.order === 1 ? { ...s, mapsToStatus: null } : s); } },
    consularRequest: {
      async findUnique() { return { ...S.req }; },
      async updateMany({ where, data }: any) { if (S.req.status !== where.status) return { count: 0 }; ctx.touch(); ctx.reqChanged = true; Object.assign(S.req, data); return { count: 1 }; },
    },
    requestEvent: { async create({ data }: any) { ctx.touch(); const row = { ...data }; ctx.ownEvents.push(row); S.events.push(row); return row; } },
    tariff: { async findMany() { return []; } },
  });
  return db;
}
const deps = (db: any, canMove = (f: string, t: string) => true) => ({ db, retry: <T>(f: () => Promise<T>) => f(), canMove });

test('Workflow: تأیید با همگام‌سازی وضعیت پرونده و ثبت تاریخچه', async () => {
  const db = makeDb();
  const r = await performActionWith(deps(db), { instanceId: 'i1', action: 'APPROVE', actor: A('u1'), idempotencyKey: 'key-00000001' });
  assert.deepEqual(r, { ok: true, replay: false, status: 'ACTIVE', currentStepOrder: 2 });
  assert.equal(db.S.req.status, 'EXPERT_APPROVED');
  assert.equal(db.S.actions.length, 1);
  assert.equal(db.S.events.length, 1);
  assert.ok(db.S.inst.stepDueAt instanceof Date);
});
test('Workflow: درخواست تکراری (همان idempotencyKey) فقط یک‌بار اجرا می‌شود', async () => {
  const db = makeDb();
  const a = { instanceId: 'i1', action: 'APPROVE' as const, actor: A('u1'), idempotencyKey: 'key-00000002' };
  await performActionWith(deps(db), a);
  const r2 = await performActionWith(deps(db), a);
  assert.equal((r2 as any).replay, true);
  assert.equal(db.S.actions.length, 1);
  assert.equal(db.S.inst.currentStepOrder, 2);
});
test('Workflow: دو تأیید هم‌زمان → یکی موفق، دیگری CONFLICT', async () => {
  const db = makeDb({ barrier: true });
  const [x, y] = await Promise.all([
    performActionWith(deps(db), { instanceId: 'i1', action: 'APPROVE', actor: A('u1'), idempotencyKey: 'key-0000000a' }),
    performActionWith(deps(db), { instanceId: 'i1', action: 'APPROVE', actor: A('u2'), idempotencyKey: 'key-0000000b' }),
  ]);
  const oks = [x, y].filter(r => r.ok).length;
  assert.equal(oks, 1);
  assert.ok([x, y].some(r => !r.ok && (r as any).code === 'CONFLICT'));
  assert.equal(db.S.inst.currentStepOrder, 2); // فقط یک گام پیش رفت
  assert.equal(db.S.actions.length, 1);
});
test('Workflow: انتقال غیرمجاز وضعیت پرونده کل تراکنش را برمی‌گرداند', async () => {
  const db = makeDb();
  const r = await performActionWith(deps(db, () => false), { instanceId: 'i1', action: 'APPROVE', actor: A('u1'), idempotencyKey: 'key-00000003' });
  assert.deepEqual(r, { ok: false, code: 'REQUEST_TRANSITION_FORBIDDEN' });
  assert.equal(db.S.inst.currentStepOrder, 1);
  assert.equal(db.S.inst.rev, 0);
  assert.equal(db.S.actions.length, 0);
  assert.equal(db.S.req.status, 'SUBMITTED');
});
test('Workflow: پس از RETURN، تأییدکنندهٔ قبلی همان گام می‌تواند اصلاح را دوباره بررسی کند', async () => {
  const S: any = { actions: [{ instanceId: 'i1', stepOrder: 1, action: 'APPROVE', actorId: 'reviewer-a', idempotencyKey: 'first-approve' }] };
  const tx: any = {
    workflowInstance: {
      findUnique: async () => ({ id: 'i1', requestId: 'r1', versionId: 'v1', status: 'ACTIVE', currentStepOrder: 1, rev: 2 }),
      updateMany: async () => ({ count: 1 }),
    },
    workflowAction: {
      findUnique: async () => null,
      findMany: async ({ where }: any) => S.actions.filter((x: any) => x.action === 'APPROVE' && x.stepOrder !== where.stepOrder.not).map((x: any) => ({ actorId: x.actorId })),
      create: async ({ data }: any) => { S.actions.push(data); return data; },
    },
    workflowStep: { findMany: async () => [
      { order: 1, code: 'REVIEW', name: 'بررسی', requiredPermission: 'req.review', mapsToStatus: null },
      { order: 2, code: 'QUALITY', name: 'کنترل کیفیت', requiredPermission: 'req.quality', mapsToStatus: null },
    ] },
  };
  const result = await performActionWith({ db: { $transaction: async (fn: any) => fn(tx) }, retry: <T>(f: () => Promise<T>) => f(), canMove: () => true }, {
    instanceId: 'i1', action: 'APPROVE', actor: A('reviewer-a'), idempotencyKey: 'second-approve-after-return',
  });
  assert.deepEqual(result, { ok: true, replay: false, status: 'ACTIVE', currentStepOrder: 2 });
});

test('Workflow: کلید idempotency نامعتبر رد می‌شود', async () => {
  const r = await performActionWith(deps(makeDb()), { instanceId: 'i1', action: 'APPROVE', actor: A('u1'), idempotencyKey: 'x' });
  assert.deepEqual(r, { ok: false, code: 'IDEMPOTENCY_KEY_REQUIRED' });
});

// ---------- Assignment ----------
const C = (id: string, o: Partial<Candidate> = {}): Candidate => ({ id, role: 'OFFICER', active: true, consulateId: 'c1', departmentId: 'd1', skills: [], maxActiveCases: 10, ...o });
test('Assignment: واجدشرایط بودن (غیرفعال/شعبه/بخش/تخصص/ظرفیت/نقش)', () => {
  const n = { consulateId: 'c1', departmentId: 'd1', skill: 'passport' };
  assert.equal(eligibility(C('a', { active: false }), n, 0), 'INACTIVE');
  assert.equal(eligibility(C('a', { role: 'CITIZEN' }), n, 0), 'ROLE');
  assert.equal(eligibility(C('a', { consulateId: 'c2' }), n, 0), 'BRANCH');
  assert.equal(eligibility(C('a', { departmentId: 'd2' }), n, 0), 'DEPARTMENT');
  assert.equal(eligibility(C('a', { skills: [] }), n, 0), 'SKILL');
  assert.equal(eligibility(C('a', { skills: ['passport'], maxActiveCases: 3 }), n, 3), 'CAPACITY');
  assert.equal(eligibility(C('a', { skills: ['passport'] }), n, 2), null);
});
test('Assignment: توزیع متعادل بر اساس نسبت بار/ظرفیت و انتخاب قطعی', () => {
  const cs = [C('a', { maxActiveCases: 10 }), C('b', { maxActiveCases: 4 }), C('c', { maxActiveCases: 10 })];
  const load = new Map([['a', 5], ['b', 1], ['c', 5]]);
  assert.equal(pickAssignee(cs, { consulateId: 'c1' }, load)?.id, 'b');
  assert.equal(pickAssignee(cs, { consulateId: 'c1' }, new Map([['a', 5], ['b', 4], ['c', 5]]))?.id, 'a'); // b پر است؛ تساوی a/c با id
  assert.equal(pickAssignee(cs, { consulateId: 'c9' }, load), null);
});
function makeAssignDb(users: any[], loads: Record<string, number>) {
  const S: any = { rows: [] as any[] };
  const tx: any = {
    consularRequest: { async findUnique() { return { id: 'r1', status: 'UNDER_REVIEW', consulateId: 'c1', service: { departmentId: 'd1' } }; } },
    user: { async findMany() { return users; } },
    requestAssignment: {
      async count({ where }: any) { return loads[where.assigneeId] ?? 0; },
      async findFirst() { return S.rows.find((r: any) => r.active) ?? null; },
      async updateMany({ where, data }: any) { const r = S.rows.find((x: any) => x.id === where.id && x.active); if (!r) return { count: 0 }; Object.assign(r, data); return { count: 1 }; },
      async create({ data }: any) { const row = { id: 'as' + (S.rows.length + 1), ...data }; S.rows.push(row); return row; },
    },
  };
  return { S, $transaction: (fn: any) => fn(tx) };
}
const U = (id: string, o = {}) => ({ id, role: 'OFFICER', active: true, consulateId: 'c1', departmentId: 'd1', skills: '', maxActiveCases: 5, ...o });
test('Assignment: خودکار به کم‌بارترین؛ تغییر مسئول تاریخچه می‌سازد و تنها یک فعال می‌ماند', async () => {
  const db: any = makeAssignDb([U('a'), U('b')], { a: 3, b: 1 });
  const d = { db, retry: <T>(f: () => Promise<T>) => f() };
  const r1 = await assignWith(d, { requestId: 'r1', actorId: 'adm', actorCanAssign: true, mode: 'AUTO', reason: 'خودکار' });
  assert.equal((r1 as any).assigneeId, 'b');
  const r2 = await assignWith(d, { requestId: 'r1', actorId: 'adm', actorCanAssign: true, mode: 'MANUAL', assigneeId: 'a', reason: 'تغییر مسئول' });
  assert.equal((r2 as any).assigneeId, 'a');
  assert.equal(db.S.rows.length, 2);
  assert.equal(db.S.rows.filter((r: any) => r.active).length, 1);
  assert.ok(db.S.rows[0].endedAt instanceof Date);
  const r3 = await assignWith(d, { requestId: 'r1', actorId: 'adm', actorCanAssign: true, mode: 'MANUAL', assigneeId: 'a', reason: 'تکراری' });
  assert.deepEqual(r3, { ok: false, code: 'UNCHANGED' });
});
test('Assignment: مسیر واقعی assignWith کارمند دپارتمان دیگر را رد می‌کند', async () => {
  const db: any = makeAssignDb([U('same', { departmentId: 'd1' }), U('other', { departmentId: 'd2' })], {});
  const result = await assignWith({ db, retry: <T>(f: () => Promise<T>) => f() }, {
    requestId: 'r1', actorId: 'adm', actorCanAssign: true, mode: 'MANUAL', assigneeId: 'other', reason: 'تخصیص دستی',
  });
  assert.deepEqual(result, { ok: false, code: 'INELIGIBLE', detail: 'DEPARTMENT' });
  assert.equal(db.S.rows.length, 0);
});

test('Assignment: بدون مجوز، کارمند غیرفعال/پر/خارج از شعبه رد می‌شود', async () => {
  const mk = (users: any[], loads = {}) => ({ db: makeAssignDb(users, loads), retry: <T>(f: () => Promise<T>) => f() });
  const base = { requestId: 'r1', actorId: 'x', mode: 'MANUAL' as const, reason: 'دلیل' };
  assert.equal(((await assignWith(mk([U('a')]), { ...base, actorCanAssign: false, assigneeId: 'a' })) as any).code, 'FORBIDDEN');
  assert.equal(((await assignWith(mk([]), { ...base, actorCanAssign: true, assigneeId: 'a' })) as any).detail, 'NOT_IN_SCOPE_OR_INACTIVE'); // غیرفعال/خارج از شعبه از کوئری حذف می‌شود
  const full = await assignWith(mk([U('a')], { a: 5 }), { ...base, actorCanAssign: true, assigneeId: 'a' });
  assert.equal((full as any).detail, 'CAPACITY');
  const ov = await assignWith(mk([U('a')], { a: 5 }), { ...base, actorCanAssign: true, assigneeId: 'a', overrideCapacity: true });
  assert.equal(ov.ok, true);
  assert.equal(((await assignWith(mk([U('a')]), { ...base, actorCanAssign: true, assigneeId: 'a', reason: '' })) as any).code, 'REASON_REQUIRED');
});

// ---------- SLA ----------
test('SLA: ساعت تعطیل (جمعه، منطقهٔ Asia/Tehran) شمرده نمی‌شود', () => {
  // پنجشنبه 2026-11-19 12:00 تهران = 08:30Z ؛ 24 ساعت کاری ⇒ باید جمعه را رد کند
  const from = new Date('2026-11-19T08:30:00Z');
  const due = addSlaHours(from, 24, { tz: 'Asia/Tehran', weekend: [5] });
  const plain = new Date(from.getTime() + 24 * 3600_000);
  assert.ok(due.getTime() > plain.getTime(), 'مهلت باید بعد از جمعه بیفتد');
  assert.equal(workingMsBetween(from, due, { tz: 'Asia/Tehran', weekend: [5] }), 24 * 3600_000); // سازگاری دوطرفه
  assert.throws(() => addSlaHours(from, 5, { tz: 'Not/AZone' }), /INVALID_TIMEZONE/);
  assert.throws(() => addSlaHours(from, -1), /INVALID_HOURS/);
});
test('SLA: وضعیت ON_TRACK / AT_RISK / BREACHED / PAUSED / DONE', () => {
  const enteredAt = new Date('2026-11-14T06:00:00Z'); // شنبه
  const dueAt = addSlaHours(enteredAt, 8);
  const at = (h: number) => new Date(enteredAt.getTime() + h * 3600_000);
  assert.equal(slaStatus({ enteredAt, dueAt, now: at(1) }).state, 'ON_TRACK');
  assert.equal(slaStatus({ enteredAt, dueAt, now: at(7) }).state, 'AT_RISK');
  const b = slaStatus({ enteredAt, dueAt, now: at(10) });
  assert.equal(b.state, 'BREACHED'); assert.ok(b.remainingMs < 0);
  assert.equal(slaStatus({ enteredAt, dueAt, now: at(10), paused: true }).state, 'PAUSED');
  assert.equal(slaStatus({ enteredAt, dueAt, now: at(10), done: true }).state, 'DONE');
});
test('SLA: تمدید فقط با مجوز، دلیل، جلو بردن مهلت و سقف', () => {
  const now = new Date('2026-11-14T10:00:00Z'), cur = new Date('2026-11-14T12:00:00Z');
  const ok = { currentDueAt: cur, newDueAt: new Date('2026-11-15T12:00:00Z'), reason: 'مدرک دیر رسید', canExtend: true, now };
  assert.deepEqual(validateExtension(ok), []);
  assert.ok(validateExtension({ ...ok, canExtend: false }).includes('FORBIDDEN'));
  assert.ok(validateExtension({ ...ok, reason: ' ' }).includes('REASON_REQUIRED'));
  assert.ok(validateExtension({ ...ok, newDueAt: cur }).includes('MUST_EXTEND_FORWARD'));
  assert.ok(validateExtension({ ...ok, newDueAt: new Date('2026-12-30T12:00:00Z') }).includes('EXCEEDS_MAX_EXTENSION'));
});
test('SLA: scanSla هر رویداد را با dedupeKey یکتا و فقط برای AT_RISK/BREACHED می‌دهد', () => {
  const enteredAt = new Date('2026-11-14T06:00:00Z'), dueAt = addSlaHours(enteredAt, 8);
  const rows = [{ instanceId: 'x', stepOrder: 1, enteredAt, dueAt }, { instanceId: 'y', stepOrder: 1, enteredAt, dueAt, paused: true }];
  assert.deepEqual(scanSla(rows, new Date(enteredAt.getTime() + 1 * 3600_000)), []);
  const w = scanSla(rows, new Date(enteredAt.getTime() + 7 * 3600_000));
  assert.deepEqual(w.map(e => e.type), ['WARNED']);
  const b1 = scanSla(rows, new Date(enteredAt.getTime() + 20 * 3600_000)), b2 = scanSla(rows, new Date(enteredAt.getTime() + 30 * 3600_000));
  assert.equal(b1[0].dedupeKey, b2[0].dedupeKey); // اجرای مکرر اسکن ⇒ همان کلید ⇒ درج تکراری با UNIQUE رد می‌شود
  assert.equal(b1.length, 1);
});
