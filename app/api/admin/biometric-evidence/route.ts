import {NextRequest,NextResponse} from 'next/server';
import {z} from 'zod';import {db} from '@/lib/db';import {writeAuditTx,audit} from '@/lib/auth';import {actor,forbidden} from '@/lib/guard';import {decText} from '@/lib/docs';import {canAccessFamilyMember,familyMemberBranchQuery,canAccessApplicantBiometricEvidence,applicantBranchQuery,lockFamilyMemberReview,lockApplicantReview} from '@/lib/family-access-core';
export const dynamic='force-dynamic';
// دسترسی محدود: فقط مدیر کل یا مدیر کنسولی با مجوز case.review. فقط خلاصهٔ شواهد؛ هرگز بردار چهره، صدا یا ویدئو.
const can=(u:any)=>!!u&&(u.role==='SUPER_ADMIN'||(u.role==='CONSULAR_ADMIN'&&u.permissions.includes('case.review')));
export async function GET(req:NextRequest){
 const u=await actor();if(!u||!can(u))return forbidden();
 const status=req.nextUrl.searchParams.get('status')==='DONE'?'DONE':'PENDING';
 const rows=await db.biometricEvidence.findMany({where:{reviewStatus:status},orderBy:{createdAt:'desc'},take:300});
 let allowedFamilies=new Map<string,any>(),allowedUsers=new Map<string,any>();
 if(u.role!=='SUPER_ADMIN'){
  if(!u.consulateId)return forbidden();
  const familyScope=familyMemberBranchQuery(u),userScope=applicantBranchQuery(u);if(!familyScope||!userScope)return forbidden();
  const familyIds=[...new Set(rows.map(r=>r.familyMemberId).filter((x):x is string=>!!x))];
  const userIds=[...new Set(rows.map(r=>r.userId).filter((x):x is string=>!!x))];
  const [families,users]=await Promise.all([
   familyIds.length?db.familyMember.findMany({where:{id:{in:familyIds},...familyScope},select:{id:true,guardian:{select:{requests:{select:{consulateId:true,service:{select:{departmentId:true}}}}}}}}):Promise.resolve([]),
   userIds.length?db.user.findMany({where:{id:{in:userIds},...userScope},select:{id:true,requests:{select:{consulateId:true,service:{select:{departmentId:true}}}}}}):Promise.resolve([]),
  ]);
  allowedFamilies=new Map(families.filter(m=>canAccessFamilyMember(u,m)).map(m=>[m.id,m]));
  allowedUsers=new Map(users.filter(user=>canAccessApplicantBiometricEvidence(u,user)).map(user=>[user.id,user]));
 }
 const scoped=rows.filter(r=>{
  if(u.role==='SUPER_ADMIN')return true;
  if(r.familyMemberId&&!allowedFamilies.has(r.familyMemberId))return false;
  if(r.userId&&!allowedUsers.has(r.userId))return false;
  return !!r.familyMemberId||!!r.userId;
 });
 await audit(u.id,'BIOMETRIC_EVIDENCE_LIST');
 return NextResponse.json(scoped.slice(0,100).map(r=>{let rep:any={};try{rep=JSON.parse(decText(r.reportEnc))}catch{}
  return{id:r.id,purpose:r.purpose,userId:r.userId,familyMemberId:r.familyMemberId,outcome:r.outcome,risk:r.riskScore,createdAt:r.createdAt,retainUntil:r.retainUntil,reviewStatus:r.reviewStatus,
   warnings:rep.warnings??[],checks:(rep.checks??[]).filter((c:any)=>c.status!=='pass'),limitations:rep.limitations}}))}

const body=z.object({id:z.string().min(5),note:z.string().trim().min(5).max(500)});
export async function PATCH(req:NextRequest){
 const u=await actor();if(!u||!can(u))return forbidden();
 const p=body.safeParse(await req.json().catch(()=>null));if(!p.success)return NextResponse.json({error:'برای ثبت بررسی، توضیح حداقل ۵ حرفی الزامی است.'},{status:400});
 const existing=await db.biometricEvidence.findUnique({where:{id:p.data.id},select:{id:true,familyMemberId:true,userId:true}});
 if(!existing)return NextResponse.json({error:'مورد یافت نشد یا خارج از دسترسی شعبه است.'},{status:404});
 let familyOwner:any=null;
 if(existing.familyMemberId){familyOwner=await db.familyMember.findUnique({where:{id:existing.familyMemberId},select:{id:true,guardianId:true}});if(!familyOwner)return NextResponse.json({error:'مورد یافت نشد یا خارج از دسترسی شعبه است.'},{status:404});}
 const result=await db.$transaction(async(tx)=>{
  if(u.role!=='SUPER_ADMIN'){
   if(!u.consulateId)return{denied:true};
   const lockIds=[...new Set([familyOwner?.guardianId,existing.userId].filter((x):x is string=>!!x))].sort();
   for(const id of lockIds)await lockApplicantReview(tx,id);
   if(existing.familyMemberId){await lockFamilyMemberReview(tx,existing.familyMemberId);const family=await tx.familyMember.findUnique({where:{id:existing.familyMemberId},select:{guardian:{select:{requests:{select:{consulateId:true,service:{select:{departmentId:true}}}}}}}});if(!family||!canAccessFamilyMember(u,family))return{denied:true};}
   if(existing.userId){const user=await tx.user.findUnique({where:{id:existing.userId},select:{requests:{select:{consulateId:true,service:{select:{departmentId:true}}}}}});if(!user||!canAccessApplicantBiometricEvidence(u,user))return{denied:true};}
   if(!existing.familyMemberId&&!existing.userId)return{denied:true};
  }
  const changed=await tx.biometricEvidence.updateMany({where:{id:p.data.id,reviewStatus:'PENDING'},data:{reviewStatus:'DONE',reviewedBy:u.id,reviewedAt:new Date(),reviewNote:p.data.note}});
  if(changed.count===1)await writeAuditTx(tx,u.id,'BIOMETRIC_EVIDENCE_REVIEWED',p.data.id);
  return{count:changed.count};
 });
 if('denied'in result)return NextResponse.json({error:'مورد یافت نشد یا خارج از دسترسی شعبه است.'},{status:404});
 if(result.count!==1)return NextResponse.json({error:'مورد یافت نشد یا قبلاً بررسی شده است.'},{status:404});
 return NextResponse.json({ok:true})}

