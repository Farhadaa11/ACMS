# Stage 64.25 — Email-only Citizen Notifications

- Notification routing API now exposes only EMAIL as an available channel.
- Existing stored routing settings are normalized to EMAIL for display and dispatch; SMS selection is no longer accepted.
- The notification enqueue service dispatches routed events to EMAIL only, regardless of stale channel values.
- Android citizen message feed remains the in-app notifications view and links notifications to related cases.

## Release/build status
- Source syntax validation performed for changed TypeScript files.
- APK build is blocked in this environment because `android-app/node_modules` is absent; dependencies must be installed before the EAS build can run.
- Email delivery requires the server environment to have `RESEND_API_KEY`, `OTP_EMAIL_FROM`, and a verified citizen email address.
- No native push notification capability is claimed; the APK currently provides the in-app message feed.
