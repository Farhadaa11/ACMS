# IMPLEMENTATION_PLAN.md — Phase 2

## اصل معماری (خواست کاربر: یک دیتابیس، نتیجه‌ی یکسان در وب و اپ)
```
Web ─┐
Android ─┼─► یک Backend (Next.js API: RBAC، Rule/Workflow/Review engines) ─► یک PostgreSQL + یک ذخیره‌گاه رمزشده‌ی فایل
iOS ─┘            ↑ core-engines (منطق خالص و مشترک)
```
کلاینت‌ها هرگز مستقیم به DB وصل نمی‌شوند؛ نتیجه‌ی بررسی یک‌بار در Backend محاسبه و ذخیره می‌شود و هر دو کلاینت فقط نمایش می‌دهند.

## انجام‌شده در این نسخه
- `core-engines/` : تاریخ (میلادی/جلالی، سن، ابهام روز/ماه، صدور/انقضا)، نام (نرمال‌سازی بدون تغییر اصل، هشدار homoglyph)، تطبیق هویت (۵ نتیجه‌ی Directive)، Rule Engine نسخه‌دار (فقط ACTIVE+approved اجرا می‌شود؛ خطای قانون ⇒ SYSTEM_ERROR)، Workflow guard (نقش، gate پرداخت/مغایرت، دلیل اجباری، تفکیک وظایف). ۲۰ تست.
- اپ: `deviceId/platform/appVersion` در login؛ پیکربندی iOS.

## وابسته به زیپ وب (مسدود تا دریافت)
| فاز | کار | وابستگی |
|---|---|---|
| 2 | ممیزی واقعی schema/API/RBAC/Audit وب و تکمیل AUDIT.md | زیپ وب |
| 3 | Prisma: MasterIdentity، IdentityDocument، Discrepancy، RuleDefinition(version/status)، WorkflowTransition، AuditLog append-only (trigger جلوگیری از UPDATE/DELETE)؛ وصل core-engines | زیپ وب |
| 4 | Service Catalog و Checklist per-service؛ همه‌ی قوانین با status=UNVERIFIED_NEEDS_APPROVAL | **مقررات رسمی/مدارک/تعرفه از شما** |
| 5 | Auto-Review pipeline (Job queue)، Duplicate detection، Discrepancy Center | زیپ وب |
| 5 | OCR (فارسی/دری/پشتو) و Image Quality | **انتخاب موتور (مثلاً Tesseract/سرویس ابری)، کلید/مجوز؛ Face Matching فقط با مجوز قانونی و سیاست** |
| 6–7 | اتصال Workflow به API و پنل کارمند/مالی/مدیر | زیپ وب |
| 8 | اسکنر سند، صف آپلود، پیش‌نویس آفلاین (SecureStore، حداقل داده) | قابل شروع بدون وب برای UI؛ تست سرتاسری نیازمند وب |
| 9–11 | RBAC/Rate-limit/File security، تست Integration/E2E، Docker، Backup+Restore | زیپ وب + سرور |

## اجرای بعدی بدون انتظار (در صورت تأیید ضمنی)
اسکنر/کیفیت تصویر سمت اپ (آزمون‌پذیر)، قرارداد API مشترک (`contracts`) برای نتیجه‌ی بررسی، و migration های پیشنهادی (بدون اجرا روی DB واقعی).
