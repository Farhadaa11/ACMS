import test from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';import {parseEnvFile} from '../scripts/env-bootstrap.mjs';
const luhn=d=>{let s=0,a=false;for(let i=d.length-1;i>=0;i--){let n=+d[i];if(a){n*=2;if(n>9)n-=9}s+=n;a=!a}return s%10===0};
test('.env.sqlite.example: واریز بانکی و فیش فعال است و حساب نمونه معتبر است',()=>{
 const e=parseEnvFile(readFileSync(new URL('../.env.sqlite.example',import.meta.url),'utf8'));
 assert.equal(e.PAYMENT_MODE,'manual');
 assert.match(e.BANK_CARD_NUMBER,/^\d{16}$/);assert.ok(luhn(e.BANK_CARD_NUMBER),'Luhn');
 assert.match(e.BANK_IBAN,/^IR\d{24}$/);
 for(const k of ['AUTH_SECRET','SESSION_SECRET','DOC_ENC_KEY'])assert.ok((e[k]||'').length>=32,k+' برای ذخیرهٔ فیش لازم است')});
test('compose.dev.yaml حساب بانکی را هم‌راه PAYMENT_MODE می‌دهد',()=>{
 const y=readFileSync(new URL('../compose.dev.yaml',import.meta.url),'utf8');
 assert.match(y,/PAYMENT_MODE: manual/);assert.match(y,/BANK_CARD_NUMBER:/);assert.match(y,/BANK_IBAN:/)});
