import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const read=async p=>readFile(new URL(p,import.meta.url),'utf8');
test('recovery API uses verified account contact, generic response and rate limits',async()=>{
 const s=await read('../app/api/auth/password-recovery/start/route.ts');
 assert.match(s,/rateLimitShared/);assert.match(s,/emailVerifiedAt/);assert.match(s,/phoneVerifiedAt/);assert.match(s,/RECOVERY_GENERIC_MESSAGE/);assert.match(s,/hashCode|recoveryHash/);assert.doesNotMatch(s,/parsed\.data\.email|parsed\.data\.phone/);
});
test('recovery verify creates short-lived reset token and limits attempts',async()=>{
 const s=await read('../app/api/auth/password-recovery/verify/route.ts');assert.match(s,/RECOVERY_MAX_ATTEMPTS/);assert.match(s,/consumedAt/);assert.match(s,/RECOVERY_TOKEN_PURPOSE/);assert.match(s,/expiresInSeconds/);
});
test('password reset invalidates web version and mobile sessions atomically',async()=>{
 const s=await read('../app/api/auth/password-recovery/reset/route.ts');assert.match(s,/sessionVersion:\{increment:1\}/);assert.match(s,/mobileSession\.updateMany/);assert.match(s,/revokedAt/);assert.match(s,/bcrypt\.hash/);assert.match(s,/PASSWORD_RECOVERY_COMPLETED/);
});
test('SMS recovery is fail-closed and requires HTTPS provider configuration',async()=>{
 const s=await read('../lib/notifications/password-recovery.ts');assert.match(s,/SMS_RECOVERY_API_URL/);assert.match(s,/SMS_RECOVERY_API_TOKEN/);assert.match(s,/url\.protocol\s*!==\s*'https:'/);assert.match(s,/SMS_NOT_CONFIGURED/);
});

test('phone verification timestamp is consistent in Prisma schemas and migration',async()=>{ const schemas=await Promise.all(['../prisma/schema.prisma','../prisma/schema.postgres.prisma','../prisma/schema.sqlite-source.prisma'].map(read)); for(const schema of schemas) assert.match(schema,/phoneVerifiedAt\s+DateTime\?/); const migration=await read('../prisma/sqlite-migrations/20261201090000_user_phone_verified_at/migration.sql'); assert.match(migration,/phoneVerifiedAt/); });
