import crypto from "node:crypto";
import { verifyRegistrationResponse, verifyAuthenticationResponse } from "@simplewebauthn/server";
import { db as prisma } from "@/lib/db";

const CHALLENGE_TTL_MS = 3 * 60 * 1000;

function rpConfig() {
  // Production derives RP ID/origin from APP_URL (validated HTTPS) instead of silently using localhost.
  const appUrl = process.env.APP_URL || "";
  let appHostname = "";
  try { appHostname = appUrl ? new URL(appUrl).hostname : ""; } catch { appHostname = ""; }
  const rpID = process.env.WEBAUTHN_RP_ID || appHostname || "localhost";
  const rpName = process.env.WEBAUTHN_RP_NAME || "ACMS";
  const origin = process.env.WEBAUTHN_ORIGIN || appUrl || "http://localhost:3000";
  return { rpID, rpName, origin };
}

export function generateChallenge(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export { CHALLENGE_TTL_MS, rpConfig };

export async function storeChallenge(params: {
  userId?: string | null;
  type: "registration" | "authentication";
  challenge: string;
  ipAddress?: string | null;
}) {
  const { rpID, origin } = rpConfig();
  return prisma.webAuthnChallenge.create({
    data: {
      userId: params.userId ?? null,
      type: params.type,
      challenge: params.challenge,
      origin,
      rpId: rpID,
      expiresAt: new Date(Date.now() + CHALLENGE_TTL_MS),
      ipAddress: params.ipAddress ?? null,
    },
  });
}

export async function consumeChallenge(challengeId: string) {
  const now = new Date();
  const c = await prisma.webAuthnChallenge.findUnique({ where: { id: challengeId } });
  if (!c || c.consumedAt || c.expiresAt < now) return null;
  const updated = await prisma.webAuthnChallenge.updateMany({
    where: { id: challengeId, consumedAt: null, expiresAt: { gte: now } },
    data: { consumedAt: now, attempts: { increment: 1 } },
  });
  if (updated.count !== 1) return null;
  return c;
}

export async function verifyRegistration(params: {
  challengeRow: any;
  response: any;
  userId: string;
}) {
  const { rpID, origin } = rpConfig();
  const verification = await verifyRegistrationResponse({
    response: params.response,
    expectedChallenge: params.challengeRow.challenge,
    expectedOrigin: origin,
    expectedRPID: rpID,
  });
  if (!verification.verified || !verification.registrationInfo) return { verified: false };
  const { credential, credentialDeviceType, credentialBackedUp } = verification.registrationInfo;
  return {
    verified: true,
    credentialID: Buffer.from(credential.id).toString("base64url"),
    publicKey: Buffer.from(credential.publicKey).toString("base64url"),
    counter: credential.counter,
    transports: params.response.response?.transports ? JSON.stringify(params.response.response.transports) : null,
    backedUp: credentialBackedUp,
    deviceType: credentialDeviceType,
  };
}

export async function verifyAuthentication(params: {
  challengeRow: any;
  response: any;
  credential: { credentialID: string; publicKey: string; counter: number };
}) {
  const { rpID, origin } = rpConfig();
  const verification = await verifyAuthenticationResponse({
    response: params.response,
    expectedChallenge: params.challengeRow.challenge,
    expectedOrigin: origin,
    expectedRPID: rpID,
    credential: {
      id: params.credential.credentialID,
      publicKey: Buffer.from(params.credential.publicKey, "base64url"),
      counter: params.credential.counter,
      transports: undefined,
    },
  });
  if (!verification.verified) return { verified: false };
  return { verified: true, newCounter: verification.authenticationInfo.newCounter };
}
