import { NextRequest } from 'next/server';
import { runMobileRoute } from '@/lib/mobile/route-helper';
import { handleFaceComplete } from '@/lib/mobile/face-complete';
export const dynamic = 'force-dynamic';
export const POST = (req: NextRequest) => runMobileRoute(req, handleFaceComplete);
