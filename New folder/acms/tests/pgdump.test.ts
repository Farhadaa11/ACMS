import test from 'node:test';
import assert from 'node:assert/strict';
import {pgDumpInvocation} from '../lib/pgdump-core';
test('رمز در آرگومان‌ها نیست و فقط در PGPASSWORD است',()=>{
  const r=pgDumpInvocation('postgresql://acms:p%40ss%2Fw0rd@db.example.com:6543/acmsdb?sslmode=require&schema=public');
  assert.equal(r.env.PGPASSWORD,'p@ss/w0rd');assert.equal(r.env.PGSSLMODE,'require');
  assert.ok(!r.args.join(' ').includes('p@ss'));assert.ok(r.args.includes('db.example.com'));assert.ok(r.args.includes('6543'));assert.ok(r.args.includes('acmsdb'));
});
test('نوع یا نام نامعتبر رد می‌شود',()=>{
  assert.throws(()=>pgDumpInvocation('file:./dev.db'));
  assert.throws(()=>pgDumpInvocation('postgresql://u:p@h/db;rm -rf'));
  assert.throws(()=>pgDumpInvocation('not a url'));
});
