const MAX_SLOTS = 500;
const MAX_BOOKINGS = 20;
const MAX_ID = 128;
const text = (v, max = MAX_ID) => typeof v === 'string' && v.length > 0 && v.length <= max && !/[\u0000-\u001f]/.test(v);
const date = (v) => (typeof v === 'string' || v instanceof Date) && Number.isFinite(Date.parse(v));
const iso = (v) => new Date(v).toISOString();
export function parseAppointmentSlot(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || !text(value.id) || !date(value.startsAt) || !date(value.endsAt) || Date.parse(value.endsAt) <= Date.parse(value.startsAt) || !Number.isInteger(value.remaining) || value.remaining < 0 || value.remaining > 100000 || (value.serviceId !== null && value.serviceId !== undefined && !text(value.serviceId))) throw new Error('اطلاعات زمان نوبت نامعتبر است.');
  return { id: value.id, startsAt: iso(value.startsAt), endsAt: iso(value.endsAt), serviceId: value.serviceId ?? null, remaining: value.remaining };
}
export function parseAppointmentSlots(value) {
  if (!Array.isArray(value) || value.length > MAX_SLOTS) throw new Error('فهرست زمان‌های نوبت نامعتبر است.');
  const slots = value.map(parseAppointmentSlot);
  const ids = new Set();
  for (const slot of slots) { if (ids.has(slot.id)) throw new Error('شناسه تکراری در فهرست نوبت‌ها.'); ids.add(slot.id); }
  return slots.filter(slot => slot.remaining > 0).sort((a,b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
}
export function parseAppointmentBooking(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || !text(value.reference, 128) || !date(value.startsAt) || !date(value.endsAt) || Date.parse(value.endsAt) <= Date.parse(value.startsAt) || (value.id !== undefined && !text(value.id))) throw new Error('پاسخ رزرو نوبت معتبر نیست.');
  return { ...(text(value.id) ? { id: value.id } : {}), reference: value.reference, startsAt: iso(value.startsAt), endsAt: iso(value.endsAt) };
}

export function parseAppointmentBookings(value) {
  if (!Array.isArray(value) || value.length > MAX_BOOKINGS) throw new Error('فهرست رزروهای نوبت نامعتبر است.');
  const bookings = value.map(parseAppointmentBooking);
  const refs = new Set();
  for (const booking of bookings) { if (refs.has(booking.reference)) throw new Error('کد تکراری در فهرست رزروها.'); refs.add(booking.reference); }
  return bookings.sort((a,b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
}
export function parseAppointmentRecommendation(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || !Array.isArray(value.recommendations) || value.recommendations.length > 5) throw new Error('پاسخ پیشنهاد نوبت معتبر نیست.');
  return { recommendations: parseAppointmentSlots(value.recommendations) };
}
