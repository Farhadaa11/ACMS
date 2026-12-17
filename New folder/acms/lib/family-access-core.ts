import { roleScope } from './rbac-core.ts';

type ActorScope = {
  id: string;
  role: string;
  consulateId: string | null;
  departmentId: string | null;
  permissions: readonly string[];
};
type AssignedRequest = {
  consulateId: string | null;
  service?: { departmentId: string | null } | null;
};
type FamilyMemberWithAssignments = {
  guardian?: { requests?: AssignedRequest[] | null } | null;
};
type UserWithAssignments = { requests?: AssignedRequest[] | null };

/**
 * Family identity records have no branch column in the legacy data model.
 * Until a dedicated, immutable branch assignment exists, staff access is derived
 * conservatively from the guardian's complete request history: every request
 * must belong to the actor's branch (and department, for department roles).
 * Mixed-branch or unassigned histories fail closed. SUPER_ADMIN remains global.
 */
function assignmentsMatch(actor: ActorScope, requests: AssignedRequest[] | null | undefined): boolean {
  if (!actor.permissions.includes('case.review') || !actor.consulateId || !requests?.length) return false;
  const scope = roleScope(actor.role, actor.consulateId);
  if (scope !== 'BRANCH' && scope !== 'DEPARTMENT') return false;
  return requests.every((request) => {
    if (request.consulateId !== actor.consulateId) return false;
    if (scope === 'DEPARTMENT') return !!actor.departmentId && request.service?.departmentId === actor.departmentId;
    return true;
  });
}

export function canAccessFamilyMember(actor: ActorScope, member: FamilyMemberWithAssignments): boolean {
  if (actor.role === 'SUPER_ADMIN') return true;
  return assignmentsMatch(actor, member.guardian?.requests);
}

export function canAccessApplicantBiometricEvidence(actor: ActorScope, user: UserWithAssignments): boolean {
  if (actor.role === 'SUPER_ADMIN') return true;
  return assignmentsMatch(actor, user.requests);
}

function branchHistoryWhere(actor: ActorScope): Record<string, unknown> | null {
  if (!actor.permissions.includes('case.review') || !actor.consulateId) return null;
  const scope = roleScope(actor.role, actor.consulateId);
  if (scope !== 'BRANCH' && scope !== 'DEPARTMENT') return null;
  const requestWhere: Record<string, unknown> = { consulateId: actor.consulateId };
  if (scope === 'DEPARTMENT') {
    if (!actor.departmentId) return null;
    requestWhere.service = { departmentId: actor.departmentId };
  }
  return requestWhere;
}

/** Query-level fail-closed scope: at least one assignment, and no assignment outside this scope. */
export function familyMemberBranchQuery(actor: ActorScope): Record<string, any> | null {
  if (actor.role === 'SUPER_ADMIN') return {};
  const requestWhere = branchHistoryWhere(actor);
  if (!requestWhere) return null;
  return { guardian: { requests: { some: requestWhere, every: requestWhere } } };
}

/** Same complete-history predicate for applicant identity and biometric queues. */
export function applicantBranchQuery(actor: ActorScope): Record<string, any> | null {
  if (actor.role === 'SUPER_ADMIN') return {};
  const requestWhere = branchHistoryWhere(actor);
  if (!requestWhere) return null;
  return { requests: { some: requestWhere, every: requestWhere } };
}

/** True when the configured Prisma datasource is PostgreSQL (SQLite does not accept PG lock SQL). */
export function isPostgresProvider(): boolean {
  return /^postgres(?:ql)?:/i.test(process.env.DATABASE_URL || '') || process.env.ACMS_DB_PROVIDER === 'postgresql';
}

/** Serialize reviews for one family member before recalculating aggregate document/face status. */
export async function lockFamilyMemberReview(tx: { $queryRawUnsafe?: (query: string, ...values: unknown[]) => Promise<unknown> }, memberId: string, guardianId?: string): Promise<void> {
  if (!isPostgresProvider()) return;
  if (typeof tx.$queryRawUnsafe !== 'function') throw new Error('PostgreSQL family review requires row-level locking.');
  if(guardianId){const guardians=await tx.$queryRawUnsafe('SELECT "id" FROM "User" WHERE "id" = $1 FOR UPDATE',guardianId);if(!Array.isArray(guardians)||guardians.length!==1)throw new Error('Family guardian no longer exists.');}
  const rows = await tx.$queryRawUnsafe('SELECT "id" FROM "FamilyMember" WHERE "id" = $1 FOR UPDATE', memberId);
  if (!Array.isArray(rows) || rows.length !== 1) throw new Error('Family member no longer exists.');
}

/** Serialize applicant identity-document review against creation of a new branch request. */
export async function lockApplicantReview(tx: { $queryRawUnsafe?: (query: string, ...values: unknown[]) => Promise<unknown> }, userId: string): Promise<void> {
  if (!isPostgresProvider()) return;
  if (typeof tx.$queryRawUnsafe !== 'function') throw new Error('PostgreSQL applicant review requires row-level locking.');
  const rows = await tx.$queryRawUnsafe('SELECT "id" FROM "User" WHERE "id" = $1 FOR UPDATE', userId);
  if (!Array.isArray(rows) || rows.length !== 1) throw new Error('Applicant no longer exists.');
}
