# ACMS Android — Credential Manager Removal Report

**Task:** Remove unused, incompatible `expo-credential-manager@0.1.2` dependency and its Expo config plugin.
**Date:** 2026-12-09
**Working directory:** `C:\Users\PC\Desktop\New folder\ACMS-STAGE64.28\android-app`
**Git:** Not a git repository (no `.git`); no branch, no commit performed.

---

## Changed Files

| File | Change |
|------|--------|
| `android-app/package.json` | Removed `"expo-credential-manager": "^0.1.2"` from `dependencies` (was line 37) |
| `android-app/app.json` | Removed `"expo-credential-manager"` string entry from `expo.plugins` array (was line 40) |
| `android-app/package-lock.json` | Updated by `npm install` / `npm ci`; `expo-credential-manager` entry removed (lockfile resolved from `0.1.2` to absent) |

### No other files modified
- `expo-local-authentication@~17.0.0` — untouched (still direct dependency)
- `expo-secure-store@~15.0.0` — untouched (still direct dependency)
- `expo-modules-core@~3.0.30` — untouched (still direct dependency, per instruction)
- All other Expo plugins, dependencies, scripts, and config unchanged
- No source code, Android signing credentials, environment variables, API URLs, Prisma schema, or migrations changed

---

## Dependency Changes

**Removed:**
- `expo-credential-manager` `^0.1.2` (from `package.json` dependencies and `app.json` plugins)

**Retained (per instructions):**
- `expo-modules-core@~3.0.30` — direct dependency remains (Expo Doctor warning is pre-existing; removal deferred)
- `expo-local-authentication@~17.0.0` — provides existing local biometric unlock
- `expo-secure-store@~15.0.0` — provides existing secure token storage

---

## Verification Results

### `npm ci`
**Result:** PASSED — `added 812 packages, and audited 813 packages in 2m`. Lockfile is consistent with `package.json`; `expo-credential-manager` no longer resolves.

### `npx expo-doctor`
**Result:** 17/18 checks passed, 1 failed.

| Check | Result | Notes |
|-------|--------|-------|
| All checks except `expo-modules-core` direct dep | PASSED | Includes dependency, plugin, and config checks |
| `expo-modules-core` should not be installed directly | FAILED | **Pre-existing** — not introduced by this change. Package retained per task instruction. |

No new doctor failures introduced by removing `expo-credential-manager`. The prior `EAS_BUILD_UNKNOWN_GRADLE_ERROR` / `:expo-credential-manager:compileReleaseKotlin` failure mode is eliminated because the package no longer exists in the dependency tree.

### `npm run typecheck` (`tsc --noEmit`)
**Result:** PASSED — 0 TypeScript errors.

### `npm run test:all` (`node --test tests/*.test.cjs`)
**Result:** 208 tests, **207 passed, 1 failed**.

| Test | Result | Notes |
|------|--------|-------|
| All tests except subtest 61 | PASSED | Covers Android build config, auth, API guards, payments, documents, security, etc. |
| Subtest 61: "screens never call fetch/axios or construct API URLs" | **FAILED** | **Pre-existing** — fails on `app/welcome.tsx` hardcoding `https://cdn.islamic.network/quran/audio/128/ar.alafasy/671.mp3` (Quran CDN URL). Unrelated to `expo-credential-manager` removal; existed before this change. |

### Pre-existing vs newly introduced failures

| Failure | Pre-existing? | Introduced by this change? |
|---------|---------------|------------------------------|
| `expo-modules-core` direct dependency (expo-doctor) | Yes | No |
| `app/welcome.tsx` hardcodes URL (test:all subtest 61) | Yes | No |
| `expo-credential-manager` Gradle compile error | Yes (was the build failure) | **Resolved** — package removed |

---

## Remaining Blockers

1. **`expo-modules-core` direct dependency** — Expo Doctor still flags it. Per task instruction, it was NOT removed in this task. It is not the cause of the EAS build failure and does not block the build. Removal is a separate, optional cleanup.

2. **EAS build not yet re-run** — Per task boundaries, no new EAS build was started. With `expo-credential-manager` removed, the `:expo-credential-manager:compileReleaseKotlin` failure should no longer occur, but this must be confirmed by a new `eas build --platform android --profile preview` run (deferred per instructions).

3. **APK install on Samsung Galaxy A14** — Still blocked pending a successful EAS build producing an installable APK.

---

## Conclusion

`expo-credential-manager@0.1.2` has been fully removed from `package.json`, `app.json` (plugin), and `package-lock.json`. It had zero runtime usage; existing biometric auth (`expo-local-authentication`) and secure storage (`expo-secure-store`) are untouched and continue to work. All verification passes except two pre-existing failures unrelated to this change. The EAS Gradle compilation failure caused by this package is resolved, pending a new EAS build to confirm end-to-end.
