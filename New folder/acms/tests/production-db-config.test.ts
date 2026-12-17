import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('PostgreSQL schema is the same application model with PostgreSQL provider', () => {
  const sqlite = readFileSync(new URL('../prisma/schema.prisma', import.meta.url), 'utf8')
    .replace(/^datasource db \{[\s\S]*?\n\}\n/m, '');
  const pg = readFileSync(new URL('../prisma/schema.postgres.prisma', import.meta.url), 'utf8')
    .replace(/^\/\/.*\n/, '')
    .replace(/^datasource db \{[\s\S]*?\n\}\n/m, '');
  assert.equal(pg, sqlite);
});

test('production package scripts select PostgreSQL explicitly', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.match(pkg.scripts['db:generate:pg'], /--provider=postgresql/);
  assert.match(pkg.scripts['dev:pg'], /--provider=postgresql/);
  assert.match(pkg.scripts.build, /build-acms\.mjs/);
  assert.match(pkg.scripts['db:migrate:pg'], /db-production\.mjs deploy/);
  assert.match(pkg.scripts['db:preflight:pg'], /db-production\.mjs preflight/);
});


test('PostgreSQL datasource uses a direct URL for Prisma CLI operations', () => {
  const schema = readFileSync(new URL('../prisma/schema.postgres.prisma', import.meta.url), 'utf8');
  assert.match(schema, /url\s*=\s*env\(\"DATABASE_URL\"\)/);
  assert.match(schema, /directUrl\s*=\s*env\(\"DIRECT_URL\"\)/);
});
