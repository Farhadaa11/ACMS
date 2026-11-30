/** Pure helpers for service discovery. Categories are NOT invented: the catalog has no category field, so only the real `audience` field is a filter. */
const norm = (s) => String(s ?? '').normalize('NFKC').replace(/[\u064A]/g, '\u06CC').replace(/[\u0643]/g, '\u06A9').toLowerCase().trim();
export function filterServices(services, query = '', audience = 'ALL') {
  const q = norm(query);
  return services.filter((s) => {
    if (audience !== 'ALL' && s.audience && s.audience !== audience) return false;
    if (!q) return true;
    return norm(s.title).includes(q) || norm(s.code).includes(q) || norm(s.description).includes(q);
  });
}
export function chunkFields(fields, size) {
  if (!Number.isInteger(size) || size < 1) throw new RangeError('size');
  const out = []; for (let i = 0; i < fields.length; i += size) out.push(fields.slice(i, i + size)); return out;
}
