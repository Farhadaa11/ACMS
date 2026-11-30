# Stage 32 — Android target correction

- Removes the iOS-only Expo configuration and iOS launch script.
- Keeps Expo Router, SecureStore, local authentication and screen-capture protection plugins for Android.
- Declares Android INTERNET and USE_BIOMETRIC permissions.
- Android package remains `af.gov.acms.mobile`; versionCode is set to 1.
- This is a configuration adjustment; it does not claim an APK or device build was produced.
