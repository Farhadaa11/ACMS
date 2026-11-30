import {NextResponse} from 'next/server';import {db} from '@/lib/db';
export async function GET(){return NextResponse.json(await db.announcement.findMany({where:{published:true},orderBy:{createdAt:'desc'},take:6}),{headers:{'cache-control':'public, max-age=30, s-maxage=60, stale-while-revalidate=120'}})}
