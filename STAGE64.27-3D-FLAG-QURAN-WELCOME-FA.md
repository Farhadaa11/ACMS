# Stage 64.27 — 3D Flag + Quran Welcome Recitation

- Mobile welcome screen now uses the project's white flag texture (converted from `public/images/flag.svg`) instead of an Afghanistan emoji.
- Added low-cost native Animated perspective/rotateY/rotateZ motion for a 3D flag presentation.
- Added an on-demand Quran recitation button on web and mobile for Al-Ma'idah 5:2 (ayah 671 in sequential numbering), using the same streaming audio URL on both.
- Existing offline bundled welcome speech audio files remain unchanged.
- Quran recitation is streamed (requires connectivity); no recitation file was bundled because network access was unavailable for download/verification.
- Syntax transpilation was checked for the modified TSX files; full typecheck, unit tests, Android build/APK, and audio URL playback verification remain pending.
