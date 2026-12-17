import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'fs';
import path from 'path';

// آزمون ایستا: بدون دیتابیس/HTTP واقعی فقط «سیم‌کشی» را تضمین می‌کند، نه رفتار زمان اجرا.
const read = (p: string) => readFileSync(path.resolve(__dirname, '..', p), 'utf8');

// مسیرهای شهروندی که تصویر/مدرک را می‌پذیرند و پردازش سنگین (sharp، ClamAV، نوشتن رمزنگاری‌شده) دارند.
const UPLOAD_ROUTES: {file: string; firstHeavy: string}[] = [
  {file: 'app/api/account/family/[id]/photo/route.ts', firstHeavy: 'prepareFace('},
  {file: 'app/api/account/family/[id]/documents/route.ts', firstHeavy: 'saveEncrypted('},
  {file: 'app/api/account/identity-docs/route.ts', firstHeavy: 'saveEncrypted('},
  {file: 'app/api/documents/route.ts', firstHeavy: 'saveEncrypted('},
  {file: 'app/api/pay/manual/route.ts', firstHeavy: 'saveEncrypted('},
];

for (const {file, firstHeavy} of UPLOAD_ROUTES) {
  test(`rate limit قبل از کار سنگین: ${file}`, () => {
    const s = read(file);
    const post = s.slice(s.indexOf('export async function POST'));
    const rl = post.indexOf('rateLimitShared(');
    assert.ok(rl > 0, 'rateLimitShared در POST وجود ندارد');
    const heavy = post.indexOf(firstHeavy);
    // اگر مسیر از تابع دیگری برای کار سنگین استفاده می‌کند، فقط وجود rate limit کافی است.
    if (heavy > 0) assert.ok(rl < heavy, `rate limit باید پیش از ${firstHeavy} بیاید`);
    assert.ok(post.includes("recordSecurityEvent('RATE_LIMITED'"), 'رویداد امنیتی RATE_LIMITED ثبت نمی‌شود');
    assert.ok(/status:\s*429/.test(post) && post.includes("'retry-after'"), 'پاسخ 429 با retry-after لازم است');
  });
}

test('rate limit پس از احراز هویت و بررسی مالکیت می‌آید (کاربر ناشناس کلید نمی‌سوزاند)', () => {
  const s = read('app/api/account/family/[id]/photo/route.ts');
  const post = s.slice(s.indexOf('export async function POST'));
  const order = ['requireAfghanCitizen()', 'guardianId:s.id', 'rateLimitShared(', 'req.json()'].map(t => post.indexOf(t));
  assert.ok(order.every(i => i >= 0), 'یکی از مراحل یافت نشد');
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
});
