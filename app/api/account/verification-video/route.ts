import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSession, audit } from '@/lib/auth';
import { rateLimitShared } from '@/lib/ratelimit-shared';
import { saveEncrypted, removeStored, scan, sha } from '@/lib/docs';
import { requireAv } from '@/lib/upload-guard';
import { probeMediaDuration } from '@/lib/identity/media-probe';
import { durationInRange, VIDEO_MIN_SEC } from '@/lib/identity/video-verification';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** ویدئوی شواهد تأیید هویت (ضبط‌شده در وب). دریافت ویدئو به‌تنهایی اثبات هویت/زنده‌بودن نیست؛
 *  احراز زنده با چالش چندمرحله‌ای چهره (FACE/YAW/PITCH) انجام می‌شود و این ویدئو فقط به‌صورت رمزنگاری‌شده برای پرونده نگهداری می‌شود. */
const MAX_VIDEO = 25 * 1024 * 1024;
const MIN_VIDEO = 10 * 1024;
const ACTION = 'VERIFICATION_VIDEO_UPLOADED';

function sniffVideo(b: Buffer): { mime: string; ext: string } | null {
  if (b.length > 4 && b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return { mime: 'video/webm', ext: 'webm' };
  if (b.length > 8 && b.subarray(4, 8).toString('latin1') === 'ftyp') return { mime: 'video/mp4', ext: 'mp4' };
  return null;
}

async function latestVideo(userId: string) {
  const row = await db.auditLog.findFirst({ where: { userId, action: ACTION }, orderBy: { createdAt: 'desc' }, select: { detail: true, createdAt: true } });
  if (!row || !row.detail) return null;
  try {
    const j = JSON.parse(row.detail);
    if (!j || typeof j.storedName !== 'string') return null;
    return { storedName: j.storedName, mime: typeof j.mime === 'string' ? j.mime : 'video/webm', size: Number(j.size || 0), durationSec: Number(j.durationSec || 0), actualDurationSec: typeof j.actualDurationSec === 'number' ? j.actualDurationSec : null, scan: typeof j.scan === 'string' ? j.scan : null, uploadedAt: row.createdAt.toISOString() };
  } catch { return null; }
}

export async function GET() {
  const session = await getSession();
  if (!session || session.role !== 'CITIZEN') return NextResponse.json({ error: 'نشست معتبر نیست.' }, { status: 401 });
  const v = await latestVideo(session.id);
  if (!v) return NextResponse.json({ status: 'NONE' }, { headers: { 'Cache-Control': 'private, no-store' } });
  return NextResponse.json({ status: 'VIDEO_RECEIVED', mime: v.mime, size: v.size, durationSec: v.durationSec, actualDurationSec: v.actualDurationSec, verificationState: 'PENDING_REVIEW', uploadedAt: v.uploadedAt }, { headers: { 'Cache-Control': 'private, no-store' } });
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session || session.role !== 'CITIZEN') return NextResponse.json({ error: 'نشست معتبر نیست.' }, { status: 401 });
  const rl = await rateLimitShared('verification-video:' + session.id, 10, 3600_000);
  if (!rl.ok) return NextResponse.json({ error: 'تعداد تلاش‌ها زیاد است. بعداً دوباره تلاش کنید.' }, { status: 429 });

  let form: FormData;
  try { form = await req.formData(); } catch { return NextResponse.json({ error: 'دادهٔ ویدئو دریافت نشد.' }, { status: 400 }); }
  const file = form.get('video');
  if (!(file instanceof File)) return NextResponse.json({ error: 'فایل ویدئو انتخاب نشده است.' }, { status: 400 });
  if (file.size < MIN_VIDEO) return NextResponse.json({ error: 'ویدئو خالی یا ناقص است؛ دوباره ضبط کنید.' }, { status: 400 });
  if (file.size > MAX_VIDEO) return NextResponse.json({ error: 'حجم ویدئو بیش از ۲۵ مگابایت است.' }, { status: 400 });

  // مدت اعلام‌شده توسط کلاینت فقط برای ممیزی نگه داشته می‌شود و هرگز مبنای تصمیم نیست؛
  // مدت واقعی از خود فایل رسانه‌ای پروب می‌شود (media-probe) و باید ۲۰–۲۵ ثانیه باشد.
  const declaredRaw = Number(form.get('durationSec'));
  const declaredDurationSec = Number.isFinite(declaredRaw) ? declaredRaw : null;

  const bytes = Buffer.from(await file.arrayBuffer());
  const kind = sniffVideo(bytes);
  if (!kind) return NextResponse.json({ error: 'قالب ویدئو پشتیبانی نمی‌شود (فقط WebM یا MP4).' }, { status: 400 });

  const scanResult = await scan(bytes).catch(() => 'ERROR' as const);
  if (scanResult === 'INFECTED') return NextResponse.json({ error: 'فایل توسط آنتی‌ویروس رد شد.' }, { status: 400 });
  if (scanResult === 'ERROR') return NextResponse.json({ error: 'بررسی امنیتی فایل ناموفق بود؛ دوباره تلاش کنید.', code: 'PROCESSING_ERROR' }, { status: 503 });

  // جایگزینی نسخهٔ قبلی: پیش از ذخیرهٔ جدید، فایل قبلی همان کاربر حذف می‌شود تا شواهد تکراری انباشته نشود.
  if (scanResult === 'NOT_SCANNED' && requireAv()) return NextResponse.json({ error: 'اسکن امنیتی فایل در این استقرار فعال نیست.', code: 'PROCESSING_ERROR' }, { status: 503 });
  const probe = probeMediaDuration(bytes);
  if (!probe.ok) {
    if (probe.reason === 'UNAVAILABLE') return NextResponse.json({ error: 'بررسی مدت ویدئو در سامانه در دسترس نیست؛ لطفاً بعداً تلاش کنید.', code: 'MEDIA_PROBE_UNAVAILABLE' }, { status: 503 });
    return NextResponse.json({ error: 'قالب یا ساختار ویدئو قابل خواندن نیست؛ ویدئوی معتبر ضبط کنید.', code: 'UNSUPPORTED_MEDIA' }, { status: 400 });
  }
  const actualDurationSec = Math.round(probe.durationSec * 100) / 100;
  if (!durationInRange(probe.durationSec)) {
    return NextResponse.json({ error: 'مدت واقعی ویدئو باید بین ۲۰ تا ۲۵ ثانیه باشد.', code: probe.durationSec < VIDEO_MIN_SEC ? 'DURATION_TOO_SHORT' : 'DURATION_TOO_LONG', actualDurationSec, declaredDurationSec }, { status: 400 });
  }
 const previous = await latestVideo(session.id).catch(() => null);
  const storedName = await saveEncrypted(bytes);
  const digest = sha(bytes);
  await audit(session.id, ACTION, 'VERIFICATION_VIDEO', JSON.stringify({ storedName, mime: kind.mime, size: bytes.length, sha256: digest, durationSec: actualDurationSec, actualDurationSec, declaredDurationSec, scan: scanResult, probeSource: probe.source, status: 'RECEIVED', verificationState: 'PENDING_REVIEW' }));
  if (previous && previous.storedName !== storedName) await removeStored(previous.storedName).catch(() => undefined);

  return NextResponse.json({
    ok: true,
    status: 'VIDEO_RECEIVED',
    mime: kind.mime,
    size: bytes.length,
    durationSec: actualDurationSec,
    actualDurationSec,
    declaredDurationSec,
    checks: { format: 'PASS', size: 'PASS', duration: 'PASS', scan: scanResult },
    liveness: 'REQUIRES_LIVE_CHALLENGE',
    verificationState: 'PENDING_REVIEW',
    message: 'ویدئو دریافت و رمزنگاری شد. این دریافت به‌تنهایی تأیید هویت نیست؛ احراز زنده با چالش چهره انجام می‌شود.',
  }, { status: 201, headers: { 'Cache-Control': 'private, no-store' } });
}
