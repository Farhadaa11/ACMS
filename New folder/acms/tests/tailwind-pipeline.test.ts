import test from 'node:test';import assert from 'node:assert/strict';
import {readFileSync,existsSync,readdirSync,statSync} from 'fs';import path from 'path';
// آزمون ایستا: درستی پیکربندی را می‌سنجد، نه خروجی build یا ظاهر صفحه (build واقعی Tailwind نیاز به npm دارد).
const root=path.resolve(__dirname,'..');const read=(p:string)=>readFileSync(path.join(root,p),'utf8');
const walk=(d:string):string[]=>readdirSync(path.join(root,d)).flatMap(n=>{const r=path.join(d,n);return statSync(path.join(root,r)).isDirectory()?walk(r):[r]});

test('Tailwind: پیکربندی سراسری، preflight و container خاموش',()=>{
 const c=read('tailwind.config.ts');
 assert.ok(c.includes("'./app/**/*.{ts,tsx}'")&&c.includes("'./components/**/*.{ts,tsx}'"),'content باید کل app و components را بپوشاند');
 assert.ok(/preflight:\s*false/.test(c),'preflight باید خاموش بماند');
 assert.ok(/container:\s*false/.test(c),'افزونهٔ container باید خاموش باشد (تداخل با .container قدیمی)');
});
test('globals.css: دستورهای Tailwind پس از قاعده‌های قدیمی و @import فونت اول است',()=>{
 const s=read('app/globals.css');
 assert.ok(s.trimStart().startsWith('@import'),'@import باید اولین دستور بماند');
 const i=s.indexOf('@tailwind utilities');assert.ok(i>0);
 assert.ok(s.indexOf('@tailwind components')>s.indexOf('.container{'),'@tailwind باید بعد از قاعده‌های قدیمی بیاید');
 assert.equal(s.split('@tailwind utilities').length,2,'فقط یک بار');
});
test('فایل tailwind.css جداگانه و importهای صفحه‌ای حذف شده‌اند (بارگذاری دوباره‌ی utilityها)',()=>{
 assert.ok(!existsSync(path.join(root,'app/tailwind.css')));
 for(const f of walk('app').concat(walk('components')).filter(f=>/\.(ts|tsx)$/.test(f)))assert.ok(!/tailwind\.css/.test(read(f)),f);
});
test('تداخل: کلاس‌های قدیمی globals.css با نام‌های utility تیلویند برخورد ندارند، مگر container (که خاموش است)',()=>{
 const css=read('app/globals.css');const legacy=new Set([...css.matchAll(/(?<![\w-])\.([a-zA-Z][\w-]*)/g)].map(m=>m[1]));
 const TW=['block','inline','inline-block','flex','inline-flex','grid','hidden','table','static','fixed','absolute','relative','sticky','visible','invisible','truncate','italic','underline','uppercase','lowercase','capitalize','border','shadow','rounded','outline','ring','transition','transform','filter','blur','resize','grow','shrink','isolate','contents','collapse','sr-only','flow-root','antialiased','overline'];
 assert.deepEqual(TW.filter(n=>legacy.has(n)),[],'کلاس قدیمی هم‌نام utility؛ ترتیب آبشاری را بررسی کنید');
 assert.ok(legacy.has('container'));assert.ok(/container:\s*false/.test(read('tailwind.config.ts')));
});
