import {NextRequest,NextResponse} from 'next/server';
import {db} from '@/lib/db';
import {requireRole,audit} from '@/lib/auth';import {requireAfghanCitizen} from '@/lib/portal-guard';
export async function PATCH(req:NextRequest){
 const s=await requireAfghanCitizen();if(!s)return NextResponse.json({error:'ابتدا وارد شوید.'},{status:401});
 const b=await req.json().catch(()=>null);if(!b||!['SOLO','FAMILY'].includes(b.householdType))return NextResponse.json({error:'نوع متقاضی معتبر نیست.'},{status:400});
 const current=await db.applicantProfile.findUnique({where:{userId:s.id},select:{householdType:true}});if(current?.householdType&&current.householdType!==b.householdType)return NextResponse.json({error:'نوع داشبورد پس از انتخاب اولیه قابل تغییر مستقیم نیست؛ برای اصلاح با کنسولگری تماس بگیرید.'},{status:409});
 await db.applicantProfile.upsert({where:{userId:s.id},create:{userId:s.id,householdType:b.householdType},update:{householdType:b.householdType}});
 await audit(s.id,'HOUSEHOLD_TYPE_SELECTED','APPLICANT_PROFILE',b.householdType);
 return NextResponse.json({ok:true,householdType:b.householdType});
}
