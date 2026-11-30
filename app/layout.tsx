import './globals.css';import type {Metadata} from 'next';import {headers} from 'next/headers';import {getPublishedTheme,getDraftTheme} from '@/lib/theme';import {themeCss} from '@/lib/theme-core';import {actor} from '@/lib/guard';import {getLang} from '@/lib/i18n/server';import {LANG_META} from '@/lib/i18n/config';import {translate} from '@/lib/i18n/translate';import {I18nProvider} from '@/components/i18n/I18nProvider';import PwaClient from '@/components/pwa/PwaClient';
export async function generateMetadata():Promise<Metadata>{const l=await getLang();return {applicationName:'ACMS',other:{google:'notranslate'},appleWebApp:{capable:true,title:'ACMS',statusBarStyle:'default'},icons:{apple:'/icons/apple-touch-icon.png'},title:translate(l,'ACMS | سامانه مدیریت خدمات کنسولی افغانستان'),description:translate(l,'سامانه مدیریت خدمات کنسولی افغانستان')}}
// قالب فقط روی صفحات عمومی اعمال می‌شود؛ داشبوردها و صفحات کارکنان/شهروند هیچ‌گاه تحت تأثیر Design Studio قرار نمی‌گیرند.
const STAFF=['/dashboard','/super','/documents','/account','/pay'];
export const dynamic='force-dynamic';
export default async function RootLayout({children}:{children:React.ReactNode}){
 const h=await headers();const path=h.get('x-pathname')||'/';let css='';
 if(!STAFF.some(p=>path===p||path.startsWith(p+'/'))){let theme=(await getPublishedTheme()).theme;
  if(h.get('x-acms-preview')==='1'){const a=await actor().catch(()=>null);if(a?.permissions.includes('design.manage')){const d=await getDraftTheme();if(d)theme=d}}
  css=themeCss(theme)}
 const lang=await getLang();const m=LANG_META[lang];
 return <html lang={m.html} dir={m.dir} translate="no" className="notranslate"><head><meta name="google" content="notranslate"/>{css&&<style id="acms-theme" dangerouslySetInnerHTML={{__html:css}}/>}</head><body className={'lang-'+lang}><I18nProvider lang={lang}>{children}</I18nProvider><PwaClient/></body></html>}
