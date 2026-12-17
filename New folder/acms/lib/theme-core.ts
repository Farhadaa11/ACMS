// پیکربندی قالب (Theme Configuration) — خالص، اعتبارسنجی‌شده و قابل توسعه. همه‌ی مقادیر قبل از ذخیره و قبل از تولید CSS پاک‌سازی می‌شوند.
export const SECTION_IDS=['hero','stats','services','tracking','tariffs','news'] as const;
export const FONTS=['Vazirmatn','Tahoma','system-ui'] as const;
export type ThemeMode='light'|'dark'|'official'|'custom';
export type Theme={mode:ThemeMode;colors:{primary:string;secondary:string;accent:string;background:string;text:string;button:string};font:string;baseFontPx:number;
 brand:{siteName:string;tagline:string;logoMediaId:string|null;flagMediaId:string|null;emblemMediaId:string|null};
 hero:{line1:string;line2:string;subtitle:string;welcome:string};servicesIntro:string;
 nav:{label:string;href:string}[];footer:{text:string;bottom:string};
 banners:{mediaId:string;alt:string;href:string}[];sections:{id:string;enabled:boolean;order:number}[]};
export const PRESETS:Record<Exclude<ThemeMode,'custom'>,Theme['colors']>={
 light:{primary:'#092b58',secondary:'#0d5dbb',accent:'#d4a84e',background:'#ffffff',text:'#172b46',button:'#0968ca'},
 dark:{primary:'#0b1626',secondary:'#4d9be6',accent:'#e3bd67',background:'#0f1b2d',text:'#e6edf6',button:'#2f7fd0'},
 official:{primary:'#1b3a2b',secondary:'#8c1d2c',accent:'#c9a24a',background:'#fbfaf6',text:'#1d2a24',button:'#8c1d2c'}}; // سبز/سرخ/طلایی رسمی
export const DEFAULT_THEME:Theme={mode:'light',colors:PRESETS.light,font:'Vazirmatn',baseFontPx:16,
 brand:{siteName:'سفارت افغانستان در تهران',tagline:'سامانه مدیریت خدمات کنسولی',logoMediaId:null,flagMediaId:null,emblemMediaId:null},
 hero:{line1:'سامانه مدیریت',line2:'خدمات کنسولی افغانستان',subtitle:'ارائه خدمات کنسولی با دسترسی آسان، شفافیت در روند رسیدگی و امکان پیگیری آنلاین درخواست‌ها.',welcome:'خدمات کنسولی هوشمند'},
 servicesIntro:'خدمت مورد نظر خود را انتخاب و درخواست را به‌صورت آنلاین ثبت کنید.',
 nav:[{label:'خدمات کنسولی',href:'#services'},{label:'پیگیری پرونده',href:'#tracking'},{label:'تعرفه‌ها',href:'#tariffs'},{label:'اطلاعیه‌ها',href:'#news'},{label:'تاریخ افغانستان',href:'/history'}],
 footer:{text:'سامانه مدیریت خدمات کنسولی افغانستان',bottom:'© ACMS'},banners:[],
 sections:SECTION_IDS.map((id,i)=>({id,enabled:true,order:i+1}))};
const HEX=/^#[0-9a-fA-F]{6}$/,ID=/^[a-z0-9]{20,40}$/;
const safeHref=(h:string)=>/^(#[A-Za-z0-9_-]{1,60}|\/[A-Za-z0-9_\-\/%.]{0,150}|https:\/\/[^\s"'<>]{1,200})$/.test(h)&&!h.includes('..');
const txt=(v:any,max:number,fb:string)=>typeof v==='string'?v.replace(/[\u0000-\u001f<>]/g,'').trim().slice(0,max):fb;
export function sanitizeTheme(input:any):{ok:true;theme:Theme}|{ok:false;errors:string[]}{
 const e:string[]=[];const d=DEFAULT_THEME;const i=input&&typeof input==='object'?input:{};
 const mode:ThemeMode=['light','dark','official','custom'].includes(i.mode)?i.mode:'light';
 const base=mode==='custom'?{...PRESETS.light,...(i.colors||{})}:{...PRESETS[mode]};
 const colors:any={};for(const k of Object.keys(PRESETS.light)){const v=(mode==='custom'?base:PRESETS[mode as 'light'])[k as keyof Theme['colors']];if(typeof v!=='string'||!HEX.test(v))e.push('رنگ «'+k+'» باید به‌صورت #RRGGBB باشد.');colors[k]=v}
 const font=(FONTS as readonly string[]).includes(i.font)?i.font:d.font;
 const px=Number(i.baseFontPx??d.baseFontPx);if(!Number.isFinite(px)||px<13||px>20)e.push('اندازه‌ی پایه‌ی فونت باید بین ۱۳ تا ۲۰ باشد.');
 const mid=(v:any)=>v==null||v===''?null:(typeof v==='string'&&ID.test(v)?v:(e.push('شناسه‌ی رسانه نامعتبر است.'),null));
 const b=i.brand||{};const h=i.hero||{};const f=i.footer||{};
 const nav=(Array.isArray(i.nav)?i.nav:d.nav).slice(0,10).map((n:any)=>({label:txt(n?.label,40,''),href:String(n?.href??'')})).filter((n:any)=>{if(!n.label)return false;if(!safeHref(n.href)){e.push('نشانی منو «'+n.label+'» مجاز نیست.');return false}return true});
 const banners=(Array.isArray(i.banners)?i.banners:[]).slice(0,8).map((x:any)=>({mediaId:String(x?.mediaId??''),alt:txt(x?.alt,160,''),href:String(x?.href??'')})).filter((x:any)=>{if(!ID.test(x.mediaId)){e.push('رسانه‌ی بنر نامعتبر است.');return false}if(!x.alt){e.push('هر بنر باید متن جایگزین (alt) داشته باشد.');return false}if(x.href&&!safeHref(x.href)){x.href=''}return true});
 const given=new Map<string,any>((Array.isArray(i.sections)?i.sections:[]).map((s:any)=>[s?.id,s]));
 const sections=SECTION_IDS.map((id,idx)=>{const s=given.get(id);const o=Number(s?.order);return{id:id as string,enabled:s?s.enabled!==false:true,order:Number.isFinite(o)?Math.min(99,Math.max(1,Math.round(o))):idx+1}});
 if(e.length)return{ok:false,errors:[...new Set(e)]};
 return{ok:true,theme:{mode,colors,font,baseFontPx:Math.round(px),brand:{siteName:txt(b.siteName,80,d.brand.siteName)||d.brand.siteName,tagline:txt(b.tagline,100,d.brand.tagline),logoMediaId:mid(b.logoMediaId),flagMediaId:mid(b.flagMediaId),emblemMediaId:mid(b.emblemMediaId)},
  hero:{line1:txt(h.line1,60,d.hero.line1),line2:txt(h.line2,80,d.hero.line2),subtitle:txt(h.subtitle,300,d.hero.subtitle),welcome:txt(h.welcome,60,d.hero.welcome)},servicesIntro:txt(i.servicesIntro,200,d.servicesIntro),
  nav,footer:{text:txt(f.text,200,d.footer.text),bottom:txt(f.bottom,120,d.footer.bottom)},banners,sections}}}
/** CSS فقط برای صفحات عمومی؛ مقادیر قبلاً با regex/allowlist پاک‌سازی شده‌اند، پس تزریق CSS/HTML ممکن نیست. */
export function themeCss(t:Theme):string{
 const c=t.colors,dark=t.mode==='dark';
 const sec=[...t.sections].sort((a,b)=>a.order-b.order);
 let css=`:root{--navy:${c.primary};--blue:${c.secondary};--gold:${c.accent};--ink:${c.text};--btn:${c.button};--pageBg:${c.background}}`+
 `body{background:${c.background};color:${c.text};font-family:${t.font==='Vazirmatn'?"'Vazirmatn',Tahoma,sans-serif":t.font==='Tahoma'?'Tahoma,sans-serif':'system-ui,sans-serif'};font-size:${t.baseFontPx}px}`+
 `.btn.primary,.loginLink{background:${c.button}}.topbar{background:${dark?c.primary:'#fff'}}.siteMain{display:flex;flex-direction:column}.siteMain>.topbar{order:0}.siteMain>footer{order:100}`;
 if(dark)css+=`.nav,.brand b,.topbar .brand small{color:${c.text}}.section,.trackingSection,.newsSection,.stats{background:${c.background}!important}.serviceCard,.newsGrid article,.statGrid>div,.contactGrid div,.tariff,.resultBox{background:#16253b!important;border-color:#25395a!important;color:${c.text}}.serviceCard h3,.newsGrid h3,.sectionHead h2,.trackLayout h2{color:${c.text}}.tariff td{color:${c.text}}.hero{background-blend-mode:normal}`;
 sec.forEach((s,i)=>{css+=`#${s.id}{order:${i+1}${s.enabled?'':';display:none!important'}}`});
 return css}
