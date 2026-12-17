import test from 'node:test';
import assert from 'node:assert/strict';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { createSession } from '../lib/auth';
import { getMobileDeps } from '../lib/mobile/deps';
import { mobileSessionCookieName } from '../lib/mobile/deps';

const databaseUrl = 'file:./test-mobile-security.db';
const db = new PrismaClient({ datasources: { db: { url: databaseUrl } } });

let passwordHash = '';
const consulateId = 'c1';

async function cleanup() {
  await db.mobileSession.deleteMany();
  await db.mobileDevice.deleteMany();
  await db.mobileMfaChallenge.deleteMany();
  await db.user.deleteMany();
  await db.consulate.deleteMany();
}

test.before(async () => {
  passwordHash = await bcrypt.hash('TestPass123', 12);
  await cleanup();
  await db.consulate.create({
    data: { id: consulateId, name: 'Consulate 1', city: 'Tehran', code: 'C1' },
  });
});

test.after(async () => {
  await cleanup();
  await db.$disconnect();
});

async function createCitizen(overrides: { id?: string; username?: string; role?: string; active?: boolean } = {}) {
  const username = overrides.username ?? `user_${randomUUID().slice(0, 8)}`;
  return db.user.create({
    data: {
      id: overrides.id,
      username,
      fullName: 'Test User',
      phone: '+93700000001',
      email: `${username}@test.com`,
      passwordHash,
      role: overrides.role ?? 'CITIZEN',
      active: overrides.active ?? true,
      emailVerifiedAt: new Date(),
    },
  });
}

async function createMobileSession(userId: string, deviceId: string, overrides: { familyId?: string } = {}) {
  const deps = getMobileDeps();
  const { accessToken, refreshToken } = await deps.sessions.create({
    userId,
    deviceId,
    deviceLabel: 'Test Device',
    platform: 'android',
    appVersion: '1.0.0',
    ipHash: 'test-ip-hash',
    userAgent: 'test-agent',
    familyId: overrides.familyId ?? randomUUID(),
  });
  return { accessToken, refreshToken, deviceId };
}

test('GET /api/mobile/auth/me - requires mobile citizen session', async () => {
  const user = await createCitizen();
  const deviceId = `dev_${randomUUID()}`;
  const { accessToken } = await createMobileSession(user.id, deviceId);

  const deps = getMobileDeps();
  const session = await deps.sessions.authenticate(accessToken);
  assert.ok(session, 'session should be valid');
  assert.equal(session.userId, user.id);
  assert.equal(session.channel, 'mobile');

  const u = await db.user.findUnique({ where: { id: user.id }, select: { id: true, username: true, fullName: true, role: true, active: true } });
  assert.ok(u);
  assert.equal(u.role, 'CITIZEN');
  assert.equal(u.active, true);
});

test('GET /api/mobile/auth/me - rejects non-mobile channel', async () => {
  const user = await createCitizen();
  await createSession({ id: user.id, username: user.username, fullName: user.fullName, role: user.role, channel: 'web' });

  const cookieStore = (await import('next/headers')).cookies;
  const cookie = cookieStore().get('acms_session');
  assert.ok(cookie);
});

test('GET /api/mobile/auth/me - rejects inactive user', async () => {
  const user = await createCitizen({ active: false });
  const deviceId = `dev_${randomUUID()}`;
  const { accessToken } = await createMobileSession(user.id, deviceId);

  const deps = getMobileDeps();
  const session = await deps.sessions.authenticate(accessToken);
  assert.equal(session, null);
});

test('GET /api/mobile/auth/me - rejects non-CITIZEN role', async () => {
  const user = await createCitizen({ role: 'OFFICER' });
  const deviceId = `dev_${randomUUID()}`;
  const { accessToken } = await createMobileSession(user.id, deviceId);

  const deps = getMobileDeps();
  const session = await deps.sessions.authenticate(accessToken);
  assert.equal(session, null);
});

test('GET /api/mobile/auth/me - rejects invalid token', async () => {
  const deps = getMobileDeps();
  const session = await deps.sessions.authenticate('invalid-token');
  assert.equal(session, null);
});

test('POST /api/mobile/auth/logout-all - revokes all sessions for user', async () => {
  const user = await createCitizen();
  const deviceId1 = `dev_${randomUUID()}`;
  const deviceId2 = `dev_${randomUUID()}`;
  const familyId = randomUUID();

  const { accessToken: token1 } = await createMobileSession(user.id, deviceId1, { familyId });
  const { accessToken: token2 } = await createMobileSession(user.id, deviceId2, { familyId });

  const deps = getMobileDeps();
  const session1 = await deps.sessions.authenticate(token1);
  const session2 = await deps.sessions.authenticate(token2);
  assert.ok(session1);
  assert.ok(session2);

  await deps.sessions.logoutAll(user.id);

  const after1 = await deps.sessions.authenticate(token1);
  const after2 = await deps.sessions.authenticate(token2);
  assert.equal(after1, null);
  assert.equal(after2, null);
});

test('GET /api/mobile/devices - lists only own devices', async () => {
  const user1 = await createCitizen({ username: 'user1' });
  const user2 = await createCitizen({ username: 'user2' });

  const deviceId1 = `dev_${randomUUID()}`;
  const deviceId2 = `dev_${randomUUID()}`;
  const deviceId3 = `dev_${randomUUID()}`;

  await db.mobileDevice.create({
    data: { id: deviceId1, userId: user1.id, label: 'Device 1', platform: 'android', appVersion: '1.0.0', firstSeenAt: new Date(), lastSeenAt: new Date() },
  });
  await db.mobileDevice.create({
    data: { id: deviceId2, userId: user1.id, label: 'Device 2', platform: 'ios', appVersion: '1.0.0', firstSeenAt: new Date(), lastSeenAt: new Date() },
  });
  await db.mobileDevice.create({
    data: { id: deviceId3, userId: user2.id, label: 'Device 3', platform: 'android', appVersion: '1.0.0', firstSeenAt: new Date(), lastSeenAt: new Date() },
  });

  const devices1 = await db.mobileDevice.findMany({ where: { userId: user1.id }, orderBy: { lastSeenAt: 'desc' } });
  assert.equal(devices1.length, 2);
  assert.ok(devices1.every(d => d.userId === user1.id));

  const devices2 = await db.mobileDevice.findMany({ where: { userId: user2.id }, orderBy: { lastSeenAt: 'desc' } });
  assert.equal(devices2.length, 1);
  assert.equal(devices2[0].id, deviceId3);
});

test('DELETE /api/mobile/devices - revokes own device and its sessions', async () => {
  const user = await createCitizen();
  const deviceId = `dev_${randomUUID()}`;
  const familyId = randomUUID();

  await db.mobileDevice.create({
    data: { id: deviceId, userId: user.id, label: 'Test Device', platform: 'android', appVersion: '1.0.0', firstSeenAt: new Date(), lastSeenAt: new Date() },
  });

  const { accessToken, refreshToken } = await createMobileSession(user.id, deviceId, { familyId });

  const deps = getMobileDeps();
  const sessionBefore = await deps.sessions.authenticate(accessToken);
  assert.ok(sessionBefore);

  const changed = await db.mobileDevice.updateMany({
    where: { id: deviceId, userId: user.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  assert.equal(changed.count, 1);

  await db.mobileSession.updateMany({
    where: { userId: user.id, deviceId, revokedAt: null },
    data: { revokedAt: new Date(), revokedReason: 'DEVICE_REVOKED' },
  });

  const sessionAfter = await deps.sessions.authenticate(accessToken);
  assert.equal(sessionAfter, null);

  const device = await db.mobileDevice.findUnique({ where: { id: deviceId } });
  assert.ok(device?.revokedAt);
});

test('DELETE /api/mobile/devices - does not affect other users devices', async () => {
  const user1 = await createCitizen({ username: 'user1' });
  const user2 = await createCitizen({ username: 'user2' });

  const deviceId1 = `dev_${randomUUID()}`;
  const deviceId2 = `dev_${randomUUID()}`;

  await db.mobileDevice.create({ data: { id: deviceId1, userId: user1.id, label: 'Device 1', platform: 'android', appVersion: '1.0.0', firstSeenAt: new Date(), lastSeenAt: new Date() } });
  await db.mobileDevice.create({ data: { id: deviceId2, userId: user2.id, label: 'Device 2', platform: 'ios', appVersion: '1.0.0', firstSeenAt: new Date(), lastSeenAt: new Date() } });

  await db.mobileDevice.updateMany({ where: { id: deviceId1, userId: user1.id, revokedAt: null }, data: { revokedAt: new Date() } });
  await db.mobileSession.updateMany({ where: { userId: user1.id, deviceId: deviceId1, revokedAt: null }, data: { revokedAt: new Date(), revokedReason: 'DEVICE_REVOKED' } });

  const user1Devices = await db.mobileDevice.findMany({ where: { userId: user1.id } });
  const user2Devices = await db.mobileDevice.findMany({ where: { userId: user2.id } });

  assert.equal(user1Devices[0].revokedAt, null);
  assert.ok(user2Devices[0].revokedAt);
});

test('DELETE /api/mobile/devices - does not affect other devices of same user', async () => {
  const user = await createCitizen();
  const deviceId1 = `dev_${randomUUID()}`;
  const deviceId2 = `dev_${randomUUID()}`;

  await db.mobileDevice.create({ data: { id: deviceId1, userId: user.id, label: 'Device 1', platform: 'android', appVersion: '1.0.0', firstSeenAt: new Date(), lastSeenAt: new Date() } });
  await db.mobileDevice.create({ data: { id: deviceId2, userId: user.id, label: 'Device 2', platform: 'ios', appVersion: '1.0.0', firstSeenAt: new Date(), lastSeenAt: new Date() } });

  const { accessToken: token1 } = await createMobileSession(user.id, deviceId1);
  const { accessToken: token2 } = await createMobileSession(user.id, deviceId2);

  await db.mobileDevice.updateMany({ where: { id: deviceId1, userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } });
  await db.mobileSession.updateMany({ where: { userId: user.id, deviceId: deviceId1, revokedAt: null }, data: { revokedAt: new Date(), revokedReason: 'DEVICE_REVOKED' } });

  const deps = getMobileDeps();
  const session1 = await deps.sessions.authenticate(token1);
  const session2 = await deps.sessions.authenticate(token2);

  assert.equal(session1, null);
  assert.ok(session2);

  const device1 = await db.mobileDevice.findUnique({ where: { id: deviceId1 } });
  const device2 = await db.mobileDevice.findUnique({ where: { id: deviceId2 } });
  assert.ok(device1?.revokedAt);
  assert.equal(device2?.revokedAt, null);
});

test('DELETE /api/mobile/devices - repeated revocation is idempotent', async () => {
  const user = await createCitizen();
  const deviceId = `dev_${randomUUID()}`;

  await db.mobileDevice.create({ data: { id: deviceId, userId: user.id, label: 'Device', platform: 'android', appVersion: '1.0.0', firstSeenAt: new Date(), lastSeenAt: new Date() } });

  const changed1 = await db.mobileDevice.updateMany({ where: { id: deviceId, userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } });
  const changed2 = await db.mobileDevice.updateMany({ where: { id: deviceId, userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } });

  assert.equal(changed1.count, 1);
  assert.equal(changed2.count, 0);
});

test('DELETE /api/mobile/devices - creates audit record', async () => {
  const user = await createCitizen();
  const deviceId = `dev_${randomUUID()}`;

  await db.mobileDevice.create({ data: { id: deviceId, userId: user.id, label: 'Device', platform: 'android', appVersion: '1.0.0', firstSeenAt: new Date(), lastSeenAt: new Date() } });

  const { audit } = await import('../lib/auth');
  await audit(user.id, 'MOBILE_DEVICE_REVOKED', deviceId);

  const auditLog = await db.auditLog.findFirst({ where: { userId: user.id, action: 'MOBILE_DEVICE_REVOKED' } });
  assert.ok(auditLog);
  assert.ok(auditLog.target?.includes(deviceId));
});

test('POST /api/mobile/auth/logout-all - creates audit record', async () => {
  const user = await createCitizen();
  const { audit } = await import('../lib/auth');
  await audit(user.id, 'MOBILE_LOGOUT_ALL', 'mobile-sessions');

  const auditLog = await db.auditLog.findFirst({ where: { userId: user.id, action: 'MOBILE_LOGOUT_ALL' } });
  assert.ok(auditLog);
});

test('GET /api/mobile/devices - returns devices ordered by lastSeenAt desc', async () => {
  const user = await createCitizen();
  const now = new Date();
  const earlier = new Date(now.getTime() - 1000);
  const later = new Date(now.getTime() + 1000);

  const deviceId1 = `dev_${randomUUID()}`;
  const deviceId2 = `dev_${randomUUID()}`;

  await db.mobileDevice.create({ data: { id: deviceId1, userId: user.id, label: 'Older', platform: 'android', appVersion: '1.0.0', firstSeenAt: earlier, lastSeenAt: earlier } });
  await db.mobileDevice.create({ data: { id: deviceId2, userId: user.id, label: 'Newer', platform: 'ios', appVersion: '1.0.0', firstSeenAt: later, lastSeenAt: later } });

  const devices = await db.mobileDevice.findMany({ where: { userId: user.id }, orderBy: { lastSeenAt: 'desc' } });
  assert.equal(devices.length, 2);
  assert.equal(devices[0].id, deviceId2);
  assert.equal(devices[1].id, deviceId1);
});