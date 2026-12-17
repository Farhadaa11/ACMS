import test from 'node:test';
import assert from 'node:assert/strict';
import {faDigits,parseFields,textToSchema,schemaToText,cleanData,SERVICE_SCHEMAS,schemaFor,type Field} from '../lib/forms';
const F=(o:Partial<Field>&Pick<Field,'key'|'type'>):Field=>({label:'فیلد',...o});
const ok=(fs:Field[],d:any)=>{const r=cleanData(fs,d);assert.equal(r.ok,true,JSON.stringify(r));return (r as any).data as Record<string,string>};
const bad=(fs:Field[],d:any)=>{const r=cleanData(fs,d);assert.equal(r.ok,false);return (r as any).errors as Record<string,string>};
const day=(off:number)=>new Date(Date.now()+off*86400_000).toISOString().slice(0,10);

test('faDigits ارقام فارسی و عربی را لاتین می‌کند',()=>{
  assert.equal(faDigits('۰۱۲۳۴۵۶۷۸۹'),'0123456789');
  assert.equal(faDigits('٠١٢٣٤٥٦٧٨٩'),'0123456789');
  assert.equal(faDigits('ab۱۲'),'ab12');
});
test('فیلد اجباری خالی رد می‌شود و اختیاری خالی حذف می‌شود',()=>{
  const fs=[F({key:'a',type:'text',required:true}),F({key:'b',type:'text'})];
  assert.ok(bad(fs,{a:'  ',b:''}).a);
  assert.deepEqual(ok(fs,{a:'متن',b:''}),{a:'متن'});
});
test('پاسپورت: حروف بزرگ و حذف فاصله؛ قالب نامعتبر رد',()=>{
  const fs=[F({key:'p',type:'passport',required:true})];
  assert.equal(ok(fs,{p:'p 0123456'}).p,'P0123456');
  for(const v of ['123456','PPP123456','P12345','P1234567890','P0123456;DROP'])assert.ok(bad(fs,{p:v}).p,v);
});
test('تلفن و تذکره با ارقام فارسی نرمال می‌شوند',()=>{
  assert.equal(ok([F({key:'t',type:'phone'})],{t:'+۹۸ ۹۱۲-۱۲۳-۴۵۶۷'}).t,'+989121234567');
  assert.ok(bad([F({key:'t',type:'phone'})],{t:'12345'}).t);
  assert.equal(ok([F({key:'z',type:'tazkira'})],{z:'۱۲۳۴-۱۲۳۴۵-۱۲۳۴۵'}).z,'1234-12345-12345');
  assert.ok(bad([F({key:'z',type:'tazkira'})],{z:'abc123'}).z);
});
test('نام: حرف فارسی/لاتین مجاز؛ رقم و نشانه‌گذاری خطرناک رد',()=>{
  const fs=[F({key:'n',type:'name'})];
  assert.equal(ok(fs,{n:'محمد کریم'}).n,'محمد کریم');assert.equal(ok(fs,{n:"O'Neil-Smith"}).n,"O'Neil-Smith");
  for(const v of ['علی123','<script>alert(1)</script>','a','x=1; y'])assert.ok(bad(fs,{n:v}).n,v);
});
test('تاریخ: روز ناموجود، قالب اشتباه، گذشته/آینده',()=>{
  const past=[F({key:'d',type:'date',when:'past'})],fut=[F({key:'d',type:'date',when:'future'})];
  assert.ok(bad(past,{d:'2024-02-30'}).d);assert.ok(bad(past,{d:'2024/02/10'}).d);assert.ok(bad(past,{d:'1800-01-01'}).d);
  assert.equal(ok(past,{d:'۲۰۲۰-۰۱-۱۵'}).d,'2020-01-15');
  assert.ok(bad(past,{d:day(5)}).d);assert.equal(ok(past,{d:day(-5)}).d,day(-5));
  assert.ok(bad(fut,{d:day(-5)}).d);assert.equal(ok(fut,{d:day(5)}).d,day(5));
});
test('select فقط گزینه‌های تعریف‌شده را می‌پذیرد',()=>{
  const fs=[F({key:'s',type:'select',options:['الف','ب']})];
  assert.equal(ok(fs,{s:'الف'}).s,'الف');assert.ok(bad(fs,{s:'ج'}).s);
});
test('number و year: حد بالا/پایین و قالب',()=>{
  const n=[F({key:'n',type:'number',min:1,max:10})];
  assert.equal(ok(n,{n:'۵'}).n,'5');assert.ok(bad(n,{n:'0'}).n);assert.ok(bad(n,{n:'11'}).n);assert.ok(bad(n,{n:'1e3'}).n);assert.ok(bad(n,{n:'abc'}).n);
  const y=[F({key:'y',type:'year'})];
  assert.equal(ok(y,{y:'1400'}).y,'1400');assert.ok(bad(y,{y:'99'}).y);assert.ok(bad(y,{y:'3000'}).y);
});
test('requiredWhen فقط وقتی شرط برقرار است اجباری می‌شود',()=>{
  const fs=[F({key:'type',type:'select',options:['جدید','تمدید']}),F({key:'old',type:'passport',requiredWhen:{key:'type',in:['تمدید']}})];
  assert.ok(bad(fs,{type:'تمدید'}).old);
  assert.deepEqual(ok(fs,{type:'جدید'}),{type:'جدید'});
  assert.deepEqual(ok(fs,{type:'تمدید',old:'P0123456'}),{type:'تمدید',old:'P0123456'});
});
test('کلیدهای ناشناس نادیده گرفته می‌شوند و طول مقدار سقف دارد',()=>{
  const out=ok([F({key:'a',type:'textarea'})],{a:'x'.repeat(5000),role:'ADMIN',__proto__:{evil:1}});
  assert.deepEqual(Object.keys(out),['a']);assert.equal(out.a.length,1000);
});
test('parseFields: ورودی خراب، کلید/نوع نامعتبر و سقف ۴۰ فیلد',()=>{
  assert.deepEqual(parseFields('not json'),[]);assert.deepEqual(parseFields('{"a":1}'),[]);assert.deepEqual(parseFields(null),[]);
  assert.equal(parseFields(JSON.stringify([{key:'bad key!',label:'x',type:'text'},{key:'ok',label:'x',type:'weird'},{key:'good',label:'x',type:'text'}])).length,1);
  assert.equal(parseFields(JSON.stringify(Array.from({length:60},(_,i)=>({key:'k'+i,label:'x',type:'text'})))).length,40);
});
test('textToSchema ↔ schemaToText رفت‌وبرگشت',()=>{
  const t='نام|name|*\nشهر|select:تهران,مشهد|*\nتوضیح|textarea';
  const s=textToSchema(t);const f=parseFields(s);
  assert.deepEqual(f.map(x=>x.type),['name','select','textarea']);assert.deepEqual(f[1].options,['تهران','مشهد']);
  assert.equal(schemaToText(s),t);
});
test('همهٔ طرح‌های SERVICE_SCHEMAS معتبر، کلیدها یکتا و select ها گزینه دارند',()=>{
  const codes=Object.keys(SERVICE_SCHEMAS);assert.ok(codes.length>0);
  for(const c of codes){
    const fs=SERVICE_SCHEMAS[c];assert.equal(parseFields(schemaFor(c)).length,fs.length,c+': فیلدی هنگام parse حذف می‌شود');
    assert.equal(new Set(fs.map(f=>f.key)).size,fs.length,c+': کلید تکراری');
    for(const f of fs){if(f.type==='select')assert.ok(f.options&&f.options.length>0,c+'.'+f.key);
      if(f.requiredWhen)assert.ok(fs.some(g=>g.key===f.requiredWhen!.key),c+'.'+f.key+': requiredWhen به فیلد ناموجود اشاره دارد')}
  }
});

test('فرم‌های CELIBACY، CONFESSION، CHARACTER_CERT، NO_PASSPORT، TAZKIRA_TRANSLATION و ENTRY_PERMIT: دادهٔ معتبر پاس و نامعتبر رد می‌شود',()=>{
  const person={surname:'احمدی',firstName:'علی',fatherName:'رضا',dob:'۲۰۱۵-۰۱-۱۵',tazkiraNo:'1234-5678-9012',passportNo:'P01234567',nationality:'افغان',birthPlace:'کابل',occupation:'معلم',address:'تهران',phone:'+۹۸ ۹۱۲-۱۲۳-۴۵۶۷',residenceCountry:'ایران',residencePermit:'کارت آمایش',purpose:'تأیید',requestingAuthority:'سفارت'};
  const cases:Record<string,{ok:Record<string,string>;bad:Record<string,string>}> = {
    CELIBACY: {
      ok: {...person},
      bad: {...person,surname:'علی123',phone:'12345',dob:'2999-01-15'},
    },
    CONFESSION: {
      ok: {confessorName:'علی احمدی',confessorFather:'رضا',confessorDob:'۲۰۰۵-۰۵-۲۰',confessorId:'123456',confessorAddress:'تهران',confessorPhone:'+۹۸ ۹۱۲-۱۲۳-۴۵۶۷',volumePage:'جلد ۱ صفحه ۲',beneficiaryName:'رضا احمدی',beneficiaryFather:'علی',beneficiaryDob:'۱۹۸۰-۰۱-۰۱',beneficiaryId:'654321',beneficiaryAddress:'مشهد',beneficiaryPhone:'09121234567',beneficiaryRelation:'خواهر',confessionText:'اقرار می‌کنم که مطالب فوق صحیح است.'},
      bad: {confessorName:'علی123',confessorFather:'رضا',confessorDob:'1385-05-20',confessorId:'123456',confessorAddress:'تهران',confessorPhone:'12345',beneficiaryName:'رضا',beneficiaryFather:'علی',beneficiaryRelation:'نسبت نامعتبر',confessionText:'اقرار می‌کنم'},
    },
    CHARACTER_CERT: {
      ok: {...person,residencePeriod:'۵ سال'},
      bad: {...person,surname:'ali123',phone:'12345',residencePeriod:''},
    },
    NO_PASSPORT: {
      ok: {...person,bankDate:'۲۰۲۴-۰۱-۰۱',bankRef:'123456'},
      bad: {...person,surname:'ali123',phone:'12345',bankDate:'2999-01-01'},
    },
    TAZKIRA_TRANSLATION: {
      ok: {fullName:'علی احمدی',fatherName:'رضا',dob:'۲۰۱۵-۰۱-۱۵',idNo:'123456',address:'تهران',phone:'+۹۸ ۹۱۲-۱۲۳-۴۵۶۷',residenceCountry:'ایران',docTazkira:'1234-5678-9012',docVolume:'جلد ۱',docIssue:'۲۰۱۵-۰۱-۰۱',docName:'علی',docFather:'رضا',docDob:'۱۹۸۰-۰۱-۰۱',targetLang:'انگلیسی',copies:'۲',purpose:'برای مهاجرت'},
      bad: {fullName:'ali123',fatherName:'رضا',dob:'1390-01-15',idNo:'123456',address:'تهران',phone:'12345',residenceCountry:'ایران',docTazkira:'1234-5678-9012',docVolume:'جلد ۱',docIssue:'1390-01-01',docName:'علی',docFather:'رضا',docDob:'1360-01-01',targetLang:'زبان نامعتبر',copies:'۰',purpose:'هجرت'},
    },
    ENTRY_PERMIT: {
      ok: {...person,issueDate:'۲۰۱۶-۰۱-۰۱',expiryDate:day(365),arrivalDate:day(365),departureDate:day(400),afgAddress:'کابل، خیابان اول'},
      bad: {...person,surname:'ali123',passportNo:'123',phone:'12345',issueDate:'1395-01-01',expiryDate:day(-5),arrivalDate:day(-5),departureDate:day(-3)},
    },
  };
  for(const [code,{ok:good,bad:invalid}] of Object.entries(cases)){
    const fs=SERVICE_SCHEMAS[code as keyof typeof SERVICE_SCHEMAS];
    assert.ok(fs, code+' در SERVICE_SCHEMAS نیست');
    const rOk=cleanData(fs,good);
    assert.equal(rOk.ok,true,code+': دادهٔ معتبر رد شد: '+JSON.stringify(rOk));
    assert.equal(cleanData(fs,invalid).ok,false,code+': دادهٔ نامعتبر پذیرفته شد');
  }
});
