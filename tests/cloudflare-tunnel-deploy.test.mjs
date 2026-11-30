import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, existsSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { buildFiles, validateAppUrl, main } from '../scripts/generate-secrets.mjs';
import { parseEnvFile } from '../scripts/env-bootstrap.mjs';

const REAL = 'https://consulate.mydomain.org';
test('generated env passes the real production validator unchanged', () => {
  const f = buildFiles(REAL);
  const prod = parseEnvFile(f['.env.production']); const dot = parseEnvFile(f['.env']);
  const dbUrl = `postgresql://acms_user:${dot.POSTGRES_PASSWORD}@db:5432/acms_production?schema=public&sslmode=require&connect_timeout=15`;
  const env = { PATH: process.env.PATH, ...prod, DATABASE_URL: dbUrl, DIRECT_URL: dbUrl, REQUIRE_AV: '1', CLAMD_HOST: 'clamav', CLAMD_PORT: '3310' };
  const out = execFileSync(process.execPath, ['scripts/validate-production-env.mjs', '--production'], { env, encoding: 'utf8' });
  assert.match(out, /validation passed/);
});
test('all dedicated secrets are long, distinct and placeholder-free', () => {
  const p = parseEnvFile(buildFiles(REAL)['.env.production']);
  const keys = ['AUTH_SECRET', 'SESSION_SECRET', 'DOC_ENC_KEY', 'BACKUP_ENC_KEY', 'ID_ENC_KEY', 'ID_HASH_KEY', 'MOBILE_TOKEN_PEPPER', 'CRON_SECRET'];
  for (const k of keys) assert.ok(Buffer.byteLength(p[k]) >= 24, k);
  assert.equal(new Set(keys.map((k) => p[k])).size, keys.length);
  assert.ok(Buffer.byteLength(p.MOBILE_TOKEN_PEPPER) >= 32);
  assert.equal(p.DEMO_MODE, 'false');
});
test('postgres password is URL-safe hex', () => { assert.match(parseEnvFile(buildFiles(REAL)['.env']).POSTGRES_PASSWORD, /^[0-9a-f]{48}$/); });
test('app url must be a real bare https origin', () => {
  assert.equal(validateAppUrl('https://consulate.mydomain.org/'), REAL);
  for (const bad of ['http://x.org', 'https://acms.example.gov.af', 'https://u:p@x.org', 'https://x.org/path', 'https://x.org?a=1', 'nope']) assert.throws(() => validateAppUrl(bad), undefined, bad);
});
test('files are 0600 and existing files are never overwritten without --force', () => {
  const dir = mkdtempSync(join(tmpdir(), 'acms-sec-'));
  const log = console.log; console.log = () => {};
  try { main(['--app-url', REAL, '--dir', dir]); } finally { console.log = log; }
  for (const n of ['.env', '.env.production']) { assert.ok(existsSync(join(dir, n))); assert.equal(statSync(join(dir, n)).mode & 0o777, 0o600); }
  assert.throws(() => main(['--app-url', REAL, '--dir', dir]), /refusing to overwrite/);
  const before = readFileSync(join(dir, '.env.production'), 'utf8');
  console.log = () => {}; try { main(['--app-url', REAL, '--dir', dir, '--force']); } finally { console.log = log; }
  assert.notEqual(readFileSync(join(dir, '.env.production'), 'utf8'), before);
});
test('script never prints secrets', () => {
  const dir = mkdtempSync(join(tmpdir(), 'acms-sec-'));
  const r = spawnSync(process.execPath, ['scripts/generate-secrets.mjs', '--app-url', REAL, '--dir', dir], { encoding: 'utf8' });
  const secretVal = parseEnvFile(readFileSync(join(dir, '.env.production'), 'utf8')).AUTH_SECRET;
  assert.equal(r.status, 0); assert.ok(!r.stdout.includes(secretVal) && !r.stderr.includes(secretVal));
});
test('cloudflare compose override joins the internal network and requires a tunnel token', () => {
  const y = readFileSync('compose.cloudflare.yaml', 'utf8');
  assert.match(y, /TUNNEL_TOKEN:\s*\$\{TUNNEL_TOKEN:\?/); assert.match(y, /acms-internal/); assert.doesNotMatch(y, /ports:/);
});
test('docker build stage supplies validator-safe build-only env (why Docker works and Workers Builds does not)', () => {
  const d = readFileSync('Dockerfile', 'utf8'); assert.match(d, /build-only-auth-secret/); assert.match(d, /DATABASE_URL=postgresql:/);
});
