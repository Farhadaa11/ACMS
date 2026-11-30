# پل getSession() (الگو؛ بدنهٔ واقعی getSession را ندیده‌ام)
```ts
// در ابتدای getSession():
const authz = (await headers()).get('authorization');
if (authz) {                                   // Bearer هست ⇒ کوکی کاملاً نادیده؛ در صورت شکست به کوکی fallback نمی‌کند
  const m = /^Bearer ([A-Za-z0-9_-]{32,128})$/.exec(authz);
  const a = m ? await mobileSessions.authenticate(m[1]) : null;
  if (!a) return null;
  const user = await loadUserForSession(a.userId);          // TODO: همان لودری که کوکی استفاده می‌کند
  if (!user || user.role !== 'CITIZEN' || !isActiveAndUnlocked(user)) return null;   // نقش در هر درخواست دوباره بررسی می‌شود
  return { ...sessionShapeFromUser(user), channel: 'mobile' as const };               // TODO: همان شکل شیء session
}
// ...رفتار فعلی کوکی بدون تغییر
```
- مسیرهای کارمند/ادمین: `if (session.channel === 'mobile') → 403` (ترجیحاً یک‌جا در lib/access).
- CSRF: فقط وقتی درخواست با Bearer معتبر احراز شده معاف است؛ برای کوکی همان محافظت فعلی.
