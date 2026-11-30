# Welcome intro (cinematic flag + Dari → Pashto → English)

Shown on the public entry page (`/`) before the normal content. It is a client-side overlay only:
it does not touch authentication, sessions, middleware, APIs or the database.

## Files
| File | Role |
|---|---|
| `components/WelcomeIntro.tsx` | UI overlay (replaces `<Splash/>` in `HomeClient.tsx`; `Splash.tsx` is kept, unused) |
| `lib/welcome-intro-core.ts` | Texts (single source of truth), sequence controller (no DOM dependency) |
| `lib/welcome-flag-gl.ts` | Raw-WebGL cloth-wave flag renderer (no third-party dependency) |
| `public/audio/*.mp3` | Local voice files (supplied; language mapping unverified, see README) |
| `app/globals.css` (`.wi*`) | Styles |
| `tests/welcome-intro.test.ts` | Unit/wiring tests (`npm run test:welcome`) |
| `scripts/check-welcome-audio.mjs` | `npm run check:welcome-audio` |

## Runtime behaviour
1. Overlay appears; the flag renderer starts; all three audio files are preloaded.
2. Dari text + `welcome-fa.mp3`; on the real `ended` event the text fades out (0.8 s).
3. Pashto text + `welcome-ps.mp3`; then English text + `welcome-en.mp3`.
4. After English `ended`, the overlay fades out and the normal entry page is shown.
Only one language and one audio element are active at any time.

Safety nets (the intro can never trap the user): audio must start within 7 s; a stall watchdog
bounds each step (audio duration + 4 s, max 45 s); a missing/broken/blocked file switches that step to
text-only for a reading time (≈ 75 ms/char, min 4.5 s) and continues; **Skip** and **Esc** are always available.

Autoplay blocked → a **«شروع / Start»** button is shown; a click starts the sequence. Mute silences audio without
changing timing. After completion or skip, `sessionStorage['acms_intro_done']` prevents replay on refresh in the same tab session.

## Flag rendering
WebGL1, ~72×36 mesh (40×20 on small/low-core devices, 30 fps cap, DPR ≤ 1.25–1.75), vertex-shader travelling waves pinned at the pole,
analytic normals, wrap lighting + sheen + fold self-shadowing, slow camera drift, aspect-aware framing,
pauses when the tab is hidden, context-loss and shader failures fall back to the static flag image.
`prefers-reduced-motion` or no WebGL → static flag (`/images/flag.svg`), same text/audio sequence.
Texture: existing `public/images/flag.svg` (white field with the black Shahada calligraphy).

## Adding / replacing the voices
Voice files are in `public/audio/` (mapping unverified, see its README; exact scripts and encoding advice in
`public/audio/README.md`) and run `npm run check:welcome-audio`. No code change needed.

## Notes
- Fonts: Vazirmatn / Noto Sans Arabic are loaded by `globals.css` from Google Fonts (existing project behaviour); a
  system fallback stack is declared. Self-host them if offline/CSP-enforced deployments need Pashto glyph coverage guaranteed.
- CSP: `media-src 'self'` and `img-src 'self'` already cover the local audio and flag image; no CSP change was made.

## Running with Docker (development)
`compose.dev.yaml` + `Dockerfile.dev` start a single SQLite/demo container (no HTTPS, no ClamAV, localhost only):

```powershell
docker compose -f compose.dev.yaml up --build
```
Open http://localhost:3000 (login `/login`: `admin` / `Demo@12345`). Stop: `docker compose -f compose.dev.yaml down`;
reset the dev database: `... down -v`. Development only; production uses `compose.yaml` (see `docs/DOCKER_DEPLOYMENT_FA.md`).
