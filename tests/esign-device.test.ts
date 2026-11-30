import test from 'node:test';import assert from 'node:assert/strict';
import {generateSigningKeys,signPayload,verifyToken,canonical,type SignedPayload} from '../lib/esign-core';
import {authenticateDeviceAsync,memoryNonceStore,signRequest,authenticateDevice,memoryNonces,parseEvent,parseDeviceSecrets,evaluateBiometrics,EVENT_TTL_MS} from '../lib/device-gateway-core';
const P:SignedPayload={v:1,kind:'APPOINTMENT_SLIP',ref:'APT-1',issuedAt:'2026-12-01T10:00:00Z',issuer:'کنسولگری مشهد',signerName:'مدیر',signerTitle:'مدیر کنسولی',data:{service:'PASSPORT',n:1}};
test('canonical is order independent',()=>assert.equal(canonical({b:1,a:{d:1,c:2}}),canonical({a:{c:2,d:1},b:1})));
test('sign/verify round trip and tamper detection',()=>{
 const k=generateSigningKeys();const t=signPayload(P,k.privateKeyPem);const r=verifyToken(t,k.publicKeyPem);
 assert.equal(r.ok,true);if(r.ok){assert.equal(r.payload.ref,'APT-1');assert.match(r.code,/^[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/)}
 const [v,body,sig]=t.split('.');const forged=Buffer.from(Buffer.from(body,'base64url').toString().replace('PASSPORT','TAZKIRA_X')).toString('base64url');
 assert.equal(verifyToken([v,forged,sig].join('.'),k.publicKeyPem).ok,false);
 assert.equal(verifyToken('garbage',k.publicKeyPem).ok,false);
 assert.equal(verifyToken(t,generateSigningKeys().publicKeyPem).ok,false);
});
const S='s'.repeat(40),NONCE='n'.repeat(20);
test('device auth: valid, bad sig, stale, replay',()=>{
 const body='{"a":1}',ts=String(Date.now()),seen=memoryNonces();const sig=signRequest(S,ts,NONCE,body);
 assert.equal(authenticateDevice({secret:S,ts,nonce:NONCE,rawBody:body,sig,seen}).ok,true);
 const again=authenticateDevice({secret:S,ts,nonce:NONCE,rawBody:body,sig,seen});assert.deepEqual(again,{ok:false,reason:'REPLAY'});
 assert.equal((authenticateDevice({secret:S,ts,nonce:'m'.repeat(20),rawBody:body,sig,seen}) as any).reason,'BAD_SIGNATURE');
 const old=String(Date.now()-120_000);assert.equal((authenticateDevice({secret:S,ts:old,nonce:'q'.repeat(20),rawBody:body,sig:signRequest(S,old,'q'.repeat(20),body),seen}) as any).reason,'BAD_TIMESTAMP');
 assert.equal((authenticateDevice({secret:S,ts,nonce:'x',rawBody:body,sig,seen}) as any).reason,'BAD_NONCE');
});
test('raw biometric data is rejected',()=>{
 const ok={appointmentRef:'APT-1234',kind:'FACE',result:'MATCH',score:0.9,liveness:true};
 assert.equal(parseEvent(ok).ok,true);
 for(const f of['template','image','embedding'])assert.equal((parseEvent({...ok,[f]:'x'}) as any).error,'RAW_BIOMETRIC_REJECTED');
 assert.equal(parseEvent({...ok,score:2}).ok,false);assert.equal(parseEvent({...ok,kind:'IRIS'}).ok,false);
});
test('device secrets must be long',()=>{assert.deepEqual(parseDeviceSecrets('{"A":"short","B":"'+'k'.repeat(32)+'"}'),{B:'k'.repeat(32)});assert.deepEqual(parseDeviceSecrets('x'),{})});
test('evaluateBiometrics thresholds, liveness, ttl',()=>{
 const now=new Date('2026-12-01T10:00:00Z'),at=new Date(now.getTime()-60_000);
 const f={appointmentRef:'A',kind:'FACE' as const,result:'MATCH' as const,score:0.9,liveness:true,at},p={appointmentRef:'A',kind:'FINGERPRINT' as const,result:'MATCH' as const,score:0.8,at};
 assert.deepEqual(evaluateBiometrics([f,p],now),{faceVerified:true,fingerprintVerified:true});
 assert.equal(evaluateBiometrics([{...f,liveness:false},p],now).faceVerified,false);
 assert.equal(evaluateBiometrics([{...f,score:0.5},p],now).faceVerified,false);
 assert.equal(evaluateBiometrics([f,{...p,result:'NO_MATCH'}],now).fingerprintVerified,false);
 assert.equal(evaluateBiometrics([{...f,at:new Date(now.getTime()-EVENT_TTL_MS-1)},p],now).faceVerified,false);
 const newer={...f,result:'NO_MATCH' as const,at:new Date(now.getTime()-1000)};assert.equal(evaluateBiometrics([f,newer,p],now).faceVerified,false);
});

test('shared nonce store: replay blocked, concurrent claim wins once, store failure is fail-closed',async()=>{
 const body='{}',ts=String(Date.now()),n='z'.repeat(20),sig=signRequest(S,ts,n,body),store=memoryNonceStore();
 const rs=await Promise.all([1,2,3].map(()=>authenticateDeviceAsync({secret:S,ts,nonce:n,rawBody:body,sig,store})));
 assert.equal(rs.filter(r=>r.ok).length,1);
 assert.equal(rs.filter(r=>!r.ok&&r.reason==='REPLAY').length,2);
 const broken={claim:async()=>{throw new Error('db down')}};
 assert.deepEqual(await authenticateDeviceAsync({secret:S,ts,nonce:'y'.repeat(20),rawBody:body,sig:signRequest(S,ts,'y'.repeat(20),body),store:broken}),{ok:false,reason:'REPLAY'});
});
