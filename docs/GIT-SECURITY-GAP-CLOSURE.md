# ACMS — Git Security Gap Closure

**Status:** Minimal .gitignore change only. No git init, commits, pushes, source or config changes beyond .gitignore.

## Backup
`C:\Users\PC\AppData\Local\Temp\kilo\acms-backup\project-pre-git` verified.

## Change made
- `.gitignore`: added exclusions for `*.keystore`, `*.jks`, `*.key`, `*.p12`, `*.pem`, `debug.keystore`, `android/app/debug.keystore`, `signing.properties`, `*.signing`.

## Verification
- `debug.keystore` at `android-app/android/app/debug.keystore` is now ignored.
- No secrets printed.

## Remaining blockers
- GitHub repo existence/privacy unverified (no `gh` CLI).
- Owner must approve git init and remote setup.
