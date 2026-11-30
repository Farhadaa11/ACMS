# Stage 64.26 — Mobile welcome voice matching website

- Added a first-launch welcome screen in `app/welcome.tsx`.
- Reused the website's exact Persian (Dari), Pashto, and English welcome audio files and welcome text, in the same order.
- Copied audio files into the app's local assets so the welcome voice is offline/local.
- Welcome screen shows the same Quran verse, translation, and reference used by the website intro.
- Includes Start, mute/unmute, and skip. After completion, it routes to login or authenticated home.
- Startup checks the intro flag and uses the mobile access-token key from tokenStore.
- Added `expo-audio` dependency. Package lock could not be refreshed because npm registry network requests timed out in this environment.

## Build status
APK build has NOT been completed. This environment has no Android SDK/Gradle/EAS executable, and npm registry access timed out. TypeScript transpile syntax checks were completed for welcome and index files only. A successful APK requires installing dependencies (including expo-audio), regenerating package-lock, then running the EAS preview APK build in an internet-connected environment with EAS credentials.
