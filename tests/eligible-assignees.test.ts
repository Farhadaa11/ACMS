// Stage 35-2: فهرست کارمندان واجد شرایط (منطق خالص با db درون‌حافظه — مدل، نه PostgreSQL).
// بخش «ساختار route» تست ایستا است و جایگزین تست HTTP نیست.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { listEligibleWith, sortEligible, pickAssignee, type Candidate } from '../lib/assignment-core.ts';

type U = { id: string; fullName: string; role: string; active: boolean; consulateId: string | null; departmentId: string | null; skills: string; maxActiveCases: number; username?: string; phone?: string; permissions?: string };
const U = (id: string, o: Partial<U> = {}): U => ({ id, fullName: 'کارمند ' + id, role: 'OFFICER', active: true, consulateId: 'c1', departmentId: 'd1', skills: '', maxActiveCases: 10, ...o });

function fakeDb(o: { users: U[]; req?: any; assignments?: { assigneeId: string; active: boolean; status: string }[]; current?: string | null }) {
  const calls = { count: 0, groupBy: 0 };
  const req = o.req === undefined ? { id: 'r1', status: 'SUBMITTED', consulateId: 'c1', service: { departmentId: 'd1' } } : o.req;
  return {
    calls,
    consularRequest: { async findUnique() { return req; } },
    user: {
      async findMany({ where, select }: any) {
        const rows = o.users.filter(u => (where.active === undefined || u.active === where.active) && (where.consulateId === undefined || u.consulateId === where.consulateId) && where.role.in.includes(u.role));
        return rows.map(u => Object.fromEntries(Object.keys(select).map(k => [k, (u as any)[k]]))); // مثل Prisma: فقط فیلدهای select
      },
    },
    requestAssignment: {
      async count() { calls.count++; return 0; },
      async groupBy({ where }: any) {
        calls.groupBy++;
        const notIn: string[] = where.request.status.notIn;
        const m = new Map<string, number>();
        for (const a of o.assignments ?? []) if (where.assigneeId.in.includes(a.assigneeId) && a.active === where.active && !notIn.includes(a.status)) m.set(a.assigneeId, (m.get(a.assigneeId) ?? 0) + 1);
        return [...m].map(([assigneeId, n]) => ({ assigneeId, _count: { _all: n } }));
      },
      async findFirst() { return o.current === undefined || o.current === null ? null : { assigneeId: o.current }; },
    },
  };
}
const A = (assigneeId: string, n: number, status = 'UNDER_REVIEW', active = true) => Array.from({ length: n }, () => ({ assigneeId, active, status }));

test('ظرفیت و بار از داده واقعی: بار فقط پرونده‌های باز و تخصیص فعال را می‌شمارد', async () => {
  const db = fakeDb({ users: [U('a'), U('b')], assignments: [...A('a', 3), ...A('a', 2, 'COMPLETED'), ...A('a', 4, 'UNDER_REVIEW', false), ...A('b', 1)] });
  const r = await listEligibleWith({ db }, { requestId: 'r1' });
  assert.ok(r.ok);
  const byId = Object.fromEntries(r.rows.map(x => [x.id, x]));
  assert.equal(byId.a.load, 3); // بسته‌شده‌ها و تخصیص‌های غیرفعال نمی‌آیند
  assert.equal(byId.b.load, 1);
  assert.equal(db.calls.groupBy, 1); assert.equal(db.calls.count, 0); // بدون N+1
});


test('تخصیص فقط به کارمند همان دپارتمان خدمت انجام می‌شود', async () => {
  const db = fakeDb({ users: [U('same', { departmentId: 'd1' }), U('other', { departmentId: 'd2' })] });
  const r = await listEligibleWith({ db }, { requestId: 'r1' });
  assert.ok(r.ok);
  const byId = Object.fromEntries(r.rows.map(x => [x.id, x.reject]));
  assert.equal(byId.same, null);
  assert.equal(byId.other, 'DEPARTMENT');
});

test('ترتیب: واجدین شرایط اول با کمترین نسبت بار؛ رد‌شده‌ها آخر؛ قطعی', async () => {
  const db = fakeDb({ users: [U('a', { maxActiveCases: 10 }), U('b', { maxActiveCases: 2 }), U('c', { maxActiveCases: 10 }), U('d', { maxActiveCases: 1 })],
    assignments: [...A('a', 5), ...A('b', 1), ...A('c', 2), ...A('d', 1)] });
  const r = await listEligibleWith({ db }, { requestId: 'r1' });
  assert.ok(r.ok);
  // c=0.2؛ a و b هر دو 0.5 ⇒ بار کمتر اول (b با ۱ قبل از a با ۵)؛ d پر است ⇒ آخر
  assert.deepEqual(r.rows.map(x => x.id), ['c', 'b', 'a', 'd']);
  assert.equal(r.rows[3].reject, 'CAPACITY');
});

test('دلیل رد: ظرفیت، تخصیص‌ناپذیری نقش، تخصص؛ غیرفعال و شعبهٔ دیگر اصلاً در فهرست نیستند', async () => {
  const db = fakeDb({ users: [U('ok', { skills: 'passport, visa' }), U('full', { maxActiveCases: 1, skills: 'passport' }), U('noskill'), U('off', { active: false }), U('other', { consulateId: 'c2' }), U('citizen', { role: 'CITIZEN' }), U('admin', { role: 'CONSULAR_ADMIN' })],
    assignments: A('full', 1) });
  const r = await listEligibleWith({ db }, { requestId: 'r1', skill: 'passport' });
  assert.ok(r.ok);
  const m = Object.fromEntries(r.rows.map(x => [x.id, x.reject]));
  assert.deepEqual(m, { ok: null, full: 'CAPACITY', noskill: 'SKILL' });
  assert.equal(r.rows[0].id, 'ok');
});

test('هم‌خوانی با تخصیص خودکار: اولین ردیف واجد شرایط همان انتخاب pickAssignee است', async () => {
  const users = [U('a', { maxActiveCases: 5 }), U('b', { maxActiveCases: 5 }), U('c', { maxActiveCases: 3 }), U('d', { maxActiveCases: 5, skills: 'x' })];
  const asg = [...A('a', 2), ...A('b', 1), ...A('c', 1), ...A('d', 0)];
  for (const skill of [null, 'x']) {
    const r = await listEligibleWith({ db: fakeDb({ users, assignments: asg }) }, { requestId: 'r1', skill });
    assert.ok(r.ok);
    const cands: Candidate[] = users.map(u => ({ id: u.id, role: u.role, active: u.active, consulateId: u.consulateId, departmentId: u.departmentId, maxActiveCases: u.maxActiveCases, skills: u.skills ? u.skills.split(',') : [] }));
    const load = new Map(['a', 'b', 'c', 'd'].map(id => [id, asg.filter(x => x.assigneeId === id).length]));
    const pick = pickAssignee(cands, { consulateId: 'c1', skill }, load);
    assert.equal(r.rows.find(x => x.reject === null)?.id, pick?.id);
  }
});

test('پرونده بسته یا ناموجود؛ مسئول فعلی برگردانده می‌شود', async () => {
  assert.deepEqual(await listEligibleWith({ db: fakeDb({ users: [], req: null }) }, { requestId: 'zz' }), { ok: false, code: 'NOT_FOUND' });
  for (const status of ['COMPLETED', 'READY_FOR_PICKUP', 'REJECTED', 'ARCHIVED', 'ISSUED', 'CANCELLED']) assert.deepEqual(await listEligibleWith({ db: fakeDb({ users: [U('a')], req: { id: 'r1', status, consulateId: 'c1' } }) }, { requestId: 'r1' }), { ok: false, code: 'CLOSED' });
  const r = await listEligibleWith({ db: fakeDb({ users: [U('a')], current: 'a' }) }, { requestId: 'r1' });
  assert.ok(r.ok); assert.equal(r.currentAssigneeId, 'a');
});

test('داده حساس نشت نمی‌کند: فقط id، نام، نقش، بار، ظرفیت و دلیل رد', async () => {
  const db = fakeDb({ users: [{ ...U('a'), username: 'secret.user', phone: '+93700000000', permissions: 'case.assign' }] });
  const r = await listEligibleWith({ db }, { requestId: 'r1' });
  assert.ok(r.ok);
  assert.deepEqual(Object.keys(r.rows[0]).sort(), ['fullName', 'id', 'load', 'maxActiveCases', 'reject', 'role']);
});

test('بدون کاربر: فهرست خالی و بدون کوئری groupBy', async () => {
  const db = fakeDb({ users: [] });
  const r = await listEligibleWith({ db }, { requestId: 'r1' });
  assert.ok(r.ok); assert.deepEqual(r.rows, []); assert.equal(db.calls.groupBy, 0);
});

test('sortEligible: ورودی را تغییر نمی‌دهد', () => {
  const rows = [{ id: 'b', fullName: '', role: 'OFFICER', load: 2, maxActiveCases: 4, reject: null }, { id: 'a', fullName: '', role: 'OFFICER', load: 1, maxActiveCases: 4, reject: null }];
  const copy = JSON.parse(JSON.stringify(rows));
  sortEligible(rows as any); assert.deepEqual(rows, copy);
});

// ——— ایستا (نه تست HTTP) ———
test('[ایستا] route: مجوز case.assign، دامنهٔ دید، rate limit و اعتبارسنجی skill', () => {
  const src = fs.readFileSync(path.resolve(process.cwd(), 'app/api/admin/requests/[id]/eligible/route.ts'), 'utf8');
  assert.match(src, /requireRole\(STAFF\)/); assert.match(src, /includes\('case\.assign'\)/);
  assert.match(src, /findFirst\(\{ where: \{ id, \.\.\.sc\.where \}/); assert.match(src, /limited\(req/); assert.match(src, /\[A-Za-z0-9_-\]\{1,40\}/);
  assert.ok(src.indexOf("includes('case.assign')") < src.indexOf('listEligibleAssignees(')); // مجوز قبل از خواندن داده
  assert.ok(!/export (async function|const) (POST|PUT|PATCH|DELETE)/.test(src)); // فقط خواندنی
});
