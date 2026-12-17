import test from 'node:test';
import assert from 'node:assert/strict';
import { canAccessFamilyMember, familyMemberBranchQuery, applicantBranchQuery, canAccessApplicantBiometricEvidence, lockFamilyMemberReview, lockApplicantReview } from '../lib/family-access-core.ts';
import { effectivePermissions } from '../lib/rbac-core.ts';

const branch = (consulateId: string, departmentId: string | null = null) => ({
  id: 'reviewer', role: departmentId ? 'DEPT_MANAGER' : 'CONSULAR_ADMIN', consulateId, departmentId,
  permissions: effectivePermissions(departmentId ? 'DEPT_MANAGER' : 'CONSULAR_ADMIN', ''),
});
const member = (...requests: { consulateId: string | null; service?: { departmentId: string | null } }[]) => ({ guardian: { requests } });

test('family identity access is restricted to the guardian complete request history in the same branch', () => {
  assert.equal(canAccessFamilyMember(branch('branch-a'), member({ consulateId: 'branch-a' })), true);
  assert.equal(canAccessFamilyMember(branch('branch-a'), member({ consulateId: 'branch-b' })), false);
  assert.equal(canAccessFamilyMember(branch('branch-a'), member()), false, 'unassigned/no-request family identity fails closed');
  assert.equal(canAccessFamilyMember(branch('branch-a'), member({ consulateId: 'branch-a' }, { consulateId: 'branch-b' })), false, 'mixed-branch guardian history fails closed');
  assert.deepEqual(familyMemberBranchQuery(branch('branch-a')), { guardian: { requests: { some: { consulateId: 'branch-a' }, every: { consulateId: 'branch-a' } } } });
  assert.deepEqual(applicantBranchQuery(branch('branch-a')), { requests: { some: { consulateId: 'branch-a' }, every: { consulateId: 'branch-a' } } });
});

test('department reviewers require every guardian request to belong to their branch and department', () => {
  const actor = branch('branch-a', 'passport');
  assert.equal(canAccessFamilyMember(actor, member({ consulateId: 'branch-a', service: { departmentId: 'passport' } })), true);
  assert.equal(canAccessFamilyMember(actor, member({ consulateId: 'branch-a', service: { departmentId: 'finance' } })), false);
  assert.equal(canAccessFamilyMember(actor, member({ consulateId: 'branch-a', service: { departmentId: 'passport' } }, { consulateId: 'branch-a', service: { departmentId: 'finance' } })), false);
  assert.deepEqual(familyMemberBranchQuery(actor), { guardian: { requests: { some: { consulateId: 'branch-a', service: { departmentId: 'passport' } }, every: { consulateId: 'branch-a', service: { departmentId: 'passport' } } } } });
  assert.deepEqual(applicantBranchQuery(actor), { requests: { some: { consulateId: 'branch-a', service: { departmentId: 'passport' } }, every: { consulateId: 'branch-a', service: { departmentId: 'passport' } } } });
});

test('SUPER_ADMIN remains global; branch reviewers cannot see applicant evidence from another branch', () => {
  const root = { id: 'root', role: 'SUPER_ADMIN', consulateId: null, departmentId: null, permissions: effectivePermissions('SUPER_ADMIN', '') };
  assert.equal(canAccessFamilyMember(root, member({ consulateId: 'branch-b' })), true);
  assert.equal(canAccessApplicantBiometricEvidence(branch('branch-a'), { requests: [{ consulateId: 'branch-b' }] }), false);
  assert.equal(canAccessApplicantBiometricEvidence(branch('branch-a'), { requests: [{ consulateId: 'branch-a' }] }), true);
});

test('family review row lock is PostgreSQL-specific and parameterized', async () => {
 const calls:any[]=[];const tx:any={$queryRawUnsafe:async(...args:any[])=>{calls.push(args);return[{id:args[1]}]}};
 process.env.DATABASE_URL='postgresql://user:pass@host/db';await lockFamilyMemberReview(tx,'member-1','guardian-1');
 assert.match(calls[0][0],/\"User\".*FOR UPDATE/);assert.deepEqual(calls[0].slice(1),['guardian-1']);assert.match(calls[1][0],/\"FamilyMember\".*FOR UPDATE/);assert.deepEqual(calls[1].slice(1),['member-1']);
 process.env.DATABASE_URL='file:./dev.db';process.env.ACMS_DB_PROVIDER='sqlite';calls.length=0;await lockFamilyMemberReview(tx,'member-1','guardian-1');assert.equal(calls.length,0);
 delete process.env.DATABASE_URL;delete process.env.ACMS_DB_PROVIDER;
});

test('applicant document review locks the user row in PostgreSQL only', async () => {
 const calls:any[]=[];const tx:any={$queryRawUnsafe:async(...args:any[])=>{calls.push(args);return[{id:args[1]}]}};
 process.env.DATABASE_URL='postgresql://user:pass@host/db';await lockApplicantReview(tx,'applicant-1');assert.match(calls[0][0],/\"User\".*FOR UPDATE/);assert.deepEqual(calls[0].slice(1),['applicant-1']);
 process.env.DATABASE_URL='file:./dev.db';calls.length=0;await lockApplicantReview(tx,'applicant-1');assert.equal(calls.length,0);delete process.env.DATABASE_URL;
});


test('branch-history query is fail-closed for actors without case.review or a valid scope', () => {
 const noPermission = { ...branch('branch-a'), permissions: [] };
 assert.equal(familyMemberBranchQuery(noPermission), null);
 assert.equal(applicantBranchQuery(noPermission), null);
 const noBranch = { ...branch('branch-a'), consulateId: null };
 assert.equal(familyMemberBranchQuery(noBranch), null);
 assert.equal(applicantBranchQuery(noBranch), null);
});
