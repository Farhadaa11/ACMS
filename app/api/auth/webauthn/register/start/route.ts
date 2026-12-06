import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { generateChallenge, storeChallenge, rpConfig } from "@/lib/webauthn/core";
import { rateLimitShared } from "@/lib/ratelimit-shared";
import { recordSecurityEvent } from "@/lib/security-events";

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null;
  const rl = await rateLimitShared(`webauthn:reg:${ip ?? "unknown"}`, 5, 15 * 60 * 1000);
  if (!rl.ok) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  const rl2 = await rateLimitShared(`webauthn:reg:user:${session.id}`, 3, 15 * 60 * 1000);
  if (!rl2.ok) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  const challenge = generateChallenge();
  const row = await storeChallenge({ userId: session.id, type: "registration", challenge, ipAddress: ip });
  await recordSecurityEvent("WEBAUTHN_REGISTRATION_STARTED", { req, ip, userId: session.id, path: "/api/auth/webauthn/register/start" });
  const { rpID, rpName } = rpConfig();
  return NextResponse.json({
    challengeId: row.id,
    options: {
      challenge,
      rp: { name: rpName, id: rpID },
      user: { id: session.id, name: session.username, displayName: session.username },
      pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
      timeout: 180000,
      attestation: "none",
      authenticatorSelection: { userVerification: "preferred" },
    },
  });
}
