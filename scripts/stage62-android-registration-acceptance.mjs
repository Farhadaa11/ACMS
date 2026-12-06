#!/usr/bin/env node
import { randomBytes } from 'node:crypto';
import { createInterface } from 'node:readline/promises';
import { PrismaClient } from '@prisma/client';

const usage = `Interactive Stage 62 Android registration acceptance runner

Before running:
  - Start the backend against an isolated SQLite URL containing "stage62".
  - Point the Android app and STAGE62_TEST_BASE_URL at that same test backend.
  - Configure a real, enabled Rubika provider, OTP_LOGIN_MODE=required,
    OTP_PEPPER, and MOBILE_TOKEN_PEPPER on the backend.
  - Set STAGE62_TEST_DATABASE_URL and DATABASE_URL to the same test SQLite URL.
  - Set STAGE62_TEST_USERNAME to a new, unused test username.
  - Set STAGE62_ANDROID_PROFILE_ADDRESS and STAGE62_WEB_PROFILE_ADDRESS to
    distinct, approved test values for the isolated test account.

Run from an interactive terminal:
  node scripts/stage62-android-registration-acceptance.mjs

The runner waits while an operator completes registration and OTP login in the
Android app. It never creates or seeds the citizen account, logs credentials,
or bypasses liveness/OTP.`;

function requireValue(condition, message) {
  if (!condition) throw new Error(message);
}

function askLine(question) {
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  return prompt.question(question).finally(() => prompt.close());
}

function askHidden(question) {
  const input = process.stdin;
  if (!input.isTTY || typeof input.setRawMode !== 'function') {
    throw new Error('Run this acceptance runner in an interactive terminal so secrets can be entered without echo.');
  }
  process.stdout.write(question);
  input.setRawMode(true);
  input.resume();
  return new Promise((resolve, reject) => {
    let value = '';
    const cleanup = () => {
      input.off('data', onData);
      input.setRawMode(false);
      input.pause();
      process.stdout.write('\n');
    };
    const onData = (chunk) => {
      for (const char of chunk.toString('utf8')) {
        if (char === '\u0003') {
          cleanup();
          reject(new Error('Input cancelled.'));
          return;
        }
        if (char === '\r' || char === '\n') {
          cleanup();
          resolve(value);
          return;
        }
        if (char === '\u0008' || char === '\u007f') value = value.slice(0, -1);
        else value += char;
      }
    };
    input.on('data', onData);
  });
}

function mobileHeaders(token) {
  return { authorization: `Bearer ${token}`, 'X-ACMS-Channel': 'mobile' };
}

async function requestJson(baseUrl, path, init) {
  let response;
  try {
    response = await fetch(`${baseUrl}${path}`, init);
  } catch {
    throw new Error(`Could not reach the configured test backend for ${path}.`);
  }
  let body = {};
  try {
    body = await response.json();
  } catch {
    throw new Error(`The test backend returned a non-JSON response for ${path}.`);
  }
  return { response, body };
}

function requireStatus(result, status, message) {
  requireValue(result.response.status === status, `${message} (HTTP ${result.response.status}).`);
}

function profilePatch(account, address, expectedUpdatedAt) {
  const { user, profile } = account;
  requireValue(user && profile && typeof account.profileVersion === 'string', 'The account API did not return a versioned profile.');
  return {
    fullName: user.fullName,
    fatherName: profile.fatherName,
    phone: user.phone,
    dateOfBirth: profile.dateOfBirth,
    gender: profile.gender,
    nationality: profile.nationality,
    residenceCountry: profile.residenceCountry,
    residenceCity: profile.residenceCity,
    address,
    postalCode: profile.postalCode,
    identityDocumentType: profile.identityDocumentType,
    identityDocumentNumber: profile.identityDocumentNumber,
    expectedUpdatedAt,
  };
}

function sessionCookie(response) {
  const cookies = typeof response.headers.getSetCookie === 'function'
    ? response.headers.getSetCookie()
    : [response.headers.get('set-cookie') || ''];
  const cookie = cookies.map((value) => value.match(/(?:^|;\s*)(acms_session=[^;]+)/)?.[1]).find(Boolean);
  return cookie || null;
}

async function main() {
  if (process.argv.includes('--help')) {
    console.log(usage);
    return;
  }

  const baseUrl = process.env.STAGE62_TEST_BASE_URL?.replace(/\/$/, '');
  const databaseUrl = process.env.STAGE62_TEST_DATABASE_URL;
  const username = process.env.STAGE62_TEST_USERNAME?.trim().toLowerCase();
  const androidAddress = process.env.STAGE62_ANDROID_PROFILE_ADDRESS?.trim();
  const webAddress = process.env.STAGE62_WEB_PROFILE_ADDRESS?.trim();
  requireValue(baseUrl, 'STAGE62_TEST_BASE_URL is required.');
  requireValue(databaseUrl?.startsWith('file:') && /stage62/i.test(databaseUrl), 'STAGE62_TEST_DATABASE_URL must be an isolated SQLite URL containing "stage62".');
  requireValue(process.env.DATABASE_URL === databaseUrl, 'DATABASE_URL must equal STAGE62_TEST_DATABASE_URL for both backend and test assertions.');
  requireValue(username && /^[a-z0-9_.]{3,40}$/.test(username), 'Set STAGE62_TEST_USERNAME to a new valid test username.');
  requireValue(androidAddress && androidAddress.length >= 5 && androidAddress.length <= 300, 'Set STAGE62_ANDROID_PROFILE_ADDRESS to an approved test value.');
  requireValue(webAddress && webAddress.length >= 5 && webAddress.length <= 300 && webAddress !== androidAddress, 'Set STAGE62_WEB_PROFILE_ADDRESS to a different approved test value.');

  let parsedBase;
  try {
    parsedBase = new URL(baseUrl);
  } catch {
    throw new Error('STAGE62_TEST_BASE_URL must be an absolute URL.');
  }
  requireValue(
    parsedBase.protocol === 'https:' || (parsedBase.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(parsedBase.hostname)),
    'Use HTTPS for the test backend, except localhost for local development.',
  );
  requireValue(!parsedBase.username && !parsedBase.password && !parsedBase.search && !parsedBase.hash, 'STAGE62_TEST_BASE_URL must not contain credentials, query, or fragment.');

  const db = new PrismaClient({ datasources: { db: { url: databaseUrl } } });
  try {
    await db.$connect();
    requireValue(!(await db.user.findUnique({ where: { username }, select: { id: true } })), 'This test username already exists; choose a fresh one. The runner will not reuse or seed an account.');

    const password = await askHidden('Enter the new account password (input hidden): ');
    requireValue(password.length >= 10 && password.length <= 128 && /[A-Za-z]/.test(password) && /[0-9]/.test(password), 'Use a test password that meets the signup policy (10–128 characters, letters and digits).');
    const startedAt = new Date();
    console.log(`Registration window started at ${startedAt.toISOString()}.`);
    console.log(`On the Android device, open the app, select secure registration, and confirm the browser opens ${parsedBase.origin}/signup.`);
    console.log('Complete the canonical form with an authorized consenting test participant, including the real document and live camera checks. Do not use synthetic face/liveness input.');
    console.log('After account creation, link the participant’s own Rubika account through the account page, return to Android, sign in with the real OTP, and set the profile address to STAGE62_ANDROID_PROFILE_ADDRESS.');
    await askLine('Press Enter only after those Android steps have completed: ');

    const user = await db.user.findUnique({
      where: { username },
      select: { id: true, username: true, role: true, active: true, createdAt: true, applicantProfile: { select: { userId: true, address: true } } },
    });
    requireValue(user && user.role === 'CITIZEN' && user.active && user.createdAt >= startedAt, 'No newly registered active citizen was found after the Android registration window.');
    requireValue(user.applicantProfile?.userId === user.id && user.applicantProfile.address === androidAddress, 'The newly registered profile or Android-edited test address was not persisted.');

    const [faceProfile, evidence, messengerLink, androidDevices, consumedAndroidOtp] = await Promise.all([
      db.faceProfile.findUnique({ where: { userId: user.id }, select: { id: true } }),
      db.biometricEvidence.findFirst({
        where: { userId: user.id, purpose: 'REGISTER', outcome: 'ACCEPT', createdAt: { gte: startedAt } },
        select: { id: true },
      }),
      db.messengerLink.findFirst({ where: { userId: user.id, provider: 'RUBIKA', active: true, unlinkedAt: null }, select: { id: true } }),
      db.mobileDevice.findMany({
        where: { userId: user.id, platform: 'android', revokedAt: null, lastSeenAt: { gte: startedAt } },
        select: { id: true },
      }),
      db.oTPVerification.findFirst({
        where: { userId: user.id, purpose: 'LOGIN', channel: 'RUBIKA', consumedAt: { not: null }, createdAt: { gte: startedAt } },
        orderBy: { createdAt: 'desc' },
        select: { id: true },
      }),
    ]);
    requireValue(faceProfile && evidence, 'The registration did not persist an enrolled face profile and accepted REGISTER biometric evidence.');
    requireValue(messengerLink, 'No active Rubika link exists for this test account; OTP cannot be verified without a real delivery channel.');
    requireValue(consumedAndroidOtp, 'No consumed Rubika login OTP was recorded during the Android test window.');
    const androidSession = await db.mobileSession.findFirst({
      where: { userId: user.id, deviceId: { in: androidDevices.map((device) => device.id) }, createdAt: { gte: startedAt }, revokedAt: null },
      select: { id: true },
    });
    requireValue(androidSession, 'No active mobile session from the Android test window was found.');
    console.log('PASS: Android registration created a new central citizen account with accepted REGISTER evidence.');
    console.log('PASS: The Android app completed a real Rubika OTP login and persisted a mobile session.');

    const deviceId = randomBytes(32).toString('base64url');
    const mobileLogin = await requestJson(baseUrl, '/api/mobile/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username, password, deviceId, platform: 'android', deviceLabel: 'stage62-acceptance', appVersion: '0.1.0' }),
    });
    requireStatus(mobileLogin, 200, 'Mobile login failed; OTP delivery or shared account authentication is not verified');
    requireValue(mobileLogin.body.mfaRequired === true && typeof mobileLogin.body.challengeId === 'string', 'Mobile login did not require a real OTP challenge; refusing an OTP-free acceptance.');
    requireValue(!mobileLogin.body.accessToken && !mobileLogin.body.refreshToken, 'Mobile login returned tokens before OTP verification.');
    const mobileCode = await askHidden('Enter the newly delivered Android test OTP (input hidden): ');
    const mobileVerify = await requestJson(baseUrl, '/api/mobile/auth/mfa/verify', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ challengeId: mobileLogin.body.challengeId, code: mobileCode }),
    });
    requireStatus(mobileVerify, 200, 'Mobile OTP verification failed.');
    requireValue(typeof mobileVerify.body.accessToken === 'string' && typeof mobileVerify.body.refreshToken === 'string', 'Mobile verification did not issue tokens.');
    const mobileToken = mobileVerify.body.accessToken;
    const mobileMe = await requestJson(baseUrl, '/api/mobile/auth/me', { headers: mobileHeaders(mobileToken) });
    requireStatus(mobileMe, 200, 'The mobile token could not retrieve its authenticated identity.');
    requireValue(mobileMe.body.user?.id === user.id && mobileMe.body.user?.username === username, 'Mobile authentication resolved to a different account identity.');

    const webLogin = await requestJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    requireStatus(webLogin, 200, 'Web login failed.');
    requireValue(webLogin.body.otpRequired === true && typeof webLogin.body.challengeId === 'string', 'Web login did not require a real OTP challenge; refusing an OTP-free acceptance.');
    const webCode = await askHidden('Enter the newly delivered Web test OTP (input hidden): ');
    const webVerify = await requestJson(baseUrl, '/api/auth/otp/verify', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ challengeId: webLogin.body.challengeId, code: webCode }),
    });
    requireStatus(webVerify, 200, 'Web OTP verification failed.');
    requireValue(!webVerify.body.faceRequired && !webVerify.body.mfaRequired && !webVerify.body.mfaEnrollRequired, 'Web login requires an additional face/MFA step. Complete that required step; the acceptance runner will not bypass it.');
    const cookie = sessionCookie(webVerify.response);
    requireValue(cookie, 'Web OTP verification did not issue an authenticated session cookie.');

    const webAccount = await requestJson(baseUrl, '/api/account', { headers: { cookie } });
    const mobileAccount = await requestJson(baseUrl, '/api/account', { headers: mobileHeaders(mobileToken) });
    requireStatus(webAccount, 200, 'Web could not retrieve the registered account.');
    requireStatus(mobileAccount, 200, 'Android could not retrieve the registered account.');
    requireValue(webAccount.body.userId === user.id && mobileAccount.body.userId === user.id, 'Web and Android did not resolve to the same central user ID.');
    requireValue(webAccount.body.profile?.address === androidAddress && mobileAccount.body.profile?.address === androidAddress, 'The Android profile update was not visible through both clients.');
    console.log('PASS: Web and Android authentication resolve to the same newly registered database identity.');
    console.log('PASS: The Android profile edit is visible through the authenticated Web API.');

    const update = await requestJson(baseUrl, '/api/account', {
      method: 'PATCH',
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify(profilePatch(webAccount.body, webAddress, webAccount.body.profileVersion)),
    });
    requireStatus(update, 200, 'Web profile update failed.');
    const mobileAfterWeb = await requestJson(baseUrl, '/api/account', { headers: mobileHeaders(mobileToken) });
    requireStatus(mobileAfterWeb, 200, 'Android could not read the profile after a Web update.');
    requireValue(mobileAfterWeb.body.userId === user.id && mobileAfterWeb.body.profile?.address === webAddress, 'The Web profile update was not visible through Android.');

    const stale = await requestJson(baseUrl, '/api/account', {
      method: 'PATCH',
      headers: { ...mobileHeaders(mobileToken), 'content-type': 'application/json' },
      body: JSON.stringify(profilePatch(mobileAfterWeb.body, androidAddress, webAccount.body.profileVersion)),
    });
    requireStatus(stale, 409, 'A stale Android profile update was not rejected with a conflict.');
    console.log('PASS: Web profile update is visible through Android; a stale mobile write returns 409.');
  } finally {
    await db.$disconnect();
  }
}

main().catch((error) => {
  console.error(`BLOCKED/FAILED: ${error instanceof Error ? error.message : 'Unexpected acceptance-runner error.'}`);
  process.exitCode = 1;
});
