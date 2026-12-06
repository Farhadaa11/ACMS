import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { unlink } from 'node:fs/promises';
import bcrypt from 'bcryptjs';
import sharp from 'sharp';

const baseUrl = process.env.STAGE62_TEST_BASE_URL?.replace(/\/$/, '');
const databaseUrl = process.env.STAGE62_TEST_DATABASE_URL;
assert.ok(baseUrl, 'STAGE62_TEST_BASE_URL must point to a running test backend');
assert.ok(databaseUrl?.startsWith('file:') && /stage62/i.test(databaseUrl), 'STAGE62_TEST_DATABASE_URL must be an isolated SQLite URL containing "stage62"');
assert.equal(process.env.DATABASE_URL, databaseUrl, 'DATABASE_URL must target the same isolated database as the backend');

const { PrismaClient } = await import('@prisma/client');
const db = new PrismaClient({ datasources: { db: { url: databaseUrl } } });
const password = `${randomUUID()}A1`;
const asJson = async (response) => {
  const text = await response.text();
  try { return { data: JSON.parse(text), text }; } catch { return { data: null, text }; }
};
const postJson = (path, body, headers = {}) => fetch(`${baseUrl}${path}`, {
  method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body),
});
const mobileHeaders = (token) => ({ authorization: `Bearer ${token}`, 'X-ACMS-Channel': 'mobile' });

test('real web/mobile synchronization, idempotency, documents, authorization, and session lifecycle', { timeout: 120_000 }, async () => {
  const suffix = randomUUID().replace(/-/g, '').slice(0, 14);
  const username = `s62u${suffix}`;
  const otherUsername = `s62o${suffix}`;
  const adminUsername = `s62a${suffix}`;
  const serviceCode = `S62${suffix.toUpperCase()}`;
  const deviceId = randomUUID().replace(/-/g, '');
  const otherDeviceId = randomUUID().replace(/-/g, '');
  const otpDeviceId = randomUUID().replace(/-/g, '');
  const identityNumber = String(Date.now()).slice(-9);
  const otpChallengeId = randomUUID().replace(/-/g, '');
  let citizen;
  let other;
  let admin;
  let service;

  try {
    await db.$connect();
    await db.rateBucket.deleteMany();
    const passwordHash = await bcrypt.hash(password, 10);
    citizen = await db.user.create({
      data: {
        username, passwordHash, fullName: 'Stage Test Citizen', phone: '+93700000001', role: 'CITIZEN',
        applicantProfile: { create: {
          fatherName: 'Test Father', nationality: 'AFGHAN', residenceCountry: 'Afghanistan', residenceCity: 'Kabul',
          address: 'Stage 62 Integration Address', postalCode: '1001', dateOfBirth: new Date('1990-01-01T00:00:00Z'),
          gender: 'MALE', identityDocumentType: 'TAZKIRA', identityDocumentNumber: identityNumber,
        } },
      },
    });
    other = await db.user.create({ data: { username: otherUsername, passwordHash, fullName: 'Stage Other Citizen', phone: '+93700000002', role: 'CITIZEN' } });
    admin = await db.user.create({ data: { username: adminUsername, passwordHash, fullName: 'Stage Test Admin', role: 'SUPER_ADMIN' } });
    service = await db.service.create({ data: {
      code: serviceCode, title: 'Stage 62 Integration', description: 'Isolated integration-test service',
      active: true, audience: 'AFGHAN', formSchema: '[]',
    } });

    const mobileLogin = await postJson('/api/mobile/auth/login', {
      username, password, deviceId, platform: 'android', deviceLabel: 'stage62-test', appVersion: '0.1.0',
    });
    const mobile = (await asJson(mobileLogin)).data;
    assert.equal(mobileLogin.status, 200);
    assert.equal(typeof mobile?.accessToken, 'string');
    assert.equal(typeof mobile?.refreshToken, 'string');
    let mobileAccessToken = mobile.accessToken;
    let mobileRefreshToken = mobile.refreshToken;
    let mh = mobileHeaders(mobileAccessToken);

    const otpPepper = process.env.OTP_PEPPER;
    const mobilePepper = process.env.MOBILE_TOKEN_PEPPER;
    assert.ok(otpPepper?.length >= 32, 'OTP_PEPPER must be configured for the isolated OTP test');
    assert.ok(mobilePepper?.length >= 32, 'MOBILE_TOKEN_PEPPER must be configured for the isolated OTP test');
    const otpCode = '246810';
    await db.oTPVerification.create({ data: {
      id: otpChallengeId, userId: citizen.id, channel: 'EMAIL', purpose: 'LOGIN',
      codeHash: createHmac('sha256', otpPepper).update(`LOGIN:${otpCode}`).digest('hex'),
      expiresAt: new Date(Date.now() + 5 * 60_000),
    } });
    const mobileChallengeHash = (value) => createHmac('sha256', mobilePepper).update(`acms-mobile:v1:${value}`).digest('hex');
    await db.mobileMfaChallenge.create({ data: {
      idHash: mobileChallengeHash(otpChallengeId), userId: citizen.id, deviceId: otpDeviceId,
      deviceLabel: 'stage62-otp-test', platform: 'android', appVersion: '0.1.0',
      ipHash: mobileChallengeHash('127.0.0.1'), expiresAt: new Date(Date.now() + 5 * 60_000),
    } });
    const otpVerifyResponse = await postJson('/api/mobile/auth/mfa/verify', { challengeId: otpChallengeId, code: otpCode });
    const otpTokens = (await asJson(otpVerifyResponse)).data;
    assert.equal(otpVerifyResponse.status, 200);
    assert.equal(typeof otpTokens.accessToken, 'string');
    const consumedOtp = await db.oTPVerification.findUnique({ where: { id: otpChallengeId }, select: { consumedAt: true } });
    assert.ok(consumedOtp?.consumedAt);
    const otpReuseResponse = await postJson('/api/mobile/auth/mfa/verify', { challengeId: otpChallengeId, code: otpCode });
    assert.equal(otpReuseResponse.status, 401);

    const webLogin = await postJson('/api/auth/login', { username, password });
    const webCookie = (webLogin.headers.get('set-cookie') || '').split(';')[0];
    assert.equal(webLogin.status, 200);
    assert.match(webCookie, /^acms_session=/);
    const wh = { cookie: webCookie };

    const [webAccountResponse, mobileAccountResponse] = await Promise.all([
      fetch(`${baseUrl}/api/account`, { headers: wh }),
      fetch(`${baseUrl}/api/account`, { headers: mh }),
    ]);
    const webAccount = (await asJson(webAccountResponse)).data;
    const mobileAccount = (await asJson(mobileAccountResponse)).data;
    assert.equal(webAccountResponse.status, 200);
    assert.equal(mobileAccountResponse.status, 200);
    assert.equal(webAccount.user.username, username);
    assert.equal(mobileAccount.user.username, username);
    const otpAccountResponse = await fetch(`${baseUrl}/api/account`, { headers: mobileHeaders(otpTokens.accessToken) });
    assert.equal(otpAccountResponse.status, 200);

    const requestBody = { serviceId: service.id, notes: 'stage62 retry case', formData: {} };
    const idempotencyKey = randomUUID();
    const missingKeyResponse = await fetch(`${baseUrl}/api/requests`, {
      method: 'POST', headers: { ...mh, 'content-type': 'application/json' }, body: JSON.stringify(requestBody),
    });
    assert.equal(missingKeyResponse.status, 400);
    const submit = () => fetch(`${baseUrl}/api/requests`, {
      method: 'POST',
      headers: { ...mh, 'content-type': 'application/json', 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify(requestBody),
    });
    const createdResponse = await submit();
    const created = (await asJson(createdResponse)).data;
    assert.equal(createdResponse.status, 201, JSON.stringify(created));
    assert.equal(typeof created.requestId, 'string');

    const retryResponse = await submit();
    const retry = (await asJson(retryResponse)).data;
    assert.equal(retryResponse.status, 200);
    assert.equal(retry.requestId, created.requestId);
    const conflictResponse = await fetch(`${baseUrl}/api/requests`, {
      method: 'POST',
      headers: { ...mh, 'content-type': 'application/json', 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify({ ...requestBody, notes: 'different data' }),
    });
    assert.equal(conflictResponse.status, 409);

    const concurrentKey = randomUUID();
    const concurrentResponse = await Promise.all([0, 1].map(() => fetch(`${baseUrl}/api/requests`, {
      method: 'POST',
      headers: { ...mh, 'content-type': 'application/json', 'Idempotency-Key': concurrentKey },
      body: JSON.stringify({ ...requestBody, notes: 'concurrent retry' }),
    })));
    const concurrentBodies = await Promise.all(concurrentResponse.map(asJson));
    assert.ok(concurrentResponse.every((response) => response.status === 200 || response.status === 201), JSON.stringify(concurrentBodies.map(x => x.data)));
    assert.equal(concurrentBodies[0].data.requestId, concurrentBodies[1].data.requestId);

    const webApplicationsResponse = await fetch(`${baseUrl}/api/my/applications`, { headers: wh });
    const webApplications = (await asJson(webApplicationsResponse)).data;
    assert.equal(webApplicationsResponse.status, 200);
    assert.ok(webApplications.items.some((item) => item.id === created.requestId));

    const adminLogin = await postJson('/api/auth/login', { username: adminUsername, password });
    const adminCookie = (adminLogin.headers.get('set-cookie') || '').split(';')[0];
    assert.equal(adminLogin.status, 200);
    assert.match(adminCookie, /^acms_session=/);
    const statusUpdate = await fetch(`${baseUrl}/api/admin/requests`, {
      method: 'PATCH',
      headers: { cookie: adminCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ id: created.requestId, status: 'UNDER_REVIEW', note: 'Stage 62 integration status' }),
    });
    assert.equal(statusUpdate.status, 200, (await asJson(statusUpdate)).text);
    const mobileApplications = (await asJson(await fetch(`${baseUrl}/api/my/applications`, { headers: mh }))).data;
    assert.equal(mobileApplications.items.find((item) => item.id === created.requestId)?.status, 'UNDER_REVIEW');

    const originalProfile = await db.applicantProfile.findUnique({ where: { userId: citizen.id }, select: { updatedAt: true } });
    const profileBody = {
      fullName: 'Stage Updated Citizen', fatherName: 'Test Father', phone: '+93700000003',
      dateOfBirth: '1990-01-01', gender: 'MALE', nationality: 'AF', residenceCountry: 'Afghanistan',
      residenceCity: 'Kabul', address: 'Updated Stage 62 Address', postalCode: '1002',
      identityDocumentType: 'TAZKIRA', identityDocumentNumber: identityNumber,
      expectedUpdatedAt: originalProfile.updatedAt.toISOString(),
    };
    const profileUpdate = await fetch(`${baseUrl}/api/account`, {
      method: 'PATCH', headers: { ...wh, 'content-type': 'application/json' }, body: JSON.stringify(profileBody),
    });
    const profileUpdateBody = (await asJson(profileUpdate)).data;
    assert.equal(profileUpdate.status, 200);
    assert.equal(typeof profileUpdateBody.profileVersion, 'string');
    const androidProfile = (await asJson(await fetch(`${baseUrl}/api/account`, { headers: mh }))).data;
    assert.equal(androidProfile.user.fullName, 'Stage Updated Citizen');
    const staleWrite = await fetch(`${baseUrl}/api/account`, {
      method: 'PATCH', headers: { ...wh, 'content-type': 'application/json' },
      body: JSON.stringify({ ...profileBody, fullName: 'Stale Overwrite Attempt' }),
    });
    assert.equal(staleWrite.status, 409);

    const mobileProfileUpdate = await fetch(`${baseUrl}/api/account`, {
      method: 'PATCH',
      headers: { ...mh, 'content-type': 'application/json' },
      body: JSON.stringify({
        ...profileBody,
        fullName: 'Stage Android Updated Citizen',
        phone: '+93700000004',
        address: 'Updated from Android',
        expectedUpdatedAt: androidProfile.profileVersion,
      }),
    });
    const mobileProfileUpdateBody = (await asJson(mobileProfileUpdate)).data;
    assert.equal(mobileProfileUpdate.status, 200);
    assert.notEqual(mobileProfileUpdateBody.profileVersion, androidProfile.profileVersion);
    const webProfileAfterMobileWrite = (await asJson(await fetch(`${baseUrl}/api/account`, { headers: wh }))).data;
    assert.equal(webProfileAfterMobileWrite.user.fullName, 'Stage Android Updated Citizen');
    assert.equal(webProfileAfterMobileWrite.user.phone, '+93700000004');
    assert.equal(webProfileAfterMobileWrite.profile.address, 'Updated from Android');

    const staleMobileWrite = await fetch(`${baseUrl}/api/account`, {
      method: 'PATCH',
      headers: { ...mh, 'content-type': 'application/json' },
      body: JSON.stringify({
        ...profileBody,
        fullName: 'Another Stale Overwrite Attempt',
        expectedUpdatedAt: androidProfile.profileVersion,
      }),
    });
    assert.equal(staleMobileWrite.status, 409);
    assert.notEqual(androidProfile.profileVersion, originalProfile.updatedAt.toISOString());

    const png = await sharp({ create: { width: 320, height: 240, channels: 3, background: { r: 24, g: 110, b: 82 } } }).png().toBuffer();
    const uploadForm = new FormData();
    uploadForm.set('requestId', created.requestId);
    uploadForm.set('category', 'DOCUMENT');
    uploadForm.set('file', new Blob([png], { type: 'image/png' }), 'stage62-test.png');
    const upload = await fetch(`${baseUrl}/api/documents`, { method: 'POST', headers: mh, body: uploadForm });
    const uploaded = (await asJson(upload)).data;
    assert.equal(upload.status, 201, JSON.stringify(uploaded));

    const webDownload = await fetch(`${baseUrl}/api/documents/${uploaded.id}`, { headers: wh });
    assert.equal(webDownload.status, 200);
    assert.ok((await webDownload.arrayBuffer()).byteLength > 0);
    const webUploadForm = new FormData();
    webUploadForm.set('requestId', created.requestId);
    webUploadForm.set('category', 'DOCUMENT');
    webUploadForm.set('file', new Blob([png], { type: 'image/png' }), 'stage62-web-test.png');
    const webUploadResponse = await fetch(`${baseUrl}/api/documents`, { method: 'POST', headers: wh, body: webUploadForm });
    const webUploaded = (await asJson(webUploadResponse)).data;
    assert.equal(webUploadResponse.status, 201, JSON.stringify(webUploaded));
    const androidDocuments = (await asJson(await fetch(`${baseUrl}/api/documents?requestId=${encodeURIComponent(created.requestId)}`, { headers: mh }))).data;
    assert.ok(androidDocuments.docs.some((document) => document.id === webUploaded.id));
    const androidDownload = await fetch(`${baseUrl}/api/documents/${webUploaded.id}`, { headers: mh });
    assert.equal(androidDownload.status, 200);
    assert.ok((await androidDownload.arrayBuffer()).byteLength > 0);

    const webDocuments = (await asJson(await fetch(`${baseUrl}/api/documents?requestId=${encodeURIComponent(created.requestId)}`, { headers: wh }))).data;
    assert.ok(webDocuments.docs.some((document) => document.id === uploaded.id));
    const otherLogin = await postJson('/api/mobile/auth/login', {
      username: otherUsername, password, deviceId: otherDeviceId, platform: 'android', deviceLabel: 'stage62-other', appVersion: '0.1.0',
    });
    const otherTokens = (await asJson(otherLogin)).data;
    assert.equal(otherLogin.status, 200);
    const unauthorized = await fetch(`${baseUrl}/api/documents?requestId=${encodeURIComponent(created.requestId)}`, {
      headers: mobileHeaders(otherTokens.accessToken),
    });
    assert.equal(unauthorized.status, 404);
    const unauthorizedDownload = await fetch(`${baseUrl}/api/documents/${uploaded.id}`, { headers: mobileHeaders(otherTokens.accessToken) });
    assert.equal(unauthorizedDownload.status, 404);

    const persistedRequest = await db.consularRequest.findUnique({ where: { id: created.requestId } });
    const persistedDocument = await db.document.findUnique({ where: { id: uploaded.id } });
    const persistedWebDocument = await db.document.findUnique({ where: { id: webUploaded.id } });
    const persistedProfile = await db.applicantProfile.findUnique({ where: { userId: citizen.id } });
    assert.equal(persistedRequest.status, 'UNDER_REVIEW');
    assert.equal(persistedRequest.clientSubmissionId, idempotencyKey);
    assert.ok(persistedDocument);
    assert.ok(persistedWebDocument);
    assert.notEqual(persistedProfile.updatedAt.toISOString(), originalProfile.updatedAt.toISOString());

    const currentSession = await db.mobileSession.findFirst({
      where: { userId: citizen.id, deviceId, rotatedAt: null, revokedAt: null },
      orderBy: { createdAt: 'desc' }, select: { id: true },
    });
    assert.ok(currentSession);
    await db.mobileSession.update({ where: { id: currentSession.id }, data: { accessExpiresAt: new Date(Date.now() - 1000) } });
    const expiredAccess = await fetch(`${baseUrl}/api/account`, { headers: mh });
    assert.equal(expiredAccess.status, 401);

    const refresh = await postJson('/api/mobile/auth/refresh', { refreshToken: mobileRefreshToken });
    const rotated = (await asJson(refresh)).data;
    assert.equal(refresh.status, 200);
    assert.notEqual(rotated.refreshToken, mobileRefreshToken);
    const oldRefresh = await postJson('/api/mobile/auth/refresh', { refreshToken: mobileRefreshToken });
    assert.equal(oldRefresh.status, 401);
    mobileAccessToken = rotated.accessToken;
    mobileRefreshToken = rotated.refreshToken;
    mh = mobileHeaders(mobileAccessToken);
    const logout = await postJson('/api/mobile/auth/logout', { refreshToken: mobileRefreshToken });
    assert.equal(logout.status, 200);
    const revokedAccess = await fetch(`${baseUrl}/api/account`, { headers: mh });
    assert.equal(revokedAccess.status, 401);
  } finally {
    if (otpChallengeId) await db.oTPVerification.deleteMany({ where: { id: otpChallengeId } }).catch(() => undefined);
    if (citizen) {
      const requestRows = await db.consularRequest.findMany({ where: { userId: citizen.id }, select: { id: true } }).catch(() => []);
      if (requestRows.length) {
        const documents = await db.document.findMany({ where: { requestId: { in: requestRows.map(row => row.id) } }, select: { storedName: true } }).catch(() => []);
        for (const document of documents) {
          if (/^[a-f0-9]{32}$/.test(document.storedName)) {
            await unlink(join(process.cwd(), 'storage', 'documents', document.storedName)).catch(error => {
              if (error.code !== 'ENOENT') throw error;
            });
          }
        }
        await db.consularRequest.deleteMany({ where: { id: { in: requestRows.map(row => row.id) } } });
      }
    }
    if (citizen || other || admin) await db.user.deleteMany({ where: { id: { in: [citizen?.id, other?.id, admin?.id].filter(Boolean) } } });
    if (service) await db.service.deleteMany({ where: { id: service.id } });
    await db.$disconnect();
  }
});
