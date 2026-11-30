// موتور تخصیص (Stage 31) — هستهٔ خالص + تخصیص اتمی با تزریق db (مانند request-workflow-core).
export type Candidate = { id: string; role: string; active: boolean; consulateId: string | null; departmentId: string | null; skills: string[]; maxActiveCases: number };
export type Need = { consulateId: string | null; departmentId?: string | null; skill?: string | null };
export const OPEN_EXCLUDED = ['COMPLETED', 'READY_FOR_PICKUP', 'REJECTED', 'ARCHIVED', 'ISSUED', 'CANCELLED'] as const; // پرونده‌های بسته/تحویل‌شده در بار کاری نمی‌آیند
export const ASSIGNABLE_ROLES = ['OFFICER', 'PASSPORT_OFFICER', 'MEDIA_OFFICER', 'MARRIAGE_OFFICER', 'STUDENT_OFFICER', 'DOCUMENTS_OFFICER', 'DEPT_MANAGER'] as const;

export type Reject = 'INACTIVE' | 'ROLE' | 'BRANCH' | 'DEPARTMENT' | 'SKILL' | 'CAPACITY';
export function eligibility(c: Candidate, n: Need, load: number): Reject | null {
  if (!c.active) return 'INACTIVE';
  if (!(ASSIGNABLE_ROLES as readonly string[]).includes(c.role)) return 'ROLE';
  if (n.consulateId && c.consulateId !== n.consulateId) return 'BRANCH';
  if (n.departmentId && c.departmentId !== n.departmentId) return 'DEPARTMENT';
  if (n.skill && !c.skills.includes(n.skill)) return 'SKILL';
  if (load >= c.maxActiveCases) return 'CAPACITY';
  return null;
}
/** انتخاب خودکار: کمترین نسبت بار/ظرفیت، سپس کمترین بار، سپس id (قطعی و قابل تکرار). */
export function pickAssignee(cands: Candidate[], n: Need, load: ReadonlyMap<string, number>): Candidate | null {
  const ok = cands.filter(c => eligibility(c, n, load.get(c.id) ?? 0) === null);
  ok.sort((a, b) => {
    const la = load.get(a.id) ?? 0, lb = load.get(b.id) ?? 0;
    const ca = Math.max(1, Number(a.maxActiveCases) || 0), cb = Math.max(1, Number(b.maxActiveCases) || 0);
    return la / ca - lb / cb || la - lb || (a.id < b.id ? -1 : 1);
  });
  return ok[0] ?? null;
}

export type AssignDeps = { db: any; retry: <T>(f: () => Promise<T>) => Promise<T>; serializable?: object; audit?: (tx: any, userId: string, action: string, target: string) => Promise<void> };
export type AssignArgs = { requestId: string; actorId: string; actorCanAssign: boolean; mode: 'AUTO' | 'MANUAL'; assigneeId?: string; reason: string; skill?: string | null; overrideCapacity?: boolean };
export type AssignResult = { ok: true; assigneeId: string; assignmentId: string } | { ok: false; code: 'FORBIDDEN' | 'NOT_FOUND' | 'CLOSED' | 'NO_ELIGIBLE' | 'INELIGIBLE' | 'REASON_REQUIRED' | 'ASSIGNEE_REQUIRED' | 'UNCHANGED'; detail?: string };

export async function assignWith(deps: AssignDeps, a: AssignArgs): Promise<AssignResult> {
  if (!a.actorCanAssign) return { ok: false, code: 'FORBIDDEN' };
  if (!a.reason || a.reason.trim().length < 3) return { ok: false, code: 'REASON_REQUIRED' };
  if (a.mode === 'MANUAL' && !a.assigneeId) return { ok: false, code: 'ASSIGNEE_REQUIRED' };
  const { db } = deps;
  return deps.retry(() => db.$transaction(async (tx: any): Promise<AssignResult> => {
    const req = await tx.consularRequest.findUnique({ where: { id: a.requestId }, select: { id: true, status: true, consulateId: true, service: { select: { departmentId: true } } } });
    if (!req) return { ok: false, code: 'NOT_FOUND' };
    if ((OPEN_EXCLUDED as readonly string[]).includes(req.status)) return { ok: false, code: 'CLOSED' };
    const users = await tx.user.findMany({ where: { active: true, consulateId: req.consulateId ?? undefined, role: { in: [...ASSIGNABLE_ROLES] } }, select: { id: true, role: true, active: true, consulateId: true, departmentId: true, skills: true, maxActiveCases: true } });
    const cands: Candidate[] = users.map((u: any) => ({ ...u, skills: String(u.skills ?? '').split(',').map((s: string) => s.trim()).filter(Boolean) }));
    const load = new Map<string, number>();
    for (const c of cands) {
      load.set(c.id, await tx.requestAssignment.count({ where: { assigneeId: c.id, active: true, request: { status: { notIn: [...OPEN_EXCLUDED] } } } }));
    }
    const need: Need = { consulateId: req.consulateId, departmentId: req.service?.departmentId ?? null, skill: a.skill };
    let target: Candidate | null;
    if (a.mode === 'AUTO') {
      target = pickAssignee(cands, need, load);
      if (!target) return { ok: false, code: 'NO_ELIGIBLE' };
    } else {
      target = cands.find(c => c.id === a.assigneeId) ?? null;
      if (!target) return { ok: false, code: 'INELIGIBLE', detail: 'NOT_IN_SCOPE_OR_INACTIVE' };
      const r = eligibility(target, need, load.get(target.id) ?? 0);
      if (r && !(r === 'CAPACITY' && a.overrideCapacity)) return { ok: false, code: 'INELIGIBLE', detail: r };
    }
    const cur = await tx.requestAssignment.findFirst({ where: { requestId: a.requestId, active: true }, select: { id: true, assigneeId: true } });
    if (cur?.assigneeId === target.id) return { ok: false, code: 'UNCHANGED' };
    if (cur) await tx.requestAssignment.updateMany({ where: { id: cur.id, active: true }, data: { active: false, endedAt: new Date() } });
    const row = await tx.requestAssignment.create({ data: { requestId: a.requestId, assigneeId: target.id, assignedById: a.actorId, mode: a.mode, reason: a.reason.trim(), active: true } });
    if (deps.audit) await deps.audit(tx, a.actorId, 'CASE_ASSIGNED_' + a.mode, a.requestId + ':' + target.id); // ممیزی در همان تراکنش
    return { ok: true, assigneeId: target.id, assignmentId: row.id };
  }, deps.serializable ?? { isolationLevel: 'Serializable' }));
}

// ——— فهرست کارمندان واجد شرایط (Stage 35-2) ———
// همان قواعد `assignWith` (eligibility) را روی داده واقعی اعمال می‌کند تا UI تخصیص دستی فقط گزینه‌هایی را نشان دهد
// که سرور هم می‌پذیرد. فقط فیلدهای لازم (بدون نام کاربری/تلفن/مجوزها) برگردانده می‌شود.
export type EligibleRow = { id: string; fullName: string; role: string; load: number; maxActiveCases: number; reject: Reject | null };
export type EligibleResult = { ok: true; currentAssigneeId: string | null; rows: EligibleRow[] } | { ok: false; code: 'NOT_FOUND' | 'CLOSED' };

/** ترتیب نمایش: واجدین شرایط اول (کمترین نسبت بار/ظرفیت)، سپس رد‌شده‌ها؛ قطعی و قابل تکرار. */
export function sortEligible(rows: EligibleRow[]): EligibleRow[] {
  return [...rows].sort((a, b) =>
    Number(a.reject !== null) - Number(b.reject !== null) ||
    a.load / Math.max(1, Number(a.maxActiveCases) || 0) - b.load / Math.max(1, Number(b.maxActiveCases) || 0) || a.load - b.load || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

export async function listEligibleWith(deps: { db: any }, a: { requestId: string; skill?: string | null }): Promise<EligibleResult> {
  const { db } = deps;
  const req = await db.consularRequest.findUnique({ where: { id: a.requestId }, select: { id: true, status: true, consulateId: true, service: { select: { departmentId: true } } } });
  if (!req) return { ok: false, code: 'NOT_FOUND' };
  if ((OPEN_EXCLUDED as readonly string[]).includes(req.status)) return { ok: false, code: 'CLOSED' };
  const users: any[] = await db.user.findMany({ where: { active: true, consulateId: req.consulateId ?? undefined, role: { in: [...ASSIGNABLE_ROLES] } }, select: { id: true, fullName: true, role: true, active: true, consulateId: true, departmentId: true, skills: true, maxActiveCases: true }, take: 500 });
  const ids = users.map(u => u.id);
  // یک کوئری گروهی به‌جای یک count برای هر کارمند (بدون N+1)؛ شرط بار کاری با assignWith یکسان است.
  const grouped: any[] = ids.length ? await db.requestAssignment.groupBy({ by: ['assigneeId'], where: { assigneeId: { in: ids }, active: true, request: { status: { notIn: [...OPEN_EXCLUDED] } } }, _count: { _all: true } }) : [];
  const load = new Map<string, number>(grouped.map(g => [g.assigneeId as string, Number(g._count?._all ?? 0)]));
  const need: Need = { consulateId: req.consulateId, departmentId: req.service?.departmentId ?? null, skill: a.skill };
  const rows = users.map((u): EligibleRow => {
    const c: Candidate = { id: u.id, role: u.role, active: u.active, consulateId: u.consulateId, departmentId: u.departmentId, maxActiveCases: u.maxActiveCases, skills: String(u.skills ?? '').split(',').map((s: string) => s.trim()).filter(Boolean) };
    const l = load.get(u.id) ?? 0;
    return { id: u.id, fullName: String(u.fullName ?? ''), role: u.role, load: l, maxActiveCases: u.maxActiveCases, reject: eligibility(c, need, l) };
  });
  const cur = await db.requestAssignment.findFirst({ where: { requestId: a.requestId, active: true }, select: { assigneeId: true } });
  return { ok: true, currentAssigneeId: cur?.assigneeId ?? null, rows: sortEligible(rows) };
}
