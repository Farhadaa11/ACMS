import test from 'node:test';
import assert from 'node:assert/strict';
import { appendAuditRow, verifyChain, rechainAuditRows, computeHash, type AuditRow } from '../lib/audit-chain.ts';

test('PostgreSQL audit append acquires a transaction-scoped advisory lock', async () => {
  let query = '';
  const tx: any = { $queryRawUnsafe: async (sql: string) => { query = sql; return []; }, auditLog: { findFirst: async () => null, create: async () => undefined } };
  await appendAuditRow(tx, { id: 'a', userId: null, action: 'TEST', target: null, ipAddress: null, detail: null }, 'postgresql');
  assert.match(query, /pg_advisory_xact_lock\(1094925651, 1096111177\)::text AS locked/);
});

test('SQLite audit append does not issue PostgreSQL-only lock SQL', async () => {
  const tx: any = { $queryRawUnsafe: async () => { throw new Error('must not call'); }, auditLog: { findFirst: async () => null, create: async () => undefined } };
  await appendAuditRow(tx, { id: 'a', userId: null, action: 'TEST', target: null, ipAddress: null, detail: null }, 'sqlite');
});

test('concurrent writers from separate clients produce one verifiable linear chain', async () => {
  const rows: AuditRow[] = [];
  let lockTail = Promise.resolve();
  const transaction = async (input: Omit<AuditRow, 'prevHash' | 'hash' | 'createdAt'>) => {
    let release!: () => void;
    let acquired = false;
    const tx: any = {
      $queryRawUnsafe: async () => {
        const previous = lockTail;
        lockTail = new Promise<void>(resolve => { release = resolve; });
        await previous;
        acquired = true;
      },
      auditLog: {
        findFirst: async () => rows.length ? { hash: rows.at(-1)!.hash, createdAt: rows.at(-1)!.createdAt } : null,
        create: async ({ data }: any) => { rows.push(data); },
      },
    };
    try { await appendAuditRow(tx, input, 'postgresql'); }
    finally { if (acquired) release(); }
  };
  await Promise.all(Array.from({ length: 40 }, (_, i) => transaction({ id: `id-${i}`, userId: null, action: `A${i}`, target: null, ipAddress: null, detail: null })));
  rows.sort((a,b)=>a.createdAt.getTime()-b.createdAt.getTime());
  const result = verifyChain(rows);
  assert.equal(rows.length, 40);
  assert.equal(result.ok, true);
  assert.equal(result.checked, 40);
});

test('staging rechain converts interleaved legacy rows into one complete verifiable chain', () => {
 const base: any[]=[];let prev:string|null=null;for(let i=0;i<3;i++){const fields={id:`h${i}`,userId:null,action:`A${i}`,target:null,ipAddress:null,detail:null,createdAt:new Date(1000+i*1000)};const hash=computeHash(prev,fields);base.push({...fields,prevHash:prev,hash});prev=hash;}
 const legacy={id:'legacy',userId:null,action:'OLD',target:null,ipAddress:null,detail:null,createdAt:new Date(1500),prevHash:null,hash:null};
 const before=verifyChain([base[0],legacy,base[1],base[2]]);assert.equal(before.ok,true);assert.equal(before.complete,false);
 const rebuilt=rechainAuditRows([...base,legacy]);const after=verifyChain(rebuilt);assert.equal(after.ok,true);assert.equal(after.complete,true);assert.equal(after.checked,4);
});
