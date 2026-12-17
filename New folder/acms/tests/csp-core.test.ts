import test from 'node:test';
import assert from 'node:assert/strict';
import {makeNonce,buildCsp,alwaysEnforcedCsp,cspHeaders} from '../lib/csp-core';
import {originAllowed,cronExempt} from '../lib/csrf-core';

const N='AAAAAAAAAAAAAAAAAAAAAA==';
test('csp: nonce is random, base64 and long enough',()=>{
 const a=makeNonce(),b=makeNonce();
 assert.match(a,/^[A-Za-z0-9+/=]{22,}$/);assert.notEqual(a,b);
});
test('csp: production has nonce, no unsafe-eval and no unsafe-inline in script-src',()=>{
 const c=buildCsp({nonce:N,production:true,preview:false});
 const script=c.split('; ').find(x=>x.startsWith('script-src '))!;
 assert.ok(script.includes(`'nonce-${N}'`));
 const tok=script.split(' ');assert.ok(!tok.includes("'unsafe-eval'"));assert.ok(!tok.includes("'unsafe-inline'"));
 assert.ok(script.includes("'wasm-unsafe-eval'"));
 assert.ok(c.includes("frame-ancestors 'none'")&&c.includes("object-src 'none'"));
});
test('csp: development may use unsafe-eval; preview allows self framing only',()=>{
 assert.ok(buildCsp({nonce:N,production:false,preview:false}).split(/[ ;]+/).includes("'unsafe-eval'"));
 assert.ok(buildCsp({nonce:N,production:true,preview:true}).includes("frame-ancestors 'self'"));
});
test('csp: invalid nonce is rejected (no header injection)',()=>{
 assert.throws(()=>buildCsp({nonce:"x'; script-src *",production:true,preview:false}));
});
test('csp: default is report-only with the safe subset enforced; enforce switches to full policy',()=>{
 const ro=cspHeaders({nonce:N,production:true,preview:false,enforce:false});
 assert.equal(ro.enforced['Content-Security-Policy'],alwaysEnforcedCsp(false));
 assert.ok(ro.enforced['Content-Security-Policy-Report-Only'].includes('script-src'));
 const en=cspHeaders({nonce:N,production:true,preview:false,enforce:true});
 assert.ok(en.enforced['Content-Security-Policy'].includes('script-src'));
 assert.equal(en.enforced['Content-Security-Policy-Report-Only'],undefined);
 assert.equal(en.request['x-nonce'],N);
});
test('csrf: same-site request without Origin is rejected; cross-site always; same-origin passes',()=>{
 const hosts=['acms.example'];
 assert.equal(originAllowed({method:'POST',origin:null,secFetchSite:'same-site',hosts}),false);
 assert.equal(originAllowed({method:'POST',origin:'https://evil.example',secFetchSite:'cross-site',hosts}),false);
 assert.equal(originAllowed({method:'POST',origin:'null',hosts}),false);
 assert.equal(originAllowed({method:'POST',origin:'https://acms.example',secFetchSite:'same-origin',hosts}),true);
 assert.equal(originAllowed({method:'GET',origin:'https://evil.example',hosts}),true);
});
test('csrf: cron exemption requires a Bearer header',()=>{
 assert.equal(cronExempt('/api/cron/sla','Bearer abc'),true);
 assert.equal(cronExempt('/api/cron/sla',null),false);
 assert.equal(cronExempt('/api/cron/sla','Basic abc'),false);
 assert.equal(cronExempt('/api/other','Bearer abc'),false);
});
