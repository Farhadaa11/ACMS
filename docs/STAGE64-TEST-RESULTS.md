# ACMS Stage 64 — Test Results (in progress)

## Executed suites

| Batch | Scope | Result |
|---|---|---:|
| Targeted TypeScript tests (current) | production DB config, MFA, appointment calendar, Stage 37, security, service docs/gate, special identity, official-form Stage 48 | **68/68 PASS** |
| Additional pure TypeScript tests | case progress, face snapshot core, generated official forms, service form, passport paths, witness rules | **39/39 PASS** |
| Node-only tests + Stage 58 | schema parity, DB provider, payment example, production env, lockfile, migration safety, runner, Stage 58 flow/access | **73/73 PASS** |
| Infrastructure/deploy static Node batch | audit-lock SQL, engine integration guard, Cloudflare deploy guard, initial-admin | **16/16 PASS** |
| `npm run test:deploy` | Cloudflare tunnel/deploy guard + initial-admin checks | **12/12 PASS** (overlaps previous batch) |

Batches overlap. Do not add these counts to claim a unique total test count.


## Full project test/build attempts

- `npm test`: blocked immediately with `tsx: not found` (exit 127). Root command now includes the eight previously omitted pure tests.
- Full project `tsc --noEmit`: attempted with globally installed TypeScript 5.8.3 (project declares 5.6.3); produced **7,985 diagnostics** because dependencies and type packages are absent. Errors include unresolved React/Next/Expo/Prisma/Node types and JSX cascades. This is not a valid complete project typecheck result.
- Focused strict TypeScript check of Stage 64 changed source/test files: **passed** with global TypeScript and global Node typings, `esModuleInterop` enabled.
- Isolated type-resolution check of an Android consumer importing `ApplicationItem`/`ApplicationsPage` from `applicationsContract.mjs`: **passed** after the `.d.mts` declaration fix.


## Not executed / blocked

- Next production build
- Project-version TypeScript typecheck
- ESLint
- Prisma validate/generate
- SQLite runtime integration or migrations
- PostgreSQL runtime integration or migrations
- Backup/restore against a live DB engine
- Android full typecheck/build
- EAS build
- Live Web↔Android API integration scenarios
- OCR/face/liveness hardware and asset validation
- Government API connections
- Performance benchmarks and P95/P99

Historical Stage A/B counts are not re-counted here as Stage 64 execution evidence.
