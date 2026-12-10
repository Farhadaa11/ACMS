# ACMS — Android APK Readiness

## JDK and Android SDK status
- JDK: Eclipse Temurin 17.0.21 (JAVA_HOME set).
- Android SDK: C:\Users\PC\AppData\Local\Android\Sdk (ANDROID_HOME/ANDROID_SDK_ROOT set).

## Available RAM and Windows commit headroom
- Free physical RAM: ~0.63 GB (643,912 KB).
- Total visible memory: ~5.97 GB.
- Low RAM may cause Kotlin compile daemon failures (see prior build errors).

## Gradle readiness
- Gradle wrapper present in android-app/android.
- Previous `gradlew.bat --version` succeeded with JDK 17.
- Previous `assembleDebug` failed due to Kotlin compile daemon connection error (low memory).

## Existing APK files
- None found.

## API configuration for physical Android device
- `app.json` / Expo config must point to reachable backend URL (not localhost).
- Owner must set `EXPO_PUBLIC_API_URL` to LAN IP of backend.

## Exact recommended APK build command
```
cd "C:\Users\PC\Desktop\New folder\ACMS-STAGE64.28\android-app\android"
.\gradlew.bat assembleDebug
```

## Expected APK output path
```
C:\Users\PC\Desktop\New folder\ACMS-STAGE64.28\android-app\android\app\build\outputs\apk\debug\app-debug.apk
```

## Blockers
- Android SDK not found at ANDROID_HOME path; adb/sdkmanager missing.
- Low free RAM (~644 MB) may cause build failure; close other apps.
- No existing APK; build not yet successful.
- No local.properties sdk.dir present.

## SDK installation preparation
- Android Studio not installed.
- Expo prebuild already generated native Android project (`android/` exists).
- Required SDK components (Expo SDK 51 default): Android SDK Platform 34, Build Tools 34.0.0, platform-tools, command-line tools.
- JDK 17 compatible with Gradle 8.x.
- Recommended low-memory Gradle config (owner to apply manually): `org.gradle.jvmargs=-Xmx2g -XX:MaxMetaspaceSize=512m` and `org.gradle.workers.max=1`.

## Minimal Android SDK installation plan
- SDK Platform: Android 34 (API 34) — typical Expo 51.
- Build Tools: 34.0.0.
- Platform Tools: latest.
- Command-line Tools: latest (Windows).
- JDK: 17 (already installed).
- Gradle: 8.14.3 (wrapper).

### Official download
- https://developer.android.com/studio#command-tools
- Platform tools included via sdkmanager.

### PowerShell install (owner to run)
```
mkdir "C:\Android\Sdk\cmdline-tools"
# download commandlinetools-win-*.zip from official link, extract to latest
# set ANDROID_HOME=C:\Android\Sdk
# set ANDROID_SDK_ROOT=C:\Android\Sdk
# add %ANDROID_HOME%\platform-tools and %ANDROID_HOME%\cmdline-tools\latest\bin to PATH
sdkmanager "platform-tools" "platforms;android-34" "build-tools;34.0.0"
```

### Verify
```
adb version
sdkmanager --list
```

### Low-memory build (owner to run)
```
cd android-app\android
.\gradlew.bat assembleDebug --max-workers=1 -Dorg.gradle.jvmargs="-Xmx2g"
```

### Expected APK
```
android-app\android\app\build\outputs\apk\debug\app-debug.apk
```

Stop and wait for owner approval.
