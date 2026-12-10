# 04 — Personal data in logs

## Result: clean
- Only one `console.*` in app/ + src/: `src/lib/api/client.ts:28` — `console.debug('[acms-api] METHOD /path -> outcome')`, gated by `__DEV__`, query string stripped (`path.split('?')[0]`), never logs headers/bodies/tokens.
- Enforced by `tests/architecture-guard.test.cjs` "client normalizes errors, never logs tokens/headers, and logs only in __DEV__" — currently passing.
- No names, Tazkira/identity numbers, tracking codes, tokens, or device ids appear in any log call.
- Server-side audit events (parent repo) log codes/risk scores, not content — out of mobile scope, noted only.

## Adjacent observations (not logging, privacy-relevant)
- Tazkira masking exists: `maskIdentityNumber` in home.tsx:31–35 (`••••1234` style). Profile screen shows full phone number (profile.tsx:61) — display, not log; flag for product decision.
- payments.tsx:41 sets the same receipt notice twice in a row (duplicate `setNotice` calls) — harmless dead code, see 05.
