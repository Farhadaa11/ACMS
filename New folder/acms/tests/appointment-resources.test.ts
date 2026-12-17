import test from 'node:test';import assert from 'node:assert/strict';
import {resourceConflicts,resourceBlock,parseWorkingHours,withinWorkingHours,isDeviceStatus} from '../lib/appointment-resources-core';
const T=(h:number,m=0)=>new Date(Date.UTC(2026,10,28,h,m));// شنبه 2026-11-28 (UTC)
test('تعارض منابع: هم‌پوشانی کارمند/دستگاه، مجاورت بدون تعارض، بازهٔ غیرفعال نادیده',()=>{
 const ex=[{id:'a',employeeId:'e1',deviceId:'d1',startsAt:T(5),endsAt:T(5,30),active:true}];
 assert.deepEqual(resourceConflicts({employeeId:'e1',startsAt:T(5,15),endsAt:T(5,45)},ex),[{resource:'EMPLOYEE',slotId:'a'}]);
 assert.deepEqual(resourceConflicts({deviceId:'d1',startsAt:T(5,0),endsAt:T(5,30)},ex),[{resource:'DEVICE',slotId:'a'}]);
 assert.equal(resourceConflicts({employeeId:'e1',deviceId:'d1',startsAt:T(5,30),endsAt:T(6)},ex).length,0);
 assert.equal(resourceConflicts({employeeId:'e2',deviceId:'d2',startsAt:T(5),endsAt:T(5,30)},ex).length,0);
 assert.equal(resourceConflicts({employeeId:'e1',startsAt:T(5),endsAt:T(5,30)},[{...ex[0],active:false}]).length,0)});
test('منابع در دسترس: کارمند غیرفعال/شهروند/شعبهٔ دیگر، دستگاه تعمیر/خارج از سرویس',()=>{
 const s={employeeId:'e',deviceId:'d',consulateId:'c1'};const e={active:true,consulateId:'c1',role:'EXPERT'};const d={active:true,status:'OPERATIONAL',consulateId:'c1'};
 assert.equal(resourceBlock(s,{employee:e,device:d}),null);
 assert.ok(resourceBlock(s,{employee:{...e,active:false},device:d}));assert.ok(resourceBlock(s,{employee:{...e,role:'CITIZEN'},device:d}));assert.ok(resourceBlock(s,{employee:{...e,consulateId:'c2'},device:d}));assert.ok(resourceBlock(s,{employee:null,device:d}));
 assert.match(resourceBlock(s,{employee:e,device:{...d,status:'MAINTENANCE'}})!,/قابل استفاده نیست/);assert.ok(resourceBlock(s,{employee:e,device:{...d,active:false}}));assert.ok(resourceBlock(s,{employee:e,device:null}));
 assert.equal(resourceBlock({consulateId:'c1'},{}),null);assert.ok(isDeviceStatus('OPERATIONAL')&&!isDeviceStatus('X'))});
test('ساعات کاری: قالب، خالی=بدون محدودیت، JSON خراب=رد',()=>{
 assert.deepEqual(parseWorkingHours('{}'),{});assert.equal(parseWorkingHours('x'),null);assert.equal(parseWorkingHours('{"foo":[]}'),null);assert.equal(parseWorkingHours('{"sat":[["12:00","08:00"]]}'),null);assert.equal(parseWorkingHours('[]'),null);
 assert.equal(withinWorkingHours(T(5),T(5,30),'{}','Asia/Kabul'),true);assert.equal(withinWorkingHours(T(5),T(5,30),'not json','Asia/Kabul'),false)});
test('ساعات کاری با منطقهٔ زمانی مرکز (کابل UTC+4:30) و روز هفته',()=>{
 const wh='{"sat":[["08:00","12:00"],["14:00","16:00"]]}';// شنبه
 // 04:00Z = 08:30 کابل (شنبه): داخل
 assert.equal(withinWorkingHours(T(4),T(4,30),wh,'Asia/Kabul'),true);
 // 07:30Z..08:00Z = 12:00..12:30 کابل: بیرون (بعد از ظهر هنوز شروع نشده)
 assert.equal(withinWorkingHours(T(7,30),T(8),wh,'Asia/Kabul'),false);
 // مرز: 07:00Z..07:30Z = 11:30..12:00 کابل → داخل (پایان دقیقاً 12:00)
 assert.equal(withinWorkingHours(T(7),T(7,30),wh,'Asia/Kabul'),true);
 // عبور از مرز پایان: 07:15Z..07:45Z = 11:45..12:15 → بیرون
 assert.equal(withinWorkingHours(T(7,15),T(7,45),wh,'Asia/Kabul'),false);
 // روز بدون کلید (یکشنبه) = تعطیل هفتگی
 assert.equal(withinWorkingHours(new Date(Date.UTC(2026,10,29,4)),new Date(Date.UTC(2026,10,29,4,30)),wh,'Asia/Kabul'),false);
 // همان لحظه در منطقهٔ دیگر روز/ساعت دیگری است
 assert.equal(withinWorkingHours(T(4),T(4,30),wh,'America/Los_Angeles'),false)});
