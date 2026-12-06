# ACMS Phase 4L — Android Passkey Execution Readiness

**Status:** READ-ONLY review. No implementation, package installation, native changes, signing keys, DNS, tunnels, builds or deployment.

---

## Prerequisite status

| Prerequisite | Status |
|--------------|--------|
| Expo SDK 54 / RN 0.81.5 stack | VERIFIED |
| Android package ID `af.gov.acms.mobile` | VERIFIED |
| Existing WebAuthn server (dev, localhost) | VERIFIED |
| Real HTTPS domain for RP ID | OWNER_INPUT_REQUIRED |
| Debug/release signing fingerprints | OWNER_INPUT_REQUIRED |
| Digital Asset Links hosting | OWNER_INPUT_REQUIRED |
| EAS dev build profile | VERIFIED (profile exists) |
| Credential Manager compat (dev build) | BLOCKED (unverified) |
| Browser/integration test coverage (Web) | PARTIALLY (gaps documented) |
| Android native module approval (D-03) | OWNER_INPUT_REQUIRED |
| Temporary dev HTTPS domain/tunnel approval | OWNER_INPUT_REQUIRED |

## Exact owner decisions required before D-03
1. Approve Android Passkey support via Credential Manager module (D-03).
2. Confirm Expo SDK 54 compatibility verification in dev build.
3. Provide staging/production registrable domain and HTTPS hosting.
4. Approve debug/release signing fingerprints in Digital Asset Links.
5. Approve EAS development build for Android.
6. Approve temporary HTTPS dev environment (domain or tunnel) with isolation plan.

## Security risks of temporary tunnels
- Ephemeral domains break RP ID/assetlinks between sessions.
- Rate limits and no production-grade availability.
- Must use isolated dev accounts/DB only.

## Web Passkey gaps (not fully verified)
- Route-handler tests absent.
- Browser integration blocked (no framework).
- Concurrency not load-tested.

---

## Recommendation

`CONDITIONALLY_READY`

Android Passkey execution is conditionally ready pending owner-supplied domain, signing fingerprints, and D-03 approval. Web Passkey verification gaps remain documented and do not block Android compatibility assessment but must be closed before production.
