# ACMS Android — JDK Download Recovery

**Status:** READ-ONLY. No installation, environment changes, or builds performed.

## Incomplete installer
- Path: `C:\Users\PC\AppData\Local\Temp\kilo\temurin17.msi`
- Size: 73,365,500 bytes (incomplete; expected ~168,755,200 bytes).
- Type: `.msi`
- Status: NOT executed, NOT verified.

## Existing JDK detection
- No JDK found in `C:\Program Files`.
- `java` command not found; `JAVA_HOME` empty.
- No Android Studio installation detected.

## Official download source
- Eclipse Temurin JDK 17 (x64, Windows, hotspot) via Adoptium:
  - API: https://api.adoptium.net/v3/assets/latest/17/hotspot?os=windows&architecture=x64&image_type=jdk
  - Installer: `OpenJDK17U-jdk_x64_windows_hotspot_17.0.21.1_2.msi`
  - Expected size: 168,755,200 bytes
  - SHA-256: `28ef9ba7e252c9b16534694a070e0810fdcc7cdb26b72e7b1663c42f6453d45d` (from installer checksum link).

## Integrity verification procedure
1. Download complete MSI via browser or resumable downloader.
2. Compare SHA-256 with official checksum.
3. Verify digital signature (right-click → Properties → Digital Signatures) shows Eclipse Adoptium.
4. Only then run installer.

## Recommended next action
Owner should download the complete installer using a browser/resumable downloader, verify checksum/signature, then approve installation. Incomplete file may be deleted after owner review.

No changes made. Stop and wait for owner approval.
