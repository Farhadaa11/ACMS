# 00 — Baseline (re-confirmed 2026-12-10)

- `npm run typecheck` → exit 0, **0 errors**.
- `npm run test:all` → **208 tests, 207 pass, 1 fail**.
- Failing test: `architecture-guard.test.cjs` › "screens never call fetch/axios or construct API URLs" (test #61).
  - Cause: `app/welcome.tsx:21` hardcodes `https://cdn.islamic.network/quran/audio/128/ar.alafasy/671.mp3`.
  - What it protects: screens must never call the network directly or hardcode URLs; all traffic goes through `src/lib/api`. Decided fix (approved): remove the remote URL and the control that only serves it; keep the three bundled voice files.
- Repo facts: Expo ~54.0.0, RN 0.81.5, expo-router ~6.0.0, React 19.1.0. Not installed: expo-camera, react-native-reanimated, react-native-svg, expo-splash-screen, expo-updates.
- RTL approach (locked): per-text `dir()`/`rowDir()` from `src/ui/theme.ts`; no `I18nManager.forceRTL`, no reload. `start/end` props only where already used (login.tsx); do not introduce elsewhere.
- No `assets/fonts/` directory yet; fonts step is blocked until the .ttf files are supplied.
