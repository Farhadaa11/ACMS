import {NextRequest, NextResponse} from 'next/server';
import {db} from '@/lib/db';
import {writeAuditTx} from '@/lib/auth';
import {actor} from '@/lib/guard';
import {readDecrypted} from '@/lib/docs';
import {canView} from '@/lib/doc-access-core';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const err = (m: string, s: number) => NextResponse.json({error: m}, {status: s});

/**
 * مشاهدهٔ مدرک با دسترسی موقتِ تأییدشده. فقط خود درخواست‌کننده، فقط تا انقضا/سقف نمایش، پیش‌فرض فقط inline.
 * شمارندهٔ نمایش پیش از خواندن فایل و با به‌روزرسانی شرطی افزایش می‌یابد، پس درخواست‌های هم‌زمان سقف را دور نمی‌زنند.
 */
export async function GET(req: NextRequest, {params}: {params: Promise<{id: string}>}) {
  const a = await actor();
  if (!a || !a.permissions.includes('ticket.manage')) return err('دسترسی مجاز نیست.', 403);
  const {id} = await params;
  const grant = await db.documentAccessGrant.findUnique({where: {id}, include: {document: true}});
  if (!grant || grant.requesterId !== a.id) return err('یافت نشد.', 404);

  const now = new Date();
  if (!canView(grant, now)) return err('دسترسی منقضی، مصرف‌شده یا لغو شده است.', 403);
  const wantsDownload = req.nextUrl.searchParams.get('download') === '1';
  if (wantsDownload && !grant.allowDownload) return err('دانلود برای این دسترسی مجاز نشده است.', 403);

  const taken = await db.documentAccessGrant.updateMany({
    where: {id, status: 'APPROVED', expiresAt: {gt: now}, viewCount: {lt: grant.maxViews}},
    data: {viewCount: {increment: 1}},
  });
  if (taken.count !== 1) return err('دسترسی منقضی یا مصرف‌شده است.', 403);

  try {
    const buf = await readDecrypted(grant.document.storedName);
    await db.$transaction((tx) => writeAuditTx(tx, a.id, wantsDownload ? 'DOC_ACCESS_DOWNLOADED' : 'DOC_ACCESS_VIEWED', `${grant.ticketId}:${grant.documentId}`));
    return new NextResponse(buf, {
      headers: {
        'content-type': grant.document.mimeType,
        'content-length': String(buf.length),
        'content-disposition': (wantsDownload ? 'attachment' : 'inline') + "; filename*=UTF-8''" + encodeURIComponent(grant.document.originalName),
        'x-content-type-options': 'nosniff',
        'cache-control': 'private, no-store',
        'content-security-policy': "sandbox; default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'",
      },
    });
  } catch {
    // خواندن شکست خورد: نمایشِ مصرف‌شده برگردانده می‌شود تا خطای فنی از سهمیهٔ کارمند کم نشود.
    await db.documentAccessGrant.updateMany({where: {id, viewCount: {gt: 0}}, data: {viewCount: {decrement: 1}}}).catch(() => undefined);
    return err('خواندن فایل ممکن نشد.', 500);
  }
}
