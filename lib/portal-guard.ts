// نگهبان‌های سمت سرور برای قانون تابعیت. تابعیت همیشه از پروفایل ذخیره‌شده در دیتابیس خوانده می‌شود، نه از توکن یا ورودی کلاینت.
// منطق در portal-guard-core.ts (آزمون‌شده)؛ این فایل فقط وابستگی‌های واقعی را وصل می‌کند.
import {db} from '@/lib/db';import {getSession} from '@/lib/auth';import {makeGuards} from '@/lib/portal-guard-core';
const g=makeGuards(getSession,userId=>db.applicantProfile.findUnique({where:{userId},select:{nationality:true}}));
export const nationalityOf=g.nationalityOf;
export const requireAfghanCitizen=g.requireAfghanCitizen;
export const requireVisaCitizen=g.requireVisaCitizen;
