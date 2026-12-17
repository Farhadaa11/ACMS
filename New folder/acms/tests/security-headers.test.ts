import test from 'node:test';
import assert from 'node:assert/strict';
import {securityHeaders} from '../lib/security-headers-core';

test('security headers: public production response gets baseline hardening and HSTS',()=>{
 const h=securityHeaders({production:true,preview:false,privatePath:false});
 assert.equal(h['X-Content-Type-Options'],'nosniff');
 assert.equal(h['X-Frame-Options'],'DENY');
 assert.equal(h['Referrer-Policy'],'strict-origin-when-cross-origin');
 assert.equal(h['Cross-Origin-Opener-Policy'],'same-origin');
 assert.equal(h['Cross-Origin-Resource-Policy'],'same-site');
 assert.equal(h['Strict-Transport-Security'],'max-age=31536000; includeSubDomains');
 assert.equal(h['Cache-Control'],undefined);
});

test('security headers: private/API responses are never cached',()=>{
 const h=securityHeaders({production:false,preview:false,privatePath:true});
 assert.equal(h['Cache-Control'],'private, no-store, max-age=0, must-revalidate');
 assert.equal(h['Cross-Origin-Resource-Policy'],'same-origin');
 assert.equal(h['Strict-Transport-Security'],undefined);
});

test('security headers: preview alone never enables cross-origin framing',()=>{
 const h=securityHeaders({production:false,preview:true,privatePath:false});
 assert.equal(h['X-Frame-Options'],'SAMEORIGIN');
 assert.equal(h['X-Permitted-Cross-Domain-Policies'],'none');
 assert.equal(h['Origin-Agent-Cluster'],'?1');
});
