// کپی face-api و مدل‌ها از node_modules به public/vendor/face-api (بدون CDN؛ استقرار آفلاین/داخلی).
const STRICT=process.argv.includes('--strict');
import {cpSync,existsSync,mkdirSync} from 'node:fs';import {dirname,join} from 'node:path';import {fileURLToPath} from 'node:url';
const root=join(dirname(fileURLToPath(import.meta.url)),'..');const pkg=join(root,'node_modules','@vladmandic','face-api');const out=join(root,'public','vendor','face-api');
if(!existsSync(pkg)){console.warn('[face] بستهٔ @vladmandic/face-api نصب نیست؛ ابتدا «npm install» را اجرا کنید.');process.exit(STRICT?1:0)}
mkdirSync(join(out,'models'),{recursive:true});
const js=join(pkg,'dist','face-api.js'),models=join(pkg,'model');
if(!existsSync(js)||!existsSync(models)){console.warn('[face] ساختار بسته تغییر کرده است (dist/face-api.js یا model/ یافت نشد). مسیرها را در این اسکریپت اصلاح کنید.');process.exit(STRICT?1:0)}
cpSync(js,join(out,'face-api.js'));cpSync(models,join(out,'models'),{recursive:true});
console.log('[face] face-api و مدل‌ها در public/vendor/face-api آماده شد.');
