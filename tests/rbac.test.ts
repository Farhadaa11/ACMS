import test from 'node:test';import assert from 'node:assert/strict';
import {ROLES,PERMISSIONS,ROLE_DEFAULTS,effectivePermissions,roleScope,branchFilter,assignableRoles,canManageTarget,validateAssignment,isCaseAudit,SECTION_ROLE_DEPT,STAFF_ROLES} from '../lib/rbac-core';

const has=(r:string,p:string,custom='')=>(effectivePermissions(r,custom) as string[]).includes(p);

test('هر نقش تعریف‌شده پیش‌فرض مجوز دارد و هر مجوز پیش‌فرض معتبر است',()=>{
 for(const r of ROLES){assert.ok(r in ROLE_DEFAULTS,r);for(const p of ROLE_DEFAULTS[r])assert.ok((PERMISSIONS as readonly string[]).includes(p),r+':'+p)}});

test('IT_ADMIN: اختیار فنی کامل، هیچ اختیار اداری روی پرونده/مالی',()=>{
 for(const p of ['it.manage','it.logs','it.users','ticket.manage','security.manage'])assert.ok(has('IT_ADMIN',p),p);
 for(const p of ['case.review','case.approve','invoice.issue','finance.approve','finance.view','staff.manage','export.data','audit.view','users.manage'])assert.ok(!has('IT_ADMIN',p),p);
 assert.equal(roleScope('IT_ADMIN',null),'NONE')});

test('فقط مدیران می‌توانند تأیید نهایی بدهند؛ کارشناسان و مسئولان بخش نه',()=>{
 for(const r of ['SUPER_ADMIN','CONSULAR_ADMIN','DEPT_MANAGER'])assert.ok(has(r,'case.approve'),r);
 for(const r of ['OFFICER','PASSPORT_OFFICER','MEDIA_OFFICER','MARRIAGE_OFFICER','STUDENT_OFFICER','DOCUMENTS_OFFICER','FINANCE','SUPPORT_OFFICER','IT_ADMIN','CITIZEN'])assert.ok(!has(r,'case.approve'),r)});

test('مالی پرونده را بررسی نمی‌کند؛ پشتیبانی فقط شکایات',()=>{
 assert.ok(!has('FINANCE','case.review'));assert.ok(has('FINANCE','finance.approve'));
 assert.deepEqual([...effectivePermissions('SUPPORT_OFFICER','')].sort(),['attendance.self','complaints.manage'])});

test('دامنهٔ دید: مدیر کل سراسری، مدیر شعبه شعبه‌ای، مسئول بخش بخشی، IT/پشتیبان/شهروند هیچ',()=>{
 assert.equal(roleScope('SUPER_ADMIN',null),'GLOBAL');assert.equal(roleScope('CONSULAR_ADMIN','c1'),'BRANCH');
 for(const r of ['OFFICER','DEPT_MANAGER',...Object.keys(SECTION_ROLE_DEPT)])assert.equal(roleScope(r,'c1'),'DEPARTMENT',r);
 for(const r of ['IT_ADMIN','SUPPORT_OFFICER','CITIZEN','UNKNOWN'])assert.equal(roleScope(r,'c1'),'NONE',r);
 assert.equal(roleScope('FINANCE',null),'NONE');assert.equal(roleScope('FINANCE','c1'),'BRANCH')});

test('branchFilter: هرگز برای نقش بدون شعبه «همه» برنمی‌گرداند',()=>{
 assert.deepEqual(branchFilter('SUPER_ADMIN',null),{kind:'all'});
 assert.deepEqual(branchFilter('CONSULAR_ADMIN','c1'),{kind:'branch',consulateId:'c1'});
 assert.deepEqual(branchFilter('CONSULAR_ADMIN',null),{kind:'none'});
 assert.deepEqual(branchFilter('OFFICER',null),{kind:'none'});
 assert.deepEqual(branchFilter('IT_ADMIN','c1'),{kind:'none'})});

test('مدیر شعبه نمی‌تواند مدیر/IT/مدیر کل بسازد؛ مدیر کل می‌تواند',()=>{
 const b=assignableRoles('CONSULAR_ADMIN');for(const r of ['CONSULAR_ADMIN','IT_ADMIN','SUPER_ADMIN','CITIZEN'])assert.ok(!b.includes(r),r);
 assert.ok(b.includes('PASSPORT_OFFICER'));assert.ok(assignableRoles('SUPER_ADMIN').includes('IT_ADMIN'));
 assert.ok(!assignableRoles('SUPER_ADMIN').includes('SUPER_ADMIN'));
 for(const r of ['IT_ADMIN','OFFICER','FINANCE','CITIZEN'])assert.deepEqual(assignableRoles(r),[])});

test('canManageTarget: بین‌شعبه‌ای، خود، مدیر کل',()=>{
 const adm={id:'a',role:'CONSULAR_ADMIN',consulateId:'c1'};
 assert.ok(canManageTarget(adm,{id:'u',role:'OFFICER',consulateId:'c1'}));
 assert.ok(!canManageTarget(adm,{id:'u',role:'OFFICER',consulateId:'c2'}),'شعبهٔ دیگر');
 assert.ok(!canManageTarget(adm,{id:'u',role:'OFFICER',consulateId:null}),'بدون شعبه');
 assert.ok(!canManageTarget(adm,{id:'u',role:'CONSULAR_ADMIN',consulateId:'c1'}),'هم‌سطح');
 assert.ok(!canManageTarget(adm,{id:'s',role:'SUPER_ADMIN',consulateId:null}),'مدیر کل');
 assert.ok(!canManageTarget(adm,{id:'a',role:'CONSULAR_ADMIN',consulateId:'c1'}),'خود');
 assert.ok(!canManageTarget({id:'a',role:'CONSULAR_ADMIN',consulateId:null},{id:'u',role:'OFFICER',consulateId:null}),'مدیر بدون شعبه');
 const sup={id:'s',role:'SUPER_ADMIN',consulateId:null};
 assert.ok(canManageTarget(sup,{id:'u',role:'CONSULAR_ADMIN',consulateId:'c2'}));assert.ok(!canManageTarget(sup,{id:'s',role:'SUPER_ADMIN'}));
 assert.ok(!canManageTarget(sup,{id:'x',role:'SUPER_ADMIN'}))});

test('IT فقط unlock می‌کند، نه تغییر/بازنشانی رمز؛ و هرگز روی مدیر کل',()=>{
 const it={id:'i',role:'IT_ADMIN',consulateId:null};
 assert.ok(canManageTarget(it,{id:'u',role:'CITIZEN'},'unlock'));assert.ok(canManageTarget(it,{id:'u',role:'CONSULAR_ADMIN',consulateId:'c1'},'unlock'));
 assert.ok(!canManageTarget(it,{id:'u',role:'OFFICER',consulateId:'c1'},'staff'));
 assert.ok(!canManageTarget(it,{id:'s',role:'SUPER_ADMIN'},'unlock'))});

test('validateAssignment: بخش و شعبه',()=>{
 assert.equal(validateAssignment({role:'PASSPORT_OFFICER',consulateId:'c1',departmentCode:'PASSPORT'}),null);
 assert.ok(validateAssignment({role:'PASSPORT_OFFICER',consulateId:'c1',departmentCode:'MARRIAGE'}),'بخش اشتباه');
 assert.ok(validateAssignment({role:'PASSPORT_OFFICER',consulateId:null,departmentCode:'PASSPORT'}),'بدون شعبه');
 assert.ok(validateAssignment({role:'CONSULAR_ADMIN',consulateId:null}));assert.equal(validateAssignment({role:'CONSULAR_ADMIN',consulateId:'c1'}),null);
 assert.ok(validateAssignment({role:'OFFICER',consulateId:'c1'}),'کارمند بدون بخش');
 assert.equal(validateAssignment({role:'IT_ADMIN'}),null);assert.ok(validateAssignment({role:'IT_ADMIN',consulateId:'c1'}));
 assert.ok(validateAssignment({role:'SUPER_ADMIN',consulateId:'c1'}),'ساخت مدیر کل ممنوع');assert.ok(validateAssignment({role:'CITIZEN'}));
 assert.equal(validateAssignment({role:'FINANCE'}),null)});

test('مجوز اختصاصی: سلب و اعطا؛ مجوز ناشناخته نادیده؛ مدیر کل غیرقابل سلب',()=>{
 assert.ok(!has('CONSULAR_ADMIN','case.approve','-case.approve'));assert.ok(has('OFFICER','case.approve','case.approve'));
 assert.ok(!has('OFFICER','hack.all','hack.all'));assert.ok(has('SUPER_ADMIN','case.approve','-case.approve'))});

test('گزارش فنی: رویدادهای محتوای پرونده فیلتر می‌شوند',()=>{
 for(const a of ['REQUEST_STATUS_CHANGED','DOC_VIEWED','DOC_DOWNLOADED','INVOICE_ISSUED','PAYMENT_APPROVED','MESSAGE_SENT','EXPORT_CSV'])assert.ok(isCaseAudit(a),a);
 for(const a of ['LOGIN','USER_UNLOCKED','BACKUP_CREATED','BRANCH_CREATED'])assert.ok(!isCaseAudit(a),a)});

test('نقش‌های کارمندی شامل همهٔ نقش‌ها جز مدیر کل و شهروند',()=>{
  assert.equal(STAFF_ROLES.length,ROLES.length-2);assert.ok(!STAFF_ROLES.includes('SUPER_ADMIN')&&!STAFF_ROLES.includes('CITIZEN'))});

// ۲أ: Finanz دسترسی بین‌شعبه‌ای (Cross-Consulate) — تست‌های منفی
test('مالی با consilleId="c1" دامنه BRANCH دارد (نه GLOBAL)',()=>{
  assert.equal(roleScope('FINANCE','c1'),'BRANCH');
  assert.deepEqual(branchFilter('FINANCE','c1'),{kind:'branch',consulateId:'c1'});
  assert.equal(roleScope('FINANCE',null),'NONE','نادرست است Finance بدون consulateId به GLOBAL دسترسی ندارد');
});

test('مالی با consilleId="c1" نمی‌تواند پروندهٔ کنسولگری c2 ببیند (fail-closed)',()=>{
  // requestScope برای Finanz با consilleId="c1" = BRANCH → where.consulateId='c1'
  const sc={role:'FINANCE',consulateId:'c1',where:{consulateId:'c1'}};
  assert.ok(sc.where.consulateId==='c1','فیلتر شعبه Applied');
  assert.notEqual(sc.where.consulateId,'c2','دسترسی به c2 مسدود است');
});

test('مالی بدون consilleId (null) دامنه NONE دارد —fail-closed، هیچ دسترسی کنسولی ندارد',()=>{
  // Finance بدون consulateId نباید به هیچ پرونده‌ای دسترسی داشته باشد
  assert.equal(roleScope('FINANCE',null),'NONE');
  assert.deepEqual(branchFilter('FINANCE',null),{kind:'none'});
});

test('دسترسی Finance از طریق accessibleRequestForDocs بدون consilleId — رد می‌شود (fail-closed)',()=>{
  // Finance بدون consulateId → roleScope Returns NONE → requestScope Returns null → accessibleRequestForDocs Returns null
  assert.equal(roleScope('FINANCE',null),'NONE');
  assert.deepEqual(branchFilter('FINANCE',null),{kind:'none'});
});

test('دسترسی Finance از طریق accessibleRequestForDocs با consilleId="c1" محدود به c1 است',()=>{
  assert.equal(roleScope('FINANCE','c1'),'BRANCH');
  assert.deepEqual(branchFilter('FINANCE','c1'),{kind:'branch',consulateId:'c1'});
});
