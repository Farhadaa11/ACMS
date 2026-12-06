# ACMS Phase 4K — Android Passkey Development Environment Plan

**Status:** READ-ONLY plan. No domains registered, no DNS changed, no tunnels configured, no builds or deployments.

---

## 1. Temporary HTTPS development hostname strategy
Use a dedicated temporary subdomain of an ACMS-controlled domain (e.g., `passkey-dev.<domain>`) only after owner provides the domain. Do not assume availability. Alternatively use a temporary HTTPS tunnel for short-lived testing with documented limitations.

## 2. RP ID and HTTPS origin requirements
RP ID must be the registrable domain serving WebAuthn endpoints over HTTPS. Origin must match `https://<rp-id>`. Android Credential Manager requires HTTPS; HTTP/localhost not usable for Android passkeys.

## 3. Digital Asset Links requirements
- `/.well-known/assetlinks.json` hosted at `https://<rp-id>/.well-known/assetlinks.json`.
- Contains app package `af.gov.acms.mobile` and SHA-256 signing certificate fingerprint(s).
- Relation must include `delegate_permission/common.get_login_creds`.

## 4. Debug vs release signing
Debug and release keystores produce different SHA-256 fingerprints. Register both in assetlinks.json for dev/staging. Production only release fingerprint.

## 5. Environment separation
- Dev: temporary HTTPS domain or tunnel; debug fingerprint.
- Staging: staging domain; release fingerprint.
- Prod: production registrable domain; release fingerprint only.

## 6. Consistency
API base URL, WebAuthn origin, RP ID, and assetlinks host must all derive from the same domain. Mismatch breaks passkey ceremonies.

## 7. Temporary HTTPS tunnel suitability
A tunnel (e.g., ngrok/cloudflare) can provide HTTPS for short dev tests but is not suitable for persistent testing: domain changes between sessions (breaks assetlinks and RP ID), rate limits, no production security guarantees. Use only for ephemeral validation.

## 8. Minimum test environment
- Physical Android device with Google Play Services 23.30+ and Android 9+ (API 28+ recommended).
- Debug build installed via EAS dev build.
- Backend reachable over HTTPS with valid assetlinks.json.
- Test accounts isolated from production.

## 9. Prevent dev credentials in production
- Separate dev/staging/prod databases and secrets.
- Never reuse dev RP ID or signing fingerprints in production.
- Test accounts only in dev/staging; no production data in dev.

## 10. Cleanup and rollback
- Remove temporary domain/tunnel config.
- Revoke test credentials/accounts.
- Remove dev fingerprints from any shared assetlinks.
- Revert env vars to production values before deploy.

## Prerequisites checklist
- [ ] Owner provides production/staging registrable domain.
- [ ] D-03 approved (Android Credential Manager).
- [ ] Expo SDK 54 compatibility verified in dev build.
- [ ] EAS dev build profile configured.
- [ ] Debug and release signing fingerprints obtained.
- [ ] HTTPS hosting for assetlinks.json confirmed.
- [ ] Isolated dev database and test accounts.

## Exact owner approvals required
1. Approve temporary HTTPS dev domain/tunnel usage for Android passkey testing.
2. Approve EAS development build for Android with Credential Manager native module.
3. Approve registration of debug/release signing fingerprints in Digital Asset Links.
4. Confirm production domain and staging domain values.

No implementation, domain registration, DNS, tunnel, build, or deployment performed. Stop and wait for owner approval.
