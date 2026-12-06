# ACMS - Executive Security Audit Summary

**For:** Embassy management and decision-makers  
**Assessment date:** 2026-12-02  
**Assessment status:** Preliminary, read-only static review

## Management conclusion

**Is ACMS currently demonstrated safe for real citizen use? No.** This assessment does not establish that ACMS is unsafe in every respect; it establishes that security and operational readiness have not been independently demonstrated. The review was static, no production deployment was accessed, and no physical Android, provider-backed OTP, or isolated PostgreSQL acceptance test was run.

The project has meaningful security controls in source code, including database-backed authorization, password hashing, OTP lifecycle controls, opaque mobile sessions, encrypted document/identity storage, upload scanning, and server-side payment checks. The deployed configuration and end-to-end behavior remain unverified.

## Main findings

Six findings were identified: one High-severity authentication-control bypass and five Medium-severity risks:

1. Mobile login does not enforce the Web face-factor policy when `FACE_LOGIN_MODE` is configured as optional or required.
2. Ordinary password change does not revoke existing mobile sessions, although password recovery does.
3. An optional Cloudflare Tunnel configuration uses the mutable image tag `cloudflare/cloudflared:latest`.
4. The full CSP is report-only by default unless `CSP_ENFORCE=1`.
5. Audit-chain tail deletion cannot be detected without an external checkpoint.
6. Face/liveness is heuristic and not certified; static review did not prove a practical spoofing bypass, but operational accuracy is unverified.

No Critical finding was confirmed. The mobile face-factor divergence is a confirmed High-severity authentication-control bypass when the affected configuration is active. This is not a clean bill of health: the review did not test every route or runtime environment.

## What is implemented in source

- Web and Android use a central API/Prisma architecture; Android is not shown accessing the database directly.
- Web sessions use HttpOnly cookies and are checked against the current database user.
- Android mobile sessions use hashed opaque tokens and SecureStore-backed client storage.
- OTP/recovery code paths include hashed codes, expiry, and attempt controls.
- Web and mobile face-factor enforcement differs under configured face-login modes; ordinary password-change session invalidation also differs from password recovery.
- Server-side RBAC includes branch/department and permission scoping.
- Uploaded documents are scanned, encrypted at rest by application code, stored outside the public web root, and protected by ownership/scope checks.
- Payment routes use server-side invoice state and callback/inquiry checks.

These findings describe code/configuration, not deployed operation.

## What remains unverified

- Production TLS/reverse proxy, headers, firewall, CORS, actual secrets custody, and runtime configuration.
- Real OTP/email/SMS/Rubika provider delivery and failure handling.
- Physical Android build signing, SecureStore behavior, camera/liveness performance, and shared-identity acceptance.
- Complete route-by-route authorization/IDOR coverage.
- Database and backup encryption at rest, provider-specific access controls, retention, and restore drills.
- Privacy notice/consent and retention operations.
- Payment gateway registration, callback configuration, and reconciliation.
- External immutable audit-log anchoring and incident response.

## Tests and assurance

A focused unit-only security test subset passed **64/64** (0 failures, 0 skipped). No active probes or production, database, provider, or physical-device tests were performed. Earlier Stage 62 work recorded passing root and mobile suites plus one Android architecture-guard failure; those historical tests are not production security evidence and were not rerun here. The Android failure relates to the protected owner-reverted profile screen’s direct networking and was not modified.

No numerical security score is assigned because the evidence is not sufficient for a defensible score. This report is not a certification or independent penetration-test report.

## Required before operational approval

1. Enforce the configured face-login policy consistently on mobile before issuing sessions.
2. Revoke mobile sessions on ordinary password change and test session lifecycle triggers.
3. Pin deployment images and establish reviewed supply-chain controls.
4. Validate and enforce production CSP.
5. Anchor audit-log heads externally.
6. Obtain independent biometric/liveness assessment and define permissible decision use.
7. Complete route-wide authorization verification.
8. Produce sanitized evidence for TLS, secrets/key custody, OTP provider, databases/backups, privacy operations, and Android acceptance.
9. Conduct an authorized independent penetration test in a disposable environment and retest approved fixes.

No remediation was implemented. The detailed findings are in [`ACMS-SECURITY-AUDIT-EN.md`](./ACMS-SECURITY-AUDIT-EN.md), the risk register in [`ACMS-SECURITY-RISK-REGISTER.md`](./ACMS-SECURITY-RISK-REGISTER.md), and the proposed roadmap in [`ACMS-SECURITY-REMEDIATION-ROADMAP.md`](./ACMS-SECURITY-REMEDIATION-ROADMAP.md).
