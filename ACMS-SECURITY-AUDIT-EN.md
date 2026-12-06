# ACMS - Comprehensive Security Audit & Risk Assessment

**Assessment date:** 2026-12-02  
**Assessment type:** Read-only static security review  
**Status:** Preliminary security assessment; not a penetration test, certification, or operational approval

## Executive summary

ACMS contains substantial security controls in source code: database-backed authorization, scoped staff permissions, hashed mobile-session tokens, password hashing, OTP lifecycle controls, encrypted document and identity-field storage, upload scanning, and transaction-backed payment handling. These are code-level observations, not proof that the deployed system is configured or operating as intended.

Six security findings are supported by the reviewed source/configuration: one high-severity authentication-control bypass and five medium-severity risks:

1. When Web face login is configured as optional or required, mobile login does not enforce the same face factor before issuing a session.
2. Ordinary password change does not revoke mobile sessions, while password recovery does.
3. The optional Cloudflare Tunnel Compose file uses a mutable `cloudflare/cloudflared:latest` image tag.
4. The full Content Security Policy (CSP) is report-only by default unless `CSP_ENFORCE=1`.
5. The audit hash chain cannot independently detect deletion of its newest rows without an externally anchored chain head.
6. The face/liveness path is explicitly heuristic and uses client-supplied descriptors and frame/camera evidence; no practical spoofing bypass was proven by this static review.

No Critical finding was confirmed. The mobile face-factor divergence is a confirmed High-severity authentication-control bypass under the affected configuration. This does **not** establish that no other vulnerabilities exist: route-by-route authorization completeness, deployed configuration, real device behavior, provider delivery, and biometric performance were not verified.

**Operational conclusion:** ACMS should not be approved for real citizen use on the basis of this review alone. Deployment readiness remains **NOT VERIFIED** pending a route-wide authorization assessment, verified production configuration and TLS, real provider/device acceptance, independent biometric evaluation, and closure or documented acceptance of the findings in the risk register. No remediation was implemented.

## Scope, method, and evidence labels

The review was read-only and based on source/configuration inspection. No application source, configuration, schema, database records, migrations, or architecture were changed. No production service was accessed. The security-review agent did not execute tests or active security probes.

Evidence labels used throughout:

- **CONFIRMED** - directly supported by code or configuration.
- **OBSERVED - NOT VERIFIED** - an implementation/configuration is present, but runtime behavior or exploitability was not established.
- **NOT VERIFIED** - evidence requires unavailable deployment access, credentials, hardware, runtime logs, or an isolated integration environment.

The term “finding” does not imply a demonstrated exploit. Exploitability is described separately and conservatively.

## Architecture and trust boundaries

```text
Citizen Web browser ─┐
                     ├──> Next.js web/API ──> Prisma ──> PostgreSQL (production)
Expo Android client ─┘                         └───────> SQLite (development/test)

Optional deployment components:
Next.js container <── internal Docker network ──> PostgreSQL / ClamAV
Cloudflare Tunnel Compose service (optional; deployment use not verified)
```

- **CONFIRMED:** The project is a Next.js application with API routes and Prisma-backed persistence. Production Compose configuration declares PostgreSQL and an internal application/database network. See `package.json`, `compose.yaml`, and the Prisma schemas.
- **CONFIRMED:** Android is an Expo client; it uses server APIs rather than direct database access. Production API origins require HTTPS; development allows local loopback origins only. See [`android-app/src/lib/api/origin.ts`](./android-app/src/lib/api/origin.ts#L1-L17).
- **CONFIRMED:** Production container configuration runs the application as the `node` user and binds its application listener to loopback within the container topology. See [`Dockerfile`](./Dockerfile#L72-L94) and [`compose.yaml`](./compose.yaml#L80-L97).
- **NOT VERIFIED:** Whether production actually uses these Compose settings, how an external reverse proxy terminates TLS, and what firewall, Cloudflare, host, or container-runtime settings are active.

## Authentication, registration, and session security

### Web

- **CONFIRMED:** Web sessions are signed HS256 JWT cookies with an eight-hour lifetime. Cookies are HttpOnly, SameSite=Lax, and Secure in production. The current database user and `sessionVersion` are checked rather than treating JWT role claims as authoritative. See [`lib/auth.ts`](./lib/auth.ts#L9-L87).
- **CONFIRMED:** Passwords are hashed with bcrypt cost 12. Login code includes account lockout, IP/account rate limiting, dummy bcrypt work for unknown users, and an OTP step when required. See [`app/api/auth/register/route.ts`](./app/api/auth/register/route.ts#L41) and [`app/api/auth/login/route.ts`](./app/api/auth/login/route.ts#L1-L35).
- **CONFIRMED:** Password recovery uses verified contact information, a limited-attempt short-lived OTP, and a short-lived reset token. Reset increments the web session version and revokes mobile sessions atomically. See [`app/api/auth/password-recovery/start/route.ts`](./app/api/auth/password-recovery/start/route.ts#L12-L44), [`app/api/auth/password-recovery/verify/route.ts`](./app/api/auth/password-recovery/verify/route.ts#L12-L28), and [`app/api/auth/password-recovery/reset/route.ts`](./app/api/auth/password-recovery/reset/route.ts#L12-L38).
- **NOT VERIFIED:** Production `AUTH_SECRET` entropy, custody, rotation, and compromise response. Secret values were not inspected or recorded.

### Android/mobile

- **CONFIRMED:** Mobile sessions use opaque access and refresh tokens. The server stores HMAC-SHA256 token hashes and enforces session-family, idle, and absolute expiry controls. Reuse of a refresh token beyond the grace period revokes the family. See [`lib/mobile/session-core.ts`](./lib/mobile/session-core.ts#L24-L96).
- **CONFIRMED:** The Android app stores tokens using Expo SecureStore with `WHEN_UNLOCKED_THIS_DEVICE_ONLY` and validates token pairs before persistence. See [`android-app/src/lib/auth/tokenStore.ts`](./android-app/src/lib/auth/tokenStore.ts#L1-L26).
- **CONFIRMED:** Mobile sessions are citizen-only and device ownership is checked. Staff routes reject mobile bearer sessions. See [`lib/mobile/login-core.ts`](./lib/mobile/login-core.ts#L88-L105), [`lib/mobile/deps.ts`](./lib/mobile/deps.ts#L65-L90), and [`lib/guard.ts`](./lib/guard.ts#L1-L16).
- **CONFIRMED:** Web applies `FACE_LOGIN_MODE` and requires the face flow in optional/required modes when applicable; mobile login can mint a session without calling the same face policy/challenge. This permits mobile to bypass a factor enforced by Web when either mode is configured. See [`lib/login-flow.ts`](./lib/login-flow.ts#L11-L49), [`lib/mobile/deps.ts`](./lib/mobile/deps.ts#L55-L77), and [`lib/mobile/login-core.ts`](./lib/mobile/login-core.ts#L66-L98).
- **CONFIRMED:** Password recovery revokes mobile sessions, but ordinary password change only increments the Web `sessionVersion`. Mobile access/refresh checks do not compare that version, so an already valid mobile session can remain usable until its normal expiry/revocation. See [`app/api/account/password/route.ts`](./app/api/account/password/route.ts#L5-L6), [`lib/mobile/deps.ts`](./lib/mobile/deps.ts#L85-L101), [`lib/mobile/session-core.ts`](./lib/mobile/session-core.ts#L74-L95), and [`app/api/auth/password-recovery/reset/route.ts`](./app/api/auth/password-recovery/reset/route.ts#L27-L29).
- **NOT VERIFIED:** SecureStore behavior on physical devices, OS backup behavior, rooted-device policy, app signing, device revocation in a deployed build, or session invalidation under every account/security-policy change.

### Registration and OTP

- **CONFIRMED:** Registration validates profile data, a 3x4 photo, descriptors, a live challenge, and biometric consent. See [`app/api/auth/register/route.ts`](./app/api/auth/register/route.ts#L12-L50).
- **CONFIRMED:** OTP codes are stored as purpose-separated HMAC hashes, not plaintext codes. Recovery limits attempts and lifetime. See [`lib/otp-login.ts`](./lib/otp-login.ts#L20-L50) and [`lib/password-recovery-core.ts`](./lib/password-recovery-core.ts#L1-L25).
- **NOT VERIFIED:** Actual provider delivery, provider availability, production credentials, delivery observability, and real-device OTP acceptance. Provider configuration and delivery logs were not available.

## Face, liveness, and voice

- **CONFIRMED:** The face flow uses server-side stage plans and compare-and-swap/busy/expiry controls. Face data and descriptors are encrypted in the relevant persistence model. See [`lib/face/challenge-session.ts`](./lib/face/challenge-session.ts#L9-L20) and [`prisma/schema.prisma`](./prisma/schema.prisma#L740-L805).
- **OBSERVED - NOT VERIFIED:** The anti-spoofing implementation labels itself `heuristic_antispoofing_not_certified`. It accepts client-supplied descriptors, frame metrics, camera metadata, and prompt timing, while applying server-side sequencing and matching checks. Static evidence does not establish a successful replay or synthetic-camera bypass. See [`lib/face/anti-spoofing.ts`](./lib/face/anti-spoofing.ts#L1-L4) and [`lib/face/challenge-session.ts`](./lib/face/challenge-session.ts#L30-L34).
- **CONFIRMED:** Raw face frames and voice/video are not represented as persisted biometric evidence in the reviewed model. Face evidence retention and consent configuration require deployment/policy verification.
- **NOT VERIFIED / NOT IMPLEMENTED AS PROVEN:** No operational speaker-identity or voice-biometric authentication was established. Speech recognition, fields, or hashes alone are not evidence of voice authentication.
- **NOT VERIFIED:** Liveness false-accept/false-reject rates, independent anti-spoofing performance, camera attestation, production consent comprehension, and human-review operations. Face matching/liveness is not definitive legal identity verification.

## API authorization and RBAC

- **CONFIRMED:** Authorization is based on the database-loaded user role and scoped permissions rather than trusting client-supplied role claims. Branch/department scope and payment/review gates are used for sensitive case/document access. See [`lib/guard.ts`](./lib/guard.ts#L1-L16) and [`lib/access.ts`](./lib/access.ts#L5-L33).
- **CONFIRMED:** Role assignment blocks self-change, SUPER_ADMIN changes, and unauthorized role creation. See [`app/api/admin/user-access/route.ts`](./app/api/admin/user-access/route.ts#L5-L25).
- **CONFIRMED:** Staff permissions distinguish IT/support from case/financial operations; temporary passwords block administrative access until changed. See [`lib/rbac-core.ts`](./lib/rbac-core.ts#L43-L119) and [`lib/guard.ts`](./lib/guard.ts#L8-L16).
- **NOT VERIFIED:** Authorization completeness for every API route, every object identifier, and every staff workflow. A complete route inventory cross-matched with `requirePerm`, ownership checks, and scoped access is still required.
- **NOT VERIFIED:** CSRF, XSS, SSRF, mass-assignment, parameter-tampering, and error-disclosure resistance across every route. Existing focused tests do not substitute for route-by-route verification.
- **OBSERVED - NOT VERIFIED:** An OpenAPI document exists at `docs/openapi.yaml`; complete API coverage, currentness, and public versioning are not established by this review.

## Documents and citizen data

- **CONFIRMED:** Upload handling applies size/type checks, image re-encoding where supported, and ClamAV scanning; production fails closed when antivirus is unavailable. See [`lib/upload-guard.ts`](./lib/upload-guard.ts#L1-L31) and [`lib/docs.ts`](./lib/docs.ts#L16-L27).
- **CONFIRMED:** Document files are AES-256-GCM encrypted on disk outside the public directory and use restrictive file mode. Access is ownership/scope checked and sensitive review actions require permissions. See [`lib/docs.ts`](./lib/docs.ts#L1-L40) and [`app/api/documents/[id]/route.ts`](./app/api/documents/[id]/route.ts#L5-L23).
- **CONFIRMED:** Temporary IT/support access has a written reason, two-party approval, expiry, view limits, and audit checks. See [`lib/doc-access-core.ts`](./lib/doc-access-core.ts#L32-L95).
- **NOT VERIFIED:** Real filesystem permissions, backup copies, deletion propagation, retention-job operation, malware-scanner deployment, and Android-uploaded document availability through authorized Web access.
- **NOT VERIFIED:** Privacy notice alignment, data minimization, retention periods, citizen correction/deletion workflow, and legal basis/consent records.

## Database and encryption

- **CONFIRMED:** Identity fields use AES-256-GCM with separate encryption and blind-index keys; key IDs/rotation support exists. See [`lib/field-crypto.ts`](./lib/field-crypto.ts#L1-L47).
- **CONFIRMED:** Backup code uses a dedicated encrypted format and restore refuses an existing target. See [`lib/backup-core.ts`](./lib/backup-core.ts) and [`lib/backup-restore.ts`](./lib/backup-restore.ts#L1-L25).
- **CONFIRMED:** Production Compose config requires a PostgreSQL SSL mode. See [`compose.yaml`](./compose.yaml#L46-L47).
- **NOT VERIFIED:** SQLite whole-file encryption. [`prisma/schema.prisma`](./prisma/schema.prisma#L4-L8) selects SQLite but does not establish SQLCipher or equivalent database-file encryption. Some fields are selectively encrypted in application code; legacy identity values may remain plaintext until migrated ([`prisma/schema.prisma`](./prisma/schema.prisma#L270)).
- **NOT VERIFIED:** PostgreSQL storage encryption at rest. [`prisma/schema.postgres.prisma`](./prisma/schema.postgres.prisma#L5-L9) selects PostgreSQL; `sslmode=require` in [`compose.yaml`](./compose.yaml#L17-L17) is connection transport configuration, not evidence of encrypted database volumes.
- **NOT VERIFIED:** Database privilege separation, production key custody, key rotation execution, backup encryption in deployed storage, restore drills, and secure deletion. Application field encryption is not proof that every database field or database file is encrypted.
- **NOT VERIFIED:** The deployed database provider and actual production database target. Do not infer PostgreSQL/SQLite operational status from schema files alone.

## Payments, notifications, and external services

- **CONFIRMED:** Payment amounts are sourced from server-side invoice state; callback handling uses adapter authenticity, server inquiry, amount consistency, and transaction uniqueness. Payment state changes and audit append use database transactions/constraints. See [`app/api/pay/route.ts`](./app/api/pay/route.ts#L29-L70), [`app/api/pay/callback/route.ts`](./app/api/pay/callback/route.ts#L18-L54), and [`lib/payment-core.ts`](./lib/payment-core.ts#L20-L99).
- **NOT VERIFIED:** Real gateway adapter registration, callback signing key, HTTPS callback endpoint, duplicate/failed-payment operations, and financial reconciliation.
- **CONFIRMED:** Notification providers fail closed when credentials are absent; email OTP uses HTTPS and server-side bearer credentials. Partner HTTP integration requires HTTPS and HMAC-signed responses. See [`lib/notifications/provider.ts`](./lib/notifications/provider.ts#L1-L15), [`lib/notifications/email-otp.ts`](./lib/notifications/email-otp.ts#L1-L14), and [`lib/partners/http-adapter.ts`](./lib/partners/http-adapter.ts#L1-L38).
- **NOT VERIFIED:** Production email/SMS/Rubika/push credentials, delivery, retries, recipient exposure, DKIM/SPF/DMARC, webhook endpoints, and provider allowlists. No credential values are included in this report.

## Infrastructure and deployment

- **CONFIRMED:** The optional Cloudflare Tunnel Compose service uses the mutable image tag `cloudflare/cloudflared:latest`. This is a supply-chain integrity risk if that deployment file is used. See [`compose.cloudflare.yaml`](./compose.cloudflare.yaml#L4-L7).
- **CONFIRMED CONFIGURATION / DEPLOYMENT NOT VERIFIED:** The full CSP is report-only unless `CSP_ENFORCE=1`; middleware reads this setting and defaults enforcement off. A subset of directives is always enforced. Report-only CSP does not block a script that would otherwise execute. Exploitability requires a separate injection weakness and was not demonstrated. See [`lib/csp-core.ts`](./lib/csp-core.ts#L32-L54) and [`middleware.ts`](./middleware.ts#L18-L23).
- **CONFIRMED:** The project provides environment validation and production Compose settings. **NOT VERIFIED:** Actual runtime environment, secrets manager, reverse proxy, TLS certificates, CORS allowlist, HSTS, firewall, debug mode, CI/CD protections, deployed images, backup storage, alerting, and incident-response monitoring.
- **NOT VERIFIED:** Dependency vulnerability status for the deployed lockfiles/images; no vulnerability database scan was run in this read-only audit.

## Audit-log integrity

- **CONFIRMED:** Audit entries are hash-linked and verification checks the rows present in the database. The source documents that deletion of the newest tail cannot be detected without an external anchor. A database operator or attacker with database-level access could remove tail rows while leaving the remaining chain internally consistent; this is a forensic integrity weakness, not an unauthenticated application exploit. See [`lib/audit-chain.ts`](./lib/audit-chain.ts#L2-L3) and [`lib/audit-chain.ts`](./lib/audit-chain.ts#L20-L63).
- **NOT VERIFIED:** External SIEM/WORM anchoring, deployed log retention, privileged log access, alerting, and immutable backup behavior.

## Security tests and runtime verification

### Tests executed for this security audit

The following unit-only security-focused subset was executed against the local workspace. It did not use a production service, external provider, Android device, or persistent database:

```powershell
npx --no-install tsx --test tests\rbac.test.ts tests\security.test.ts tests\csp-core.test.ts tests\security-headers.test.ts tests\password-recovery-core.test.ts tests\mobile-bearer-session-bridge.test.mjs tests\ssrf-core.test.ts tests\totp.test.ts tests\mfa-wiring.test.ts tests\upload-sanitize.test.ts
```

**Result:** 64 passed, 0 failed, 0 skipped; exit code 0. These are unit-level checks, not proof of deployed security or successful end-to-end authentication.

No active probes, database mutations, production testing, provider delivery tests, or device tests were performed. The full root `npm test` command was not rerun because it includes integration/database tests and no isolated disposable database was authorized for this security review.

### Previously recorded Phase 1 test results (not rerun for this security audit)

| Command | Recorded result | Test type and limitation |
|---|---:|---|
| `npm test` | 997 passed, 0 failed, 1 skipped (998 total) | Prior broad root suite; passing unit/integration tests do not establish production security. |
| `npm --prefix .\\android-app run test:all` | 205 passed, 1 failed (206 total) | Prior Android suite; failure is the architecture guard rejecting direct networking in the protected, owner-reverted profile screen. |
| `npm run test:mobile:backend` | 26 passed | Prior staged mobile-backend tests; not proof of actual provider delivery or production route behavior. |
| `npx --no-install tsc --noEmit` | Exit success | Prior type check only. |
| `npm --prefix .\\android-app run typecheck` | Exit success | Prior type check only. |

These are historical results from the earlier Stage 62/Phase 1 work, not new results from this security audit. The protected profile screen was not changed. The seeded-user SQLite test recorded elsewhere is not real-registration evidence.

### Not run / requires additional evidence

- Real Android device, signed build, SecureStore behavior, camera/liveness, and cross-client document acceptance.
- Real OTP/provider delivery and consumption.
- PostgreSQL integration/acceptance against an explicitly disposable isolated instance.
- Production TLS/CSP/header configuration, deployed container/image inspection, and firewall/reverse-proxy validation.
- Penetration testing, exploit reproduction, liveness performance testing, and independent biometric assessment.

## Security scoring

No numerical score is assigned. Static code evidence alone does not provide a defensible overall score or operational certification.

| Area | Assessment |
|---|---|
| Authentication | Controls observed in source; production policy and full session invalidation behavior NOT VERIFIED. |
| Authorization | Scoped RBAC controls observed; route-wide completeness NOT VERIFIED. |
| Biometric security | Heuristic implementation observed; independent effectiveness NOT VERIFIED. |
| API security | Focused controls observed; complete API review/testing NOT VERIFIED. |
| Database security | Field encryption and PostgreSQL SSL configuration observed; at-rest/deployment controls NOT VERIFIED. |
| Encryption | AES-GCM code observed; key custody/rotation in production NOT VERIFIED. |
| Document security | Encrypted storage/access controls observed; deployed storage/retention/cross-client behavior NOT VERIFIED. |
| Administrative security | Role boundaries observed; production role inventory/MFA/audit activity NOT VERIFIED. |
| Android security | HTTPS origin and SecureStore code observed; signed physical-device behavior NOT VERIFIED. |
| Web security | Session/CSP code observed; deployed headers/TLS and runtime behavior NOT VERIFIED. |
| Privacy | Data flows partly visible in code; policy, necessity, retention, and consent operations NOT VERIFIED. |
| Monitoring/incident response | Audit-chain implementation observed; external immutable anchoring and operational response NOT VERIFIED. |

## Prioritized conclusion

1. Enforce the configured face-login policy consistently in mobile before minting a session.
2. Revoke mobile sessions during ordinary password changes, and verify all session invalidation triggers.
3. Pin externally sourced deployment images and define a reviewed update process.
4. Validate CSP nonce behavior and enforce the full policy in production.
5. Add external immutable audit-head checkpoints.
6. Treat heuristic face/liveness output as non-definitive until independently evaluated; do not use it as sole legal identity proof.
7. Complete route-by-route authorization verification.
8. Obtain sanitized deployment, provider, database, mobile-build, and privacy evidence before operational approval.

No remediation was made. Await explicit owner approval before changing any project code or deployment configuration.
