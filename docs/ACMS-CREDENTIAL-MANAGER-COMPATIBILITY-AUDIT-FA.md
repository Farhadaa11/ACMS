# ACMS Credential Manager Compatibility Audit

**Package:** `expo-credential-manager`
**Installed version:** `0.1.2` (from `node_modules/expo-credential-manager/package.json`)
**Declared range:** `^0.1.2` (`android-app/package.json:37`)
**Lockfile resolution:** `0.1.2` (`android-app/package-lock.json:4856-4865`)
**Peer dependencies:** `expo >=50.0.0`, `expo-modules-core >=1.11.0`, `react >=18.0.0`
**Project stack:** Expo SDK 54 (`expo ~54.0.0`), React Native `0.81.5`, React `19.1.0`, Kotlin `2.1.20`, Gradle `8.14.3`
**Build status:** ERRORED (`:expo-credential-manager:compileReleaseKotlin`, Kotlin compilation failure)

---

## 1. package.json and Lockfile Inspection

### `android-app/package.json`

`expo-credential-manager` is declared as a **direct dependency** at line 37:

```
"expo-credential-manager": "^0.1.2",
```

`expo-modules-core` is also declared as a **direct dependency** at line 43:

```
"expo-modules-core": "~3.0.30",
```

### `android-app/package-lock.json`

Lockfile entry (lines 4856-4865):

```
"node_modules/expo-credential-manager": {
  "version": "0.1.2",
  "resolved": "https://registry.npmjs.org/expo-credential-manager/-/expo-credential-manager-0.1.2.tgz",
  "peerDependencies": {
    "expo": ">=50.0.0",
    "expo-modules-core": ">=1.11.0",
    "react": ">=18.0.0"
  }
}
```

Lockfile entry for `expo-modules-core` (lines 5026-5038): version `3.0.30`, peer deps `react: *`, `react-native: *`.

---

## 2. Repository-Wide Usage Search

### Search scope
All files under `C:\Users\PC\Desktop\New folder\ACMS-STAGE64.28\android-app/` matching patterns `expo-credential-manager`, `CredentialManager`, `createCredential`, `getCredential`, `clearCredentialState`, `createPasskey`, `createPassword`, `getPasskey`, `signInWithGoogle`.

### Result: Zero runtime usage

No source file (`.ts`, `.tsx`, `.js`, `.jsx`) imports or calls any `expo-credential-manager` API. The only references are in:

| File | Line | Reference type |
|------|------|---------------|
| `android-app/package.json` | 37 | dependency declaration |
| `android-app/app.json` | 40 | Expo config plugin |
| `android-app/package-lock.json` | 18, 4856-4858 | lockfile resolution |

There are **no imports** of `expo-credential-manager` anywhere in `app/`, `src/`, or any other source directory.

---

## 3. Feature Classification (Intended, Not Implemented)

Per the installed package README (`node_modules/expo-credential-manager/README.md:5-9`), `expo-credential-manager` exposes Android Credential Manager for:

- **Passkeys** — registration and sign-in using WebAuthn JSON from backend (`createPasskey`, `getCredential` with `publicKeyRequestJson`)
- **Password credentials** — creation and retrieval (`createPassword`, `getCredential` with `password: true`)
- **Google Sign-In** — via Credential Manager (`signInWithGoogle` with `googleId` config)
- **Mixed selector** — single UI for passkey + password + Google

Per project docs (`docs/PHASE-4B-PASSKEY-SYSTEM-ARCHITECTURE.md:221-222`), this was planned for **Android passkey support** but is marked `OWNER_APPROVAL_REQUIRED` and compatibility with Expo SDK 54 was **NOT VERIFIED**.

---

## 4. Would Removing It Break Existing Functionality?

**No.** Removing `expo-credential-manager` would not break any existing functionality because:

- **Zero source code references** — nothing imports or calls it.
- **Biometric authentication (local app unlock)** is already provided by `expo-local-authentication@~17.0.0`, used in:
  - `app/face-verify.tsx:5` — `import * as LocalAuthentication from 'expo-local-authentication'`; face verification screen with biometric fallback (`LocalAuthentication.authenticateAsync`).
  - `app/(tabs)/profile.tsx:3` — biometric hardware/enrollment status check; local unlock test via `authenticateForLocalUnlock()`.
  - `src/lib/auth/localBiometric.ts:1` — `import * as LocalAuthentication from 'expo-local-authentication'`; local app-lock biometric auth (`hasHardwareAsync`, `isEnrolledAsync`, `authenticateAsync`).
- **Secure token storage** is provided by `expo-secure-store@~15.0.0`, used in:
  - `app/index.tsx:5` — `SecureStore.getItemAsync` for access/intro tokens.
  - `app/welcome.tsx:5` — `SecureStore.setItemAsync`/`getItemAsync` for session tokens.
- **No passkey, password credential, or Google Sign-In flows exist** in the codebase. Those features were only planned/deferred in design docs.

**Conclusion:** `expo-credential-manager` is a **declared-but-unused** dependency. Removing it has no runtime impact.

---

## 5. Compatible Version Check for Expo SDK 54 / RN 0.81.5 / Kotlin 2.1.20

### Installed version 0.1.2 — INCOMPATIBLE

The installed `0.1.2` fails Kotlin compilation in the EAS Gradle phase:

```
e: file:///home/expo/workingdir/build/node_modules/expo-credential-manager/android/src/main/java/expo/modules/credentialmanager/CredentialManagerModule.kt:75:36
Unresolved reference 'Coroutine'.

e: file:///home/expo/workingdir/build/node_modules/expo-credential-manager/android/src/main/java/expo/modules/credentialmanager/CredentialManagerModule.kt:82:42
Suspend function 'suspend fun createCredential(...)' can only be called from a coroutine or another suspend function.
```

(11 total errors, all inside `node_modules/expo-credential-manager/android/.../CredentialManagerModule.kt`)

Peer deps (`expo >=50.0.0`, `expo-modules-core >=1.11.0`, `react >=18.0.0`) are formally satisfied by the project stack, but **the package's own Kotlin source is not compatible with Kotlin 2.1.20** used by Expo SDK 54 / React Native 0.81.5. The peer range permits the stack but does not guarantee compilation.

### Newer version availability

Project documentation (`docs/PHASE-4J-ANDROID-PASSKEY-COMPATIBILITY-ASSESSMENT.md:14`, `docs/PHASE-4B-UNRESOLVED-DECISIONS-TECHNICAL-REVIEW.md:13`) references **v0.15.0** (published 2026-02-11) with the same peer dependency range. However:

- I cannot verify v0.15.0 compatibility without installing it (prohibited by audit rules).
- No local `node_modules` contains a newer version; only `0.1.2` is installed.
- Compatibility with Expo SDK 54 / RN 0.81.5 / Kotlin 2.1.20 is **unverified** for any version.

**Conclusion:** No compatible version has been verified for this stack. The installed `0.1.2` definitively fails compilation.

---

## 6. Safe Alternatives if Required

If Android Credential Manager / passkey functionality is required in the future:

| Alternative | Status | Notes |
|-------------|--------|-------|
| `expo-local-authentication@~17.0.0` | **Already installed, in use** | Provides local biometric unlock (fingerprint, face, iris). Does NOT provide WebAuthn/passkey creation/assertion or server-facing credential storage. Currently used for local app-lock only. |
| `expo-secure-store@~15.0.0` | **Already installed, in use** | Encrypted key-value storage for tokens. Not a Credential Manager replacement. |
| Newer `expo-credential-manager` (e.g. v0.15.0) | **Unverified** | Same peer range; compilation with Kotlin 2.1.20 unconfirmed. Would require installation and EAS build testing (prohibited by audit rules). |
| Custom native module | **Not evaluated** | Would require Android native code changes (prohibited by audit rules). |

**No drop-in replacement exists within the current installed dependency set.** Passkey/WebAuthn functionality is entirely absent from the codebase.

---

## 7. Expo Doctor Warning: Direct `expo-modules-core` Dependency

### Warning (from EAS build log, `RUN_EXPO_DOCTOR` phase)

```
✖ Check dependencies for packages that should not be installed directly
The package "expo-modules-core" should not be installed directly in your project.
You should instead use the exported API from the expo package.
```

### Details

- Declared at `android-app/package.json:43`: `"expo-modules-core": "~3.0.30"`
- Installed at `android-app/node_modules/expo-modules-core/`, version `3.0.30` (lockfile lines 5026-5038)
- `expo-modules-core` is transitively provided by `expo~54.0.0`; direct installation is flagged by Expo Doctor.
- This was added during troubleshooting (per build failure report). It is **not** the cause of the Gradle failure — the failure is solely in `expo-credential-manager` Kotlin compilation.

### Impact

Removing `expo-modules-core` from direct dependencies would not break functionality (it resolves transitively via `expo`). This is a secondary, non-fatal cleanup item.

---

## Recommended Minimal Fix

**The dependency can safely be removed.** `expo-credential-manager@0.1.2` is declared but unused, and its Kotlin source fails to compile against Expo SDK 54 / Kotlin 2.1.20. Removing it unblocks the EAS Android build with no runtime impact.

### Fix steps (dependency-only, no source changes):

1. **Remove `"expo-credential-manager": "^0.1.2"`** from `android-app/package.json` dependencies.
2. **Remove `"expo-credential-manager"`** from the `expo.plugins` array in `android-app/app.json` (line 40).
3. **(Secondary) Remove `"expo-modules-core": "~3.0.30"`** from `android-app/package.json` dependencies per Expo Doctor advice — it resolves transitively via `expo`.

After these changes, re-run `npm install` to update the lockfile, then trigger a new EAS build:

```bash
cd android-app
eas build --platform android --profile preview --non-interactive
```

### Verdict

| Question | Answer |
|----------|--------|
| Can `expo-credential-manager` be safely removed? | **Yes** — zero runtime usage; removal breaks nothing. |
| Should it be upgraded? | **Not verifiable** — no compatible version confirmed for this stack; upgrading requires installation + build testing (outside audit scope). |
| Needs a compatible replacement? | **No replacement needed** — no passkey/Credential Manager functionality exists in the codebase to replace. |

**Classification:** Dependency compatibility issue (installed `expo-credential-manager@0.1.2` Kotlin source fails under Kotlin 2.1.20 / Expo SDK 54). Not an Expo configuration issue and not project Android native code.
