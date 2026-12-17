# Multi-stage image: build dependencies stay out of the runtime image.
# (بدون خط syntax=docker/dockerfile تا به Docker Hub نیاز نباشد)

# ---------- Stage 1: dependencies ----------
FROM public.ecr.aws/docker/library/node:22-bookworm-slim AS deps
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 \
    npm_config_fetch_retries=8 \
    npm_config_fetch_retry_mintimeout=20000 \
    npm_config_fetch_retry_maxtimeout=180000 \
    npm_config_fetch_timeout=900000
COPY . .
# کش npm بین تلاش‌ها می‌ماند و در صورت قطع شبکه تا ۵ بار از جای قبلی ادامه می‌دهد.
RUN --mount=type=cache,target=/root/.npm,sharing=locked \
    set -e; \
    if [ -f package-lock.json ]; then CMD="npm ci"; else CMD="npm install"; fi; \
    n=0; \
    until $CMD --no-audit --no-fund --prefer-offline; do \
      n=$((n+1)); \
      if [ "$n" -ge 5 ]; then echo "npm failed after 5 attempts"; exit 1; fi; \
      echo "npm attempt $n failed, retrying in 10s"; sleep 10; \
    done

# ---------- Stage 2: builder ----------
# مقادیر زیر فقط برای build هستند و داخل image نهایی (runner) نمی‌روند.
FROM public.ecr.aws/docker/library/node:22-bookworm-slim AS builder
WORKDIR /app
RUN apt-get update \
    && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*
ENV NEXT_TELEMETRY_DISABLED=1 \
    NODE_ENV=production \
    ACMS_ENVIRONMENT=production \
    ACMS_DB_PROVIDER=postgresql \
    DATABASE_URL=postgresql://build_user:ci_build_only@127.0.0.1:5432/acms_build?schema=public&sslmode=require \
    DIRECT_URL=postgresql://build_user:ci_build_only@127.0.0.1:5432/acms_build?schema=public&sslmode=require \
    APP_URL=https://build.invalid \
    DEMO_MODE=false \
    NEXT_PUBLIC_DEMO_MODE=false \
    REQUIRE_AV=1 \
    CLAMD_HOST=clamav \
    CLAMD_PORT=3310 \
    AUTH_SECRET=build-only-auth-secret-0123456789-abcdef \
    SESSION_SECRET=build-only-session-secret-0123456789-abcdef \
    DOC_ENC_KEY=build-only-document-key-0123456789-abcdef \
    BACKUP_ENC_KEY=build-only-backup-key-0123456789 \
    ID_ENC_KEY=build-only-identity-encryption-0123456789 \
    ID_HASH_KEY=build-only-identity-hash-key-9876543210 \
    CRON_SECRET=build-only-cron-secret-0123456789-abcdef \
    MOBILE_TOKEN_PEPPER=build-only-mobile-token-pepper-0123456789 \
    ACMS_REQUIRE_VERIFICATION_VIDEO=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

# ---------- Stage 3: runtime ----------
FROM public.ecr.aws/docker/library/node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates openssl ffmpeg \
    && rm -rf /var/lib/apt/lists/* \
    && mkdir -p /app/storage/backups /app/storage/documents /app/storage/media \
    && chown -R node:node /app
COPY --from=builder --chown=node:node /app/scripts/validate-production-env.mjs ./scripts/validate-production-env.mjs
COPY --from=builder --chown=node:node /app/scripts/env-bootstrap.mjs ./scripts/env-bootstrap.mjs
COPY docker/app-entrypoint.sh /usr/local/bin/acms-app-entrypoint.sh
RUN chmod 0755 /usr/local/bin/acms-app-entrypoint.sh
COPY --from=builder --chown=node:node /app/public ./public
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
ENTRYPOINT ["/usr/local/bin/acms-app-entrypoint.sh"]
CMD ["node", "server.js"]
