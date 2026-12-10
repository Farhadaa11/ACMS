# ACMS Docker Network Diagnostic

- Docker Engine: running, v29.8.1
- Registry connectivity: OK (registry-1.docker.io:443 reachable; returns UNAUTHORIZED as expected)
- Disk: ~71 GB free
- Existing image: acms-dev:local only; no postgres image

Conclusion: Network/proxy/DNS not blocked. Pull likely failed due to slow network/timeout. Retry pull with longer timeout or use a smaller image. No changes made.
