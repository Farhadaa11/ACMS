import test from 'node:test';import assert from 'node:assert/strict';
import {pickClientIp,bearerMatches} from '../lib/http-core';
import {effectivePermissions} from '../lib/rbac-core';
import {afterFailure,isLocked,MAX_FAILED_LOGINS,LOCK_MS} from '../lib/login-policy';
import {findMissing} from '../scripts/i18n-audit';
import {canAccessGlobalTransferDesk,canVerifyGlobalAudit} from '../lib/admin-access-core';
import path from 'path';

const T0=new Date('2026-11-08T10:00:00Z');
const at=(ms:number)=>new Date(T0.getTime()+ms);

test('IP: مقدار جعلی سمت چپ X-Forwarded-For نادیده گرفته می‌شود (یک پراکسی مورد اعتماد)',()=>{
 assert.equal(pickClientIp('6.6.6.6, 203.0.113.9',null,1),'203.0.113.9');
 assert.equal(pickClientIp('1.1.1.1, 6.6.6.6, 10.0.0.2, 203.0.113.9',null,1),'203.0.113.9');
 assert.equal(pickClientIp('6.6.6.6, 203.0.113.9, 10.0.0.2',null,2),'203.0.113.9');
});
test('IP: بدون هدر → x-real-ip یا unknown؛ زنجیرهٔ کوتاه‌تر از hops امن می‌ماند',()=>{
 assert.equal(pickClientIp(null,'198.51.100.7',1),'198.51.100.7');
 assert.equal(pickClientIp('',' ',1),'unknown');
 assert.equal(pickClientIp('203.0.113.9',null,3),'203.0.113.9');
 assert.equal(pickClientIp('x'.repeat(500),null,1).length,64);
});
test('Cron: فقط توکن دقیق و بلندتر از ۲۴ نویسه پذیرفته می‌شود',()=>{
 const secret='s'.repeat(24);
 assert.equal(bearerMatches('Bearer '+secret,secret),true);
 assert.equal(bearerMatches('Bearer '+secret+'x',secret),false);
 assert.equal(bearerMatches(null,secret),false);
 assert.equal(bearerMatches('Bearer short','short'),false);
 assert.equal(bearerMatches('Bearer ',''),false);
 assert.equal(bearerMatches('Bearer undefined',undefined),false);
});
test('قفل حساب: پس از ۵ اشتباه ۱۵ دقیقه قفل می‌شود',()=>{
 let u={failedLogins:0,lockedUntil:null as Date|null};
 for(let i=1;i<MAX_FAILED_LOGINS;i++){u=afterFailure(u,T0);assert.equal(u.failedLogins,i);assert.equal(u.lockedUntil,null)}
 u=afterFailure(u,T0);
 assert.equal(u.failedLogins,MAX_FAILED_LOGINS);assert.equal(u.lockedUntil?.getTime(),T0.getTime()+LOCK_MS);
 assert.equal(isLocked(u,at(LOCK_MS-1)),true);assert.equal(isLocked(u,at(LOCK_MS)),false);
});
test('قفل حساب: پس از پایان قفل، یک رمز اشتباه دوباره قفل نمی‌کند (باگ قبلی)',()=>{
 const locked={failedLogins:MAX_FAILED_LOGINS,lockedUntil:at(LOCK_MS)};
 const next=afterFailure(locked,at(LOCK_MS+1000));
 assert.equal(next.failedLogins,1);assert.equal(next.lockedUntil,null);
});
test('ترجمه: همهٔ پیام‌های مسیر ورود/ثبت‌نام/چهره/پرداخت/مدارک ترجمهٔ en و ps دارند',()=>{
 const root=path.resolve(__dirname,'..');
 const files=['app/api/auth/login/route.ts','app/api/auth/register/route.ts','app/api/auth/otp/verify/route.ts','app/api/auth/face/verify/route.ts','app/api/auth/face/challenge/route.ts','app/api/auth/face/step/route.ts','lib/face/http.ts','lib/login-flow.ts','lib/validation/profile.ts','app/api/account/password/route.ts','app/api/account/route.ts','app/api/requests/route.ts','app/api/track/route.ts','app/api/pay/route.ts','app/api/complaints/route.ts','app/api/transfers/route.ts','lib/transfer-core.ts','lib/face/store.ts','lib/face/client.ts','app/api/documents/route.ts','app/api/messenger/link/route.ts','app/api/admin/requests/route.ts','app/api/admin/requests/approvals/route.ts','app/api/appointments/route.ts','app/api/appointments/[id]/route.ts','app/api/appointments/slots/route.ts','app/api/admin/appointment-slots/route.ts'].map(f=>path.join(root,f));
 // نویسه‌های نرمال‌سازی، نام واحدها و پیام‌های داخلی پایش تطبیق که به کاربر نهایی نمی‌رسند
 const IGNORE=new Set(['ی','ک','تهران','افغانی','دلار','در انتظار رفع موانع: ','تطابق احتمالی با فهرست پایش: «','شریک اجرایی تعیین نشده است.','شریک غیرفعال است.','تأیید حقوقی/تطبیق شریک ثبت نشده است.','مجوز شریک منقضی شده است.','مدرک اقامت منقضی است.']);
 const missing:Record<string,string[]>={};
 for(const [f,v] of Object.entries(findMissing(files))){const m=v.filter(x=>!IGNORE.has(x));if(m.length)missing[path.relative(root,f)]=m}
 assert.deepEqual(missing,{});
});


test('مشاهدهٔ شمارهٔ مدرک انتقال مجوزی مستقل از finance.view دارد',()=>{
 const financeDefaults=effectivePermissions('FINANCE',null);
 assert.equal(financeDefaults.includes('finance.view'),true);
 assert.equal(financeDefaults.includes('finance.approve'),true);
 assert.equal(financeDefaults.includes('transfer.identity.view'),false);
 assert.equal(effectivePermissions('FINANCE','transfer.identity.view').includes('transfer.identity.view'),true);
 assert.equal(effectivePermissions('SUPER_ADMIN',null).includes('transfer.identity.view'),true);
});
test('مرز دسترسی انتقال وجه سراسری: فقط مدیر کل و مالی بدون تخصیص شعبه',()=>{
 assert.equal(canAccessGlobalTransferDesk('SUPER_ADMIN',null),true);
 assert.equal(canAccessGlobalTransferDesk('FINANCE',null),true);
 assert.equal(canAccessGlobalTransferDesk('FINANCE','branch-1'),false);
 assert.equal(canAccessGlobalTransferDesk('CONSULAR_ADMIN',null),false);
 assert.equal(canAccessGlobalTransferDesk('OFFICER','branch-1'),false);
});
test('اعتبارسنجی زنجیرهٔ ممیزی سراسری فقط برای مدیر کل',()=>{
 assert.equal(canVerifyGlobalAudit('SUPER_ADMIN'),true);
 assert.equal(canVerifyGlobalAudit('CONSULAR_ADMIN'),false);
 assert.equal(canVerifyGlobalAudit('IT_ADMIN'),false);
});
