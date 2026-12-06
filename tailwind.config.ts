import type {Config} from 'tailwindcss';
// Tailwind اکنون خط‌لولهٔ اصلی CSS است (app/globals.css) و در همهٔ صفحه‌ها و کامپوننت‌ها قابل استفاده است.
// preflight خاموش است تا قاعده‌های قدیمی سایت به‌هم نریزد. افزونهٔ container خاموش است چون کلاس قدیمی `.container` در globals.css با آن تداخل دارد.
export default {
 content:['./app/**/*.{ts,tsx}','./components/**/*.{ts,tsx}'],
 corePlugins:{preflight:false,container:false},
 theme:{extend:{colors:{brand:'#0B2A6B',brandDeep:'#071D4E',brandTint:'#EAF0FB',bg:'#F2F6FC',surface:'#FFFFFF',line:'#D8E2F0',ink:'#101828',inkSoft:'#34435C',inkMute:'#667085',gold:'#c9a24a',success:'#0b6b45',successTint:'#e6f1ea',warn:'#8a5a00',warnTint:'#fff4de',danger:'#b3261e',dangerTint:'#fbeae8',navy:'#092b58',muted:'#718096',soft:'#f4f7fb'},
  fontFamily:{sans:['Vazirmatn','Tahoma','sans-serif']},boxShadow:{card:'0 8px 30px rgba(9,43,88,.07)'}}},
 plugins:[]} satisfies Config;
