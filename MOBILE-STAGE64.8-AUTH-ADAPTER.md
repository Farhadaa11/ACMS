# ACMS Stage 64.8 — Mobile credential adapter integration

- Replaced the mobile credentials stub with bcrypt verification against the existing User.passwordHash.
- Uses the existing `isLocked`, `recordLoginFailure`, `tempPasswordStatus`, and `otpRequirement` policy helpers.
- Performs dummy bcrypt for unknown usernames to reduce username timing leakage.
- Blocks inactive, locked, and temporary-password accounts (both MUST_CHANGE and EXPIRED) until mobile forced-password-change is integrated.
- Blocks accounts requiring Rubika OTP (linked OTP or required mode) until the mobile OTP challenge is fully wired; no token is issued in these cases.
- Clears failed login counters on successful password verification only when OTP requirement is NONE.
- Input bounds align with web login username/password bounds.

## Remaining integration gap
Mobile Rubika OTP challenge/verify is not yet implemented; accounts requiring OTP remain denied by design. Staff TOTP is not exposed to the citizen-only mobile login. Tests/build were deferred as requested for the final full-suite pass; this change is not runtime-verified.
