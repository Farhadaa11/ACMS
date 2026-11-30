/** Pure validation for the one-time initial administrator (no DB, no I/O). */
export function validateAdminInput(env) {
  const username = String(env.ADMIN_USERNAME ?? '').trim().toLowerCase();
  const password = String(env.ADMIN_PASSWORD ?? '');
  const fullName = String(env.ADMIN_FULL_NAME ?? '').trim();
  if (!/^[a-z0-9._-]{3,64}$/.test(username)) throw new Error('ADMIN_USERNAME must be 3-64 chars of a-z 0-9 . _ -');
  if (['admin', 'administrator', 'root', 'test', 'demo', 'officer', 'citizen', 'finance'].includes(username)) throw new Error('ADMIN_USERNAME is too guessable; choose another');
  if (fullName.length < 3 || fullName.length > 120) throw new Error('ADMIN_FULL_NAME must be 3-120 characters');
  if (password.length < 14 || password.length > 128) throw new Error('ADMIN_PASSWORD must be 14-128 characters');
  const classes = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((r) => r.test(password)).length;
  if (classes < 3) throw new Error('ADMIN_PASSWORD must mix at least 3 of: lowercase, uppercase, digits, symbols');
  if (/demo@12345|password|123456|qwerty/i.test(password) || password.toLowerCase().includes(username)) throw new Error('ADMIN_PASSWORD is too guessable');
  return { username, password, fullName };
}
