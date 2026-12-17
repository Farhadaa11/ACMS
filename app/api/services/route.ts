import {NextRequest,NextResponse} from 'next/server'; import {db} from '@/lib/db'; import {requireRole,audit,getSession} from '@/lib/auth';import {filterServices,normalizeNationality} from '@/lib/portal-core'; import {z} from 'zod';import {withCurrentPrices} from '@/lib/pricing';import {textToSchema} from '@/lib/forms';import {serviceDocumentPresentation} from '@/lib/service-catalog-presentation';import {officialFormFor} from '@/lib/official-forms/registry';import {effectiveActive} from '@/lib/service-availability-core';
function presentService(service:any){
 const presentation=serviceDocumentPresentation(service.code);
 const officialFormAvailable=!!officialFormFor(service.code);
 return {...service,...presentation,officialFormAvailable,formMode:officialFormAvailable?'OFFICIAL_MAPPED':'ONLINE_GENERIC'};
}
export async function GET(){const allServices=await db.service.findMany({orderBy:{title:'asc'}});const services=allServices.filter(s=>effectiveActive(s));const ses=await getSession();
 let visible=services;
 if(ses?.role==='CITIZEN'){const pr=await db.applicantProfile.findUnique({where:{userId:ses.id},select:{nationality:true}});visible=filterServices(services,normalizeNationality(pr?.nationality));}
 const priced=await withCurrentPrices(visible);
 return NextResponse.json(priced.map(presentService));
}
const schema=z.object({code:z.string().min(2).max(20).regex(/^[A-Z0-9_-]+$/),title:z.string().min(3).max(100),description:z.string().min(5).max(500),audience:z.enum(['AFGHAN','NON_AFGHAN']).default('AFGHAN'),fee:z.number().int().min(0).max(100000000),estimatedDays:z.number().int().min(1).max(365),requirements:z.string().max(1000).optional(),fieldsText:z.string().max(4000).optional()});
export async function POST(req:NextRequest){const user=await requireRole(['SUPER_ADMIN']);if(!user)return NextResponse.json({error:'دسترسی مجاز نیست.'},{status:403});try{const {fieldsText,...rest}=schema.parse(await req.json());const service=await db.service.create({data:{...rest,formSchema:textToSchema(fieldsText||'')}});await audit(user.id,'SERVICE_CREATED',service.code);return NextResponse.json(service,{status:201});}catch{return NextResponse.json({error:'اطلاعات خدمت نامعتبر یا کد تکراری است.'},{status:400});}}
