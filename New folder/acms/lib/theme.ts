import {db} from './db';import {sanitizeTheme,DEFAULT_THEME,type Theme} from './theme-core';
export async function getPublishedTheme():Promise<{theme:Theme;version:number}>{
 try{const row=await db.themeConfig.findFirst({where:{status:'PUBLISHED'},orderBy:{version:'desc'}});if(row){const r=sanitizeTheme(JSON.parse(row.config));if(r.ok)return{theme:r.theme,version:row.version}}}catch{}
 return{theme:DEFAULT_THEME,version:0}}
export async function getDraftTheme():Promise<Theme|null>{const row=await db.themeConfig.findFirst({where:{status:'DRAFT'},orderBy:{version:'desc'}});if(!row)return null;const r=sanitizeTheme(JSON.parse(row.config));return r.ok?r.theme:null}
