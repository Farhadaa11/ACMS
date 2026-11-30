# Stage 50 — Android toolchain probes

- Environment diagnostics now actually probe Java, sdkmanager, adb, and EAS CLI executables rather than relying only on PATH-independent file checks.
- Probe failures and missing executables are reported as unavailable without crashing the diagnostics report.
- Added unit tests for successful, missing, nonzero, and independent tool probe outcomes.
- This is diagnostic tooling only; it does not install dependencies or prove an APK build works.
