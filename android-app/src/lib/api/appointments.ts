import { apiRequest } from './client';
import { parseAppointmentSlots, parseAppointmentBookings, parseAppointmentBooking, parseAppointmentRecommendation } from './appointmentContract.mjs';

export type AppointmentSlot = {
  id: string;
  startsAt: string;
  endsAt: string;
  serviceId: string | null;
  remaining: number;
};
export type AppointmentBooking = {
  id?: string;
  reference: string;
  startsAt: string;
  endsAt: string;
};
export type AppointmentRecommendation = { recommendations: AppointmentSlot[] };
export type AppointmentPeriod = 'MORNING' | 'AFTERNOON' | 'ANY';


/** Appointment endpoints use the shared authenticated session; the backend enforces citizen ownership and booking policy. */
export async function getAppointmentSlots(input: {
  consulateId: string;
  serviceId?: string;
  from?: string;
  days?: number;
}): Promise<AppointmentSlot[]> {
  const q = new URLSearchParams({ consulateId: input.consulateId });
  if (input.serviceId) q.set('serviceId', input.serviceId);
  if (input.from) q.set('from', input.from);
  if (input.days !== undefined) q.set('days', String(Math.min(31, Math.max(1, Math.floor(input.days)))));
  const result = await apiRequest<unknown>(`/api/appointments/slots?${q.toString()}`);
  return parseAppointmentSlots(result);
}
export async function recommendAppointment(input: {
  consulateId: string;
  serviceId?: string;
  preferredDate?: string;
  period?: AppointmentPeriod;
}): Promise<AppointmentRecommendation> {
  const q = new URLSearchParams({ consulateId: input.consulateId, period: input.period ?? 'ANY' });
  if (input.serviceId) q.set('serviceId', input.serviceId);
  if (input.preferredDate) q.set('preferredDate', input.preferredDate);
  const result = await apiRequest<unknown>(`/api/appointments/recommend?${q.toString()}`);
  return parseAppointmentRecommendation(result);
}
export async function listMyAppointments(): Promise<AppointmentBooking[]> {
  const result = await apiRequest<unknown>('/api/appointments');
  return parseAppointmentBookings(result);
}
export async function bookAppointment(input: { slotId: string; requestId?: string }): Promise<AppointmentBooking> {
  const result = await apiRequest<unknown>('/api/appointments', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return parseAppointmentBooking(result);
}

/** Cancel a booking owned by the authenticated citizen. Server enforces the 4-hour cutoff and ownership. */
export async function cancelAppointment(appointmentId: string): Promise<{ ok: true }> {
  if (!/^[a-zA-Z0-9_-]{5,128}$/.test(appointmentId)) throw new Error('شناسه نوبت معتبر نیست.');
  const result = await apiRequest<unknown>(`/api/appointments/${encodeURIComponent(appointmentId)}`, { method: 'DELETE' });
  if (!result || typeof result !== 'object' || (result as Record<string, unknown>).ok !== true) throw new Error('پاسخ لغو نوبت معتبر نیست.');
  return { ok: true };
}
/** Reschedule an owned booking; capacity, service and time-cutoff rules remain server-authoritative. */
export async function rescheduleAppointment(appointmentId: string, slotId: string): Promise<{ ok: true; startsAt: string; endsAt: string }> {
  if (!/^[a-zA-Z0-9_-]{5,128}$/.test(appointmentId) || !/^[a-zA-Z0-9_-]{5,128}$/.test(slotId)) throw new Error('اطلاعات جابه‌جایی نوبت معتبر نیست.');
  const result = await apiRequest<unknown>(`/api/appointments/${encodeURIComponent(appointmentId)}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ slotId }) });
  if (!result || typeof result !== 'object') throw new Error('پاسخ جابه‌جایی نوبت معتبر نیست.');
  const r = result as Record<string, unknown>;
  if (r.ok !== true || typeof r.startsAt !== 'string' || typeof r.endsAt !== 'string' || !Number.isFinite(Date.parse(r.startsAt)) || !Number.isFinite(Date.parse(r.endsAt)) || Date.parse(r.endsAt) <= Date.parse(r.startsAt)) throw new Error('پاسخ جابه‌جایی نوبت معتبر نیست.');
  return { ok: true, startsAt: r.startsAt, endsAt: r.endsAt };
}
