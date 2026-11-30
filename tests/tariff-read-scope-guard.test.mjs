import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const route = await readFile(new URL('../app/api/admin/tariffs/route.ts', import.meta.url), 'utf8');
const core = await readFile(new URL('../lib/tariff-core.ts', import.meta.url), 'utf8');

test('tariff reader scope fails closed when a non-super actor has no branch', () => {
  assert.match(core, /if \(role === 'SUPER_ADMIN'\) return \{ kind: 'all' as const \}/);
  assert.match(core, /if \(!consulateId\) return \{ kind: 'none' as const \}/);
});

test('tariff API constrains branch readers to own-branch and global tariffs', () => {
  assert.match(route, /tariffReadScope\(u\.role,u\.consulateId\)/);
  assert.match(route, /scope\.kind==='none'\)return forbidden\(\)/);
  assert.match(route, /OR:\[\{consulateId:scope\.consulateId\},\{consulateId:null\}\]/);
  assert.match(route, /where:consulateWhere/);
  assert.match(route, /pickTariff\(rows,s\.id,tariffConsulateId,now\)/);
});
