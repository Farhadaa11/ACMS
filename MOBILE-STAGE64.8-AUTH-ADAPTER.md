# ACMS Stage 64.8 — Mobile credential adapter integration

- Replaced the mobile credentials stub with bcrypt verification against the existing User.passwordHash.
- Uses the existing `isLocked`, `recordLoginFailure`, `tempPasswordStatus`, and `otpRequirement` policy helpers.
- Performs dummy bcrypt for unknown usernames to reduce username timing leakage.
- Blocks inactive, locked, and temporary-password accounts (both MUST_CHANGE and EXPIRED) until mobile forced-password-change is integrated.
- Starts the existing Rubika or verified-email OTP flow when required, binds its `OTPVerification` identifier to the hashed mobile MFA challenge, and issues no tokens before verification.
- Reports missing verification setup, delivery failure, and rate limiting distinctly; the app remains fail-closed for each.
- Clears failed login counters after successful password-only login or after successful OTP verification.
- Input bounds align with web login username/password bounds.

## Verification and remaining integration gap
Mobile OTP challenge verification and session issuance pass a database-backed SQLite HTTP test using a seeded one-time challenge. Unit tests cover challenge identifier binding and fail-closed setup/delivery errors. Actual OTP delivery through Rubika/email and the full password-login-to-delivery path still require configured provider credentials. Staff TOTP is not exposed to the citizen-only mobile login. Temporary-password change and Android-native liveness registration remain separate gaps.
