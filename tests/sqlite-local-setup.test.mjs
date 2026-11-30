import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const env = readFileSync(new URL('../.env.sqlite.example', import.meta.url), 'utf8');
const push = readFileSync(new URL('../scripts/sqlite-db-push.mjs', import.meta.url), 'utf8');

test('SQLite quick setup generates the SQLite client, syncs schema, then seeds demo data', () => {
  assert.match(pkg.scripts['setup:sqlite'], /generate-prisma\.mjs --provider=sqlite/);
  assert.match(pkg.scripts['setup:sqlite'], /sqlite-db-push.mjs/);
  assert.match(pkg.scripts['setup:sqlite'], /db:seed/);
});

test('SQLite example config explicitly selects file database and local demo mode', () => {
  assert.match(env, /^ACMS_DB_PROVIDER="sqlite"$/m);
  assert.match(env, /^DATABASE_URL="file:\.\/dev\.db"$/m);
  assert.match(env, /^DEMO_MODE="true"$/m);
});

test('SQLite db push refuses production and non-file URLs and uses SQLite schema only', () => {
  assert.match(push, /environment === 'production'/);
  assert.match(push, /startsWith\('file:'\)/);
  assert.match(push, /prisma\/schema\.prisma/);
  assert.doesNotMatch(push, /schema\.postgres\.prisma/);
});

test('demo seed is repeatable and does not duplicate sample announcements', () => {
  const seed = readFileSync(new URL('../prisma/seed.ts', import.meta.url), 'utf8');
  assert.match(seed, /announcement\.findFirst\(\{where:\{title\}\}\)/);
  assert.match(seed, /if\(!exists\)await db\.announcement\.create/);
  assert.doesNotMatch(seed, /announcement\.createMany/);
});
