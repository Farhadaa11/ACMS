import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';

const base={
  NODE_ENV:'production', DEMO_MODE:'false',
  DATABASE_URL:'postgresql://acms:strong-secret@localhost:5432/acms?schema=public&sslmode=require',
  DIRECT_URL:'postgresql://acms:strong-secret@localhost:5432/acms?schema=public&sslmode=require',
  AUTH_SECRET:'a'.repeat(48), SESSION_SECRET:'b'.repeat(48), BACKUP_ENC_KEY:'c'.repeat(48),
  DOC_ENC_KEY:'d'.repeat(48), ID_ENC_KEY:'e'.repeat(48), ID_HASH_KEY:'f'.repeat(48), REQUIRE_AV:'1', CLAMD_HOST:'127.0.0.1', CLAMD_PORT:'3310', APP_URL:'https://acms.gov.af',
  CRON_SECRET:'h'.repeat(48), MOBILE_TOKEN_PEPPER:'i'.repeat(48), PAYMENT_MODE:'MANUAL',
  ACMS_REQUIRE_VERIFICATION_VIDEO:'1',
  NEXT_PUBLIC_DEMO_MODE:'false', ACMS_ALLOW_LEGACY_ANON_PAYMENT:'false',
  WEBAUTHN_ORIGIN:'https://acms.gov.af', WEBAUTHN_RP_ID:'acms.gov.af',
  EMAIL_OTP_ENABLED:'false', OTP_LOGIN_MODE:'off',
};
function validate(extra={}){
  return spawnSync(process.execPath,['scripts/validate-production-env.mjs'],{
    cwd:process.cwd(),encoding:'utf8',env:{...process.env,...base,...extra},
  });
}
test('production environment accepts independent valid identity keys',()=>{
  const r=validate();assert.equal(r.status,0,r.stderr||r.stdout);
});
test('production environment rejects missing identity encryption key',()=>{
  const r=validate({ID_ENC_KEY:''});assert.notEqual(r.status,0);assert.match(r.stderr,/ID_ENC_KEY/);
});
test('production environment rejects short blind-index key',()=>{
  const r=validate({ID_HASH_KEY:'short'});assert.notEqual(r.status,0);assert.match(r.stderr,/ID_HASH_KEY/);
});
test('production environment rejects shared encryption and blind-index key',()=>{
  const r=validate({ID_HASH_KEY:base.ID_ENC_KEY});assert.notEqual(r.status,0);assert.match(r.stderr,/independent/);
});
test('production environment rejects malformed previous rotation key',()=>{
  const r=validate({ID_ENC_KEY_PREV:'short'});assert.notEqual(r.status,0);assert.match(r.stderr,/ID_ENC_KEY_PREV/);
});
test('production environment rejects missing document encryption key',()=>{
  const r=validate({DOC_ENC_KEY:''});assert.notEqual(r.status,0);assert.match(r.stderr,/DOC_ENC_KEY/);
});
test('production environment rejects a short document encryption key',()=>{
  const r=validate({DOC_ENC_KEY:'short'});assert.notEqual(r.status,0);assert.match(r.stderr,/DOC_ENC_KEY/);
});
test('production environment rejects reused document and identity encryption keys',()=>{
  const r=validate({DOC_ENC_KEY:base.ID_ENC_KEY});assert.notEqual(r.status,0);assert.match(r.stderr,/must be independent/);
});
test('production environment rejects an insecure APP_URL',()=>{
  const r=validate({APP_URL:'http://acms.example.org'});assert.notEqual(r.status,0);assert.match(r.stderr,/APP_URL/);
});
test('production environment rejects weak configured cron secrets',()=>{
  const r=validate({CRON_SECRET:'short'});assert.notEqual(r.status,0);assert.match(r.stderr,/CRON_SECRET/);
});
test('production environment requires OTP_PEPPER when OTP login is enabled',()=>{
  const r=validate({OTP_LOGIN_MODE:'required',OTP_PEPPER:''});assert.notEqual(r.status,0);assert.match(r.stderr,/OTP_PEPPER/);
});
test('production environment accepts OTP login with a dedicated pepper',()=>{
  const r=validate({OTP_LOGIN_MODE:'optional',OTP_PEPPER:'g'.repeat(48)});assert.equal(r.status,0,r.stderr||r.stdout);
});
test('production environment rejects unsupported OTP login modes',()=>{
  const r=validate({OTP_LOGIN_MODE:'sometimes'});assert.notEqual(r.status,0);assert.match(r.stderr,/OTP_LOGIN_MODE/);
});

test('production environment allows DATABASE_URL alone for an unpooled PostgreSQL server',()=>{
  const r=validate({DIRECT_URL:''});assert.equal(r.status,0,r.stderr||r.stdout);
});
test('production environment rejects a placeholder direct URL',()=>{
  const r=validate({DIRECT_URL:'postgresql://USER:PASSWORD@localhost:5432/acms?sslmode=require'});assert.notEqual(r.status,0);assert.match(r.stderr,/DIRECT_URL/);
});
test('production environment requires explicit TLS on PostgreSQL URLs',()=>{
  const r=validate({DATABASE_URL:'postgresql://acms:strong-secret@localhost:5432/acms'});assert.notEqual(r.status,0);assert.match(r.stderr,/TLS/);
});

test('production environment rejects placeholder application secrets',()=>{
  const r=validate({AUTH_SECRET:'replace-with-a-random-secret-that-is-long-enough'});assert.notEqual(r.status,0);assert.match(r.stderr,/AUTH_SECRET/);
});

test('production environment requires a reachable ClamAV configuration and cannot disable scanning',()=>{
 const missing=validate({CLAMD_HOST:''});assert.notEqual(missing.status,0);assert.match(missing.stderr,/CLAMD_HOST/);
 const disabled=validate({REQUIRE_AV:'0'});assert.notEqual(disabled.status,0);assert.match(disabled.stderr,/REQUIRE_AV/);
 const badPort=validate({CLAMD_PORT:'70000'});assert.notEqual(badPort.status,0);assert.match(badPort.stderr,/CLAMD_PORT/);
});

test('production environment requires a real public HTTPS APP_URL',()=>{
 const missing=validate({APP_URL:''});assert.notEqual(missing.status,0);assert.match(missing.stderr,/APP_URL/);
 const placeholder=validate({APP_URL:'https://your-domain.example'});assert.notEqual(placeholder.status,0);assert.match(placeholder.stderr,/APP_URL/);
});

test('production environment requires CRON_SECRET and MOBILE_TOKEN_PEPPER',()=>{
 const noCron=validate({CRON_SECRET:''});assert.notEqual(noCron.status,0);assert.match(noCron.stderr,/CRON_SECRET/);
 const noPepper=validate({MOBILE_TOKEN_PEPPER:''});assert.notEqual(noPepper.status,0);assert.match(noPepper.stderr,/MOBILE_TOKEN_PEPPER/);
 const shortPepper=validate({MOBILE_TOKEN_PEPPER:'short'});assert.notEqual(shortPepper.status,0);assert.match(shortPepper.stderr,/MOBILE_TOKEN_PEPPER/);
});

test('production environment rejects demo flags, DEMO payment mode, and legacy anonymous payments',()=>{
 const demoPub=validate({NEXT_PUBLIC_DEMO_MODE:'true'});assert.notEqual(demoPub.status,0);assert.match(demoPub.stderr,/NEXT_PUBLIC_DEMO_MODE/);
 const demoPay=validate({PAYMENT_MODE:'DEMO'});assert.notEqual(demoPay.status,0);assert.match(demoPay.stderr,/PAYMENT_MODE/);
 const badPay=validate({PAYMENT_MODE:'CRYPTO'});assert.notEqual(badPay.status,0);assert.match(badPay.stderr,/PAYMENT_MODE/);
 const legacy=validate({ACMS_ALLOW_LEGACY_ANON_PAYMENT:'true'});assert.notEqual(legacy.status,0);assert.match(legacy.stderr,/ACMS_ALLOW_LEGACY_ANON_PAYMENT/);
});

test('production environment requires the mandatory verification-video gate to be explicitly enabled',()=>{
 const missing=validate({ACMS_REQUIRE_VERIFICATION_VIDEO:''});assert.notEqual(missing.status,0);assert.match(missing.stderr,/ACMS_REQUIRE_VERIFICATION_VIDEO/);
 const disabled=validate({ACMS_REQUIRE_VERIFICATION_VIDEO:'0'});assert.notEqual(disabled.status,0);assert.match(disabled.stderr,/ACMS_REQUIRE_VERIFICATION_VIDEO/);
 const enabled=validate({ACMS_REQUIRE_VERIFICATION_VIDEO:'1'});assert.equal(enabled.status,0,enabled.stderr||enabled.stdout);
});

test('production environment enforces WebAuthn origin/RP consistency with APP_URL when configured',()=>{
 const badOrigin=validate({WEBAUTHN_ORIGIN:'https://other.example.org'});assert.notEqual(badOrigin.status,0);assert.match(badOrigin.stderr,/WEBAUTHN_ORIGIN/);
 const badRp=validate({WEBAUTHN_RP_ID:'other.example.org'});assert.notEqual(badRp.status,0);assert.match(badRp.stderr,/WEBAUTHN_RP_ID/);
 const good=validate({WEBAUTHN_ORIGIN:'https://acms.gov.af',WEBAUTHN_RP_ID:'acms.gov.af'});assert.equal(good.status,0,good.stderr||good.stdout);
});
