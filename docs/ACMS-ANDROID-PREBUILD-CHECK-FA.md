# ACMS Android — Pre-Build Check Report

**Date:** 2026-12-09
**Working directory:** `C:\Users\PC\Desktop\New folder\ACMS-STAGE64.28\android-app`
**Scope:** Read-only. No files edited, no packages installed, no build started, no deploy/commit/push.

---

## 1. Credential Manager Removal — Confirmed Complete

`expo-credential-manager` has been fully removed from the Android project:

| Location | Status |
|----------|--------|
| `android-app/package.json` | Removed (was `^0.1.2` at line 37) |
| `android-app/app.json` | Removed from `expo.plugins` array (was line 40) |
| `android-app/package-lock.json` | Entry removed; `npm ci` verified consistent |
| Runtime source (`app/`, `src/`) | Zero references — no imports or API calls |

Verification: grep across all `.json`, `.ts`, `.tsx`, `.js`, `.jsx` files under `android-app/` returns **no matches** for `expo-credential-manager`. The only remaining matches are historical references inside `docs/` report files.

Protected dependencies retained untouched: `expo-local-authentication@~17.0.0`, `expo-secure-store@~15.0.0`, `expo-modules-core@~3.0.30`.

---

## 2. Failing Test from `npm run test:all`

**Test file:** `android-app/tests/architecture-guard.test.cjs`

**Test name:** `"screens never call fetch/axios or construct API URLs"` (line 7)

**Exact assertion (line 8):**
```js
assert.doesNotMatch(s, /https?:\/\/(?!www\.w3\.org)/, `${rel(f)} hardcodes a URL`);
```

**Failing file:** `app/welcome.tsx`

**Exact failure:** `app/welcome.tsx:21` hardcodes a URL:
```js
const quranPlayer = useAudioPlayer({ uri: 'https://cdn.islamic.network/quran/audio/128/ar.alafasy/671.mp3' });
```

**Error:** `AssertionError [ERR_ASSERTION]: app/welcome.tsx hardcodes a URL`

**Demonstrably unrelated to credential-manager removal:** **Yes.** The failure is caused by a hardcoded Quran CDN URL in the welcome screen, completely independent of `expo-credential-manager`. This test failed before the removal (documented as pre-existing in `docs/ACMS-ANDROID-CREDENTIAL-MANAGER-REMOVAL-REPORT-FA.md`) and is not affected by removing the dependency.

**Test:all summary:** 208 tests, 207 passed, 1 failed (this pre-existing failure only).

---

## 3. EAS Configuration — `preview` Profile

**File:** `android-app/eas.json`

The `preview` build profile (lines 17-25):

```json
"preview": {
  "distribution": "internal",
  "android": {
    "buildType": "apk"
  },
  "ios": {
    "simulator": false
  }
}
```

- **Profile:** `preview`
- **Distribution:** internal
- **Android output:** APK (`buildType: apk`)
- **iOS:** no simulator

The build command is `eas build --platform android --profile preview --non-interactive`, exposed as `npm run build:android:preview`.

---

## 4. `EXPO_PUBLIC_ACMS_API_URL` Configuration

**Locally configured:** **No.**

- No `.env` files exist anywhere under `android-app/` (checked `.env`, `.env.example`, `.env.local` — none present).
- Workspace-root `.env` (`C:\Users\PC\Desktop\New folder\ACMS-STAGE64.28\.env`) does **not** contain `EXPO_PUBLIC_ACMS_API_URL`.
- Workspace-root `.env.local` (`C:\Users\PC\Desktop\New folder\ACMS-STAGE64.28\.env.local`) does **not** contain `EXPO_PUBLIC_ACMS_API_URL`.

**EAS server-side configuration:** Cannot be verified read-only without running `eas env:list --environment preview`, which requires EAS authentication and was not performed. Per `android-app/README.md:54-55`, EAS cloud build env vars must be set via:

```
eas env:create --name EXPO_PUBLIC_ACMS_API_URL --value https://YOUR-HOST --environment preview --visibility plaintext
```

because `.env` files are **not uploaded** to EAS.

**Single reader of the env var:** `android-app/src/lib/api/origin.ts:2` — confirmed by the architecture-guard test "api base URL is read in exactly one module" (line 21-24), which passes.

**Runtime behavior if unset:** `origin.ts:6` throws `Error('EXPO_PUBLIC_ACMS_API_URL is not configured')`. The app would build but fail at runtime when attempting any API call.

---

## 5. Localhost / Phone-Inaccessible Address Flag

**Local:** `EXPO_PUBLIC_ACMS_API_URL` is not set locally at all — no localhost value present.

**EAS server-side:** Unknown (not checked via `eas env:list`). 

**Flag:** If `EXPO_PUBLIC_ACMS_API_URL` is set to `http://localhost:3000`, `127.0.0.1`, or any other phone-inaccessible local address in the EAS `preview` environment, the built APK installed on a physical Samsung Galaxy A14 will **not** be able to reach the backend. Additionally, `origin.ts:10-12` requires HTTPS for non-`__DEV__` builds, so an `http://localhost:3000` value would cause `assertApiOrigin()` to throw in a release/preview EAS build.

**Action required (do not change):** Set `EXPO_PUBLIC_ACMS_API_URL` to a real, publicly reachable HTTPS backend origin via `eas env:create --environment preview` before building/installing on the device.

---

## 6. Dependency Removal Confirmation — Complete

`expo-credential-manager` confirmed absent from:
- `package.json` ✅
- `package-lock.json` ✅  
- `app.json` ✅
- All runtime source under `app/` and `src/` ✅

---

## Pre-Build Readiness Summary

| Item | Status | Blocker? |
|------|--------|----------|
| `expo-credential-manager` removed | ✅ Complete | No |
| `npm ci` lockfile consistent | ✅ Passed | No |
| `expo-doctor` | 17/18 (pre-existing `expo-modules-core` warning only) | No |
| `typecheck` | ✅ Passed | No |
| `test:all` | 207/208 (1 pre-existing unrelated failure) | No |
| EAS `preview` profile configured | ✅ APK, internal distribution | No |
| `EXPO_PUBLIC_ACMS_API_URL` set for EAS preview | ❌ Not confirmed — not in any local `.env`; server-side not checked | **Yes** |
| APK install on Samsung Galaxy A14 | ❌ Blocked — no successful EAS build yet | **Yes** |

**Primary blocker to next build:** `EXPO_PUBLIC_ACMS_API_URL` must be configured in the EAS `preview` environment (via `eas env:create`) with a publicly reachable HTTPS URL before the built APK can function on a physical device. No build should be started until this is set.
