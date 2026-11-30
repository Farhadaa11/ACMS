// Name handling. Originals are never modified: functions return derived keys/verdicts only.
const ARABIC_SCRIPT = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/;
const LATIN = /[A-Za-z]/;
/** Derived comparison key. Does NOT replace the stored value. */
export function normalizeName(raw) {
  return String(raw ?? '').normalize('NFKC')
    .replace(/[\u064A\u0649\u06CC]/g, '\u06CC').replace(/[\u0643\u06A9]/g, '\u06A9')
    .replace(/[\u06C0\u06C1\u06D5]/g, '\u0647')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')       // harakat + tatweel
    .replace(/[\u200C\u200D\u200E\u200F]/g, ' ')        // ZWNJ etc. -> space
    .replace(/[\u06F0-\u06F9]/g, (c) => c.charCodeAt(0) - 0x06f0).replace(/[\u0660-\u0669]/g, (c) => c.charCodeAt(0) - 0x0660)
    .toLowerCase().replace(/\s+/g, ' ').trim();
}
const squash = (s) => normalizeName(s).replace(/ /g, '');
export function lev(a, b) {
  const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) { const cur = [i]; for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur; }
  return prev[n];
}
/** Warnings only (never rejects): extra spaces, mixed scripts, invisible chars. */
export function nameWarnings(raw) {
  const s = String(raw ?? ''), w = [];
  if (/\s{2,}|^\s|\s$/.test(s)) w.push('EXTRA_WHITESPACE');
  if (ARABIC_SCRIPT.test(s) && LATIN.test(s)) w.push('MIXED_SCRIPT_POSSIBLE_HOMOGLYPH');
  if (/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/.test(s)) w.push('INVISIBLE_CHARACTERS');
  if (s !== s.normalize('NFC')) w.push('UNICODE_NOT_NFC');
  return w;
}
/** EXACT_MATCH | MATCH_AFTER_NORMALIZATION | POSSIBLE_MATCH | MISMATCH | INSUFFICIENT_DATA. POSSIBLE_MATCH => human review. */
export function compareNames(a, b) {
  const x = String(a ?? '').trim(), y = String(b ?? '').trim();
  if (!x || !y) return { result: 'INSUFFICIENT_DATA' };
  if (x === y) return { result: 'EXACT_MATCH' };
  const nx = squash(x), ny = squash(y);
  if (nx === ny) return { result: 'MATCH_AFTER_NORMALIZATION' };
  const d = lev(nx, ny), limit = Math.max(1, Math.floor(Math.min(nx.length, ny.length) / 6));
  if (d <= limit) return { result: 'POSSIBLE_MATCH', distance: d };
  return { result: 'MISMATCH', distance: d };
}
