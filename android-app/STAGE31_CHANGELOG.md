# Stage 31 — API Request Policy

- SecureStore is now the sole source of Authorization headers; caller-supplied Authorization is removed before the secure token is applied.
- A missing secure token removes any caller-provided Authorization header instead of forwarding stale credentials.
- Request timeout values are constrained to 1,000–60,000 ms, with a 15,000 ms default.
- Added isolated Node tests for token-header ownership and timeout policy.
- Backend mobile login/refresh/logout endpoints remain unimplemented and are not claimed as connected.
