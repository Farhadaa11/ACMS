import {NextRequest,NextResponse} from 'next/server';import {z} from 'zod';import {randomBytes} from 'crypto';import {db} from '@/lib/db';import {audit} from '@/lib/auth';import {requirePerm,actor,forbidden,badInput,tooMany} from '@/lib/guard';import {searchImages,imageDetail} from '@/lib/imagesearch';import {fetchRemoteImage,saveImage} from '@/lib/media';import {rateLimitShared} from '@/lib/ratelimit-shared';
export const dynamic='force-dynamic';
export async function GET(){const u=await requirePerm('gallery.manage');if(!u)return forbidden();
 const [periods,items]=await Promise.all([db.historyPeriod.findMany({orderBy:{sortOrder:'asc'}}),db.historyItem.findMany({orderBy:{createdAt:'desc'},take:300})]);
 return NextResponse.json({periods,items,canApprove:u.permissions.includes('gallery.approve')})}
const KINDS=['IMAGE','FIGURE','MONUMENT','ARTIFACT','EVENT'] as const;
const period=z.object({action:z.literal('savePeriod'),id:z.string().optional(),slug:z.string().regex(/^[a-z0-9-]{2,60}$/),title:z.string().min(2).max(100),yearLabel:z.string().max(60).default(''),startYear:z.number().int().min(-10000).max(3000).nullable().optional(),endYear:z.number().int().min(-10000).max(3000).nullable().optional(),summary:z.string().max(500).default(''),body:z.string().max(20000).default(''),sortOrder:z.number().int().min(0).max(999).default(0),published:z.boolean().default(false)});
const item=z.object({action:z.literal('saveItem'),id:z.string().optional(),kind:z.enum(KINDS),title:z.string().min(2).max(160),description:z.string().max(5000).default(''),periodId:z.string().nullable().optional(),approxDate:z.string().max(80).default(''),mediaId:z.string().nullable().optional(),altText:z.string().max(200).default(''),sourceName:z.string().max(200).default(''),sourceUrl:z.string().max(500).refine(v=>v===''||/^https:\/\//.test(v)).default(''),creator:z.string().max(200).default(''),license:z.string().max(100).default(''),licenseUrl:z.string().max(500).refine(v=>v===''||/^https:\/\//.test(v)).default(''),attribution:z.string().max(500).default('')});
export async function POST(req:NextRequest){const b=await req.json().catch(()=>null);const act=String(b?.action||'');
 const needApprove=['setStatus'].includes(act);const u=needApprove?await requirePerm('gallery.approve'):await requirePerm('gallery.manage');if(!u)return forbidden();
 if(act==='search'||act==='import'){const rl=await rateLimitShared('gal-ext:'+u.id,20,60_000);if(!rl.ok)return tooMany(rl.retryAfter)}
 if(act==='savePeriod'){const p=period.safeParse(b);if(!p.success)return badInput();const {action:_a,id,...d}=p.data;
  try{if(id)await db.historyPeriod.update({where:{id},data:d});else await db.historyPeriod.create({data:d})}catch{return badInput('نامک (slug) تکراری یا مورد نامعتبر است.')}
  await audit(u.id,'HISTORY_PERIOD_SAVED',d.slug);return NextResponse.json({ok:true})}
 if(act==='deletePeriod'){const id=String(b.id||'');if(await db.historyItem.count({where:{periodId:id}}))return badInput('این دوره دارای مورد است؛ ابتدا موارد را منتقل کنید.');const del=await db.historyPeriod.deleteMany({where:{id}});if(!del.count)return badInput('یافت نشد.');await audit(u.id,'HISTORY_PERIOD_DELETED',id);return NextResponse.json({ok:true})}
 if(act==='saveItem'){const p=item.safeParse(b);if(!p.success)return badInput();const {action:_a,id,...d}=p.data;
  if(id){const cur=await db.historyItem.findUnique({where:{id}});if(!cur)return badInput('مورد یافت نشد.');
   // هر ویرایش محتوایی، مورد تأییدشده را به «در انتظار» برمی‌گرداند تا دوباره بازبینی شود.
   await db.historyItem.update({where:{id},data:{...d,status:cur.status==='APPROVED'?'PENDING':cur.status,reviewedAt:null,reviewedById:null}})}
  else await db.historyItem.create({data:{...d,slug:'h-'+randomBytes(5).toString('hex'),createdById:u.id}});
  await audit(u.id,'HISTORY_ITEM_SAVED',id||d.title);return NextResponse.json({ok:true})}
 if(act==='setStatus'){const p=z.object({id:z.string(),status:z.enum(['APPROVED','REJECTED','PENDING']),reason:z.string().max(300).optional()}).safeParse(b);if(!p.success)return badInput();
  const it=await db.historyItem.findUnique({where:{id:p.data.id}});if(!it)return badInput('مورد یافت نشد.');
  if(p.data.status==='APPROVED'){const miss:string[]=[];if(it.mediaId){if(it.altText.trim().length<5)miss.push('متن جایگزین تصویر (alt)');if(!it.sourceName.trim())miss.push('نام منبع');if(!it.license.trim())miss.push('مجوز');if(!it.sourceUrl&&!it.attribution)miss.push('نشانی منبع یا Attribution')}else if(it.description.trim().length<20)miss.push('توضیحات');
   if(miss.length)return badInput('پیش از تأیید باید تکمیل شود: '+miss.join('، '))}
  if(p.data.status==='REJECTED'&&!p.data.reason)return badInput('دلیل رد الزامی است.');
  await db.historyItem.update({where:{id:it.id},data:{status:p.data.status,rejectReason:p.data.status==='REJECTED'?p.data.reason:null,reviewedById:u.id,reviewedAt:new Date()}});await audit(u.id,'HISTORY_ITEM_'+p.data.status,it.id,p.data.reason);return NextResponse.json({ok:true})}
 if(act==='deleteItem'){const id=String(b.id||'');if(!id)return badInput();const del=await db.historyItem.deleteMany({where:{id}});if(!del.count)return badInput('یافت نشد.');await audit(u.id,'HISTORY_ITEM_DELETED',id);return NextResponse.json({ok:true})}
 if(act==='search'){const q=String(b.q||'').trim();if(q.length<2)return badInput('عبارت جست‌وجو کوتاه است.');const r=await searchImages(q,Number(b.page||1));return NextResponse.json(r,{status:r.ok?200:502})}
 if(act==='import'){ // فقط شناسه‌ی Openverse از کلاینت پذیرفته می‌شود؛ نشانی تصویر را سرور خودش از API رسمی می‌گیرد (جلوگیری از SSRF)
  const d=await imageDetail(String(b.providerId||''));if(!d||!d.url)return badInput('تصویر در Openverse یافت نشد.');
  if(await db.historyItem.findFirst({where:{providerId:'openverse:'+d.id}}))return badInput('این تصویر قبلاً وارد شده است.');
  let buf:Buffer;try{buf=await fetchRemoteImage(d.url)}catch(e:any){return badInput('دریافت تصویر ناموفق بود: '+(e?.message||''))}
  let m;try{m=(await saveImage(buf,d.title||'تصویر تاریخی',u.id)).media}catch(e:any){return badInput(e?.message||'تصویر نامعتبر است.')}
  const it=await db.historyItem.create({data:{slug:'h-'+randomBytes(5).toString('hex'),kind:'IMAGE',title:d.title||'بدون عنوان',mediaId:m.id,altText:'',sourceName:'Openverse / '+d.source,sourceUrl:d.landingUrl.startsWith('https://')?d.landingUrl:'',creator:d.creator,license:(d.license+' '+d.licenseVersion).trim().toUpperCase(),licenseUrl:d.licenseUrl.startsWith('https://')?d.licenseUrl:'',attribution:d.attribution,providerId:'openverse:'+d.id,status:'PENDING',createdById:u.id}});
  await audit(u.id,'HISTORY_IMAGE_IMPORTED',it.id,'openverse:'+d.id);return NextResponse.json({ok:true,id:it.id,note:'وارد شد با وضعیت «در انتظار»؛ پیش از تأیید باید متن جایگزین (alt) را ثبت کنید.'},{status:201})}
 return badInput()}
