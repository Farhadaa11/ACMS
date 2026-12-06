import { NextResponse } from "next/server";
import { generateChallenge, storeChallenge, rpConfig } from "@/lib/webauthn/core";
import { db } from "@/lib/db";
import { rateLimitShared } from "@/lib/ratelimit-shared";
import { recordSecurityEvent } from "@/lib/security-events";

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null;
  const rl = await rateLimitShared(`webauthn:challenge:${ip ?? "unknown"}`, 30, 15 * 60 * 1000);
  if (!rl.ok) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  const body = await req.json().catch(() => null);
  const username = body?.username ? String(body.username) : null;
  let userId: string | null = null;
  if (username) {
    const u = await db.user.findUnique({ where: { username } });
    userId = u?.id ?? null;
    const rl2 = await rateLimitShared(`webauthn:auth:${ip ?? "unknown"}:${userId ?? username}`, 10, 15 * 60 * 1000);
    if (!rl2.ok) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }
  const rl3 = await rateLimitShared(`webauthn:auth:${ip ?? "unknown"}`, 20, 15 * 60 * 1000);
  if (!rl3.ok) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  const challenge = generateChallenge();
  const row = await storeChallenge({ userId, type: "authentication", challenge, ipAddress: ip });
  const { rpID } = rpConfig();
  return NextResponse.json({
    challengeId: row.id,
    options: {
      challenge,
      rpId: rpID,
      timeout: 180000,
      userVerification: "preferred",
    },
  });
}
