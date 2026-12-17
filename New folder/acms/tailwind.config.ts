import type {Config} from 'tailwindcss';
// Tailwind اکنون خط‌لولهٔ اصلی CSS است (app/globals.css) و در همهٔ صفحه‌ها و کامپوننت‌ها قابل استفاده است.
// preflight خاموش است تا قاعده‌های قدیمی سایت به‌هم نریزد. افزونهٔ container خاموش است چون کلاس قدیمی `.container` در globals.css با آن تداخل دارد.
export default {
 content:['./app/**/*.{ts,tsx}','./components/**/*.{ts,tsx}'],
 corePlugins:{preflight:false,container:false},
 theme:{extend:{colors:{navy:'#092b58',brand:'#0d5dbb',gold:'#d4a84e',ink:'#172b46',muted:'#718096',line:'#e6ebf2',soft:'#f4f7fb'},
  fontFamily:{sans:['Vazirmatn','Tahoma','sans-serif']},boxShadow:{card:'0 8px 30px rgba(9,43,88,.07)'}}},
 plugins:[]} satisfies Config;
