// لنگر غیرمقابله‌ای برای زنجیرهٔ هش Audit (Audit Chain Head Anchor).
// ذخیره می‌شود در فایل مستقل از جدول AuditLog تا حذف رکوردهای انتهایی قابل‌تشخیص باشد.
// این فایل هر N ردیف جدید یا به صورت دوره‌ای به‌روز می‌شود.
import {createHash} from 'crypto';
import {readFileSync, writeFileSync, existsSync, mkdirSync} from 'fs';
import path from 'path';

const ANCHOR_DIR = path.join(process.cwd(), 'storage', 'audit');
const ANCHOR_FILE = path.join(ANCHOR_DIR, 'head-anchor.json');
const ANCHOR_INTERVAL = 10; // هر ۱۰ ردیف جدید یک لنگر ذخیره شود

let lastSavedIndex = 0;
let initialized = false;

/** محاسبهٔ هش از محتوای لنگر برای تصدیق یکپارچگی فایل لنگر. */
function anchorHash(headHash: string, createdAt: string): string {
  return createHash('sha256').update(`${headHash}|${createdAt}`).digest('hex');
}

/** اطمینان از وجود دایرکتوری ذخیره‌سازی. */
function ensureDir() {
  if (!existsSync(ANCHOR_DIR)) mkdirSync(ANCHOR_DIR, { recursive: true });
}

/** لنگر را از فایل می‌خواند. null برمی‌گرداند اگر فایل وجود نداشته باشد. */
export function readAnchor(): { headHash: string; createdAt: string; anchorHash: string; savedAt: string } | null {
  try {
    if (!existsSync(ANCHOR_FILE)) return null;
    const raw = readFileSync(ANCHOR_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed.headHash || !parsed.createdAt || !parsed.anchorHash) return null;
    // تصدیق یکپارچگی فایل لنگر
    const expected = anchorHash(parsed.headHash, parsed.createdAt);
    if (expected !== parsed.anchorHash) return null; // فایل لنگر دستکاری شده است
    return parsed;
  } catch {
    return null;
  }
}

/** لنگر جدید را ذخیره می‌کند. */
export function saveAnchor(headHash: string, createdAt: Date): void {
  ensureDir();
  const createdAtStr = createdAt.toISOString();
  const anchor = {
    headHash,
    createdAt: createdAtStr,
    anchorHash: anchorHash(headHash, createdAtStr),
    savedAt: new Date().toISOString(),
  };
  writeFileSync(ANCHOR_FILE, JSON.stringify(anchor, null, 2), { mode: 0o600 });
  lastSavedIndex = 0;
}

/** بررسی می‌کند آیا زمان ذخیره‌سازی لنگر جدید رسیده است. */
export function shouldSaveAnchor(countSinceLast: number): boolean {
  return countSinceLast >= ANCHOR_INTERVAL;
}

/** لنگر را ذخیره می‌کند اگر به نوبت برسد. */
export function maybeSaveAnchor(headHash: string, createdAt: Date, countSinceLast: number): void {
  if (shouldSaveAnchor(countSinceLast)) {
    saveAnchor(headHash, createdAt);
  }
}

/** در زمان شروع کار، لنگر موجود را بارگذاری می‌کند. */
export function initAnchor(): void {
  if (initialized) return;
  const anchor = readAnchor();
  if (anchor) {
    lastSavedIndex = 0; // از لنگر موجود شروع می‌کنیم
  }
  initialized = true;
}

/** تصدیق می‌کند لنگر فعلی با لنگر ذخیره‌شده مطابقت دارد. */
export function verifyAnchor(currentHeadHash: string, currentCreatedAt: Date): boolean {
  const anchor = readAnchor();
  if (!anchor) return true; // لنگر هنوز ذخیره نشده است — خطایی نیست
  if (anchor.headHash !== currentHeadHash) return false; // لنگر ناسازج
  return true;
}
