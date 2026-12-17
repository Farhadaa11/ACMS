// ابزار ممیزی ترجمه: رشته‌های فارسیِ ثابت در فایل‌های سرور را پیدا می‌کند که نه در قاموس هستند و نه با الگوهای translate پوشش داده می‌شوند.
// اجرا: npm run i18n:audit            (همهٔ API و کتابخانه‌ها)
//       npm run i18n:audit -- --strict  (با وجود مورد جاافتاده، کد خروج ۱)
import {readFileSync,readdirSync,statSync} from 'fs';
import path from 'path';
import {translate} from '../lib/i18n/translate';

const PERSIAN=/[\u0600-\u06FF]/;
const LITERAL=/'((?:[^'\\\n]|\\.)*)'|`([^`\n]*)`/g;

export function walk(dir:string,out:string[]=[]):string[]{
 for(const n of readdirSync(dir)){
  if(n==='node_modules'||n.startsWith('.'))continue;
  const p=path.join(dir,n);
  if(statSync(p).isDirectory())walk(p,out);else if(/\.tsx?$/.test(n))out.push(p);
 }
 return out;
}

/** پیام‌های فارسی ثابتی که ترجمهٔ انگلیسی ندارند. رشته‌های دارای ${…} (پویا) بررسی نمی‌شوند. */
export function findMissing(files:string[]):Record<string,string[]>{
 const out:Record<string,string[]>={};
 for(const f of files){
  const missing=new Set<string>();
  for(const line of readFileSync(f,'utf8').split('\n')){
   if(/^\s*(\/\/|\*|\/\*)/.test(line))continue;
   for(const m of line.matchAll(LITERAL)){
    const text=(m[1]??m[2]??'').replace(/\\'/g,"'");
    if(!PERSIAN.test(text)||text.includes('${'))continue;
    if(translate('en',text)===text)missing.add(text);
   }
  }
  if(missing.size)out[f]=[...missing];
 }
 return out;
}

if(process.argv[1]?.endsWith('i18n-audit.ts')){
 const root=path.resolve(__dirname,'..');
 const files=[...walk(path.join(root,'app/api')),...walk(path.join(root,'lib'))].filter(f=>!f.includes(path.join('lib','i18n','dict')));
 const res=findMissing(files);
 const total=Object.values(res).reduce((n,v)=>n+v.length,0);
 for(const [f,v] of Object.entries(res).sort((a,b)=>b[1].length-a[1].length))console.log(String(v.length).padStart(4),path.relative(root,f));
 console.log('\nمجموع پیام‌های بدون ترجمه:',total);
 if(process.argv.includes('--strict')&&total)process.exit(1);
}
