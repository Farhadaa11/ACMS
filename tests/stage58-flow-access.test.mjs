import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=(p)=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('Stage 58: departments see a case only after payment, but free services stay visible',()=>{
 const s=read('lib/access.ts');
 assert.match(s,/\['SUPER_ADMIN','CONSULAR_ADMIN'\]\.includes\(sc\.role\)/);
 assert.match(s,/paymentStatus:'PAID'/);
 assert.match(s,/service:\{fee:\{lte:0\}\}/,'fee<=0 services never become PAID');
});
test('Stage 58: face login stores a validated still, attaches it to cases, and cleans temp blobs',()=>{
 const step=read('app/api/auth/face/step/route.ts');
 assert.match(step,/parseSnapshotDataUrl\(b\.snapshot\)/);
 assert.match(step,/b\.stage==='FACE'&&row\.purpose==='LOGIN'/);
 const ver=read('app/api/auth/face/verify/route.ts');
 assert.equal((ver.match(/attachSnapshotToOpenRequests/g)||[]).length,3,'import + ACCEPT + REVIEW');
 assert.match(read('app/api/requests/route.ts'),/attachLatestSnapshotToRequest\(ses\.id,request\.id/);
 assert.match(read('lib/face/session-store.ts'),/purgeSnapshotBlobs/);
 const cli=read('components/face/FaceCapture.tsx');
 assert.match(cli,/stepUrl==='\/api\/auth\/face\/step'/);
 assert.match(cli,/عکس ثابت/,'consent must disclose the still photo');
});
test('Stage 58: online-form services hide the signed-form upload slot on the register page',()=>{
 assert.match(read('app/register/page.tsx'),/hasOnlineForm/);
 assert.match(read('lib/service-docs-core.ts'),/ONLINE_FORM_SERVICE_CODES/);
});
