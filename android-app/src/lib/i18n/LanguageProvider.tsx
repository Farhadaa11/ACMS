import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import * as SecureStore from 'expo-secure-store';
import { isRtl, tr, type Language, type TranslationKey } from './translations';
const KEY = 'acms.lang.v1'; // non-sensitive UI preference
type Ctx = { lang: Language; rtl: boolean; setLang: (l: Language) => void; t: (k: TranslationKey) => string };
const LanguageContext = createContext<Ctx>({ lang: 'dari', rtl: true, setLang: () => {}, t: (k) => tr(k) });
export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Language>('dari');
  useEffect(() => { SecureStore.getItemAsync(KEY).then((v) => { if (v === 'dari' || v === 'pashto' || v === 'en') setLangState(v); }).catch(() => undefined); }, []);
  const value = useMemo<Ctx>(() => ({
    lang, rtl: isRtl(lang), t: (k) => tr(k, lang),
    setLang: (l) => { setLangState(l); SecureStore.setItemAsync(KEY, l).catch(() => undefined); },
  }), [lang]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}
export const useLang = () => useContext(LanguageContext);
