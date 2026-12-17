import {cookies} from 'next/headers';
import {LANG_COOKIE,normLang,type Lang} from './config';
import {translate} from './translate';
/** زبان درخواست جاری در سرور (کوکی acms_lang؛ پیش‌فرض دری). */
export async function getLang():Promise<Lang>{try{return normLang((await cookies()).get(LANG_COOKIE)?.value)}catch{return 'fa'}}
export async function getT(){const l=await getLang();return {lang:l,t:(s:string,v?:Record<string,string|number>)=>translate(l,s,v)}}
