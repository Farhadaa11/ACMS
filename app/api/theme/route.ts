import {NextResponse} from 'next/server';import {getPublishedTheme} from '@/lib/theme';
export const dynamic='force-dynamic';
export async function GET(){const {theme,version}=await getPublishedTheme();return NextResponse.json({theme,version},{headers:{'cache-control':'public, max-age=30, s-maxage=60, stale-while-revalidate=120'}})}
