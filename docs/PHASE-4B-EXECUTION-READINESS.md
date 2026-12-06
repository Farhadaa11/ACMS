# ACMS Phase 4B — Execution Readiness Report

**Status:** READ-ONLY. No decision is marked approved without an explicit owner statement. No implementation performed.  
**Scope:** Design-only review. No source, schema, package, env, native, or infra changes.

---

## 1. Decision Status Matrix (All 10)

| ID | Decision | Status |
|----|----------|--------|
| D-01 | WebAuthn server library (`@simplewebauthn/server` vs `node:crypto`) | OWNER DECISION REQUIRED |
| D-02 | WebAuthn client library (`@simplewebauthn/browser` vs minimal bundle) | OWNER DECISION REQUIRED |
| D-03 | Android Credential Manager (`expo-credential-manager` vs defer) | OWNER DECISION REQUIRED / TECHNICALLY BLOCKED (compat unverified) / DEFERRABLE |
| D-04 | Prisma schema migration (2 new models) | OWNER DECISION REQUIRED |
| D-05 | Environment variables (`WEBAUTHN_RP_ID`, `_NAME`, `_ORIGIN`) | OWNER DECISION REQUIRED / TECHNICALLY BLOCKED (production RP ID unknown) |
| D-06 | Passkey MFA interaction (alongside vs replace) | OWNER DECISION REQUIRED |
| D-07 | Face policy interaction (face still required vs replace) | OWNER DECISION REQUIRED |
| D-08 | Last-factor protection (block vs warn) | OWNER DECISION REQUIRED |
| D-09 | Password recovery & passkeys (flag vs invalidate) | OWNER DECISION REQUIRED / TECHNICALLY BLOCKED (residual risk unaccepted) |
| D-10 | Challenge TTL (5min vs 1-3min) | OWNER DECISION REQUIRED |

No decision is APPROVED. None have explicit owner statements.

---

## 2. Unresolved Decisions — Technical Conclusions

### D-03: Expo SDK 54 Compatibility
- **Conclusion:** `expo-credential-manager` (peer deps `expo >=50`, `expo-modules-core >=1.11`, `react >=18`) is *permitted* by its declared range against Expo SDK 54 / RN 0.81.5, and comparable modules (Clerk passkeys, `@lobehub/expo-better-auth-passkey`) confirm passkey support on SDK 54. However, runtime verification against this project's New Architecture (`newArchEnabled: true`) and build pipeline is unproven.
- **Remaining uncertainty:** Actual autolinking/build success; minimum Android API and Google Play Services version for passkey provider; emulator/device behavior.
- **Blocks:** Android development and Android production release. Does NOT block Web development.

### D-05: Production RP ID and Origin
- **Conclusion:** Per-environment RP ID derived from `APP_URL` is the correct strategy (`localhost` dev, staging domain staging, registrable domain prod). No production domain exists in repo (`.env.example` uses `SET_REAL_DOMAIN` placeholder). RP ID change later invalidates all existing passkeys.
- **Remaining uncertainty:** Actual production registrable domain; whether hosting serves `/.well-known/assetlinks.json` for Android association.
- **Blocks:** Production release (Web + Android). Does NOT block dev/staging Web development using `localhost`.

### D-09: G7 Residual Risk
- **Conclusion:** Password recovery resets password, revokes mobile sessions, bumps `sessionVersion`, but does not touch passkeys. Attacker who registered a passkey before compromise retains access (G7). Recommended mitigation: leave passkeys valid but flag for re-verification/step-up, with security events and owner notification.
- **Remaining uncertainty:** Whether owner accepts the residual risk window or requires full invalidation; whether step-up UX will be correctly implemented before release.
- **Blocks:** Credential lifecycle phase (P-9) and production release. Does NOT block Web passkey core implementation.

---

## 3. Smallest Safe Implementation Scope (No Approvals Needed)

Nothing requiring package installation, DB migration, native Android changes, production RP ID, production secrets, or infrastructure may begin. The only safe work is **documentation and design refinement** (already complete in Phases P-0 scope). No code, schema, package, or config changes are permitted.

---

## 4. Classification of Work

- **Architecture/design work:** Complete (Phase 4B docs). No further design needed.
- **Development-only implementation:** Blocked on D-01, D-02, D-04, D-05 (dev values) approvals. Once D-01/D-02/D-04/D-05 (dev) approved, Web core library + routes can proceed in dev with `localhost` RP ID, no production secrets.
- **Production-ready functionality:** Blocked on all approvals + D-03 compat verification + D-05 production domain + D-09 risk acceptance + staging validation.

---

## 5. Exact Owner Approvals Still Required

1. D-01: "I approve installing `@simplewebauthn/server` as the server-side WebAuthn verification library for ACMS."
2. D-02: "I approve installing `@simplewebauthn/browser` as the browser-side WebAuthn client library for ACMS."
3. D-03: "I approve adding Android passkey support via an Expo Credential Manager module after verifying compatibility with Expo SDK 54 and React Native 0.81.5, including all required native and Digital Asset Links changes."
4. D-04: "I approve adding `WebAuthnCredential` and `WebAuthnChallenge` Prisma models and running the migration with a verified backup and tested rollback."
5. D-05: "I approve adding `WEBAUTHN_RP_ID`, `WEBAUTHN_RP_NAME`, and `WEBAUTHN_ORIGIN` environment variables, with production RP ID set to the registrable domain (to be provided)."
6. D-06: "I approve that passkey sits alongside MFA and does not satisfy `mfaRequirement` for staff accounts."
7. D-07: "I approve that WebAuthn does not satisfy `FACE_LOGIN_MODE` and face verification remains required per existing policy."
8. D-08: "I approve blocking removal of a passkey when it would leave the user with zero authentication factors."
9. D-09: "I accept the residual risk that passkeys remain valid after password recovery with re-verification/step-up flagging (G7), and I do not require full passkey invalidation." (or full invalidation alternative)
10. D-10: "I approve a 5-minute WebAuthn challenge TTL aligned with `FACE_TTL_MS`."

---

## 6. Recommended Next Phase

**None can begin.** All implementation phases (P-1 through P-10) are gated on owner approvals. The next permissible action is owner review and approval of D-01, D-02, D-04, and D-05 (dev values) to unblock Gate G-1/G-3 for Web passkey core library and routes in development only. Until then, stop and wait.

No source code, schema, package, environment, or infrastructure was changed. Stop and wait for explicit owner approval.
