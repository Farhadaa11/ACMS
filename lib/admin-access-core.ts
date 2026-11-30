/** سیاست دسترسی ماژول‌های دارای دادهٔ سراسری تا زمان افزودن consulateId به مدل‌ها. */
export function canAccessGlobalTransferDesk(role: string, consulateId: string | null | undefined): boolean {
  return role === 'SUPER_ADMIN' || (role === 'FINANCE' && !consulateId);
}

/** بررسی زنجیرهٔ ممیزی فعلاً روی کل زنجیره انجام می‌شود و خروجی آن سراسری است. */
export function canVerifyGlobalAudit(role: string): boolean {
  return role === 'SUPER_ADMIN';
}
