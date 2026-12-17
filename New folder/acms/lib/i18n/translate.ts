import {DICT} from './dict';
import type {Lang} from './config';
/**
 * کلید ترجمه همان متن دری است. برای دری همان متن برمی‌گردد؛
 * برای پشتو/انگلیسی اگر ترجمه نبود، متن دری نمایش داده می‌شود (هرگز خالی نمی‌ماند).
 * متغیرها: «{name}» در متن.
 */
const PAT:{re:RegExp;f:(l:Lang,m:RegExpMatchArray)=>string}[]=[
 {re:/^«(.+)» الزامی است\.$/,f:(l,m)=>({ps:`«${translate(l,m[1])}» اړین دی.`,en:`“${translate(l,m[1])}” is required.`,fa:m[0]} as any)[l]},
 {re:/^«(.+)» نامعتبر است\.$/,f:(l,m)=>({ps:`«${translate(l,m[1])}» معتبر نه دی.`,en:`“${translate(l,m[1])}” is not valid.`,fa:m[0]} as any)[l]},
 {re:/^«(.+)» باید بین (\d+) تا (\d+) نویسه باشد\.$/,f:(l,m)=>({ps:`«${translate(l,m[1])}» باید د ${m[2]} او ${m[3]} توریو ترمنځ وي.`,en:`“${translate(l,m[1])}” must be between ${m[2]} and ${m[3]} characters.`,fa:m[0]} as any)[l]}];
export function translate(lang:Lang,fa:string,vars?:Record<string,string|number>):string{
 if(lang!=='fa'&&typeof fa==='string'&&!DICT[fa]){for(const p of PAT){const m=fa.match(p.re);if(m)return p.f(lang,m)}}
 if(typeof fa!=='string')return fa;
 let s=lang==='fa'?fa:(DICT[fa]?.[lang]??fa);
 if(vars)for(const k in vars)s=s.split('{'+k+'}').join(String(vars[k]));
 return s}
