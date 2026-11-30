# ACMS Welcome Intro — Implementation Report

Base: `ACMS-stage37.zip`. Reference image supplied: `images.png` (Shahada calligraphy, black on white).

## Headline status

| Requirement | Status |
|---|---|
| 3D waving flag background (WebGL) | **IMPLEMENTED, VERIFIED** in headless Chromium (software GL) |
| Dari → Pashto → English sequence, exact text, RTL/LTR, one language at a time | **IMPLEMENTED, VERIFIED** (unit + real-browser) |
| Sequence driven by real `ended` events, autoplay-block Start, skip, mute, no-freeze fallbacks | **IMPLEMENTED, VERIFIED** |
| Integration before the entry page, auth untouched | **IMPLEMENTED, VERIFIED** (diff vs original) |
| Three voice files (`welcome-fa/ps/en.mp3`) | **ADDED (supplied by owner); language mapping + male voice NOT VERIFIED** |
| `next build`, ESLint, full-project `tsc`, `npm install` | **NOT VERIFIED** (see below) |

### Voice files (update)
No TTS engine was available in the sandbox, so none was used. The owner then supplied three MP3s
(mono, 44.1 kHz, 128 kbps; 10.2 s / 10.4 s / 9.1 s) and they were installed in `public/audio/`.
Because no speech-recognition tool was available, **the mapping to languages was a guess based on duration**:
`welcome-en` = shortest file; `welcome-fa` = `...lbqhdr3o...`; `welcome-ps` = `...ua1XRtj5...`.
**Not verified:** which file is which language (fa/ps may be swapped), that each reads the exact script, that the voice is male.
Fix = rename files; no code change. In a real browser with these files the sequence ran fa 0 s, ps 11.9 s, en 23.3 s and completed at ~32 s, no errors.

## Files created
- `components/WelcomeIntro.tsx`
- `lib/welcome-intro-core.ts`
- `lib/welcome-flag-gl.ts`
- `tests/welcome-intro.test.ts`
- `scripts/check-welcome-audio.mjs`
- `public/audio/README.md`
- `docs/WELCOME-INTRO.md`

## Files modified
- `components/HomeClient.tsx`: `<Splash/>` → `<WelcomeIntro/>` (import swapped; `Splash.tsx` kept)
- `app/globals.css`: appended `.wi*` styles (appended only)
- `package.json`: added scripts `check:welcome-audio`, `test:welcome`; added the new test to `test`. **No dependencies added.**

No other file differs from the original archive (checked with `diff -rq`). Auth, middleware, API routes, Prisma, CSP: unchanged.

## 3D technology
Hand-written WebGL1 (no Three.js/R3F): Three.js could not be installed offline, and the brief prefers avoiding unnecessary runtime
dependencies. Vertex-shader cloth waves pinned at the pole, analytic normals, wrap lighting/sheen/fold shadowing, drifting
perspective camera, aspect-aware framing, mobile mesh/FPS reduction, pause on hidden tab, context-loss fallback.
This is a shader simulation, not a physical cloth solver. The uploaded `images.png` shows the same calligraphy already present in the project's `public/images/flag.svg`, so the vector asset is used as the texture.

## Tests actually executed
| Command | Result |
|---|---|
| `tsx --test tests/welcome-intro.test.ts` | **18 / 18 pass** (content, order, `ended`-driven flow, stale events, mute, skip, autoplay block + Start, still-blocked, missing/erroring/stalled audio, watchdog, unmount cleanup, no auth/API/TTS usage) |
| Each existing `tests/*.test.ts` run individually with `tsx --test` | **71 / 71 files pass, 0 fail** |
| `tsc --noEmit --strict` on the two new `lib` modules | **pass** |
| Real-browser run (Playwright Chromium, SwiftShader WebGL, real `<audio>`, component bundled with esbuild) | **21 / 21 checks pass**: render, WebGL init, Dari text exact + RTL, fa→ps→en order, only local audio requested, completion → entry page, refresh skips, skip, Esc, mute (+ still advances), autoplay-blocked Start, missing audio completes, mobile 375 px (no overflow, 44 px targets), reduced-motion static flag, no-WebGL static fallback |

Browser harness is outside the project (it depends on sandbox paths): `welcome-intro-e2e-harness/` in the outputs.
In it the component is real, but `next/image` is stubbed with `<img>` and the audio files are test tones.

## NOT VERIFIED / not run
- `npm install`, `npm run build` (Next.js), `npm run lint` (ESLint), full-project `tsc`: no `node_modules`, no network. The `.tsx` component was
  transpiled by esbuild and exercised in a browser but not type-checked against `@types/react`/`next`. **Run `npm ci && npm run lint && npx tsc --noEmit && npm run build` before merging.**
- Test #16 "existing authentication remains intact": verified by diff (no auth file changed) and static test; the existing auth tests that run without a DB pass; DB-backed/`.mjs`/smoke tests were not run.
- Real GPU/mobile-device performance (only software GL was available); real Safari/iOS autoplay behaviour.
- Whether the spoken audio matches the displayed text word for word (not listened to). Pashto glyph rendering relies on the Google-Fonts import already in `globals.css`.
- The existing flow shows the intro on `/` once per tab session; `/login` etc. are not preceded by it.

## Remaining actions
1. Produce the 3 male voice MP3s (see `public/audio/README.md`), then `npm run check:welcome-audio`; have native speakers review Dari/Pashto.
2. Run lint/typecheck/build in a normal environment.
