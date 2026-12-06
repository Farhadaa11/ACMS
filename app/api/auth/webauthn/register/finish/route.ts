import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { consumeChallenge, verifyRegistration } from "@/lib/webauthn/core";
import { db } from "@/lib/db";
import { rateLimitShared } from "@/lib/ratelimit-shared";
import { recordSecurityEvent } from "@/lib/security-events";

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null;
  const rl = await rateLimitShared(`webauthn:reg:${ip ?? "unknown"}`, 5, 15 * 60 * 1000);
  if (!rl.ok) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  const body = await req.json().catch(() => null);
  if (!body?.challengeId || !body?.credential) return NextResponse.json({ error: "bad_request" }, { status: 400 });
  const challengeRow = await consumeChallenge(body.challengeId);
  if (!challengeRow || challengeRow.userId !== session.id || challengeRow.type !== "registration") {
    await recordSecurityEvent("WEBAUTHN_AUTHENTICATION_FAILED", { req, ip, userId: session.id, path: "/api/auth/webauthn/register/finish", detail: "invalid_challenge" });
    return NextResponse.json({ error: "invalid_challenge" }, { status: 409 });
  }
  const result = await verifyRegistration({ challengeRow, response: body.credential, userId: session.id });
  if (!result.verified) {
    await recordSecurityEvent("WEBAUTHN_AUTHENTICATION_FAILED", { req, ip, userId: session.id, path: "/api/auth/webauthn/register/finish", detail: "verification_failed" });
    return NextResponse.json({ error: "verification_failed" }, { status: 401 });
  }
  const exists = await db.webAuthnCredential.findUnique({ where: { credentialID: result.credentialID! } });
  if (exists) {
    await recordSecurityEvent("WEBAUTHN_AUTHENTICATION_FAILED", { req, ip, userId: session.id, path: "/api/auth/webauthn/register/finish", detail: "duplicate_credential" });
    return NextResponse.json({ error: "duplicate_credential" }, { status: 409 });
  }
  await db.webAuthnCredential.create({
    data: {
      userId: session.id,
      credentialID: result.credentialID!,
      publicKey: result.publicKey!,
      counter: result.counter!,
      transports: result.transports,
      backedUp: result.backedUp!,
    },
  });
  await recordSecurityEvent("WEBAUTHN_REGISTERED", { req, ip, userId: session.id, path: "/api/auth/webauthn/register/finish" });
  return NextResponse.json({ ok: true });
}
