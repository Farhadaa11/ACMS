# Stage 45 — Payment Response Allowlisting

- Payment config now returns only approved bank display fields.
- Invoice response parser returns an explicit allowlist of invoice fields instead of spreading server objects.
- Payment-start response parser returns only reference/status/error/code/redirectUrl.
- Added regression tests proving unknown server fields are stripped from bank, invoice, and payment-start payloads.
- Validation: `npm run test:all` — 127 passed, 0 failed.
- Not performed: Expo dependency install, TypeScript build, EAS APK/AAB build, backend integration, or device testing.
