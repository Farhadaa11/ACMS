'use client';
import {createContext,useContext,useMemo} from 'react';
import {LANG_META,type Lang} from '@/lib/i18n/config';
import {translate} from '@/lib/i18n/translate';
type Ctx={lang:Lang;dir:'rtl'|'ltr';locale:string;t:(fa:string,v?:Record<string,string|number>)=>string;num:(n:number)=>string;date:(d:string|number|Date)=>string;dateTime:(d:string|number|Date)=>string};
const C=createContext<Ctx|null>(null);
export function I18nProvider({lang,children}:{lang:Lang;children:React.ReactNode}){
 const v=useMemo<Ctx>(()=>{const m=LANG_META[lang];
  const f=(o:Intl.DateTimeFormatOptions|undefined,x:string|number|Date)=>{try{return new Date(x).toLocaleString(m.locale,o)}catch{return new Date(x).toLocaleString('en-US',o)}};
  const nf=(n:number)=>{try{return n.toLocaleString(m.locale)}catch{return n.toLocaleString('en-US')}};
  return {lang,dir:m.dir,locale:m.locale,t:(s,vars)=>translate(lang,s,vars),num:nf,date:d=>f({dateStyle:'medium'},d),dateTime:d=>f({dateStyle:'medium',timeStyle:'short'},d)}},[lang]);
 return <C.Provider value={v}>{children}</C.Provider>}
export function useI18n(){const c=useContext(C);if(!c)throw new Error('I18nProvider missing');return c}
