import { NextResponse } from 'next/server';
import { db } from '@/lib/db';

export const dynamic = 'force-dynamic';

/**
 * Public, read-only list of ACTIVE consular offices for the citizen office
 * picker: name/country/city/address/contact + service codes linked active.
 * Eligibility for a concrete service is re-validated server-side on submit
 * (`POST /api/requests`); this payload never grants access by itself.
 */
export async function GET() {
  const rows = await db.consulate.findMany({
    where: { active: true },
    orderBy: [{ country: 'asc' }, { city: 'asc' }, { name: 'asc' }],
    select: {
      id: true, name: true, nameEn: true, namePs: true, code: true, type: true,
      country: true, city: true, address: true, phone: true, email: true,
      services: { where: { active: true }, select: { service: { select: { code: true } } } },
    },
  });
  return NextResponse.json(
    rows.map((c) => ({
      id: c.id, name: c.name, nameEn: c.nameEn, namePs: c.namePs, code: c.code, type: c.type,
      country: c.country, city: c.city, address: c.address, phone: c.phone, email: c.email,
      serviceCodes: c.services.map((s) => s.service.code),
    })),
    { headers: { 'Cache-Control': 'public, max-age=60' } },
  );
}
