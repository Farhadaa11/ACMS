import {NextRequest,NextResponse} from 'next/server';import {z} from 'zod';
import {db} from '@/lib/db';import {requireRole,writeAuditTx} from '@/lib/auth';import {requestScope} from '@/lib/access';
import {withSerializableRetry,SERIALIZABLE} from '@/lib/tx-retry';import {archiveRequestWith} from '@/lib/archive-issuance-core';
export const dynamic='force-dynamic';
const ROLES=['SUPER_ADMIN','CONSULAR_ADMIN','DEPT_MANAGER','OFFICER','PASSPORT_OFFICER','MEDIA_OFFICER','MARRIAGE_OFFICER','STUDENT_OFFICER','DOCUMENTS_OFFICER'];
const json=(b:object,s=200)=>NextResponse.json(b,{status:s});
const STATUS:Record<string,number>={NOT_FOUND:404,BAD_STATUS:409,PAYMENT_NOT_PAID:409,DOCS_NOT_APPROVED:409,ALREADY_ARCHIVED:409,ARCHIVE_NUMBER_TAKEN:409,CONFLICT:409,BAD_ARCHIVE_NUMBER:400};
/** ثبت بایگانی پرونده (IN_PROGRESS → ARCHIVED). نیازمند case.approve و دسترسی به همان پرونده؛ شمارهٔ بایگانی یکتا. */
export async function POST(req:NextRequest){
 const u=await requireRole(ROLES);if(!u)return json({error:'دسترسی مجاز نیست.'},403);
 const sc=await requestScope(u);if(!sc||!(sc.perms as string[]).includes('case.approve'))return json({error:'دسترسی مجاز نیست.'},403);
 const p=z.object({id:z.string().min(1),archiveNumber:z.string().min(2).max(40),note:z.string().max(500).optional()}).safeParse(await req.json().catch(()=>null));
 if(!p.success)return json({error:'درخواست نامعتبر است.'},400);
 const cur=await db.consularRequest.findFirst({where:{id:p.data.id,...sc.where},select:{id:true}});
 if(!cur)return json({error:'پرونده یافت نشد یا خارج از دسترسی شماست.'},404);
 const r=await archiveRequestWith({db,retry:withSerializableRetry,serializable:SERIALIZABLE,audit:writeAuditTx},{requestId:cur.id,archiveNumber:p.data.archiveNumber,actor:{id:u.id,username:u.username},note:p.data.note});
 if(!r.ok)return json({error:r.code,detail:r.detail},STATUS[r.code]??409);
 return json(r)}
