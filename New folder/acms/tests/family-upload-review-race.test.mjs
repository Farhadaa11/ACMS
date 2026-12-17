import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const route = readFileSync(new URL('../app/api/account/family/[id]/documents/route.ts', import.meta.url), 'utf8');
const helper = readFileSync(new URL('../lib/capped-create.ts', import.meta.url), 'utf8');

test('بارگذاری مدرک خانواده قفل guardian/member را داخل تراکنش سقف می‌گیرد', () => {
  assert.match(route, /lockFamilyMemberReview/);
  assert.match(route, /UPLOAD_LIMITS\.maxDocsPerMember,\s*\(tx:any\)=>lockFamilyMemberReview\(tx,member\.id,s\.id\)/s);
});

test('ایجاد مدرک و تغییر وضعیت عضو خانواده در همان callback تراکنش انجام می‌شود', () => {
  const createAt = route.indexOf('tx.familyIdentityDocument.create');
  const updateAt = route.indexOf("tx.familyMember.update({where:{id:member.id},data:{documentStatus:'PENDING'}})");
  assert.ok(createAt >= 0 && updateAt > createAt);
  assert.ok(!route.includes("await db.familyMember.update({where:{id:member.id},data:{documentStatus:'PENDING'}})"));
});

test('قفل پیش از شمارش سقف و درج اجرا می‌شود', () => {
  assert.match(helper, /await beforeCount\?\.\(tx\);[\s\S]*await count\(tx\)[\s\S]*await create\(tx\)/);
});
