import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { removePasskey } from "@/lib/webauthn/lifecycle";
import bcrypt from "bcryptjs";
import { recordSecurityEvent } from "@/lib/security-events";

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = await req.json().catch(() => null);
  if (!body?.credentialId || !body?.password) return NextResponse.json({ error: "bad_request" }, { status: 400 });
  const user = await db.user.findUnique({ where: { id: session.id }, select: { passwordHash: true } });
  if (!user?.passwordHash) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const ok = await bcrypt.compare(String(body.password), user.passwordHash);
  if (!ok) return NextResponse.json({ error: "invalid_password" }, { status: 401 });
  const cred = await db.webAuthnCredential.findUnique({ where: { credentialID: body.credentialId } });
  if (!cred || cred.userId !== session.id) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (cred.revokedAt) return NextResponse.json({ ok: true });
  const allowed = await removePasskey(session.id, body.credentialId);
  if (!allowed) return NextResponse.json({ error: "last_factor_protected" }, { status: 409 });
  await recordSecurityEvent("WEBAUTHN_CREDENTIAL_REMOVED", { userId: session.id, path: "/api/account/webauthn/remove" });
  return NextResponse.json({ ok: true });
}
