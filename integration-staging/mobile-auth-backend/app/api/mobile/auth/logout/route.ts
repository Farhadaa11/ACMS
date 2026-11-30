import { NextRequest } from 'next/server';
import { runMobileRoute } from '@/lib/mobile/route-helper';
import { handleLogout } from '@/lib/mobile/login-core';
export const dynamic = 'force-dynamic';
export const POST = (req: NextRequest) => runMobileRoute(req, handleLogout);
