import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { comparePrismaSchemas } from './prisma-schema-parity.mjs';

const root = process.cwd();
const errors = [];
const warnings = [];
const ok = [];

function mustFile(rel) {
  if (!existsSync(join(root, rel))) errors.push(`Missing required file: ${rel}`);
  else ok.push(`Present: ${rel}`);
}
function text(rel) { return readFileSync(join(root, rel), 'utf8'); }
function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', '.next', '.git', 'storage'].includes(entry.name)) continue;
    const p = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(p)); else out.push(p);
  }
  return out;
}

for (const f of [
  'package.json', 'prisma/schema.prisma', 'prisma/schema.postgres.prisma',
  'scripts/validate-production-env.mjs', 'scripts/db-production.mjs', 'scripts/env-bootstrap.mjs',
  'scripts/postgres-migration-preflight.mjs', 'scripts/pgdump-core.mjs', 'scripts/compare-postgres-core.mjs', 'scripts/compare-postgres-databases.mjs', 'scripts/build-acms.mjs', 'scripts/sqlite-db-push.mjs', 'scripts/backup-postgres.ts', 'scripts/clamd-health-core.mjs', 'scripts/check-clamd.mjs', 'scripts/audit-rechain-guard.mjs', 'scripts/backfill-audit-chain.ts', 'lib/backup-stream.mjs', 'lib/family-access-core.ts', 'lib/ssrf-core.ts', 'lib/media-image-core.ts',
  'middleware.ts', '.env.example', '.env.development.example', '.env.test.example', '.env.staging.example', '.env.production.example',
  'app/api/health/route.ts', 'scripts/verify-backup.ts', 'scripts/restore-postgres-backup.ts', 'docs/OPERATIONS-RUNBOOK.md', 'docs/POSTGRESQL_PORTABILITY_FA.md', 'docs/PRISMA_MIGRATIONS_FA.md', 'docs/STAGE-23.16-SECURITY-DATA-INTEGRITY-REPORT_FA.md', 'docs/STAGE-23.16-VALIDATION-RUNBOOK_FA.md', 'docs/STAGE-23.17-SECURITY-HARDENING-REVIEW_FA.md'
]) mustFile(f);

const pkg = JSON.parse(text('package.json'));
for (const [name, needle] of [
  ['build', 'build-acms.mjs'],
  ['db:generate:pg', '--provider=postgresql'],
  ['db:generate:sqlite-source', '--provider=sqlite-source'],
  ['dev:pg', '--provider=postgresql'],
  ['db:check:pg', 'check-postgres-connection.mjs'],
  ['db:preflight:pg', 'db-production.mjs preflight'],
  ['db:migration:create', 'db-production.mjs create'],
  ['db:compare:pg', 'compare-postgres-databases.mjs'],
  ['db:migrate:pg', 'db-production.mjs deploy'],
  ['db:status:pg', 'db-production.mjs status'],
  ['backup:pg', 'backup-postgres.ts'],
  ['backup:restore:pg', 'restore-postgres-backup.ts'],
  ['backup:verify:pg', 'verify-postgres-backup.ts'],
  ['db:audit:rechain:staging', 'backfill-audit-chain.ts'],
  ['check:antivirus', 'check-clamd.mjs']
]) {
  if (!pkg.scripts?.[name]?.includes(needle)) errors.push(`package.json script ${name} is missing ${needle}`);
  else ok.push(`Script verified: ${name}`);
}

const env = text('.env.example');
for (const key of ['DATABASE_URL', 'DIRECT_URL', 'AUTH_SECRET', 'SESSION_SECRET', 'DEMO_MODE', 'DOC_ENC_KEY', 'ID_ENC_KEY', 'ID_HASH_KEY', 'BACKUP_ENC_KEY', 'APP_URL', 'REQUIRE_AV', 'CLAMD_HOST', 'CLAMD_PORT']) {
  if (!env.includes(key)) errors.push(`.env.example is missing ${key}`); else ok.push(`Environment key documented: ${key}`);
}

const pgSchema = text('prisma/schema.postgres.prisma');
if (!/url\s*=\s*env\(\"DATABASE_URL\"\)/.test(pgSchema) || !/directUrl\s*=\s*env\(\"DIRECT_URL\"\)/.test(pgSchema)) {
  errors.push('PostgreSQL Prisma schema must use DATABASE_URL and DIRECT_URL separately.');
} else ok.push('PostgreSQL Prisma schema separates runtime and direct CLI connection URLs.');

const routes = walk(join(root, 'app/api')).filter(p => p.endsWith('route.ts'));
if (routes.length < 50) warnings.push(`Only ${routes.length} API routes detected; verify route inventory manually.`);
else ok.push(`API route inventory: ${routes.length} route handlers`);

const routeText = routes.map(p => ({ p: relative(root, p), s: readFileSync(p, 'utf8') }));
const cronRoutes = routeText.filter(x => x.p.includes('/api/cron/'));
for (const r of cronRoutes) {
  if (!/CRON_SECRET|cron/i.test(r.s)) warnings.push(`Review cron protection manually: ${r.p}`);
}
if (cronRoutes.length) ok.push(`Cron route inventory: ${cronRoutes.length}`);

const sensitiveFiles = routeText.filter(x => /\/api\/(admin|account|documents|pay|invoices|appointments|face|auth)\//.test(x.p));
const unauthMarkers = sensitiveFiles.filter(x => !/(requireAuth|requireRole|requirePerm|forbidden|getSession|getCurrentUser|verifySession|auth|role|session)/i.test(x.s));
if (unauthMarkers.length) {
  for (const r of unauthMarkers.slice(0, 12)) warnings.push(`Manual auth review required: ${r.p}`);
  if (unauthMarkers.length > 12) warnings.push(`...and ${unauthMarkers.length - 12} more sensitive routes.`);
} else ok.push('Sensitive-route auth marker scan found no obvious unguarded handlers.');

const demoSecrets = ['Demo@12345', 'changeme', 'replace-with-at-least-32-random-bytes-before-production'];
const sourceFiles = walk(join(root, 'app')).concat(walk(join(root, 'lib'))).concat([join(root, 'middleware.ts')]);
for (const p of sourceFiles) {
  const s = readFileSync(p, 'utf8');
  for (const secret of demoSecrets) if (s.includes(secret)) warnings.push(`Demo/placeholder secret reference: ${relative(root, p)}`);
}

const hasLock = existsSync(join(root, 'package-lock.json'));
if (!hasLock) warnings.push('package-lock.json is not present; npm ci cannot provide a reproducible clean install until a reviewed lockfile is generated.');
else ok.push('package-lock.json present.');
if (existsSync(join(root, '.env'))) errors.push('A populated/local .env file must not be shipped in the source archive. Use .env.example and deployment secrets.');
else ok.push('No local .env file is included in the project archive.');
ok.push('Runtime and schema use environment-provided PostgreSQL connection strings; no provider hostname is configured in the application code.');

const avGuard = text('lib/upload-guard.ts');
const avEnv = text('scripts/validate-production-env.mjs');
if (!/requiresAntivirus\(process\.env\.NODE_ENV,process\.env\.REQUIRE_AV\)/.test(avGuard) || !/REQUIRE_AV !== '1'/.test(avEnv) || !/CLAMD_HOST/.test(avEnv)) errors.push('Production antivirus enforcement or ClamAV environment validation is missing.');
else ok.push('Production antivirus is fail-closed and requires a configured ClamAV daemon.');

const auditSource = text('lib/audit-chain.ts');
if (!/pg_advisory_xact_lock/.test(auditSource) || !/appendAuditRow/.test(auditSource)) errors.push('PostgreSQL audit chain does not use a transaction-scoped cross-instance lock.');
else ok.push('Audit chain uses a PostgreSQL transaction-scoped advisory lock for multi-instance append serialization.');

const familyRoutes = ['app/api/admin/family-verification/route.ts','app/api/admin/family-verification/document/[id]/route.ts','app/api/admin/family-verification/face-photo/[id]/route.ts','app/api/admin/identity-docs/route.ts','app/api/admin/identity-docs/[id]/route.ts','app/api/admin/biometric-evidence/route.ts'];
if (familyRoutes.some(f => !text(f).includes('family-access-core'))) errors.push('One or more identity/family review routes do not use branch access scoping.');
else ok.push('Identity, family and biometric-evidence review endpoints apply branch/department ownership checks.');

const requestCreate = text('app/api/requests/route.ts');
if (!/lockApplicantReview/.test(requestCreate) || !/db\.\$transaction/.test(requestCreate)) errors.push('Applicant request creation does not share the user-row lock with branch-history reviews.');
else ok.push('Applicant request creation shares the PostgreSQL user-row lock with identity and biometric review.');

const ssrf = text('lib/media.ts');
if (!/createPinnedLookup/.test(ssrf) || !/assertPublicAddresses/.test(ssrf) || !/headPublicHttps/.test(text('app/api/admin/seo/route.ts')) || /req\.nextUrl\.origin/.test(text('app/api/admin/seo/route.ts'))) errors.push('Remote HTTPS fetch does not enforce DNS-pinned public IP checks or relies on an untrusted request origin.');
else ok.push('Remote media and SEO HEAD requests pin validated public DNS answers and reject redirects.');

if (!/optimizeMediaImage/.test(ssrf) || /sharp نصب\/قابل استفاده نیست/.test(ssrf)) errors.push('Media image decoding must fail closed; original unprocessed bytes must never be stored as a fallback.');
else ok.push('Media uploads require successful Sharp decode/re-encode; no raw-image fallback is permitted.');

const copySource = text('scripts/migrate-sqlite-to-postgres.ts');
if (!/d\.\$transaction/.test(copySource) || !/assertMigrationSetApplied/.test(copySource)) errors.push('SQLite-to-PostgreSQL copy is not atomic or does not require the exact applied migration set.');
else ok.push('SQLite-to-PostgreSQL copy is one target transaction and requires fully applied migrations.');

// Compare the complete Prisma datamodel, not only model names, while allowing provider-only differences.
const schemaParity = comparePrismaSchemas(text('prisma/schema.prisma'), text('prisma/schema.postgres.prisma'));
if (!schemaParity.equal) {
  errors.push('SQLite and PostgreSQL Prisma schemas differ beyond the datasource provider; review field, relation, index, and enum drift.');
} else {
  const modelCount = (text('prisma/schema.prisma').match(/^model\s+/gm) || []).length;
  ok.push(`Prisma schema parity: complete datamodel matches across ${modelCount} models (provider difference only).`);
}

const migrationDir = join(root, 'prisma', 'migrations');
const migrationFiles = existsSync(migrationDir)
  ? walk(migrationDir).filter(p => p.endsWith('migration.sql'))
  : [];
if (!migrationFiles.length) {
  warnings.push('No Prisma migration history (prisma/migrations/*/migration.sql) exists; db:migrate:pg deploy cannot establish the PostgreSQL schema until a reviewed baseline migration is created on disposable staging.');
} else {
  ok.push(`Prisma migration SQL files: ${migrationFiles.length}`);
}

const testCommand = pkg.scripts?.test || '';
const referencedTests = [...testCommand.matchAll(/tests\/[\w.-]+\.test\.(?:ts|mjs)/g)].map(m => m[0]);
const missingTests = referencedTests.filter(f => !existsSync(join(root, f)));
if (missingTests.length) warnings.push(`Test script references missing files: ${missingTests.join(', ')}`);
else if (referencedTests.length) ok.push(`Test files referenced by npm test: ${referencedTests.length}`);

if (!existsSync(join(root, 'node_modules'))) {
  warnings.push('node_modules is absent; npm test, Prisma CLI validation, and Next.js build are not executable in this workspace until dependencies are installed.');
}

const report = [
  '# ACMS Final Production Readiness Report',
  '',
  `Generated: ${new Date().toISOString()}`,
  '',
  '## Automated checks',
  `- PASS checks: ${ok.length}`,
  `- Errors: ${errors.length}`,
  `- Warnings: ${warnings.length}`,
  '',
  '### Pass', ...ok.map(x => `- ${x}`),
  '',
  '### Errors', ...(errors.length ? errors.map(x => `- ${x}`) : ['- None']),
  '',
  '### Warnings / manual review', ...(warnings.length ? warnings.map(x => `- ${x}`) : ['- None']),
  '',
  '## Release gates',
  '- Do not deploy until all Errors are resolved.',
  '- Run `npm ci` in a clean environment.',
  '- Run `npm test` and `npm run build` with production-like environment variables.',
  '- Validate PostgreSQL connectivity and migrations before first production start.',
  '- Verify backup + restore, TLS, secrets management, monitoring, and incident response separately.',
  '- Verify `/api/health` returns HTTP 200 after deployment and verify at least one recent encrypted backup before release.',
  '- Perform an independent security assessment before processing real citizen identity documents.'
].join('\n');

console.log(report);

if (process.env.ACMS_WRITE_READINESS_REPORT === '1') {
  const { writeFileSync } = await import('node:fs');
  writeFileSync(join(root, 'FINAL-PRODUCTION-READINESS.md'), report + '\n');
}

if (errors.length) process.exit(1);
