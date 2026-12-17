import test from 'node:test';
import assert from 'node:assert/strict';
import { assertAuditRechainAllowed,assertLegacyAuditRowsAccepted } from '../scripts/audit-rechain-guard.mjs';

const base={targetUrl:'postgresql://acms@staging.example.net:5432/acms_staging',nodeEnv:'staging',approval:'1',targetKind:'disposable',sourceFrozen:'1',backupVerified:'1',confirmTarget:'staging.example.net:5432/acms_staging'};
test('audit rechain requires frozen source, verified backup, disposable target and exact confirmation',()=>{
 assert.equal(assertAuditRechainAllowed(base),base.confirmTarget);
 for(const [key,value] of [['environment','production'],['approval','0'],['targetKind','production'],['sourceFrozen','0'],['backupVerified','0'],['confirmTarget','other.example.net:5432/acms_staging'],['nodeEnv','production']]) assert.throws(()=>assertAuditRechainAllowed({...base,[key]:value}));
});

test('legacy audit rows require explicit acknowledgement before staging rechain',()=>{
 assert.equal(assertLegacyAuditRowsAccepted(0,undefined),true);
 assert.throws(()=>assertLegacyAuditRowsAccepted(5,undefined),/ACMS_AUDIT_LEGACY_ACCEPTED/);
 assert.equal(assertLegacyAuditRowsAccepted(5,'1'),true);
});
