import { NextResponse } from "next/server";
import { consumeChallenge, verifyAuthentication } from "@/lib/webauthn/core";
import { db } from "@/lib/db";
import { rateLimitShared } from "@/lib/ratelimit-shared";
import { recordSecurityEvent } from "@/lib/security-events";
import { afterFactors } from "@/lib/login-flow";
import { createSession } from "@/lib/auth";

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null;
  const rl = await rateLimitShared(`webauthn:auth:${ip ?? "unknown"}`, 20, 15 * 60 * 1000);
  if (!rl.ok) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  const body = await req.json().catch(() => null);
  if (!body?.challengeId || !body?.credential) return NextResponse.json({ error: "bad_request" }, { status: 400 });
  const challengeRow = await consumeChallenge(body.challengeId);
  if (!challengeRow || challengeRow.type !== "authentication") {
    await recordSecurityEvent("WEBAUTHN_AUTHENTICATION_FAILED", { req, ip, path: "/api/auth/webauthn/authenticate/finish", detail: "invalid_challenge" });
    return NextResponse.json({ error: "invalid_challenge" }, { status: 409 });
  }
  const credentialId = body.credential?.id;
  const cred = await db.webAuthnCredential.findUnique({ where: { credentialID: credentialId } });
  if (!cred || cred.revokedAt) {
    await recordSecurityEvent("WEBAUTHN_AUTHENTICATION_FAILED", { req, ip, userId: challengeRow.userId, path: "/api/auth/webauthn/authenticate/finish", detail: "unknown_or_revoked_credential" });
    return NextResponse.json({ error: "unknown_credential" }, { status: 401 });
  }
  if (challengeRow.userId && challengeRow.userId !== cred.userId) {
    await recordSecurityEvent("WEBAUTHN_AUTHENTICATION_FAILED", { req, ip, userId: cred.userId, path: "/api/auth/webauthn/authenticate/finish", detail: "account_mismatch" });
    return NextResponse.json({ error: "account_mismatch" }, { status: 403 });
  }
  const result = await verifyAuthentication({ challengeRow, response: body.credential, credential: cred });
  if (!result.verified) {
    await recordSecurityEvent("WEBAUTHN_AUTHENTICATION_FAILED", { req, ip, userId: cred.userId, path: "/api/auth/webauthn/authenticate/finish", detail: "verification_failed" });
    return NextResponse.json({ error: "verification_failed" }, { status: 401 });
  }
  const recheck = await db.webAuthnCredential.findUnique({ where: { id: cred.id }, select: { revokedAt: true } });
  if (recheck?.revokedAt) {
    await recordSecurityEvent("WEBAUTHN_AUTHENTICATION_FAILED", { req, ip, userId: cred.userId, path: "/api/auth/webauthn/authenticate/finish", detail: "credential_revoked_during_auth" });
    return NextResponse.json({ error: "credential_revoked" }, { status: 401 });
  }
  const user = await db.user.findUnique({ where: { id: cred.userId }, select: { id: true, username: true, fullName: true, role: true, departmentId: true } });
  if (!user) return NextResponse.json({ error: "user_not_found" }, { status: 401 });
  const af = await afterFactors(user as any, ip, "PASSKEY", false);
  await recordSecurityEvent("WEBAUTHN_AUTHENTICATION_SUCCEEDED", { req, ip, userId: cred.userId, path: "/api/auth/webauthn/authenticate/finish" });
  // If afterFactors issued session via finishLogin, return its result; otherwise return factor-required status without issuing session.
  return NextResponse.json(af.body, { status: af.code });
}
