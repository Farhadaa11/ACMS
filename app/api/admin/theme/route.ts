import {NextRequest,NextResponse} from 'next/server';import {z} from 'zod';import {db} from '@/lib/db';import {audit} from '@/lib/auth';import {requirePerm,forbidden,badInput} from '@/lib/guard';import {sanitizeTheme,DEFAULT_THEME} from '@/lib/theme-core';
export const dynamic='force-dynamic';
export async function GET(){const u=await requirePerm('design.manage');if(!u)return forbidden();
 const [draft,published,history]=await Promise.all([db.themeConfig.findFirst({where:{status:'DRAFT'},orderBy:{version:'desc'}}),db.themeConfig.findFirst({where:{status:'PUBLISHED'},orderBy:{version:'desc'}}),db.themeConfig.findMany({orderBy:{version:'desc'},take:50,select:{id:true,version:true,status:true,note:true,createdBy:true,publishedBy:true,publishedAt:true,createdAt:true}})]);
 const parse=(r:any)=>r?JSON.parse(r.config):null;
 return NextResponse.json({draft:parse(draft),draftId:draft?.id??null,published:parse(published)??DEFAULT_THEME,publishedVersion:published?.version??0,history})}
const nextVersion=async()=>((await db.themeConfig.aggregate({_max:{version:true}}))._max.version??0)+1;
export async function POST(req:NextRequest){const u=await requirePerm('design.manage');if(!u)return forbidden();
 const b=z.discriminatedUnion('action',[z.object({action:z.literal('saveDraft'),config:z.any(),note:z.string().max(200).optional()}),z.object({action:z.literal('publish'),note:z.string().max(200).optional()}),z.object({action:z.literal('rollback'),versionId:z.string()}),z.object({action:z.literal('discardDraft')})]).safeParse(await req.json().catch(()=>null));
 if(!b.success)return badInput();const d=b.data;
 if(d.action==='saveDraft'){const r=sanitizeTheme(d.config);if(!r.ok)return NextResponse.json({error:'قالب نامعتبر است.',details:r.errors},{status:400});
  const ex=await db.themeConfig.findFirst({where:{status:'DRAFT'},orderBy:{version:'desc'}});
  if(ex)await db.themeConfig.update({where:{id:ex.id},data:{config:JSON.stringify(r.theme),note:d.note,createdBy:u.username}});else await db.themeConfig.create({data:{version:await nextVersion(),status:'DRAFT',config:JSON.stringify(r.theme),note:d.note,createdBy:u.username}});
  await audit(u.id,'THEME_DRAFT_SAVED');return NextResponse.json({ok:true})}
 if(d.action==='discardDraft'){await db.themeConfig.deleteMany({where:{status:'DRAFT'}});await audit(u.id,'THEME_DRAFT_DISCARDED');return NextResponse.json({ok:true})}
 if(d.action==='publish'){const dr=await db.themeConfig.findFirst({where:{status:'DRAFT'},orderBy:{version:'desc'}});if(!dr)return badInput('پیش‌نویسی برای انتشار وجود ندارد.');
  const r=sanitizeTheme(JSON.parse(dr.config));if(!r.ok)return badInput('پیش‌نویس نامعتبر است.');
  await db.$transaction([db.themeConfig.updateMany({where:{status:'PUBLISHED'},data:{status:'ARCHIVED'}}),db.themeConfig.update({where:{id:dr.id},data:{status:'PUBLISHED',publishedAt:new Date(),publishedBy:u.username,note:d.note??dr.note}})]);
  await audit(u.id,'THEME_PUBLISHED','v'+dr.version);return NextResponse.json({ok:true,version:dr.version})}
 // rollback: نسخه‌ی قدیمی به‌صورت یک نسخه‌ی جدید منتشر می‌شود (تاریخچه هرگز بازنویسی نمی‌شود)
 const old=await db.themeConfig.findUnique({where:{id:d.versionId}});if(!old)return badInput('نسخه یافت نشد.');const r=sanitizeTheme(JSON.parse(old.config));if(!r.ok)return badInput('نسخه‌ی انتخابی دیگر معتبر نیست.');
 const v=await nextVersion();await db.$transaction([db.themeConfig.updateMany({where:{status:'PUBLISHED'},data:{status:'ARCHIVED'}}),db.themeConfig.create({data:{version:v,status:'PUBLISHED',config:JSON.stringify(r.theme),note:'بازگردانی از نسخه '+old.version,createdBy:u.username,publishedBy:u.username,publishedAt:new Date()}})]);
 await audit(u.id,'THEME_ROLLBACK','v'+old.version+'→v'+v);return NextResponse.json({ok:true,version:v})}
