import {NextResponse} from 'next/server';import {actor} from '@/lib/guard';
export const dynamic='force-dynamic';
export async function GET(){const a=await actor();if(!a||a.role==='CITIZEN')return NextResponse.json({error:'unauthorized'},{status:401});return NextResponse.json({username:a.username,role:a.role,permissions:a.permissions,consulateId:a.consulateId??null})}
