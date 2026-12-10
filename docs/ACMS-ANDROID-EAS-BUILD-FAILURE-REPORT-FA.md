# ACMS Android EAS Build Failure Report

**Build ID:** `27eebf3a-d8c9-4aa2-950a-93001a8edeeb`
**Build URL:** https://expo.dev/accounts/farhadzz1122s-team/projects/acms-mobile/builds/27eebf3a-d8c9-4aa2-950a-93001a8edeeb
**Date:** 2026-12-09
**Profile:** `preview` (APK)
**Status:** ERRORED (`EAS_BUILD_UNKNOWN_GRADLE_ERROR`)
**Build Duration:** 6m 35s (Gradle phase: 6m 33s)

---

## Fatal Error (Exact Excerpt)

The build failed during the `RUN_GRADLEW` phase executing `gradlew :app:assembleRelease`.

**First fatal compilation errors** (in `node_modules/expo-credential-manager`, not project source):

```
e: file:///home/expo/workingdir/build/node_modules/expo-credential-manager/android/src/main/java/expo/modules/credentialmanager/CredentialManagerModule.kt:75:36
Unresolved reference 'Coroutine'.

e: file:///home/expo/workingdir/build/node_modules/expo-credential-manager/android/src/main/java/expo/modules/credentialmanager/CredentialManagerModule.kt:82:42
Suspend function 'suspend fun createCredential(context: Context, request: CreateCredentialRequest): CreateCredentialResponse'
can only be called from a coroutine or another suspend function.

e: file:///home/expo/workingdir/build/node_modules/expo-credential-manager/android/src/main/java/expo/modules/credentialmanager/CredentialManagerModule.kt:107:37
Unresolved reference 'Coroutine'.

e: file:///home/expo/workingdir/build/node_modules/expo-credential-manager/android/src/main/java/expo/modules/credentialmanager/CredentialManagerModule.kt:117:27
Suspend function ... can only be called from a coroutine or another suspend function.

e: file:///home/expo/workingdir/build/node_modules/expo-credential-manager/android/src/main/java/expo/modules/credentialmanager/CredentialManagerModule.kt:127:36
Unresolved reference 'Coroutine'.

e: file:///home/expo/workingdir/build/node_modules/expo-credential-manager/android/src/main/java/expo/modules/credentialmanager/CredentialManagerModule.kt:155:42
Suspend function ... can only be called from a coroutine or another suspend function.

e: file:///home/expo/workingdir/build/node_modules/expo-credential-manager/android/src/main/java/expo/modules/credentialmanager/CredentialManagerModule.kt:168:39
Unresolved reference 'Coroutine'.

e: file:///home/expo/workingdir/build/node_modules/expo-credential-manager/android/src/main/java/expo/modules/credentialmanager/CredentialManagerModule.kt:176:42
Suspend function ... can only be called from a coroutine or another suspend function.

e: file:///home/expo/workingdir/build/node_modules/expo-credential-manager/android/src/main/java/expo/modules/credentialmanager/CredentialManagerModule.kt:190:43
Unresolved reference 'Coroutine'.

e: file:///home/expo/workingdir/build/node_modules/expo-credential-manager/android/src/main/java/expo/modules/credentialmanager/CredentialManagerModule.kt:194:27
Suspend function ... can only be called from a coroutine or another suspend function.

e: file:///home/expo/workingdir/build/node_modules/expo-credential-manager/android/src/main/java/expo/modules/credentialmanager/CredentialManagerModule.kt:233:33
Unresolved reference 'email'.
```

**Gradle summary:**

```
FAILURE: Build failed with an exception.
* What went wrong:
Execution failed for task ':expo-credential-manager:compileReleaseKotlin'.
> A failure occurred while executing org.jetbrains.kotlin.compilerRunner.GradleCompilerRunnerWithWorkers$GradleKotlinCompilerWorkAction
  > Compilation error. See log for more details
BUILD FAILED in 6m 35s
```

---

## Root Cause

The `expo-credential-manager@0.1.2` package's own Kotlin source code (`CredentialManagerModule.kt`) fails to compile under the EAS Android build environment (Kotlin 2.1.20, Gradle 8.14.3, Expo SDK 54 / React Native 0.81.5).

The compilation errors are all inside `node_modules/expo-credential-manager/...`, not in project source code. The package's `CredentialManagerModule.kt`:
1. References `Coroutine` without a proper import/resolution (5 occurrences).
2. Calls suspend functions (`createCredential`, `getCredential`, `clearCredentialState`) from non-suspend contexts (5 occurrences).
3. References an unresolved property `email` (1 occurrence).

This is a **dependency compatibility issue**: `expo-credential-manager@0.1.2` is not compatible with the Kotlin/coroutines setup used by Expo SDK 54 / React Native 0.81.5.

---

## Secondary Warning (Not Fatal, but Related)

Expo Doctor reported 1 check failure:

```
✖ Check dependencies for packages that should not be installed directly
The package "expo-modules-core" should not be installed directly in your project.
You should instead use the exported API from the expo package.
```

`expo-modules-core@3.0.30` is installed as a direct dependency in `package.json`. Expo Doctor advises removing direct installation of `expo-modules-core` since it is transitively provided by the `expo` package. This was added during troubleshooting but is not the cause of the Gradle failure.

---

## Evidence

| Source | Detail |
|--------|--------|
| Build JSON status | `ERRORED`, errorCode `EAS_BUILD_UNKNOWN_GRADLE_ERROR` |
| Failed task | `:expo-credential-manager:compileReleaseKotlin` |
| Package version resolved | `expo-credential-manager (0.1.2)`, `expo-modules-core (3.0.30)` |
| Kotlin version | `2.1.20` |
| Gradle version | `8.14.3` |
| Expo SDK | `54.0.0` |
| React Native | `0.81.5` |
| All error locations | `node_modules/expo-credential-manager/android/src/main/java/expo/modules/credentialmanager/CredentialManagerModule.kt` |

---

## Recommended Minimal Fix

**Do not modify project source or config.** The fix belongs in dependency management:

1. **Primary fix:** Remove or update `expo-credential-manager` from `package.json` dependencies.
   - If the credential manager feature is not required: remove `"expo-credential-manager": "^0.1.2"` from `package.json` dependencies and remove `"expo-credential-manager"` from `app.json` plugins.
   - If the feature is required: update `expo-credential-manager` to a version compatible with Expo SDK 54 / React Native 0.81.5, or wait for an upstream fix from the `expo-credential-manager` maintainers.

2. **Secondary fix:** Remove `expo-modules-core` from direct dependencies in `package.json` (let it resolve transitively via `expo`), per Expo Doctor advice.

After either change, re-trigger the EAS build:

```bash
cd android-app
eas build --platform android --profile preview --non-interactive
```

---

## Constraints Honored

- No source code, package files, lockfiles, Expo configuration, credentials, or environment variables were changed.
- No packages were installed or updated.
- No Android signing credentials were changed.
- No deploy, commit, or push was performed.
- No secrets or tokens were printed.
