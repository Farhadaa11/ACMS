import {NextRequest,NextResponse} from 'next/server';
import {z} from 'zod';
import {db} from '@/lib/db';
import {actor,forbidden,badInput} from '@/lib/guard';
import {audit} from '@/lib/auth';
export const dynamic='force-dynamic';
const KEY='NOTIFICATION_ROUTING';
const CHANNELS=['EMAIL'] as const; // Email-only rollout: SMS is deliberately disabled.
const EVENTS=['NEWS','READY','RESULT','STATUS','INCOMPLETE','DOCUMENT_SHIPPING'] as const;
const DEFAULT={version:1,events:{
 NEWS:{enabled:false,channels:['EMAIL']},READY:{enabled:true,channels:['EMAIL']},RESULT:{enabled:true,channels:['EMAIL']},STATUS:{enabled:true,channels:['EMAIL']},INCOMPLETE:{enabled:true,channels:['EMAIL']},DOCUMENT_SHIPPING:{enabled:false,channels:['EMAIL']}
},requirements:{smsDocumentShippingRequiresAddress:true,smsDocumentShippingRequiresPostalCode:true}};
const guard=async()=>{const a=await actor();return a&&(a.permissions as string[]).includes('messenger.manage')?a:null};
function parse(raw:string|null){try{const x=JSON.parse(raw||'{}');return x&&typeof x==='object'?x:{}}catch{return{}}}
async function setting(){return db.botSetting.upsert({where:{id:KEY},update:{},create:{id:KEY}})}
export async function GET(){const a=await guard();if(!a)return forbidden();const s=await setting();const stored=parse(s.templates);const storedEvents=stored.events||{};const events:any={...DEFAULT.events,...storedEvents};for(const key of EVENTS)events[key]={...events[key],channels:['EMAIL']};const config={...DEFAULT,events,requirements:DEFAULT.requirements};return NextResponse.json({config,availableChannels:CHANNELS,events:EVENTS})}
const eventSchema=z.object({enabled:z.boolean(),channels:z.array(z.enum(CHANNELS)).max(2)});
const schema=z.object({events:z.record(z.enum(EVENTS),eventSchema)});
export async function PATCH(req:NextRequest){const a=await guard();if(!a)return forbidden();const p=schema.safeParse(await req.json().catch(()=>null));if(!p.success)return badInput();
 const events:any={};for(const key of EVENTS){const e=p.data.events[key];if(e.enabled&&e.channels.length===0)return badInput(`برای رویداد ${key} حداقل یک کانال انتخاب کنید.`);events[key]={enabled:e.enabled,channels:[...new Set(e.channels)]};}
 // Email-only rollout: persist EMAIL for every event and reject SMS channel input.
 for(const key of EVENTS)events[key].channels=['EMAIL'];
 const s=await setting();await db.botSetting.update({where:{id:KEY},data:{templates:JSON.stringify({version:1,events,requirements:DEFAULT.requirements},null,0),updatedBy:a.id}});
 await audit(a.id,'NOTIFICATION_ROUTING_UPDATED',undefined,JSON.stringify({events:Object.fromEntries(EVENTS.map(k=>[k,{enabled:events[k].enabled,channels:events[k].channels}]))}));return NextResponse.json({ok:true,config:{...DEFAULT,events,requirements:DEFAULT.requirements}})}
