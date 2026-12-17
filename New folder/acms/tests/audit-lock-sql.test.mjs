import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// Dependency-free regression guard: Prisma queryRaw must not deserialize PostgreSQL's void result.
test('PostgreSQL audit advisory lock projects a Prisma-readable value', async () => {
  const source = await readFile(new URL('../lib/audit-chain.ts', import.meta.url), 'utf8');
  assert.match(source, /SELECT pg_advisory_xact_lock\(1094925651, 1096111177\)::text AS locked/);
  assert.doesNotMatch(source, /SELECT pg_advisory_xact_lock\(1094925651, 1096111177\)'\)/);
});
