# 10 — Server trace: POST /api/mobile/auth/face-complete

Reported as a **finding** (evidence only), not a conclusion. `app/face-verify.tsx` itself was not modified and is out of scope for changes.

## Client side (android-app)
- `app/face-verify.tsx:66–101` — gates on device biometric (`LocalAuthentication.authenticateAsync`), then calls `mobileFaceComplete(challengeId)`. The biometric result is **not** sent to the server; the request body is only `{ challengeId }`.
- `src/lib/auth/mobileAuth.ts:14` — route constant `faceComplete: '/api/mobile/auth/face-complete'`; `:63–72` — posts `{ challengeId }`, stores tokens when returned.
- No camera/frame submission exists anywhere in android-app (no expo-camera installed).

## Server side (parent repo, ACMS-STAGE64.28/)
1. `app/api/mobile/auth/face-complete/route.ts:5` — delegates to `handleFaceComplete`.
2. `lib/mobile/face-complete.ts:28–30` — challengeId shape check.
3. `lib/mobile/face-complete.ts:32–35` — challenge row must exist, have `purpose === 'LOGIN'`, be unconsumed, and have `stage === STAGES.length` — i.e. **all face stages already completed** (`STAGES = ['FACE','YAW','PITCH']`, `lib/face/challenge-session.ts:8`). Stages are advanced by the camera-based web endpoints `app/api/auth/face/challenge|step|verify/route.ts`, which receive frames/descriptors.
4. `lib/mobile/face-complete.ts:38–45` — expiry and user-active checks.
5. `lib/mobile/face-complete.ts:47–50` — a **stored face template** for the user is required (`NO_TEMPLATE` otherwise).
6. `lib/mobile/face-complete.ts:52` → `runFinal` (`lib/face/challenge-session.ts:133–164`):
   - decrypts stored evidence — face descriptors, frames, camera metadata (line 139);
   - matches descriptors against the user's template + gallery (`decideSessionMatchBanded`, line 142);
   - runs frame/camera anti-spoof heuristics (line 145; declared limitation `heuristic_antispoofing_not_certified`, line 141);
   - verifies server-side stage order and timing (lines 149–151, hard check `SERVER_STAGE_ORDER`);
   - fuses checks into ACCEPT / REVIEW / REJECT; **evidence is wiped after the decision** (line 161, data minimization).
7. Outcomes (`lib/mobile/face-complete.ts`):
   - REJECT/failure → no tokens, audit `MOBILE_FACE_FAILED` (54–57);
   - REVIEW → 200 `{ ok:true, review:true }`, user flagged `faceReviewStatus: 'PENDING'` for human review, **no tokens** (59–69);
   - ACCEPT → mobile session tokens issued, audit `MOBILE_LOGIN_FACE_OK` (84–89). deviceId is read from the challenge progress recorded during the web flow (72–82).

## Finding
The server does **not** trust the device's local biometric result. It re-verifies the face from previously submitted camera evidence and issues tokens only on ACCEPT of that independent evaluation. The device biometric in `face-verify.tsx` is only a local gate in front of the API call.

Corollary (evidence-based): because the mobile app never submits face evidence (no camera code, no stage-advance calls), the `stage === STAGES.length` precondition (face-complete.ts:33) can only be satisfied if the user completed the FACE/YAW/PITCH flow through another channel (the web flow the screen links to via `signupUrl()`). If no such evidence exists, the endpoint returns 409 `INVALID_OR_BUSY` and the screen shows a generic failure. Whether that is the intended product flow is a product question, flagged here without recommendation.
