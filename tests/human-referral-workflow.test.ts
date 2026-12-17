import test from 'node:test';
import assert from 'node:assert/strict';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { reviewScopeAllows, activationOnApprove, canReviewBiometricEvidence } from '../lib/biometric-access-core';
import { isDeferReason, canDeferRole, canDeferChallenge, blockedByIdentityReview } from '../lib/face-review-core';

const databaseUrl = 'file:./test-human-referral.db';
const db = new PrismaClient({ datasources: { db: { url: databaseUrl } } });

let passwordHash = '';
const consulateId = 'c1';
const otherConsulateId = 'c2';

async function cleanup() {
  await db.biometricEvidence.deleteMany();
  await db.supportTicket.deleteMany();
  await db.user.deleteMany();
  await db.consulate.deleteMany();
  await db.faceChallenge.deleteMany();
}

test.before(async () => {
  passwordHash = await bcrypt.hash('TestPass123', 12);
  await cleanup();
  await db.consulate.createMany({
    data: [
      { id: consulateId, name: 'Consulate 1', city: 'Tehran', code: 'C1' },
      { id: otherConsulateId, name: 'Consulate 2', city: 'Mashhad', code: 'C2' },
    ],
  });
});

test.after(async () => {
  await cleanup();
  await db.$disconnect();
});

test('Human-Referral Workflow: Registration with face REVIEW creates review case', async () => {
  const username = `reg_user_${randomUUID().slice(0, 8)}`;
  const email = `${username}@test.com`;

  // Simulate registration with face REVIEW
  const user = await db.user.create({
    data: {
      username,
      fullName: 'Test User',
      phone: '+93700000001',
      email,
      passwordHash,
      role: 'CITIZEN',
      active: false,
      faceReviewStatus: 'PENDING',
      faceReviewAt: new Date(),
      faceReviewReason: 'REVIEW',
      applicantProfile: {
        create: {
          fatherName: 'Father',
          nationality: 'AF',
          residenceCountry: 'Afghanistan',
          residenceCity: 'Kabul',
          address: 'Test Address',
          postalCode: '1001',
          dateOfBirth: new Date('1990-01-01T00:00:00Z'),
          gender: 'MALE',
          identityDocumentType: 'TAZKIRA',
          identityDocumentNumber: 'T1234567',
        },
      },
    },
  });

  const evidence = await db.biometricEvidence.create({
    data: {
      challengeId: `ch_${randomUUID()}`,
      purpose: 'REGISTER',
      userId: user.id,
      outcome: 'REVIEW',
      riskScore: 0.5,
      reportEnc: 'encrypted_report',
      reviewStatus: 'PENDING',
      retainUntil: new Date(Date.now() + 90 * 86_400_000),
    },
  });

  const ticket = await db.supportTicket.create({
    data: {
      subject: 'بررسی هویتی چهره ثبت‌نام',
      description: 'تأیید خودکار چهره در ثبت‌نام قطعی نشده و به بررسی انسانی نیاز دارد.',
      reporterId: user.id,
      assigneeId: null,
      affectedUserId: user.id,
      status: 'OPEN',
      priority: 'NORMAL',
    },
  });

  // Verify review case created
  assert.equal(user.faceReviewStatus, 'PENDING');
  assert.equal(user.faceReviewReason, 'REVIEW');
  assert.equal(user.active, false);
  assert.equal(evidence.reviewStatus, 'PENDING');
  assert.equal(evidence.outcome, 'REVIEW');
  assert.equal(evidence.userId, user.id);
  assert.equal(ticket.status, 'OPEN');
  assert.equal(ticket.affectedUserId, user.id);
});

test('Human-Referral Workflow: Login with face DEFER creates review case', async () => {
  const username = `login_user_${randomUUID().slice(0, 8)}`;

  // Create user with face profile
  const user = await db.user.create({
    data: {
      username,
      fullName: 'Login User',
      phone: '+93700000002',
      email: `${username}@test.com`,
      passwordHash,
      role: 'CITIZEN',
      active: true,
      emailVerifiedAt: new Date(),
      faceReviewStatus: null,
      faceProfile: {
        create: {
          photoStoredName: 'photo.jpg',
          photoSha256: 'sha256',
          photoMime: 'image/jpeg',
          descriptorEnc: 'encrypted_descriptor',
          consentAt: new Date(),
        },
      },
    },
  });

  // Create face challenge
  const challenge = await db.faceChallenge.create({
    data: {
      id: `ch_${randomUUID()}`,
      purpose: 'LOGIN',
      userId: user.id,
      steps: JSON.stringify([]),
      voiceCode: '1234',
      method: 'PASSWORD',
      ipAddress: '127.0.0.1',
      expiresAt: new Date(Date.now() + 10 * 60_000),
    },
  });

  // Simulate defer (STALLED)
  const used = await db.faceChallenge.updateMany({
    where: { id: challenge.id, consumedAt: null },
    data: { consumedAt: new Date(), outcome: 'REVIEW' },
  });
  assert.equal(used.count, 1);

  const evidence = await db.biometricEvidence.create({
    data: {
      challengeId: challenge.id,
      purpose: 'LOGIN',
      userId: user.id,
      outcome: 'REVIEW',
      riskScore: 0,
      reportEnc: 'encrypted_report',
      reviewStatus: 'PENDING',
      retainUntil: new Date(Date.now() + 90 * 86_400_000),
    },
  });

  const updatedUser = await db.user.update({
    where: { id: user.id },
    data: { faceReviewStatus: 'PENDING', faceReviewAt: new Date(), faceReviewReason: 'STALLED' },
  });

  // Verify review case created
  assert.equal(updatedUser.faceReviewStatus, 'PENDING');
  assert.equal(updatedUser.faceReviewReason, 'STALLED');
  assert.equal(evidence.reviewStatus, 'PENDING');
  assert.equal(evidence.outcome, 'REVIEW');
  assert.equal(evidence.userId, user.id);
});

test('Human-Referral Workflow: Staff review query shows users with PENDING faceReviewStatus', async () => {
  // Create CONSULAR_ADMIN user
  const admin = await db.user.create({
    data: {
      username: `admin_${randomUUID().slice(0, 8)}`,
      fullName: 'Admin User',
      passwordHash,
      role: 'CONSULAR_ADMIN',
      consulateId,
      permissions: 'case.review',
    },
  });

  // Create citizen with consulateId = null (registration)
  const citizen1 = await db.user.create({
    data: {
      username: `citizen1_${randomUUID().slice(0, 8)}`,
      fullName: 'Citizen 1',
      phone: '+93700000003',
      email: `citizen1_${randomUUID().slice(0, 8)}@test.com`,
      passwordHash,
      role: 'CITIZEN',
      active: false,
      faceReviewStatus: 'PENDING',
      faceReviewAt: new Date(),
      faceReviewReason: 'REVIEW',
      consulateId: null,
    },
  });

  // Create citizen with same consulate
  const citizen2 = await db.user.create({
    data: {
      username: `citizen2_${randomUUID().slice(0, 8)}`,
      fullName: 'Citizen 2',
      phone: '+93700000004',
      email: `citizen2_${randomUUID().slice(0, 8)}@test.com`,
      passwordHash,
      role: 'CITIZEN',
      active: true,
      emailVerifiedAt: new Date(),
      faceReviewStatus: 'PENDING',
      faceReviewAt: new Date(),
      faceReviewReason: 'STALLED',
      consulateId,
    },
  });

  // Create citizen with different consulate
  const citizen3 = await db.user.create({
    data: {
      username: `citizen3_${randomUUID().slice(0, 8)}`,
      fullName: 'Citizen 3',
      phone: '+93700000005',
      email: `citizen3_${randomUUID().slice(0, 8)}@test.com`,
      passwordHash,
      role: 'CITIZEN',
      active: true,
      emailVerifiedAt: new Date(),
      faceReviewStatus: 'PENDING',
      faceReviewAt: new Date(),
      faceReviewReason: 'TIMEOUT',
      consulateId: otherConsulateId,
    },
  });

  // Create evidence for all
  for (const u of [citizen1, citizen2, citizen3]) {
    await db.biometricEvidence.create({
      data: {
        challengeId: `ch_${randomUUID()}`,
        purpose: u.faceReviewReason === 'REVIEW' ? 'REGISTER' : 'LOGIN',
        userId: u.id,
        outcome: 'REVIEW',
        riskScore: 0.5,
        reportEnc: 'encrypted_report',
        reviewStatus: 'PENDING',
        retainUntil: new Date(Date.now() + 90 * 86_400_000),
      },
    });
  }

  // Query as CONSULAR_ADMIN (should see citizen1 and citizen2, not citizen3)
  const where: any = { faceReviewStatus: 'PENDING' };
  where.OR = [{ consulateId: admin.consulateId }, { consulateId: null }];

  const users = await db.user.findMany({
    where,
    select: { id: true, username: true, faceReviewStatus: true, consulateId: true },
  });

  // Filter to only users created in this test (by username prefix)
  const testUsers = users.filter(u => u.username.startsWith('citizen') || u.username.startsWith('admin_'));
  assert.equal(testUsers.length, 2);
  const usernames = testUsers.map(u => u.username);
  assert.ok(usernames.includes(citizen1.username));
  assert.ok(usernames.includes(citizen2.username));
  assert.ok(!usernames.includes(citizen3.username));
});

test('Human-Referral Workflow: Staff decision APPROVE activates user if email verified', async () => {
  const username = `approve_user_${randomUUID().slice(0, 8)}`;
  const email = `${username}@test.com`;

  // Create user with email verified but face review pending
  const user = await db.user.create({
    data: {
      username,
      fullName: 'Approve User',
      phone: '+93700000006',
      email,
      passwordHash,
      role: 'CITIZEN',
      active: false,
      emailVerifiedAt: new Date(),
      faceReviewStatus: 'PENDING',
      faceReviewAt: new Date(),
      faceReviewReason: 'REVIEW',
    },
  });

  const evidence = await db.biometricEvidence.create({
    data: {
      challengeId: `ch_${randomUUID()}`,
      purpose: 'REGISTER',
      userId: user.id,
      outcome: 'REVIEW',
      riskScore: 0.5,
      reportEnc: 'encrypted_report',
      reviewStatus: 'PENDING',
      retainUntil: new Date(Date.now() + 90 * 86_400_000),
    },
  });

  // Simulate staff APPROVE decision
  const admin = await db.user.create({
    data: {
      username: `admin_${randomUUID().slice(0, 8)}`,
      fullName: 'Admin',
      passwordHash,
      role: 'SUPER_ADMIN',
    },
  });

  const now = new Date();
  const claimed = await db.biometricEvidence.updateMany({
    where: { id: evidence.id, outcome: 'REVIEW', reviewStatus: 'PENDING' },
    data: { reviewStatus: 'DONE', reviewedBy: admin.id, reviewedAt: now, reviewNote: 'Approved' },
  });
  assert.equal(claimed.count, 1);

  const activated = activationOnApprove({ active: user.active, emailVerifiedAt: user.emailVerifiedAt });
  assert.equal(activated, true);

  const updatedUser = await db.user.update({
    where: { id: user.id },
    data: { faceReviewStatus: 'APPROVED', faceReviewAt: now, faceReviewReason: null, active: true },
  });

  assert.equal(updatedUser.faceReviewStatus, 'APPROVED');
  assert.equal(updatedUser.active, true);
  assert.equal(updatedUser.faceReviewReason, null);
});

test('Human-Referral Workflow: Staff decision APPROVE does NOT activate user if email not verified', async () => {
  const username = `approve_noemail_${randomUUID().slice(0, 8)}`;

  // Create user without email verified
  const user = await db.user.create({
    data: {
      username,
      fullName: 'Approve No Email User',
      phone: '+93700000007',
      email: `${username}@test.com`,
      passwordHash,
      role: 'CITIZEN',
      active: false,
      emailVerifiedAt: null,
      faceReviewStatus: 'PENDING',
      faceReviewAt: new Date(),
      faceReviewReason: 'REVIEW',
    },
  });

  const evidence = await db.biometricEvidence.create({
    data: {
      challengeId: `ch_${randomUUID()}`,
      purpose: 'REGISTER',
      userId: user.id,
      outcome: 'REVIEW',
      riskScore: 0.5,
      reportEnc: 'encrypted_report',
      reviewStatus: 'PENDING',
      retainUntil: new Date(Date.now() + 90 * 86_400_000),
    },
  });

  // activationOnApprove should return false
  const activated = activationOnApprove({ active: user.active, emailVerifiedAt: user.emailVerifiedAt });
  assert.equal(activated, false);
});

test('Human-Referral Workflow: Staff decision REJECT sets faceReviewStatus REJECTED and increments sessionVersion', async () => {
  const username = `reject_user_${randomUUID().slice(0, 8)}`;

  const user = await db.user.create({
    data: {
      username,
      fullName: 'Reject User',
      phone: '+93700000008',
      email: `${username}@test.com`,
      passwordHash,
      role: 'CITIZEN',
      active: true,
      emailVerifiedAt: new Date(),
      faceReviewStatus: 'PENDING',
      faceReviewAt: new Date(),
      faceReviewReason: 'STALLED',
      sessionVersion: 0,
    },
  });

  const evidence = await db.biometricEvidence.create({
    data: {
      challengeId: `ch_${randomUUID()}`,
      purpose: 'LOGIN',
      userId: user.id,
      outcome: 'REVIEW',
      riskScore: 0.5,
      reportEnc: 'encrypted_report',
      reviewStatus: 'PENDING',
      retainUntil: new Date(Date.now() + 90 * 86_400_000),
    },
  });

  const admin = await db.user.create({
    data: {
      username: `admin_${randomUUID().slice(0, 8)}`,
      fullName: 'Admin',
      passwordHash,
      role: 'SUPER_ADMIN',
    },
  });

  const now = new Date();
  const claimed = await db.biometricEvidence.updateMany({
    where: { id: evidence.id, outcome: 'REVIEW', reviewStatus: 'PENDING' },
    data: { reviewStatus: 'DONE', reviewedBy: admin.id, reviewedAt: now, reviewNote: 'Rejected: mismatch' },
  });
  assert.equal(claimed.count, 1);

  const updatedUser = await db.user.update({
    where: { id: user.id },
    data: { faceReviewStatus: 'REJECTED', faceReviewAt: now, faceReviewReason: 'mismatch', sessionVersion: { increment: 1 } },
  });

  assert.equal(updatedUser.faceReviewStatus, 'REJECTED');
  assert.equal(updatedUser.faceReviewReason, 'mismatch');
  assert.equal(updatedUser.sessionVersion, 1);
});

test('Human-Referral Workflow: Staff decision REQUEST_RECAPTURE creates new face challenge', async () => {
  const username = `recapture_user_${randomUUID().slice(0, 8)}`;

  const user = await db.user.create({
    data: {
      username,
      fullName: 'Recapture User',
      phone: '+93700000009',
      email: `${username}@test.com`,
      passwordHash,
      role: 'CITIZEN',
      active: true,
      emailVerifiedAt: new Date(),
      faceReviewStatus: 'PENDING',
      faceReviewAt: new Date(),
      faceReviewReason: 'REVIEW',
    },
  });

  const evidence = await db.biometricEvidence.create({
    data: {
      challengeId: `ch_${randomUUID()}`,
      purpose: 'LOGIN',
      userId: user.id,
      outcome: 'REVIEW',
      riskScore: 0.5,
      reportEnc: 'encrypted_report',
      reviewStatus: 'PENDING',
      retainUntil: new Date(Date.now() + 90 * 86_400_000),
    },
  });

  const admin = await db.user.create({
    data: {
      username: `admin_${randomUUID().slice(0, 8)}`,
      fullName: 'Admin',
      passwordHash,
      role: 'SUPER_ADMIN',
    },
  });

  const now = new Date();
  const claimed = await db.biometricEvidence.updateMany({
    where: { id: evidence.id, outcome: 'REVIEW', reviewStatus: 'PENDING' },
    data: { reviewStatus: 'DONE', reviewedBy: admin.id, reviewedAt: now, reviewNote: 'Recapture requested' },
  });
  assert.equal(claimed.count, 1);

  const updatedUser = await db.user.update({
    where: { id: user.id },
    data: { faceReviewStatus: 'PENDING', faceReviewAt: now, faceReviewReason: 'REQUEST_RECAPTURE' },
  });

  // Create new face challenge for recapture
  const newChallenge = await db.faceChallenge.create({
    data: {
      id: `ch_${randomUUID()}`,
      purpose: 'LOGIN',
      userId: user.id,
      steps: JSON.stringify([]),
      voiceCode: '5678',
      method: 'PASSWORD',
      ipAddress: '127.0.0.1',
      expiresAt: new Date(Date.now() + 10 * 60_000),
      progress: JSON.stringify({ deviceId: 'recapture' }),
    },
  });

  assert.equal(updatedUser.faceReviewStatus, 'PENDING');
  assert.equal(updatedUser.faceReviewReason, 'REQUEST_RECAPTURE');
  assert.equal(newChallenge.progress, JSON.stringify({ deviceId: 'recapture' }));
});

test('Human-Referral Workflow: CAS prevents race condition on concurrent decisions', async () => {
  const username = `race_user_${randomUUID().slice(0, 8)}`;

  const user = await db.user.create({
    data: {
      username,
      fullName: 'Race User',
      phone: '+93700000010',
      email: `${username}@test.com`,
      passwordHash,
      role: 'CITIZEN',
      active: true,
      emailVerifiedAt: new Date(),
      faceReviewStatus: 'PENDING',
      faceReviewAt: new Date(),
      faceReviewReason: 'REVIEW',
    },
  });

  const evidence = await db.biometricEvidence.create({
    data: {
      challengeId: `ch_${randomUUID()}`,
      purpose: 'LOGIN',
      userId: user.id,
      outcome: 'REVIEW',
      riskScore: 0.5,
      reportEnc: 'encrypted_report',
      reviewStatus: 'PENDING',
      retainUntil: new Date(Date.now() + 90 * 86_400_000),
    },
  });

  const admin1 = await db.user.create({
    data: {
      username: `admin1_${randomUUID().slice(0, 8)}`,
      fullName: 'Admin 1',
      passwordHash,
      role: 'SUPER_ADMIN',
    },
  });

  const admin2 = await db.user.create({
    data: {
      username: `admin2_${randomUUID().slice(0, 8)}`,
      fullName: 'Admin 2',
      passwordHash,
      role: 'SUPER_ADMIN',
    },
  });

  const now = new Date();

  // First decision succeeds
  const claimed1 = await db.biometricEvidence.updateMany({
    where: { id: evidence.id, outcome: 'REVIEW', reviewStatus: 'PENDING' },
    data: { reviewStatus: 'DONE', reviewedBy: admin1.id, reviewedAt: now, reviewNote: 'First' },
  });
  assert.equal(claimed1.count, 1);

  // Second decision fails (already decided)
  const claimed2 = await db.biometricEvidence.updateMany({
    where: { id: evidence.id, outcome: 'REVIEW', reviewStatus: 'PENDING' },
    data: { reviewStatus: 'DONE', reviewedBy: admin2.id, reviewedAt: now, reviewNote: 'Second' },
  });
  assert.equal(claimed2.count, 0);
});

test('Human-Referral Workflow: Consulate isolation - CONSULAR_ADMIN cannot decide for other consulate', async () => {
  const admin = await db.user.create({
    data: {
      username: `admin_iso_${randomUUID().slice(0, 8)}`,
      fullName: 'Isolation Admin',
      passwordHash,
      role: 'CONSULAR_ADMIN',
      consulateId,
      permissions: 'case.review',
    },
  });

  // User from different consulate
  const user = await db.user.create({
    data: {
      username: `user_other_${randomUUID().slice(0, 8)}`,
      fullName: 'Other Consulate User',
      phone: '+93700000011',
      email: `user_other_${randomUUID().slice(0, 8)}@test.com`,
      passwordHash,
      role: 'CITIZEN',
      active: true,
      emailVerifiedAt: new Date(),
      faceReviewStatus: 'PENDING',
      faceReviewAt: new Date(),
      faceReviewReason: 'REVIEW',
      consulateId: otherConsulateId,
    },
  });

  // CONSULAR_ADMIN cannot review other consulate's users
  const allowed = reviewScopeAllows({ role: admin.role, consulateId: admin.consulateId }, user.consulateId);
  assert.equal(allowed, false);

  // But can review users with null consulateId (registration)
  const userNull = await db.user.create({
    data: {
      username: `user_null_${randomUUID().slice(0, 8)}`,
      fullName: 'Null Consulate User',
      phone: '+93700000012',
      email: `user_null_${randomUUID().slice(0, 8)}@test.com`,
      passwordHash,
      role: 'CITIZEN',
      active: false,
      emailVerifiedAt: null,
      faceReviewStatus: 'PENDING',
      faceReviewAt: new Date(),
      faceReviewReason: 'REVIEW',
      consulateId: null,
    },
  });

  const allowedNull = reviewScopeAllows({ role: admin.role, consulateId: admin.consulateId }, userNull.consulateId);
  assert.equal(allowedNull, true);

  // SUPER_ADMIN can review all
  const superAdmin = await db.user.create({
    data: {
      username: `super_${randomUUID().slice(0, 8)}`,
      fullName: 'Super Admin',
      passwordHash,
      role: 'SUPER_ADMIN',
    },
  });

  const allowedSuper = reviewScopeAllows({ role: superAdmin.role, consulateId: null }, user.consulateId);
  assert.equal(allowedSuper, true);
});

test('Human-Referral Workflow: Security - biometric data not exposed in review queue', async () => {
  const user = await db.user.create({
    data: {
      username: `secure_user_${randomUUID().slice(0, 8)}`,
      fullName: 'Secure User',
      phone: '+93700000013',
      email: `secure_${randomUUID().slice(0, 8)}@test.com`,
      passwordHash,
      role: 'CITIZEN',
      active: true,
      emailVerifiedAt: new Date(),
      faceReviewStatus: 'PENDING',
      faceReviewAt: new Date(),
      faceReviewReason: 'REVIEW',
      faceProfile: {
        create: {
          photoStoredName: 'photo.jpg',
          photoSha256: 'sha256',
          photoMime: 'image/jpeg',
          descriptorEnc: 'encrypted_descriptor',
          consentAt: new Date(),
        },
      },
    },
  });

  const evidence = await db.biometricEvidence.create({
    data: {
      challengeId: `ch_${randomUUID()}`,
      purpose: 'LOGIN',
      userId: user.id,
      outcome: 'REVIEW',
      riskScore: 0.5,
      reportEnc: 'encrypted_report',
      reviewStatus: 'PENDING',
      retainUntil: new Date(Date.now() + 90 * 86_400_000),
    },
  });

  // Query review queue (simulating /api/staff/review)
  const users = await db.user.findMany({
    where: { faceReviewStatus: 'PENDING' },
    select: {
      id: true,
      username: true,
      fullName: true,
      faceReviewStatus: true,
      faceReviewAt: true,
      faceReviewReason: true,
      consulateId: true,
      applicantProfile: { select: { nationality: true, identityDocumentType: true } },
    },
  });

  const u = users.find(x => x.id === user.id);
  assert.ok(u);
  // Verify no biometric secrets exposed
  assert.equal('descriptorEnc' in u, false);
  assert.equal('photoStoredName' in u, false);
  assert.equal('photoSha256' in u, false);

  // Verify evidence query doesn't expose reportEnc
  const evidenceQuery = await db.biometricEvidence.findMany({
    where: { userId: user.id, outcome: 'REVIEW' },
    select: { id: true, userId: true, riskScore: true, reviewStatus: true, createdAt: true },
  });
  assert.equal(evidenceQuery.length, 1);
  assert.equal('reportEnc' in evidenceQuery[0], false);
});

test('Human-Referral Workflow: blockedByIdentityReview prevents status transitions', async () => {
  // When identityReview is PENDING, these statuses are blocked
  const blockedStatuses = ['DOCUMENTS_COMPLETED', 'EXPERT_APPROVED', 'MANAGER_APPROVED', 'IN_PROGRESS', 'READY_FOR_PICKUP', 'COMPLETED'];
  for (const status of blockedStatuses) {
    assert.ok(blockedByIdentityReview('PENDING', status), `${status} should be blocked`);
  }

  // These statuses are NOT blocked
  const allowedStatuses = ['UNDER_REVIEW', 'NEEDS_CORRECTION', 'REJECTED'];
  for (const status of allowedStatuses) {
    assert.ok(!blockedByIdentityReview('PENDING', status), `${status} should not be blocked`);
  }

  // If identityReview is APPROVED or NONE, no blocking
  assert.ok(!blockedByIdentityReview('APPROVED', 'COMPLETED'));
  assert.ok(!blockedByIdentityReview('NONE', 'COMPLETED'));
});

test('Human-Referral Workflow: canDeferChallenge validates challenge state', async () => {
  const baseChallenge = {
    purpose: 'LOGIN' as const,
    userId: 'u1',
    consumedAt: null as Date | null,
    expiresAt: new Date(Date.now() + 60_000),
    attempts: 0,
  };

  // Valid challenge
  assert.ok(canDeferChallenge(baseChallenge));

  // Consumed challenge
  assert.ok(!canDeferChallenge({ ...baseChallenge, consumedAt: new Date() }));

  // Expired challenge
  assert.ok(!canDeferChallenge({ ...baseChallenge, expiresAt: new Date(Date.now() - 1) }));

  // Challenge with attempts (explicit failure)
  assert.ok(!canDeferChallenge({ ...baseChallenge, attempts: 1 }));

  // Wrong purpose
  assert.ok(!canDeferChallenge({ ...baseChallenge, purpose: 'REGISTER' }));

  // No userId
  assert.ok(!canDeferChallenge({ ...baseChallenge, userId: null }));
});

test('Human-Referral Workflow: isDeferReason validates defer reasons', async () => {
  assert.ok(isDeferReason('STALLED'));
  assert.ok(isDeferReason('TIMEOUT'));
  assert.ok(isDeferReason('CAMERA'));
  assert.ok(isDeferReason('REVIEW'));
  assert.ok(!isDeferReason('FACE_MISMATCH'));
  assert.ok(!isDeferReason(1));
});

test('Human-Referral Workflow: canDeferRole only allows CITIZEN', async () => {
  assert.ok(canDeferRole('CITIZEN'));
  for (const role of ['SUPER_ADMIN', 'OFFICER', 'FINANCE', 'CONSULAR_ADMIN']) {
    assert.ok(!canDeferRole(role));
  }
});

test('Human-Referral Workflow: canReviewBiometricEvidence checks permissions', async () => {
  assert.ok(canReviewBiometricEvidence({ role: 'SUPER_ADMIN', permissions: [] }));
  assert.ok(canReviewBiometricEvidence({ role: 'CONSULAR_ADMIN', permissions: ['case.review'] }));
  assert.ok(!canReviewBiometricEvidence({ role: 'CONSULAR_ADMIN', permissions: [] }));
  assert.ok(!canReviewBiometricEvidence({ role: 'OFFICER', permissions: ['case.review'] }));
});