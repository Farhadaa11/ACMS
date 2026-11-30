import test from 'node:test';import assert from 'node:assert/strict';
import {usdCentsToToman,applyDiscount,parseUsdToCents,MoneyError} from '../lib/money';
import {parseProviderResponse,sanityCheck,toNumber,getPath} from '../lib/rate/parse';
import {pickUsableRate,type Cand} from '../lib/rate/policy';
import {pickTariff} from '../lib/tariff-core';
import {effectivePermissions,hasPermission} from '../lib/rbac-core';

test('فرمول: ۲۵ دلار × ۱۰۰٬۰۰۰ = ۲٬۵۰۰٬۰۰۰ (مثال نمایشی دستور)',()=>assert.equal(usdCentsToToman(2500,100000),2_500_000));
test('گرد کردن نیم‌به‌بالا',()=>{assert.equal(usdCentsToToman(1,150),2);assert.equal(usdCentsToToman(1,149),1);assert.equal(usdCentsToToman(1999,123457),2_467_905)});
test('گرد به واحد ۱۰۰۰ تومان',()=>{assert.equal(usdCentsToToman(2500,100499,1000),2_512_000);assert.equal(usdCentsToToman(2500,100500,1000),2_513_000);assert.equal(usdCentsToToman(2500,100000,1000),2_500_000)});
test('ورودی نامعتبر رد می‌شود (نرخ صفر/منفی/اعشاری)',()=>{for(const r of [0,-5,1.5,NaN])assert.throws(()=>usdCentsToToman(100,r as number),MoneyError);assert.throws(()=>usdCentsToToman(-1,100),MoneyError)});
test('تخفیف',()=>{assert.equal(applyDiscount(2500,500),2000);assert.throws(()=>applyDiscount(100,101),MoneyError)});
test('parseUsdToCents بدون خطای ممیز شناور',()=>{assert.equal(parseUsdToCents('25'),2500);assert.equal(parseUsdToCents('25.5'),2550);assert.equal(parseUsdToCents('0.07'),7);assert.throws(()=>parseUsdToCents('1.234'))});
test('تبدیل رقم فارسی/جداکننده',()=>{assert.equal(toNumber('۱۰۵٬۰۰۰'),105000);assert.equal(toNumber('105,000'),105000);assert.ok(Number.isNaN(toNumber('abc')))});
test('تجزیه‌ی پاسخ: ریال → تومان و مسیر تو در تو',()=>{const r=parseProviderResponse({usd:{sell:{value:'1,050,000'},ts:1700000000}},{path:'usd.sell.value',unit:'rial',timestampPath:'usd.ts'});assert.ok(r.ok);if(r.ok){assert.equal(r.rate,105000);assert.equal(r.providerTime?.getTime(),1700000000000)}});
test('تجزیه‌ی پاسخ: مسیر ناموجود/مقدار صفر → خطا',()=>{assert.equal(parseProviderResponse({a:1},{path:'b',unit:'toman'}).ok,false);assert.equal(parseProviderResponse({a:0},{path:'a',unit:'toman'}).ok,false);assert.equal(getPath({a:1},'__proto__.x'),undefined)});
test('بررسی سلامت: جهش بزرگ و خارج از محدوده',()=>{assert.equal(sanityCheck(100000,null,20).ok,true);assert.equal(sanityCheck(130000,100000,20).ok,false);assert.equal(sanityCheck(110000,100000,20).ok,true);assert.equal(sanityCheck(5,null,20).ok,false)});
const now=new Date('2026-01-01T12:00:00Z'),min=(m:number)=>new Date(now.getTime()-m*60000);
const c=(o:Partial<Cand>):Cand=>({id:'x',rate:100000,source:'api',fetchedAt:min(1),status:'VALID',isManual:false,...o});
const P={staleAfterMinutes:30,maxAgeMinutes:1440};
test('نرخ تازه / قدیمی(هشدار) / منقضی(رد)',()=>{
 assert.equal(pickUsableRate([c({})],now,P).usable?.level,'FRESH');
 assert.equal(pickUsableRate([c({fetchedAt:min(60)})],now,P).usable?.level,'STALE');
 const e=pickUsableRate([c({fetchedAt:min(2000)})],now,P);assert.equal(e.usable,null);assert.equal(e.reason,'EXPIRED')});
test('بدون نرخ → NO_RATE؛ نرخ مشکوک/صفر هرگز استفاده نمی‌شود',()=>{
 assert.equal(pickUsableRate([],now,P).reason,'NO_RATE');
 assert.equal(pickUsableRate([c({status:'SUSPICIOUS'}),c({rate:0})],now,P).usable,null)});
test('نرخ دستی فعال بر API اولویت دارد؛ منقضی‌شده نه',()=>{
 const m=c({id:'m',rate:200000,isManual:true,status:'MANUAL',expiresAt:new Date(now.getTime()+3600e3)});
 const u=pickUsableRate([c({}),m],now,P).usable;assert.equal(u?.id,'m');assert.equal(u?.isManual,true);
 assert.equal(pickUsableRate([c({}),{...m,expiresAt:min(1)}],now,P).usable?.isManual,false)});
test('تعرفه: اولویت شعبه، بازه‌ی زمانی',()=>{
 const t=(id:string,cons:string|null,p:number,s:number,e:number|null)=>({id,serviceId:'S',consulateId:cons,priceUsdCents:p,startsAt:min(s),endsAt:e===null?null:min(e)});
 const rows=[t('g',null,2500,100,null),t('b',"C1",3000,50,null),t('old',null,1000,500,200)];
 assert.equal(pickTariff(rows,'S','C1',now)?.id,'b');assert.equal(pickTariff(rows,'S','C2',now)?.id,'g');assert.equal(pickTariff(rows,'S2','C1',now),null);
 assert.equal(pickTariff([t('future',null,1,-10,null)],'S',null,now),null)});
test('مجوزها: SUPER_ADMIN همه، شهروند هیچ، مجوز اختصاصی و -حذف',()=>{
 assert.ok(hasPermission('SUPER_ADMIN',null,'design.manage'));assert.equal(effectivePermissions('CITIZEN','rate.manage').includes('rate.manage'),true);
 assert.equal(hasPermission('OFFICER','','rate.manage'),false);assert.equal(hasPermission('OFFICER','rate.manage','rate.manage'),true);
 assert.equal(hasPermission('FINANCE','-invoice.issue','invoice.issue'),false);assert.equal(hasPermission('OFFICER','bogus.perm','users.manage'),false)});

import {sanitizeTheme,themeCss,DEFAULT_THEME} from '../lib/theme-core';
import {normalizePath,validateRedirect,buildRobots,isPrivatePath,safeJsonLd} from '../lib/seo-core';
test('قالب پیش‌فرض معتبر است و CSS ترتیب/پنهان‌سازی بخش‌ها را می‌سازد',()=>{
 const r=sanitizeTheme({...DEFAULT_THEME,sections:[{id:'news',enabled:false,order:1},{id:'hero',enabled:true,order:2}]});assert.ok(r.ok);
 if(r.ok){const css=themeCss(r.theme);assert.match(css,/#news\{order:\d+;display:none!important\}/);assert.match(css,/--navy:#092b58/)}});
test('قالب: رنگ مخرب، منوی javascript:، فونت ناشناخته، alt خالی بنر',()=>{
 const bad=sanitizeTheme({mode:'custom',colors:{primary:'red;}</style><script>'},nav:[{label:'x',href:'javascript:alert(1)'}]});assert.equal(bad.ok,false);
 const f=sanitizeTheme({font:'Comic Sans'});assert.ok(f.ok&&f.theme.font==='Vazirmatn');
 const b=sanitizeTheme({banners:[{mediaId:'a'.repeat(25),alt:''}]});assert.equal(b.ok,false);
 const px=sanitizeTheme({baseFontPx:99});assert.equal(px.ok,false)});
test('قالب تیره/رسمی رنگ‌های پیش‌ساخته را اعمال می‌کند و ورودی رنگ در حالت غیر custom نادیده گرفته می‌شود',()=>{
 const d=sanitizeTheme({mode:'dark',colors:{primary:'#ff0000'}});assert.ok(d.ok&&d.theme.colors.primary==='#0b1626')});
test('SEO: مسیرها',()=>{assert.equal(normalizePath('/history/'),'/history');assert.equal(normalizePath('/a/../b'),null);assert.equal(normalizePath('//evil.com'),null);assert.equal(normalizePath('/a?x=1'),null);assert.equal(isPrivatePath('/dashboard/service/X'),true);assert.equal(isPrivatePath('/history'),false)});
test('SEO: ریدایرکت‌های خطرناک رد می‌شوند',()=>{
 assert.equal(validateRedirect('/old','/new',301).ok,true);assert.equal(validateRedirect('/api/x','/new',301).ok,false);assert.equal(validateRedirect('/old','javascript:alert(1)',301).ok,false);
 assert.equal(validateRedirect('/old','http://insecure.com',301).ok,false);assert.equal(validateRedirect('/a','/a',301).ok,false);assert.equal(validateRedirect('/a','/b',200).ok,false);assert.equal(validateRedirect('/','/b',301).ok,false)});
test('robots.txt: مسیرهای خصوصی همیشه Disallow؛ Allow خصوصی و خطوط ناشناخته حذف می‌شوند',()=>{
 const r=buildRobots('https://x.example/','Disallow: /tmp\nAllow: /dashboard/public\nUser-agent: Evil\nCrawl-delay: 5\n<script>');
 for(const p of ['/dashboard','/account','/documents','/super','/api'])assert.match(r,new RegExp('Disallow: '+p+'\\n'));
 assert.doesNotMatch(r,/Allow: \/dashboard/);assert.doesNotMatch(r,/Evil|script/);assert.match(r,/Disallow: \/tmp/);assert.match(r,/Sitemap: https:\/\/x\.example\/sitemap\.xml/)});
test('JSON-LD امن است',()=>{assert.doesNotMatch(safeJsonLd({a:'</script><script>alert(1)'}),/<\/script>/)});

import {encryptBackup,decryptBackup,validBackupName,backupName} from '../lib/backup-core';
test('پشتیبان: رمزگذاری/رمزگشایی، کلید غلط، دستکاری، نام فایل',()=>{
 const k='a-very-long-backup-secret',data=Buffer.from('SQLite format 3\0hello');const e=encryptBackup(data,k);
 assert.ok(!e.includes(Buffer.from('hello')));assert.deepEqual(decryptBackup(e,k),data);
 assert.throws(()=>decryptBackup(e,'another-long-secret-xx'));const t=Buffer.from(e);t[t.length-1]^=1;assert.throws(()=>decryptBackup(t,k));
 assert.throws(()=>encryptBackup(data,'short'));assert.equal(validBackupName(backupName()),true);assert.equal(validBackupName('../../etc/passwd'),false)});
