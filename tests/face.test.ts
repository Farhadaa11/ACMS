import test from 'node:test';import assert from 'node:assert/strict';
import {validDescriptor,euclid,decideMatch,DESC_LEN} from '../lib/face/core';
import {yawRatio,pitchRatio,mouthAspect,type Pt} from '../lib/face/liveness';
import {homeFor,canOpen,deptOf} from '../lib/role-home';
import {ROLES} from '../lib/rbac-core';
import {validateProfile,validateSignup,validateStaffNew,validateStaffEdit} from '../lib/validation/profile';

// ---- ابزار تست ----
let seed=7;const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647};
const vec=(base?:number[],noise=0.02)=>Array.from({length:DESC_LEN},(_,i)=>(base?base[i]:(rnd()-0.5)*0.4)+(rnd()-0.5)*noise);
const person=vec(undefined,0);
function face(o:{ear?:number;yaw?:number;mar?:number}={}):Pt[]{
 const {ear=0.3,yaw=0.5,mar=0.1}=o;const p:Pt[]=Array.from({length:68},()=>({x:0,y:0}));
 p[0]={x:0,y:100};p[16]={x:100,y:100};p[30]={x:100*yaw,y:100};
 const eyeAt=(i:number,x0:number)=>{const w=20,h=ear*w/2;p[i]={x:x0,y:50};p[i+3]={x:x0+w,y:50};p[i+1]={x:x0+w/3,y:50-h};p[i+2]={x:x0+2*w/3,y:50-h};p[i+4]={x:x0+2*w/3,y:50+h};p[i+5]={x:x0+w/3,y:50+h}};
 eyeAt(36,20);eyeAt(42,60);
 const w=30,h=mar*w/2;p[60]={x:35,y:80};p[64]={x:35+w,y:80};p[61]={x:45,y:80-h};p[62]={x:50,y:80-h};p[63]={x:55,y:80-h};p[67]={x:45,y:80+h};p[66]={x:50,y:80+h};p[65]={x:55,y:80+h};return p}

test('معیارهای هندسی چهره',()=>{
 assert.ok(Math.abs(mouthAspect(face({mar:0.6}))-0.6)<1e-9);assert.ok(Math.abs(yawRatio(face({yaw:0.3}))-0.3)<1e-9)});

test('decideMatch: همان فرد پذیرفته؛ فرد دیگر رد',()=>{
 const live=[vec(person),vec(person),vec(person),vec(person)];const r=decideMatch(person,live);assert.ok(r.ok,JSON.stringify(r));
 const other=vec(undefined,0);const r2=decideMatch(person,[vec(other),vec(other),vec(other)]);assert.ok(!r2.ok&&r2.reason==='NO_MATCH');
 assert.equal((decideMatch(person,[vec(person),vec(person)]) as any).reason,'FEW_FRAMES');
 assert.equal((decideMatch(person,[person,[...person],[...person]]) as any).reason,'IDENTICAL_FRAMES');
 assert.equal((decideMatch(null,live) as any).reason,'BAD_TEMPLATE');
 assert.equal((decideMatch(person,[vec(person),vec(person),[1,2,3]]) as any).reason,'BAD_FRAMES');
 const mix=[vec(person),vec(person),vec(vec(undefined,0))];assert.ok(!decideMatch(person,mix).ok,'ترکیب دو چهره پذیرفته نشود')});

test('validDescriptor: طول، عدد معتبر، بردار صفر',()=>{
 assert.ok(validDescriptor(person));assert.ok(!validDescriptor(new Array(DESC_LEN).fill(0)));assert.ok(!validDescriptor([...person.slice(1)]));assert.ok(!validDescriptor(person.map((x,i)=>i?x:NaN)));assert.ok(!validDescriptor(person.map((x,i)=>i?x:99)))});

test('homeFor/canOpen: هر نقش فقط به صفحهٔ خودش',()=>{
 assert.equal(homeFor('CITIZEN'),'/account');assert.equal(homeFor('SUPER_ADMIN'),'/super');assert.equal(homeFor('IT_ADMIN'),'/super');
 assert.equal(homeFor('CONSULAR_ADMIN'),'/dashboard');assert.equal(homeFor('FINANCE'),'/dashboard#payments');assert.equal(homeFor('SUPPORT_OFFICER'),'/dashboard#complaints');
 assert.equal(homeFor('PASSPORT_OFFICER'),'/dashboard/service/PASSPORT');assert.equal(homeFor('DOCUMENTS_OFFICER'),'/dashboard/service/ATTESTATION');
 assert.equal(homeFor('OFFICER','VISA'),'/dashboard/service/VISA');assert.equal(homeFor('DEPT_MANAGER','BIRTH'),'/dashboard/service/BIRTH');assert.equal(homeFor('OFFICER',null),'/dashboard');
 for(const r of ROLES)assert.ok(homeFor(r,'X').startsWith('/'),r);
 assert.ok(!canOpen('PASSPORT_OFFICER','/dashboard'));assert.ok(canOpen('PASSPORT_OFFICER','/dashboard/service/PASSPORT'));assert.ok(!canOpen('PASSPORT_OFFICER','/dashboard/service/VISA'));
 assert.ok(!canOpen('OFFICER','/dashboard/service/PASSPORT','VISA'));assert.ok(canOpen('OFFICER','/dashboard/service/VISA','VISA'));assert.ok(canOpen('OFFICER','/dashboard',null),'بدون بخش: حلقهٔ ریدایرکت نشود');
 assert.ok(canOpen('FINANCE','/dashboard'));assert.ok(!canOpen('FINANCE','/dashboard/service/PASSPORT'));assert.ok(!canOpen('SUPPORT_OFFICER','/dashboard/service/PASSPORT'));
 assert.ok(canOpen('SUPER_ADMIN','/dashboard/service/ANY'));assert.ok(canOpen('CONSULAR_ADMIN','/dashboard'));
 assert.ok(!canOpen('IT_ADMIN','/dashboard'));assert.ok(!canOpen('CITIZEN','/dashboard'));assert.ok(!canOpen('CITIZEN','/dashboard/service/PASSPORT'));
 assert.ok(canOpen('CITIZEN','/account'));assert.ok(!canOpen('OFFICER','/account'));assert.ok(!canOpen('SUPER_ADMIN','/account/'));
 assert.equal(deptOf('MEDIA_OFFICER'),'MEDIA')});

const good={fullName:'احمد ظاهری',fatherName:'محمد',phone:'+98 912 345 6789',dateOfBirth:'1990-05-17',gender:'MALE',nationality:'افغانستان',residenceCountry:'ایران',residenceCity:'مشهد',address:'مشهد، خیابان نمونه، پلاک ۱',postalCode:'9187654321',identityDocumentType:'TAZKIRA',identityDocumentNumber:'1399-0001-12345'};
test('validateProfile: همهٔ فیلدها اجباری',()=>{
 assert.ok(validateProfile(good).ok);
 for(const k of Object.keys(good)){const r=validateProfile({...good,[k]:''});assert.ok(!r.ok,k);if(!r.ok)assert.ok(r.errors[k],k)}
 for(const k of Object.keys(good)){const x:any={...good};delete x[k];assert.ok(!validateProfile(x).ok,'حذف '+k)}
 assert.ok(!validateProfile({...good,fullName:'   '}).ok,'فقط فاصله');
 assert.ok(!validateProfile({...good,dateOfBirth:'2999-01-01'}).ok);assert.ok(!validateProfile({...good,dateOfBirth:'1990-02-31'}).ok);assert.ok(!validateProfile({...good,dateOfBirth:'17/05/1990'}).ok);
 assert.ok(!validateProfile({...good,gender:'X'}).ok);assert.ok(!validateProfile({...good,phone:'12ab'}).ok);assert.ok(!validateProfile({...good,identityDocumentType:'DRIVER'}).ok)});

test('validateSignup/Staff: رمز، نام کاربری، رضایت‌نامه، فیلدهای کارمند',()=>{
 const su={...good,username:'ahmad.z',password:'StrongPass123',consent:true};assert.ok(validateSignup(su).ok);
 assert.ok(!validateSignup({...su,consent:false}).ok);assert.ok(!validateSignup({...su,consent:'true'}).ok);assert.ok(!validateSignup({...su,password:'short1'}).ok);assert.ok(!validateSignup({...su,password:'onlyletterspass'}).ok);assert.ok(!validateSignup({...su,username:'Bad Name'}).ok);assert.ok(!validateSignup({...su,username:''}).ok);
 const st={username:'off1',fullName:'مسئول نمونه',phone:'09123456789',employeeNo:'E-1001',jobTitle:'کارشناس',password:'StrongPass123',consent:true};
 assert.ok(validateStaffNew(st).ok);for(const k of Object.keys(st)){assert.ok(!validateStaffNew({...st,[k]:k==='consent'?false:''}).ok,k)}
 assert.ok(validateStaffEdit({fullName:'مسئول نمونه',phone:'09123456789',employeeNo:'E-1',jobTitle:'کارشناس'}).ok);assert.ok(!validateStaffEdit({fullName:'مسئول نمونه',phone:'09123456789',employeeNo:'',jobTitle:'کارشناس'}).ok)});
