import test from 'node:test';
import assert from 'node:assert/strict';
import {healthBody} from '../lib/health-core';
const base={latencyMs:5,uptimeSeconds:99,now:new Date('2026-01-01T00:00:00Z')};
test('health: public body exposes only status',()=>{
 const r=healthBody({...base,checks:{database:true,backupStorage:true},detailed:false});
 assert.equal(r.httpStatus,200);assert.deepEqual(Object.keys(r.body).sort(),['service','status']);
});
test('health: failing check gives 503 publicly and in detail',()=>{
 const p=healthBody({...base,checks:{database:false},detailed:false});
 const d=healthBody({...base,checks:{database:false},detailed:true});
 assert.equal(p.httpStatus,503);assert.equal(d.httpStatus,503);
 assert.deepEqual(d.body.checks,{database:false});assert.equal(d.body.uptimeSeconds,99);
});
