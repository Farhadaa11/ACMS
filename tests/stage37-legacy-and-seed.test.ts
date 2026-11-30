import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import path from 'node:path';
import {PERMISSIONS} from '../lib/rbac-core';import {validateSteps} from '../lib/workflow-engine-core';
const rd=(p:string)=>readFileSync(path.resolve(process.cwd(),p),'utf8');
test('Stage37: هر سه مسیر پرداخت/فاکتور پرچم پرونده‌ی بدون مالک را به canActOnRequest می‌دهند',()=>{
 for(const f of ['app/api/pay/route.ts','app/api/pay/manual/route.ts','app/api/invoices/route.ts']){
  const s=rd(f);assert.match(s,/canActOnRequest\([^\n]*allowLegacyAnon:legacyAnonPaymentAllowed\(process\.env\)\}\)/,f)}});
test('Stage37: .env.example پیش‌فرض بسته را مستند می‌کند',()=>assert.match(rd('.env.example'),/ACMS_ALLOW_LEGACY_ANON_PAYMENT="false"/));
test('Stage37: Workflow نمونه‌ی seed با اعتبارسنجی موتور و مجوزهای واقعی سازگار است',()=>{
 const s=rd('prisma/seed.ts');assert.match(s,/STD-REVIEW/);
 const steps=[{order:1,code:'REVIEW',name:'x',requiredPermission:'case.review',slaHours:48},{order:2,code:'APPROVE',name:'y',requiredPermission:'case.approve',slaHours:24}];
 assert.deepEqual(validateSteps(steps,{permissions:PERMISSIONS}),[]);
 assert.ok(s.indexOf("status:'DRAFT'")<s.indexOf('workflowStep.createMany')&&s.indexOf('workflowStep.createMany')<s.indexOf("status:'PUBLISHED'"),'گام‌ها باید قبل از انتشار (Trigger نسخه‌ی منتشرشده) ساخته شوند')});
