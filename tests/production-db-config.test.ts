import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

test('PostgreSQL schema is the same application model with PostgreSQL provider', () => {
  const sqlite = readFileSync(resolve('prisma/schema.prisma'), 'utf8');
  const pg = readFileSync(resolve('prisma/schema.postgres.prisma'), 'utf8');
  // Formatting/comments and datasource settings differ by provider; compare model definitions only.
  const modelBlocks = (schema: string) => new Map([...schema.matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)].map((m) => [m[1], m[2]]));
  const normalize = (body: string) => body.replace(/\/\/[^\n]*/g, '').replace(/\s+/g, ' ').trim();
  const a = modelBlocks(sqlite), b = modelBlocks(pg);
  assert.deepEqual([...b.keys()].sort(), [...a.keys()].sort());
  for (const [name, body] of a) assert.equal(normalize(b.get(name) ?? ''), normalize(body), `model ${name} differs`);
});

test('production package scripts select PostgreSQL explicitly', () => {
  const pkg = JSON.parse(readFileSync(resolve('package.json'), 'utf8'));
  assert.match(pkg.scripts['db:generate:pg'], /--provider=postgresql/);
  assert.match(pkg.scripts['dev:pg'], /--provider=postgresql/);
  assert.match(pkg.scripts.build, /build-acms\.mjs/);
  assert.match(pkg.scripts['db:migrate:pg'], /db-production\.mjs deploy/);
  assert.match(pkg.scripts['db:preflight:pg'], /db-production\.mjs preflight/);
});


test('PostgreSQL datasource uses a direct URL for Prisma CLI operations', () => {
  const schema = readFileSync(resolve('prisma/schema.postgres.prisma'), 'utf8');
  assert.match(schema, /url\s*=\s*env\(\"DATABASE_URL\"\)/);
  assert.match(schema, /directUrl\s*=\s*env\(\"DIRECT_URL\"\)/);
});
