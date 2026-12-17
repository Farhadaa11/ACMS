import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';
import {validateSignup} from '../lib/validation/profile';
import {trackMatches,trackOfNationality,isTrack,serviceAllowed,portalHome} from '../lib/portal-core';
import {docsGate,docsGateApplies,requirementsFor} from '../lib/required-docs-core';
import {runStage,FACE_TTL_MS,STAGE_MAX_MS} from '../lib/face/challenge-session';
import {prng,person,sample,MemStore,ctxOf,headFrames} from './helpers/face-sim';
import {toRow} from '../lib/face/liveness';
import {translate} from '../lib/i18n/translate';import {SIGNUP} from '../lib/i18n/dict-signup';

const base={fullName:'احمد کریمی',fatherName:'محمد',dateOfBirth:'1990-05-10',gender:'MALE',residenceCountry:'ایران',residenceCity:'مشهد',address:'خیابان آزادی پلاک ۱۲',postalCode:'9187654321',phone:'+989121234567',identityDocumentNumber:'P1234567',username:'ahmad.k',password:'Abcdefghi1',consent:true};
const af=(o:any={})=>({...base,track:'AFGHAN',nationality:'AF',identityDocumentType:'TAZKIRA',...o});
const non=(o:any={})=>({...base,track:'NON_AFGHAN',nationality:'OTHER',identityDocumentType:'PASSPORT',...o});
const ok=(x:any)=>validateSignup(x,new Date('2026-11-14'),{requireTrack:true});

// ───────── مسیر ثبت‌نام ─────────
test('مسیر ثبت‌نام: نبودِ track در مسیر سرور رد می‌شود (fail-closed) ولی اعتبارسنجی قدیمی بدون track همچنان کار می‌کند',()=>{
 const {track:_t,...noTrack}=af();const r:any=ok(noTrack);assert.equal(r.ok,false);assert.ok(r.errors.track);
 assert.equal(validateSignup(noTrack,new Date('2026-11-14')).ok,true);assert.equal((ok({...af(),track:'HACK'}) as any).ok,false)});
test('تبعهٔ افغانستان: تابعیت خالی = افغانستان؛ تذکره/پاسپورت/آمایش هر سه مجاز',()=>{
 for(const t of ['TAZKIRA','PASSPORT','AMAYESH']){const r:any=ok(af({nationality:'',identityDocumentType:t}));assert.ok(r.ok,JSON.stringify(r.errors));assert.equal(r.data.nationality,'AF');assert.equal(r.data.track,'AFGHAN')}});
test('تبعهٔ افغانستان: تابعیت دیگر با دکمهٔ افغان رد می‌شود',()=>{for(const n of ['IR','ایران','Germany']){const r:any=ok(af({nationality:n}));assert.equal(r.ok,false,n);assert.ok(r.errors.nationality)}});
test('غیر افغان: افغان نمی‌تواند با دکمهٔ غیرافغان ثبت‌نام کند (همهٔ نگارش‌های افغانستان)',()=>{
 for(const n of ['AF','afghanistan','Afghan','AFG','افغانستان','افغان','افغانی']){const r:any=ok(non({nationality:n}));assert.equal(r.ok,false,n);assert.ok(r.errors.nationality,n)}});
test('غیر افغان: ایران و سایر با پاسپورت مجاز؛ تذکره/آمایش برای غیرافغان رد',()=>{
 assert.ok((ok(non({nationality:'IR'})) as any).ok);assert.equal((ok(non({nationality:'Germany'})) as any).data.nationality,'OTHER');
 for(const t of ['TAZKIRA','AMAYESH']){assert.equal((ok(non({nationality:'IR',identityDocumentType:t})) as any).ok,false,t);assert.equal((ok(non({identityDocumentType:t})) as any).ok,false,t)}});
test('trackMatches و پورتال: افغان ← /account و بدون ویزا؛ غیرافغان ← /visa و فقط ویزا',()=>{
 assert.ok(trackMatches('AFGHAN','AF')&&trackMatches('NON_AFGHAN','IR')&&trackMatches('NON_AFGHAN','OTHER'));
 assert.ok(!trackMatches('AFGHAN','IR')&&!trackMatches('NON_AFGHAN','AF')&&!trackMatches(undefined,'AF')&&!trackMatches('AFGHAN','xx'));
 assert.ok(isTrack('AFGHAN')&&!isTrack('afghan'));assert.equal(trackOfNationality('AF'),'AFGHAN');assert.equal(trackOfNationality('IR'),'NON_AFGHAN');
 assert.equal(portalHome('AF'),'/account');assert.equal(portalHome('IR'),'/visa');assert.equal(portalHome('OTHER'),'/visa');
 assert.equal(serviceAllowed('VISA','AF'),false);assert.equal(serviceAllowed('VISA','IR'),true);assert.equal(serviceAllowed('PASSPORT_RENEWAL','IR'),false)});

// ───────── شرط مدارک پیش از درخواست ─────────
const d=(documentType:string,reviewStatus='PENDING')=>({documentType,reviewStatus});
test('شرط مدارک: افغان = یکی از سه مدرک؛ ردشده حساب نمی‌شود',()=>{
 assert.equal(docsGate('AF',[],true).ok,false);for(const t of ['TAZKIRA','PASSPORT','AMAYESH'])assert.equal(docsGate('AF',[d(t)],true).ok,true,t);
 assert.equal(docsGate('AF',[d('TAZKIRA','REJECTED')],true).ok,false);assert.equal(docsGate('AF',[d('IRAN_NATIONAL_ID')],true).ok,false)});
test('شرط مدارک: ایرانی = پاسپورت و کارت ملی هر دو؛ سایر = پاسپورت',()=>{
 assert.equal(docsGate('IR',[d('PASSPORT')],true).ok,false);assert.equal(docsGate('IR',[d('IRAN_NATIONAL_ID')],true).ok,false);
 const g:any=docsGate('IR',[d('PASSPORT')],true);assert.deepEqual(g.missing.map((m:any)=>m.id),['ir-national']);
 assert.equal(docsGate('IR',[d('PASSPORT'),d('IRAN_NATIONAL_ID')],true).ok,true);assert.equal(docsGate('IR',[d('PASSPORT'),d('IRAN_NATIONAL_ID','REJECTED')],true).ok,false);
 assert.equal(docsGate('OTHER',[d('PASSPORT')],true).ok,true);assert.equal(docsGate('OTHER',[],true).ok,false);assert.equal(docsGate('OTHER',[d('IRAN_NATIONAL_ID')],true).ok,false)});
test('شرط مدارک: تابعیت نامشخص بسته است؛ ویزا همیشه مشروط، خدمات افغانی فقط با REQUIRE_IDENTITY_DOCS',()=>{
 for(const n of [null,undefined,'','XX'])assert.equal(docsGate(n,[d('PASSPORT')],true).ok,false,String(n));
 assert.equal(docsGateApplies('NON_AFGHAN',false),true);assert.equal(docsGateApplies('AFGHAN',false),false);assert.equal(docsGateApplies('AFGHAN',true),true);
 assert.equal(docsGate('AF',[],false).ok,true);assert.equal(requirementsFor('IR').length,2)});
test('مسیر /api/requests شرط مدارک را پیش از ساخت درخواست اعمال می‌کند و ثبت‌نام track را الزامی می‌کند',()=>{
 const root=path.resolve(__dirname,'..');const rq=fs.readFileSync(path.join(root,'app/api/requests/route.ts'),'utf8');
 assert.ok(rq.indexOf('docsGate(')>0&&rq.indexOf('docsGate(')<rq.indexOf('consularRequest.create'));assert.match(rq,/status:409/);
 assert.match(fs.readFileSync(path.join(root,'app/api/auth/register/route.ts'),'utf8'),/requireTrack:true/)});
test('صفحهٔ ثبت‌نام: دو دکمهٔ مسیر دارد و پارامتری به نام t تابع ترجمه را سایه نمی‌زند',()=>{
 const src=fs.readFileSync(path.join(__dirname,'..','app/signup/page.tsx'),'utf8');
 assert.match(src,/pick\('AFGHAN'\)/);assert.match(src,/pick\('NON_AFGHAN'\)/);assert.match(src,/role="radiogroup"/);
 assert.doesNotMatch(src,/\(k:string,t=['"]/);assert.match(src,/requireTrack:true/)});
test('ترجمهٔ متن‌های مسیر ثبت‌نام در en و ps موجود است',()=>{for(const [k,v] of Object.entries(SIGNUP)){assert.ok(v.en&&v.ps,k);assert.equal(translate('en',k),v.en)}});

// ───────── بیومتریک: زمان آماده‌سازی مرحلهٔ FACE ─────────
const T0=1_700_000_000_000,TPL=person(1);
function facePayload(rnd:()=>number,clientMs?:number){const face=headFrames([],{rnd,lead:14});
 return{consent:true,frames:face.frames.map(toRow),descriptors:Array.from({length:3},(_,i)=>sample(TPL,100+i)),camera:{label:'cam',width:640,height:480,frameRate:30},multiFace:0,clientMs:clientMs??face.clientMs,_ms:face.clientMs}}
test('بیومتریک: بارگذاری کند مدل‌ها/رضایت‌نامه (۳ دقیقه بعد از صدور چالش) دیگر مرحلهٔ FACE را سخت رد نمی‌کند',async()=>{
 const rnd=prng(11),s=new MemStore(),row=s.create('LOGIN',T0,rnd);const p=facePayload(rnd);
 const r:any=await runStage(s,row.id,'FACE',p,ctxOf(T0+3*60_000,TPL,rnd));assert.ok(r.ok,JSON.stringify(r));assert.equal(r.next,1);assert.equal((await s.get(row.id))!.attempts,0)});
test('بیومتریک: بعد از عمر چالش (FACE_TTL_MS) همچنان رد می‌شود و بازپخش دیرهنگام ممکن نیست',async()=>{
 const rnd=prng(12),s=new MemStore(),row=s.create('LOGIN',T0,rnd);const p=facePayload(rnd);
 const r:any=await runStage(s,row.id,'FACE',p,ctxOf(T0+FACE_TTL_MS+1000,TPL,rnd));assert.equal(r.ok,false);assert.equal(r.code,'INVALID_OR_BUSY')});
test('بیومتریک: زمان واقعی ضبط بیش از سقف (clientMs>STAGE_MAX_MS) همچنان CLOCK است',async()=>{
 const rnd=prng(13),s=new MemStore(),row=s.create('LOGIN',T0,rnd);const p=facePayload(rnd,STAGE_MAX_MS+5000);
 const r:any=await runStage(s,row.id,'FACE',p,ctxOf(T0+4*60_000,TPL,rnd));assert.equal(r.ok,false);assert.equal(r.code,'CLOCK')});
test('بیومتریک: مرحلهٔ YAW بیش از STAGE_MAX_MS پس از FACE همچنان STAGE_TIMEOUT است (سقف قبلی دست‌نخورده)',async()=>{
 const rnd=prng(14),s=new MemStore(),row=s.create('LOGIN',T0,rnd);const p=facePayload(rnd);
 const a:any=await runStage(s,row.id,'FACE',p,ctxOf(T0+5000,TPL,rnd));assert.ok(a.ok);
 const steps=JSON.parse(row.steps);const y=headFrames(steps.slice(0,2),{rnd});
 const r:any=await runStage(s,row.id,'YAW',{frames:y.frames.map(toRow),prompts:y.prompts,descriptors:[sample(TPL,200)],clientMs:y.clientMs},ctxOf(T0+5000+STAGE_MAX_MS+1000,TPL,rnd));
 assert.equal(r.ok,false);assert.equal(r.code,'STAGE_TIMEOUT')});

// ───────── مدیر شعبه رمز کارمند را تعیین نمی‌کند و نمی‌بیند ─────────
import {validateStaffNew,validateStaffEdit} from '../lib/validation/profile';
const staff={username:'new.officer',fullName:'کارمند جدید',phone:'+93700123456',employeeNo:'E-100',jobTitle:'کارشناس',consent:true};
test('رمز کارمند: مدیر کل رمز می‌دهد (الزامی)؛ مدیر شعبه رمز ندارد و رمزِ خروجی همیشه خالی است',()=>{
 assert.equal(validateStaffNew(staff).ok,false);assert.equal(validateStaffNew(staff,{passwordRequired:true}).ok,false);
 assert.ok(validateStaffNew({...staff,password:'Abcdefghi1'},{passwordRequired:true}).ok);
 const r:any=validateStaffNew({...staff,password:'weak'},{passwordRequired:false});assert.ok(r.ok);assert.equal(r.data.password,'','رمز ارسالی مدیر شعبه هرگز به خروجی نمی‌رسد');
 assert.equal((validateStaffNew({...staff,consent:false},{passwordRequired:false}) as any).ok,false);assert.ok(validateStaffEdit(staff).ok)});
test('مسیر ساخت کارمند: مدیر شعبه رمز ارسال کند رد می‌شود؛ رمز اولیه برای او تصادفی و نامعلوم است؛ رمز در پاسخ نمی‌آید',()=>{
 const src=fs.readFileSync(path.join(__dirname,'..','app/api/admin/[res]/route.ts'),'utf8');
 assert.match(src,/if\(!isSuper&&b&&typeof b\.password==='string'&&b\.password\)return badInput/);
 assert.match(src,/passwordHash:await bcrypt\.hash\(isSuper\?d\.password:randomBytes\(24\)/);
 const post=src.slice(src.indexOf("else if(r==='users'){"),src.indexOf('export async function PATCH'));
 assert.doesNotMatch(post,/NextResponse\.json\(\{[^}]*(password|temp)/i);
 const ui=fs.readFileSync(path.join(__dirname,'..','components/AdminModules.tsx'),'utf8');
 assert.match(ui,/meRole==='SUPER_ADMIN'&&R\('password'/);assert.match(ui,/\.\.\.\(meRole==='SUPER_ADMIN'\?\{password:f\.password\}:\{\}\)/)});

// ───────── بررسی مدارک هویتی شهروند توسط کارمند ─────────
import {validateReview,missingRequirements} from '../lib/required-docs-core';
test('بررسی مدرک: رد و درخواست اصلاح بدون توضیح ≥۵ نویسه ممنوع؛ تصمیم ناشناخته رد',()=>{
 assert.ok(validateReview('APPROVED','').ok);
 for(const dcs of ['REJECTED','NEEDS_CORRECTION']){assert.equal(validateReview(dcs,'').ok,false);assert.equal(validateReview(dcs,'  کم ').ok,false);assert.ok(validateReview(dcs,'تصویر ناخوانا است').ok)}
 for(const x of ['approved','DELETE',undefined,null,5,{}])assert.equal(validateReview(x,'توضیح کافی').ok,false);
 assert.equal((validateReview('REJECTED','x'.repeat(900)) as any).note.length,500)});
test('نیازمند اصلاح یعنی مدرک کافی نیست؛ با آن نمی‌شود درخواست ویزا ثبت کرد',()=>{
 assert.equal(missingRequirements('OTHER',[d('PASSPORT','NEEDS_CORRECTION')]).length,1);
 assert.equal(docsGate('OTHER',[d('PASSPORT','NEEDS_CORRECTION')],true).ok,false);assert.equal(docsGate('OTHER',[d('PASSPORT','APPROVED')],true).ok,true);
 assert.equal(docsGate('IR',[d('PASSPORT','APPROVED'),d('IRAN_NATIONAL_ID','NEEDS_CORRECTION')],true).ok,false)});
test('API بررسی مدارک: فقط بازبین مجاز، بدون نشت نام فایل ذخیره/هش/OCR خام، با Audit و مانع آلودگی',()=>{
 const src=fs.readFileSync(path.join(__dirname,'..','app/api/admin/identity-docs/route.ts'),'utf8');
 assert.equal((src.match(/canReviewBiometricEvidence\(a\)\)return forbidden\(\)/g)||[]).length,2);
 const sel=src.slice(src.indexOf('identityDocuments:{select'),src.indexOf('orderBy:{uploadedAt'));
 for(const k of ['storedName','sha256'])assert.ok(!sel.includes(k),k);
 // extractedData is selected server-side only to build the staff OCR summary;
 // it must be destructured out of the response (never returned raw to the client).
 assert.ok(sel.includes('extractedData'));
 assert.match(src,/const\(\{extractedData,enhancedStoredName,\.\.\.d\}|\{extractedData,enhancedStoredName,\.\.\.d\}/);
 assert.match(src,/writeAuditTx\(tx,a\.id,'OWN_ID_DOCUMENT_REVIEWED'/);assert.match(src,/lockApplicantReview\(tx,doc\.userId\)/);assert.match(src,/canApproveScannedFile\(doc\.scan,process\.env\.NODE_ENV,process\.env\.REQUIRE_AV\)/);
 assert.match(fs.readFileSync(path.join(__dirname,'..','components/AdminModules.tsx'),'utf8'),/<IdentityDocsPanel\/>/)});
