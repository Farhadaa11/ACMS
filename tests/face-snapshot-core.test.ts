import test from 'node:test';
import assert from 'node:assert/strict';
import {parseSnapshotDataUrl,readSnapPointer,withSnapPointer,snapshotIsFresh,isOpenRequestStatus,SNAPSHOT_MAX_BYTES,SNAPSHOT_MIN_BYTES,SNAPSHOT_MAX_AGE_MS,snapshotFileName} from '../lib/face-snapshot-core';
import {FINANCE_VISIBLE_CATEGORIES,DOC_CATEGORIES,SYSTEM_DOC_CATEGORIES,categoryVisibleTo} from '../lib/service-docs-core';

const jpeg=(n:number)=>{const b=Buffer.alloc(n,7);b[0]=0xff;b[1]=0xd8;b[2]=0xff;return b};
const url=(b:Buffer,mime='image/jpeg')=>`data:${mime};base64,${b.toString('base64')}`;

test('snapshot: accepts only real JPEG within size limits',()=>{
 assert.ok(parseSnapshotDataUrl(url(jpeg(5000))));
 assert.equal(parseSnapshotDataUrl(url(jpeg(5000),'image/png')),null);
 assert.equal(parseSnapshotDataUrl(url(Buffer.alloc(5000,1))),null,'no JPEG magic');
 assert.equal(parseSnapshotDataUrl(url(jpeg(SNAPSHOT_MIN_BYTES-1))),null);
 assert.equal(parseSnapshotDataUrl(url(jpeg(SNAPSHOT_MAX_BYTES+10))),null);
 assert.equal(parseSnapshotDataUrl('data:image/jpeg;base64,<script>'),null);
 assert.equal(parseSnapshotDataUrl(123),null);
 assert.equal(parseSnapshotDataUrl(undefined),null);
});
test('snapshot: pointer round-trips without disturbing the challenge progress JSON',()=>{
 const base=JSON.stringify({consent:{a:1},stages:{FACE:{t:5}}});
 const ptr={stored:'a'.repeat(32),sha256:'x',size:10,at:1000};
 const j=withSnapPointer(base,ptr);const o=JSON.parse(j);
 assert.deepEqual(o.consent,{a:1});assert.deepEqual(o.stages,{FACE:{t:5}});
 assert.deepEqual(readSnapPointer(j),ptr);
 assert.equal(readSnapPointer(withSnapPointer(j,null)),null);
 assert.equal(readSnapPointer('not json'),null);
 assert.equal(readSnapPointer(JSON.stringify({snap:{stored:'../../etc/passwd',sha256:'x',size:1,at:1}})),null,'path traversal pointer rejected');
 assert.ok(withSnapPointer('garbage',ptr).includes('snap'));
});
test('snapshot: freshness window and open-request statuses',()=>{
 const now=Date.now();const p={stored:'a'.repeat(32),sha256:'x',size:1,at:now};
 assert.equal(snapshotIsFresh(p,now+1000),true);
 assert.equal(snapshotIsFresh(p,now+SNAPSHOT_MAX_AGE_MS+1),false);
 assert.equal(snapshotIsFresh({...p,at:now+60_000},now),false,'future timestamp rejected');
 assert.equal(isOpenRequestStatus('UNDER_REVIEW'),true);
 for(const s of ['COMPLETED','REJECTED','ARCHIVED','ISSUED','READY_FOR_PICKUP'])assert.equal(isOpenRequestStatus(s),false);
 assert.match(snapshotFileName(Date.UTC(2026,10,28,9,30)),/^face-capture-20261128\d{4}\.jpg$/);
});
test('D-02: FINANCE sees only PAYMENT_RECEIPT (no identity/FACE_CAPTURE); users cannot upload FACE_CAPTURE',()=>{
 assert.deepEqual([...FINANCE_VISIBLE_CATEGORIES],['PAYMENT_RECEIPT']);
 assert.equal(categoryVisibleTo('FINANCE','FACE_CAPTURE'),false);
 assert.equal(categoryVisibleTo('FINANCE','PASSPORT'),false);
 assert.equal(categoryVisibleTo('FINANCE','PAYMENT_RECEIPT'),true);
 assert.equal((DOC_CATEGORIES as readonly string[]).includes('FACE_CAPTURE'),false);
});
