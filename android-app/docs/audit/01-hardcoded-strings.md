# 01 — Hard-coded UI strings (bypass translations.ts)

Systemic finding: `translations.ts` already contains complete Dari/English key sets for most of these screens (upload*, payments*, appointments*, serviceDetail*, casesDetail*, profileCard*, profileBtn*), but the screens hard-code Dari strings instead — the keys exist and are unused while the UI ignores the language setting.

| File | What is hard-coded |
|---|---|
| app/welcome.tsx | Entire screen: `steps[]` headings/messages ×3 langs (lines 9–13), verse + `translations[]` + `refs[]` (14–16), 'پرچم افغانستان' (68), brand block (71–73), Start/playing/loading/Quran/mute/skip/footer strings (84–99) |
| app/login.tsx | `errors`/`mfaText`/`faceText`/`signupLabel` objects (15–31, see 08), forgot-password ternary (117), ' · HTTPS' (121), eye-toggle labels 'Hide password'/'Show password' — English-only (112) |
| app/password-recovery.tsx | `copy` object (12–15, see 08) + placeholder ternary (23) + mismatch error ternary (20) |
| app/face-verify.tsx | `faceVerifyCopy` object (16–47) + hard-coded Dari logic strings: 'شناسه چالش پیدا نشد.' (61), 'احراز هویت دستگاه رد شد.' (82), 'خطای سرور.' (98), 'صفحهٔ وب باز نشد.' (107), 'در حال پردازش...' (124) |
| app/upload-document.tsx | All UI text Dari-only: `hintText` (17), `errorText` (18–24), Screen title/subtitle/cards/buttons/notes (53–68). Existing `upload*` keys unused |
| app/(tabs)/home.tsx | Emblem a11y label 'نشان رسمی افغانستان' (60); attention badge labels show raw tone words (93, see 06) |
| app/(tabs)/services.tsx | Step names (41), draft notices (58–61), submit notices (74, 76), 'همه خدمات' (83), meta labels 'هزینه'/'زمان تقریبی'/'روز' (97–98), 'شرایط و مدارک لازم' + fallbacks (100–102), review strings (106–110), buttons 'قبلی'/'بعدی'/'شروع تکمیل فرم'/'ثبت نهایی درخواست'/'ذخیره پیش‌نویس'/'بازیابی' (114–120), subtitle 'فهرست خدمات از سامانه ACMS' (132), audience chips (135), empty-search text (139). Existing `serviceDetail*` keys unused |
| app/(tabs)/cases.tsx | 'بازگشت به فهرست' (42), 'پیشرفت پرونده' + payment/missing-docs strings (74–79), 'مدارک' (83), 'جستجو' (112), not-found/count/dropped strings (116–119), 'بارگذاری مدرک' (90), `DOC_STATE_FA` (22), `EVENT_LABELS` (24–28). Existing `casesDetail*`/`cases*` keys unused |
| app/(tabs)/messages.tsx | subtitle (21), 'مشاهده پرونده مرتبط' / 'مشاهده درخواست‌ها' (29) |
| app/(tabs)/profile.tsx | Entire screen Dari-only: every card title/subtitle/button/label (56–67), logout Alert texts (41, 51), biometric/session/phone strings. Existing `profileCard*`/`profileBtn*` keys unused. Language card title 'زبان برنامه' hard-coded (62) |
| app/(tabs)/appointments.tsx | Entire screen Dari-only (69–81) + all error/notice strings. Existing `appointments*` keys (~45) unused |
| app/(tabs)/payments.tsx | Entire screen Dari-only (43–49) + all error/notice strings. Existing `payments*` keys (~45) unused |
| app/(tabs)/profile-edit.tsx | `copy` object (21–55, real 3-language, see 08) |
| app/index.tsx | 'ACMS', 'سیستم مدیریت خدمات کنسولی افغانستان', a11y label (40–41) |
| src/ui/Skeleton.tsx | accessibilityLabel 'در حال بارگذاری' (Dari-only) |
| src/ui/Stepper.tsx | a11y label template 'مرحله X از N' (Dari-only) |
| src/ui/ErrorState.tsx | default retryLabel 'تلاش دوباره' (Dari-only default) |
| src/components/branding/Emblem.tsx | default accessibilityLabel 'نشان رسمی افغانستان' (Dari-only, used on every screen incl. English) |
| src/lib/api/applicationsContract.mjs | `NEXT_ACTION_FA` — Dari-only by design (web-portal parity, line 62–66) |

Locale hard-coding: `toLocaleString('fa-IR')` / `toLocaleDateString('fa-IR')` in home.tsx (48–50, 85, 117), cases.tsx (117, 119), messages.tsx (14), appointments.tsx (13), payments.tsx (12, 46–48), services.tsx (41, 97–98, 110) — numerals/dates always Persian even in English mode. cases.tsx:40 picks locale by language correctly (model to copy).
