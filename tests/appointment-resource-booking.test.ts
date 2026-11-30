import test from 'node:test';import assert from 'node:assert/strict';
import {bookAppointment,Refuse} from '../lib/appointments-book';
const future=(h:number)=>new Date(Date.now()+h*3_600_000);
function fakeDb(o:{slot:any;employee?:any;device?:any;booked?:number}){
 const created:any[]=[];let booked=o.booked??0;
 const tx:any={appointmentSlot:{findUnique:async()=>o.slot},appointment:{count:async()=>booked,findMany:async()=>[],create:async({data}:any)=>{booked++;created.push(data);return data}},
  consulateHoliday:{findMany:async()=>[]},user:{findUnique:async()=>o.employee??null},biometricDevice:{findUnique:async()=>o.device??null},consularRequest:{findFirst:async()=>null}};
 return{db:{$transaction:async(f:any)=>f(tx)} as any,created}}
const slot=(x:any={})=>({id:'s1',consulateId:'c1',serviceId:null,employeeId:null,deviceId:null,active:true,capacity:2,startsAt:future(48),endsAt:future(48.5),...x});
const emp={active:true,consulateId:'c1',role:'EXPERT'},dev={active:true,status:'OPERATIONAL',consulateId:'c1'};
const rej=async(p:Promise<unknown>,re:RegExp)=>{await assert.rejects(p,(e:any)=>e instanceof Refuse&&re.test(e.msg))};

test('بازهٔ قدیمی بدون منبع مثل قبل رزرو می‌شود',async()=>{const {db,created}=fakeDb({slot:slot()});await bookAppointment(db,{userId:'u1',slotId:'s1'});assert.equal(created.length,1)});
test('بازه با کارمند و دستگاه سالم رزرو می‌شود',async()=>{const {db,created}=fakeDb({slot:slot({employeeId:'e1',deviceId:'d1'}),employee:emp,device:dev});await bookAppointment(db,{userId:'u1',slotId:'s1'});assert.equal(created.length,1)});
test('دستگاه در تعمیر/خارج از سرویس/غیرفعال = رد',async()=>{
 for(const d of [{...dev,status:'MAINTENANCE'},{...dev,status:'OUT_OF_SERVICE'},{...dev,active:false},null]){
  const {db,created}=fakeDb({slot:slot({employeeId:'e1',deviceId:'d1'}),employee:emp,device:d});await rej(bookAppointment(db,{userId:'u1',slotId:'s1'}),/دستگاه/);assert.equal(created.length,0)}});
test('کارمند غیرفعال/شهروند/شعبهٔ دیگر/نبود = رد',async()=>{
 for(const e of [{...emp,active:false},{...emp,role:'CITIZEN'},{...emp,consulateId:'c2'},null]){
  const {db,created}=fakeDb({slot:slot({employeeId:'e1'}),employee:e});await rej(bookAppointment(db,{userId:'u1',slotId:'s1'}),/کارمند/);assert.equal(created.length,0)}});
test('ظرفیت پرشده حتی با منابع سالم رد می‌شود',async()=>{const {db}=fakeDb({slot:slot({employeeId:'e1',deviceId:'d1',capacity:1}),employee:emp,device:dev,booked:1});await rej(bookAppointment(db,{userId:'u1',slotId:'s1'}),/قابل رزرو نیست/)});
test('wiring ایستا: ساخت بازه و مدیریت دستگاه از هستهٔ منابع استفاده می‌کنند',async()=>{
 const {readFileSync}=await import('node:fs');const r=(p:string)=>readFileSync(new URL(p,import.meta.url),'utf8');
 const s=r('../app/api/admin/appointment-slots/route.ts');assert.ok(s.includes('resourceConflicts(')&&s.includes('withinWorkingHours(')&&s.includes('resourceBlock('));
 const d=r('../app/api/admin/biometric-devices/route.ts');assert.ok(d.includes("data:{active:false}")&&d.includes('writeAuditTx(tx'))});
