// پیکربندی زبان‌ها: دری (پیش‌فرض)، پشتو، انگلیسی
export const LANGS=['fa','ps','en'] as const;
export type Lang=typeof LANGS[number];
export const DEFAULT_LANG:Lang='fa';
export const LANG_COOKIE='acms_lang';
export const LANG_META:Record<Lang,{name:string;html:string;dir:'rtl'|'ltr';locale:string}>={
 fa:{name:'دری',html:'fa-AF',dir:'rtl',locale:'fa-AF'},
 ps:{name:'پښتو',html:'ps-AF',dir:'rtl',locale:'ps-AF'},
 en:{name:'English',html:'en',dir:'ltr',locale:'en-US'}};
export const isLang=(v:unknown):v is Lang=>typeof v==='string'&&(LANGS as readonly string[]).includes(v);
export const normLang=(v:unknown):Lang=>isLang(v)?v:DEFAULT_LANG;
