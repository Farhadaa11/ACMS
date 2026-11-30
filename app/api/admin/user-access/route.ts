import {NextRequest,NextResponse} from 'next/server';import {z} from 'zod';import {db} from '@/lib/db';import {writeAuditTx} from '@/lib/auth';import {requirePerm,forbidden,badInput} from '@/lib/guard';import {PERMISSIONS,effectivePermissions,ROLE_DEFAULTS,STAFF_ROLES,SECTION_ROLE_DEPT,isSectionRole,validateAssignment} from '@/lib/rbac-core';
export const dynamic='force-dynamic';
export async function GET(){const u=await requirePerm('users.manage');if(!u)return forbidden();
 const [users,departments,consulates]=await Promise.all([db.user.findMany({where:{role:{not:'CITIZEN'}},select:{id:true,username:true,fullName:true,role:true,active:true,permissions:true,departmentId:true,consulateId:true,lastLoginAt:true},orderBy:{createdAt:'asc'}}),db.department.findMany({orderBy:{title:'asc'}}),db.consulate.findMany({orderBy:{name:'asc'}})]);
 return NextResponse.json({all:PERMISSIONS,roleDefaults:ROLE_DEFAULTS,departments,consulates,users:users.map(x=>({...x,effective:effectivePermissions(x.role,x.permissions)}))})}
// تعیین نقش و مجوز اختصاصی: فقط SUPER_ADMIN؛ ارتقا به SUPER_ADMIN از طریق API ممکن نیست؛ SUPER_ADMIN قابل تغییر نیست.
export async function PATCH(req:NextRequest){const u=await requirePerm('users.manage');if(!u||u.role!=='SUPER_ADMIN')return forbidden();
 const p=z.object({id:z.string(),role:z.string().refine(x=>STAFF_ROLES.includes(x)),grant:z.array(z.enum(PERMISSIONS)).max(30).default([]),deny:z.array(z.enum(PERMISSIONS)).max(30).default([]),departmentId:z.string().nullable().optional(),consulateId:z.string().nullable().optional()}).safeParse(await req.json().catch(()=>null));if(!p.success)return badInput();
 const t=await db.user.findUnique({where:{id:p.data.id}});if(!t||t.role==='SUPER_ADMIN'||t.role==='CITIZEN'||t.id===u.id)return badInput('این کاربر قابل تغییر نیست.');
 // بخش: نقش‌های تخصصی خودکار و فقط به بخش مخصوص خودشان وصل می‌شوند؛ ترکیب نقش/شعبه/بخش در سرور اعتبارسنجی می‌شود.
 const dept=isSectionRole(p.data.role)?await db.department.findUnique({where:{code:SECTION_ROLE_DEPT[p.data.role]}}):(p.data.departmentId?await db.department.findUnique({where:{id:p.data.departmentId}}):null);
 const cid=p.data.role==='IT_ADMIN'?null:(p.data.consulateId??null);
 const bad=validateAssignment({role:p.data.role,consulateId:cid,departmentCode:dept?.code});if(bad)return badInput(bad);
 if(cid&&!await db.consulate.findFirst({where:{id:cid,active:true}}))return badInput('شعبهٔ انتخاب‌شده معتبر یا فعال نیست.');
 const perms=[...p.data.grant,...p.data.deny.filter(x=>!p.data.grant.includes(x)).map(x=>'-'+x)].join(',');
 // تغییر نقش و ثبت ممیزی در یک تراکنش: یا هر دو ثبت می‌شوند یا هیچ‌کدام (بدون تغییر دسترسی بی‌ردپا).
 await db.$transaction(async(tx)=>{
  await tx.user.update({where:{id:t.id},data:{role:p.data.role,permissions:perms,departmentId:dept?.id??null,consulateId:cid}});
  await writeAuditTx(tx,u.id,'USER_ACCESS_CHANGED',t.username,JSON.stringify({from:t.role,to:p.data.role,perms}));
 });
 return NextResponse.json({ok:true})}
