import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateRecoveryCode,generateRecoveryToken,identifierHash,maskEmail,maskPhone,normalizeIdentifier,normalizeRecoveryCode,recoveryHash,validNewPassword} from '../lib/password-recovery-core';

test('password recovery OTP is six numeric digits and token has high entropy shape',()=>{
 const code=generateRecoveryCode();assert.match(code,/^\d{6}$/);
 const token=generateRecoveryToken();assert.match(token,/^[A-Za-z0-9_-]{40,}$/);assert.notEqual(token,generateRecoveryToken());
});
test('recovery hashing is purpose-separated and secret-keyed',()=>{
 const h=recoveryHash('123456','PASSWORD_RECOVERY','secret-1');assert.notEqual(h,recoveryHash('123456','OTHER','secret-1'));assert.notEqual(h,recoveryHash('123456','PASSWORD_RECOVERY','secret-2'));
});
test('identifier normalization and privacy masks',()=>{
 assert.equal(normalizeIdentifier('  USER@Example.COM  '),'user@example.com');assert.notEqual(identifierHash('a'),identifierHash('b'));
 assert.match(maskEmail('farhad@example.com'),/^f\*+@example\.com$/);assert.match(maskPhone('+93771234567'),/^937\*+67$/);
});
test('OTP accepts Dari and Arabic digits and password rules are enforced',()=>{
 assert.equal(normalizeRecoveryCode('۱۲۳۴۵۶'),'123456');assert.equal(normalizeRecoveryCode('١٢٣٤٥٦'),'123456');
 assert.equal(validNewPassword('Abcdef123!'),true);assert.equal(validNewPassword('abcdef123!'),false);assert.equal(validNewPassword('Abc123!'),false);assert.equal(validNewPassword('Abcdefghijklmnopqrstuvwxyz123!'),true);assert.equal(validNewPassword('A'.repeat(73)+'a1!'),false);
});
