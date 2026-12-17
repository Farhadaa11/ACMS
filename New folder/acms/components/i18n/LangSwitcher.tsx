'use client';
import {useRouter} from 'next/navigation';
import {LANGS,LANG_META,LANG_COOKIE} from '@/lib/i18n/config';
import {useI18n} from './I18nProvider';
/** انتخاب زبان: کوکی یک‌ساله می‌گذارد و صفحه را دوباره از سرور می‌خواند. */
export default function LangSwitcher({className=''}:{className?:string}){
 const {lang,t}=useI18n();const r=useRouter();
 function pick(l:string){document.cookie=`${LANG_COOKIE}=${l};path=/;max-age=31536000;samesite=lax`;r.refresh()}
 return <div className={'langSw '+className} role="group" aria-label={t('زبان')}>{LANGS.map(l=><button key={l} type="button" lang={LANG_META[l].html} className={l===lang?'on':''} aria-pressed={l===lang} onClick={()=>pick(l)}>{LANG_META[l].name}</button>)}</div>}
