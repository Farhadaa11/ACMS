// Calendar-aware date validation. Backend stores ISO Gregorian (YYYY-MM-DD) + the calendar the user entered.
// Solar Hijri conversion uses the 33-year arithmetic algorithm: NEEDS OFFICIAL VERIFICATION against Afghan calendar tables
// (rare leap-year differences are possible). Callers must treat results as UNVERIFIED for legal use until approved.
const G_D_M = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
const div = (a, b) => Math.trunc(a / b);
export function gregorianToJalali(gy, gm, gd) {
  let jy; if (gy > 1600) { jy = 979; gy -= 1600; } else { jy = 0; gy -= 621; }
  const gy2 = gm > 2 ? gy + 1 : gy;
  let days = 365 * gy + div(gy2 + 3, 4) - div(gy2 + 99, 100) + div(gy2 + 399, 400) - 80 + gd + G_D_M[gm - 1];
  jy += 33 * div(days, 12053); days %= 12053;
  jy += 4 * div(days, 1461); days %= 1461;
  if (days > 365) { jy += div(days - 1, 365); days = (days - 1) % 365; }
  const jm = days < 186 ? 1 + div(days, 31) : 7 + div(days - 186, 30);
  const jd = days < 186 ? 1 + (days % 31) : 1 + ((days - 186) % 30);
  return [jy, jm, jd];
}
export function jalaliToGregorian(jy, jm, jd) {
  let gy; if (jy > 979) { gy = 1600; jy -= 979; } else { gy = 621; }
  let days = 365 * jy + div(jy, 33) * 8 + div((jy % 33) + 3, 4) + 78 + jd + (jm < 7 ? (jm - 1) * 31 : (jm - 7) * 30 + 186);
  gy += 400 * div(days, 146097); days %= 146097;
  if (days > 36524) { gy += 100 * div(--days, 36524); days %= 36524; if (days >= 365) days++; }
  gy += 4 * div(days, 1461); days %= 1461;
  if (days > 365) { gy += div(days - 1, 365); days = (days - 1) % 365; }
  let gd = days + 1;
  const sal = [0, 31, (gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0 ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let gm = 0; while (gm < 13 && gd > sal[gm]) { gd -= sal[gm]; gm++; }
  return [gy, gm, gd];
}
const pad = (n, w = 2) => String(n).padStart(w, '0');
export const toIso = (y, m, d) => `${pad(y, 4)}-${pad(m)}-${pad(d)}`;
function validGregorian(y, m, d) {
  if (![y, m, d].every(Number.isInteger) || y < 1 || m < 1 || m > 12 || d < 1) return false;
  const dt = new Date(Date.UTC(y, m - 1, d)); dt.setUTCFullYear(y);
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}
/** Explicit parts + explicit calendar ('GREGORIAN' | 'JALALI'). Never guesses. */
export function parseDateParts({ year, month, day, calendar }) {
  if (calendar !== 'GREGORIAN' && calendar !== 'JALALI') return { ok: false, code: 'CALENDAR_REQUIRED' };
  if (![year, month, day].every(Number.isInteger)) return { ok: false, code: 'DATE_NOT_NUMERIC' };
  if (calendar === 'GREGORIAN') {
    if (!validGregorian(year, month, day)) return { ok: false, code: 'DATE_INVALID' };
    return { ok: true, iso: toIso(year, month, day), calendar, original: { year, month, day } };
  }
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > 31) return { ok: false, code: 'DATE_INVALID' };
  const [gy, gm, gd] = jalaliToGregorian(year, month, day);
  const back = gregorianToJalali(gy, gm, gd);
  if (back[0] !== year || back[1] !== month || back[2] !== day) return { ok: false, code: 'DATE_INVALID' }; // e.g. 31 Esfand in a non-leap year
  return { ok: true, iso: toIso(gy, gm, gd), calendar, original: { year, month, day } };
}
/** Free text like "03/04/2000" or "1379-01-15". Ambiguous day/month order is rejected, never silently accepted. */
export function parseDateText(text, { calendar, order } = {}) {
  const s = String(text ?? '').trim().replace(/[۰-۹]/g, (c) => c.charCodeAt(0) - 0x06f0).replace(/[٠-٩]/g, (c) => c.charCodeAt(0) - 0x0660);
  const m = s.match(/^(\d{1,4})[-/.](\d{1,2})[-/.](\d{1,4})$/);
  if (!m) return { ok: false, code: 'DATE_FORMAT' };
  const [a, b, c] = [m[1], m[2], m[3]].map(Number);
  if (m[1].length === 4) return parseDateParts({ year: a, month: b, day: c, calendar }); // YYYY-MM-DD is unambiguous
  if (m[3].length !== 4) return { ok: false, code: 'DATE_FORMAT' };
  if (order === 'DMY') return parseDateParts({ year: c, month: b, day: a, calendar });
  if (order === 'MDY') return parseDateParts({ year: c, month: a, day: b, calendar });
  if (a === b) return parseDateParts({ year: c, month: b, day: a, calendar });
  if (a > 12 && b <= 12) return parseDateParts({ year: c, month: b, day: a, calendar });
  if (b > 12 && a <= 12) return parseDateParts({ year: c, month: a, day: b, calendar });
  if (a <= 12 && b <= 12) return { ok: false, code: 'DATE_AMBIGUOUS_ORDER' };
  return { ok: false, code: 'DATE_INVALID' };
}
const parseIso = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); return m ? [+m[1], +m[2], +m[3]] : null; };
/** Whole years at refIso (both ISO Gregorian). Returns null for invalid input. */
export function ageOn(birthIso, refIso) {
  const b = parseIso(birthIso), r = parseIso(refIso);
  if (!b || !r || !validGregorian(...b) || !validGregorian(...r)) return null;
  let age = r[0] - b[0];
  if (r[1] < b[1] || (r[1] === b[1] && r[2] < b[2])) age--;
  return age;
}
export function validateBirthDate(birthIso, todayIso, { maxAge = 120 } = {}) {
  const age = ageOn(birthIso, todayIso);
  if (age === null) return { ok: false, code: 'DATE_INVALID' };
  if (birthIso > todayIso) return { ok: false, code: 'BIRTH_IN_FUTURE' };
  if (age > maxAge) return { ok: false, code: 'BIRTH_UNREALISTIC' };
  return { ok: true, age };
}
export function validateIssueExpiry(issueIso, expiryIso, todayIso) {
  if (!parseIso(issueIso) || !parseIso(expiryIso)) return { ok: false, code: 'DATE_INVALID' };
  if (issueIso > todayIso) return { ok: false, code: 'ISSUE_IN_FUTURE' };
  if (expiryIso <= issueIso) return { ok: false, code: 'EXPIRY_BEFORE_ISSUE' };
  return { ok: true, expired: expiryIso < todayIso };
}
